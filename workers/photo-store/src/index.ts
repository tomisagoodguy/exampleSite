/**
 * 回憶照片 Worker：核對進站密碼後才放行上傳，用簽章通行碼放行讀取。
 * 圖檔在私有 R2，紀錄在 Supabase `dating_map_photos`；規格在 openspec 的 memory-photo-upload。
 *
 * 密碼不存在這裡，每次都轉給 Supabase 核對；PHOTO_SIGNING_KEY 是 Worker secret。
 */
import { FULL_MAX_BYTES, THUMB_MAX_BYTES, UUID_PATTERN, signToken, validateUpload, verifyToken } from './rules';

/** 只宣告用得到的 R2 方法，免裝 @cloudflare/workers-types，測試也好替換 */
export interface PhotoBucket {
  put(key: string, value: Uint8Array<ArrayBuffer>, options: { httpMetadata: { contentType: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream; httpEtag: string } | null>;
  delete(keys: string[]): Promise<void>;
}

export interface Env {
  PHOTOS: PhotoBucket;
  PHOTO_SIGNING_KEY: string;
  SUPABASE_URL: string;
  /** publishable key，設計上可公開 */
  SUPABASE_KEY: string;
  /** 逗號分隔 */
  ALLOWED_ORIGINS: string;
}

interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

interface Usage {
  bytes: number;
  limit: number;
  /** 刪除滿 30 天、已不能救回的照片編號（最多 20 張） */
  expired: string[];
}

/** 會原樣回給網頁的錯誤；其他例外一律回 500 通用訊息 */
class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const PHOTO_PATH = new RegExp(`^/photos/(${UUID_PATTERN}(?:\\.thumb)?\\.jpg)$`);
/** 兩個檔案的上限加上表單欄位 */
const BODY_MAX_BYTES = FULL_MAX_BYTES + THUMB_MAX_BYTES + 100_000;
const WRONG_PASS = '密碼錯誤';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

const objectKeys = (id: string) => [`${id}.jpg`, `${id}.thumb.jpg`];

// ─── Supabase ───

type RpcResult = { ok: true; data: unknown } | { ok: false; status: number; code: string; message: string };

async function rpc(env: Env, name: string, body: Record<string, unknown>, who: string | null = null): Promise<RpcResult> {
  const headers: Record<string, string> = { apikey: env.SUPABASE_KEY, 'content-type': 'application/json' };
  if (who) headers['x-dating-map-who'] = who;
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    text = await res.text();
  } catch (err) {
    console.error(`${name} 連不上`, err);
    return { ok: false, status: 0, code: '', message: '' };
  }
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    // 不是 JSON：成功狀態也不能當成功
    console.error(`${name} 回應不是 JSON`, res.status);
    return { ok: false, status: res.status, code: '', message: '' };
  }
  if (res.ok) return { ok: true, data };
  const { code, message } = (data ?? {}) as { code?: unknown; message?: unknown };
  console.error(`${name} 失敗`, res.status, code, message);
  return { ok: false, status: res.status, code: String(code ?? ''), message: String(message ?? '') };
}

const isWrongPass = (r: RpcResult) => !r.ok && r.code === 'P0001' && r.message === WRONG_PASS;

/** 用量 RPC 自己會核對密碼，上傳時一次呼叫就同時驗密碼、查容量 */
async function fetchUsage(env: Env, pass: string): Promise<Usage> {
  const result = await rpc(env, 'dating_map_photo_usage', { p_passphrase: pass });
  if (isWrongPass(result)) throw new HttpError(401, WRONG_PASS);
  if (!result.ok) throw new HttpError(503, '暫時無法核對密碼，請稍後再試');
  return result.data as Usage;
}

function requirePass(request: Request): string {
  const pass = request.headers.get('x-dating-map-pass');
  if (!pass) throw new HttpError(401, WRONG_PASS);
  return pass;
}

// ─── 端點 ───

async function createSession(request: Request, env: Env, ctx: Context): Promise<Response> {
  const pass = requirePass(request);
  const result = await rpc(env, 'dating_map_check_passphrase', { p_passphrase: pass });
  if (!result.ok || typeof result.data !== 'boolean') throw new HttpError(503, '暫時無法核對密碼，請稍後再試');
  if (!result.data) throw new HttpError(401, WRONG_PASS);

  const session = await signToken(env.PHOTO_SIGNING_KEY, Date.now());
  ctx.waitUntil(purgeExpired(env, pass).catch((err) => console.error('清理垃圾桶失敗，下次再做', err)));
  return json(session);
}

/** 先刪檔案再刪紀錄：中途失敗時紀錄還在，下次有人打開網頁會重做 */
async function purgeExpired(env: Env, pass: string): Promise<void> {
  const { expired } = await fetchUsage(env, pass);
  if (!expired.length) return;
  await env.PHOTOS.delete(expired.flatMap(objectKeys));
  const result = await rpc(env, 'dating_map_photo_purge', { p_passphrase: pass, p_object_keys: expired });
  if (!result.ok) throw new Error('刪除照片紀錄失敗');
}

async function readForm(request: Request): Promise<FormData> {
  if (Number(request.headers.get('content-length')) > BODY_MAX_BYTES) throw new HttpError(413, '照片檔案太大（上限 1 MB）');
  try {
    return await request.formData();
  } catch {
    throw new HttpError(400, '上傳內容讀不出來');
  }
}

async function uploadPhoto(request: Request, env: Env): Promise<Response> {
  const pass = requirePass(request);
  const usage = await fetchUsage(env, pass);

  const form = await readForm(request);
  const field = (name: string): string | null => {
    const value = form.get(name);
    return typeof value === 'string' ? value : null;
  };
  const file = async (name: string): Promise<Uint8Array<ArrayBuffer> | null> => {
    const value = form.get(name);
    return value && typeof value !== 'string' ? new Uint8Array(await value.arrayBuffer()) : null;
  };
  const check = validateUpload({
    id: field('id'),
    full: await file('full'),
    thumb: await file('thumb'),
    targetKind: field('targetKind'),
    targetId: field('targetId'),
    caption: field('caption'),
    width: field('width'),
    height: field('height'),
    legacyPath: field('legacyPath'),
    takenAt: field('takenAt'),
  });
  if (!check.ok) throw new HttpError(check.status, check.error);
  const photo = check.value;
  const bytes = photo.full.length + photo.thumb.length;
  // 真正的把關在 dating_map_photo_add 的交易鎖內，這裡只是避免白存
  if (usage.bytes + bytes > usage.limit) throw new HttpError(507, '照片空間已滿，先清掉一些照片再上傳');

  const [fullKey, thumbKey] = objectKeys(photo.id);
  const options = { httpMetadata: { contentType: 'image/jpeg' } };
  try {
    await Promise.all([env.PHOTOS.put(fullKey, photo.full, options), env.PHOTOS.put(thumbKey, photo.thumb, options)]);
  } catch (err) {
    console.error('存檔失敗', err);
    throw new HttpError(502, '照片沒有存成功，請再試一次');
  }

  const result = await rpc(env, 'dating_map_photo_add', {
    p_passphrase: pass,
    p_object_key: photo.id,
    p_target_kind: photo.targetKind,
    p_target_id: photo.targetId,
    p_caption: photo.caption,
    p_bytes: bytes,
    p_width: photo.width,
    p_height: photo.height,
    p_legacy_path: photo.legacyPath,
    p_taken_at: photo.takenAt,
  }, request.headers.get('x-dating-map-who'));
  if (result.ok) return json(result.data);
  // 檔案留著：重試用同一個編號會覆寫；若其實已寫成功，刪檔會刪掉真的照片
  if (isWrongPass(result)) throw new HttpError(401, WRONG_PASS);
  if (result.status === 507) throw new HttpError(507, result.message);
  if (result.code === 'P0001') throw new HttpError(400, result.message);
  throw new HttpError(502, '照片紀錄沒有存成功，請再試一次');
}

async function readPhoto(key: string, token: string | null, env: Env): Promise<Response> {
  if (!(await verifyToken(env.PHOTO_SIGNING_KEY, token, Date.now()))) throw new HttpError(403, '看照片的通行碼無效或過期');
  const object = await env.PHOTOS.get(key);
  if (!object) throw new HttpError(404, '找不到這張照片');
  return new Response(object.body, {
    headers: {
      'content-type': 'image/jpeg',
      'cache-control': 'private, max-age=604800',
      etag: object.httpEtag,
      'x-content-type-options': 'nosniff',
    },
  });
}

async function route(request: Request, env: Env, ctx: Context): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (request.method === 'POST' && url.pathname === '/session') return createSession(request, env, ctx);
  if (request.method === 'POST' && url.pathname === '/photos') return uploadPhoto(request, env);
  const photo = request.method === 'GET' ? PHOTO_PATH.exec(url.pathname) : null;
  if (photo) return readPhoto(photo[1], url.searchParams.get('t'), env);
  throw new HttpError(404, '沒有這個網址');
}

function withCors(response: Response, request: Request, env: Env): Response {
  response.headers.set('vary', 'Origin');
  const origin = request.headers.get('origin');
  if (origin && env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).includes(origin)) {
    response.headers.set('access-control-allow-origin', origin);
    response.headers.set('access-control-allow-methods', 'GET, POST');
    response.headers.set('access-control-allow-headers', 'x-dating-map-pass, x-dating-map-who');
    response.headers.set('access-control-max-age', '86400');
  }
  return response;
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    let response: Response;
    try {
      response = await route(request, env, ctx);
    } catch (err) {
      if (!(err instanceof HttpError)) console.error('未預期的錯誤', err);
      response = err instanceof HttpError ? json({ error: err.message }, err.status) : json({ error: '照片服務出錯了，請稍後再試' }, 500);
    }
    return withCors(response, request, env);
  },
};

/** 照片 Worker 的檢查：npx -y tsx scripts/check-photo-store.ts */
import assert from 'node:assert/strict';
import {
  FULL_MAX_BYTES,
  THUMB_MAX_BYTES,
  inspectJpeg,
  signToken,
  tokenExpiry,
  validateUpload,
  verifyToken,
  type UploadInput,
} from '../workers/photo-store/src/rules';
import worker, { type Env } from '../workers/photo-store/src/index';

const KEY = 'test-signing-key-0123456789abcdef0123456789';
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 26, 4, 0, 0);

// ─── 測試用 JPEG：只有標頭結構，檢查程式不解碼影像 ───
function segment(marker: number, body: number[]): number[] {
  const len = body.length + 2;
  return [0xff, marker, len >> 8, len & 255, ...body];
}
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
function jpeg(width: number, height: number, extra: number[] = [], scan: number[] = [1, 2, 0xff, 0, 3], tail: number[] = []): Uint8Array<ArrayBuffer> {
  return Uint8Array.from([
    0xff, 0xd8,
    ...segment(0xe0, [...text('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...extra,
    ...segment(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]),
    ...segment(0xda, [1, 1, 0, 0, 63, 0]),
    ...scan,
    0xff, 0xd9,
    ...tail,
  ]);
}
const exif = segment(0xe1, [...text('Exif\0\0'), 1, 2, 3]);
const xmp = segment(0xe1, text('http://ns.adobe.com/xap/1.0/\0<gps/>'));

// ─── 通行碼 ───
async function checkTokens() {
  const weekStart = tokenExpiry(NOW) - 14 * DAY;
  assert.equal(tokenExpiry(weekStart), tokenExpiry(weekStart + 7 * DAY - 1), '同一週內到期時間相同');
  assert.equal(tokenExpiry(weekStart + 7 * DAY) - tokenExpiry(weekStart), 7 * DAY);
  for (const t of [weekStart, weekStart + 3 * DAY, weekStart + 7 * DAY - 1]) {
    const left = tokenExpiry(t) - t;
    assert.ok(left > 7 * DAY && left <= 14 * DAY, '有效 7 到 14 天');
  }

  const { token, expiresAt } = await signToken(KEY, NOW);
  assert.equal(expiresAt, tokenExpiry(NOW));
  assert.equal((await signToken(KEY, NOW + 1000)).token, token, '同一週網址相同，快取才用得上');
  assert.equal(await verifyToken(KEY, token, NOW), true);
  assert.equal(await verifyToken(KEY, token, expiresAt - 1), true);
  assert.equal(await verifyToken(KEY, token, expiresAt), false, '到期就失效');
  assert.equal(await verifyToken(`${KEY}x`, token, NOW), false, '換密鑰立即失效');

  const [exp, sig] = token.split('.');
  for (const bad of [
    null, '', '.', exp, `${exp}.`, `${Number(exp) + 1}.${sig}`, `${exp}.${sig.slice(0, -1)}${sig.endsWith('0') ? '1' : '0'}`,
    `${exp}.${sig.toUpperCase()}x`, `${token}.x`, `0${token}`, ` ${token}`,
  ]) {
    assert.equal(await verifyToken(KEY, bad, NOW), false, `竄改的通行碼要拒絕：${bad}`);
  }
  await assert.rejects(signToken('', NOW), /PHOTO_SIGNING_KEY/, '沒設密鑰要直接失敗');
  await assert.rejects(verifyToken('short', token, NOW), /PHOTO_SIGNING_KEY/);
}

// ─── JPEG 與 EXIF ───
assert.deepEqual(inspectJpeg(jpeg(1600, 1200)), { ok: true, width: 1600, height: 1200 });
assert.deepEqual(inspectJpeg(jpeg(10, 20, segment(0xe2, text('ICC_PROFILE\0')))), { ok: true, width: 10, height: 20 }, '色彩描述檔可以留');
assert.deepEqual(inspectJpeg(jpeg(10, 20, exif)), { ok: false, reason: 'metadata' });
assert.deepEqual(inspectJpeg(jpeg(10, 20, xmp)), { ok: false, reason: 'metadata' }, 'XMP 也可能有位置');
assert.deepEqual(inspectJpeg(jpeg(10, 20, [], [1, ...exif, 2])), { ok: false, reason: 'metadata' }, '影像資料後面的區段也要查');
assert.deepEqual(inspectJpeg(jpeg(10, 20, [], [1], [...jpeg(5, 5, exif)])), { ok: false, reason: 'not-jpeg' }, '結尾夾帶第二張圖');
assert.deepEqual(inspectJpeg(jpeg(10, 20, [], [1, 0xff, 0xd0, 2, 0xff, 0xff, 0xd1, 3])), { ok: true, width: 10, height: 20 }, '重新同步標記是正常的');
for (const bad of [
  new Uint8Array(), Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), Uint8Array.from([0xff, 0xd8]), Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]),
  jpeg(10, 20).slice(0, -2), Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]), Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 1]),
]) {
  assert.deepEqual(inspectJpeg(bad), { ok: false, reason: 'not-jpeg' });
}

// ─── 上傳欄位 ───
const input = (over: Partial<UploadInput> = {}): UploadInput => ({
  id: '3f0c7e0a-52b7-4c39-9a6e-0a1b2c3d4e5f',
  full: jpeg(1600, 1200),
  thumb: jpeg(400, 300),
  targetKind: 'place',
  targetId: '361',
  caption: ' 小油坑 ',
  width: '1600',
  height: '1200',
  legacyPath: null, takenAt: null,
  ...over,
});
const statusOf = (over: Partial<UploadInput>) => {
  const r = validateUpload(input(over));
  if (r.ok) return 200;
  assert.match(r.error, /[一-鿿]/, '錯誤要是中文');
  return r.status;
};
{
  const r = validateUpload(input({ legacyPath: 'ach-18/01.jpg', takenAt: null, id: '3F0C7E0A-52B7-4C39-9A6E-0A1B2C3D4E5F' }));
  assert.ok(r.ok);
  assert.deepEqual(
    { ...r.value, full: 0, thumb: 0 },
    { id: input().id, full: 0, thumb: 0, targetKind: 'place', targetId: 361, caption: '小油坑', width: 1600, height: 1200, legacyPath: 'ach-18/01.jpg', takenAt: null },
  );
}
assert.equal(statusOf({}), 200);
assert.equal(statusOf({ caption: null }), 200);
assert.equal(statusOf({ caption: '😀'.repeat(200) }), 200, '字數跟資料庫一樣以字元算');
assert.equal(statusOf({ caption: '字'.repeat(201) }), 400);
for (const id of [null, '', '../x', '3f0c7e0a52b74c399a6e0a1b2c3d4e5f']) assert.equal(statusOf({ id }), 400);
for (const targetKind of [null, 'guide', 'PLACE']) assert.equal(statusOf({ targetKind }), 400);
for (const targetId of [null, '', '0', '-1', '1.5', '1e3', '99999999999999999999']) assert.equal(statusOf({ targetId }), 400);
for (const legacyPath of ['../01.jpg', 'ach-18/captions.txt', '18/01.thumb.jpg', '/etc/passwd']) assert.equal(statusOf({ legacyPath }), 400);
assert.equal(statusOf({ full: null }), 400);
assert.equal(statusOf({ thumb: null }), 400);
assert.equal(statusOf({ width: '1601', full: jpeg(1601, 1200) }), 400, '長邊超過 1600');
assert.equal(statusOf({ thumb: jpeg(401, 300) }), 400, '縮圖長邊超過 400');
assert.equal(statusOf({ width: '1599' }), 400, '申報尺寸與檔案不符');
assert.equal(statusOf({ full: jpeg(1600, 1200, exif) }), 415);
assert.equal(statusOf({ thumb: jpeg(400, 300, exif) }), 415);
assert.equal(statusOf({ full: Uint8Array.from(text('GIF89a')) }), 415);
assert.equal(statusOf({ full: new Uint8Array(FULL_MAX_BYTES + 1) }), 413);
assert.equal(statusOf({ thumb: new Uint8Array(THUMB_MAX_BYTES + 1) }), 413);

// ─── 三個端點：假的 R2 與 Supabase ───
const PASS = 'right-pass';
const ORIGIN = 'https://tomisagoodguy.github.io';
const ID = input().id as string;

interface Row {
  object_key: string;
  bytes: number;
  expired?: boolean;
}

function setup() {
  const state = {
    objects: new Map<string, Uint8Array>(),
    rows: [] as Row[],
    /** 依序發生的事，用來確認「先刪檔再刪紀錄」「沒通行碼不讀 R2」 */
    log: [] as string[],
    usedBytes: 0,
    supabaseDown: false,
    putFails: false,
    deleteFails: false,
    /** 接下來幾次 RPC 要失敗：名稱 → 剩餘次數 */
    rpcFails: new Map<string, number>(),
    addError: null as { status: number; body: { code: string; message: string } } | null,
    who: null as string | null,
    addBody: null as Record<string, unknown> | null,
  };
  const env: Env = {
    PHOTOS: {
      async put(key, value) {
        state.log.push(`put ${key}`);
        if (state.putFails) throw new Error('R2 壞了');
        state.objects.set(key, value);
      },
      async get(key) {
        state.log.push(`get ${key}`);
        const data = state.objects.get(key);
        return data ? { body: new Blob([data.slice()]).stream(), httpEtag: '"etag"' } : null;
      },
      async delete(keys) {
        state.log.push(`delete ${keys.join(',')}`);
        if (state.deleteFails) throw new Error('R2 壞了');
        for (const key of keys) state.objects.delete(key);
      },
    },
    PHOTO_SIGNING_KEY: KEY,
    SUPABASE_URL: 'https://db.test',
    SUPABASE_KEY: 'public-key',
    ALLOWED_ORIGINS: `${ORIGIN},http://localhost:1313`,
  };
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
  globalThis.fetch = async (url, init) => {
    const name = String(url).replace('https://db.test/rest/v1/rpc/', '');
    state.log.push(`rpc ${name}`);
    if (state.supabaseDown) throw new TypeError('連不上');
    const left = state.rpcFails.get(name) || 0;
    if (left > 0) {
      state.rpcFails.set(name, left - 1);
      return new Response('upstream error', { status: 500 });
    }
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    if (name === 'dating_map_check_passphrase') return json(body.p_passphrase === PASS);
    if (body.p_passphrase !== PASS) return json({ code: 'P0001', message: '密碼錯誤' }, 400);
    if (name === 'dating_map_photo_usage') {
      return json({ bytes: state.usedBytes, limit: 9_000_000_000, expired: state.rows.filter((r) => r.expired).map((r) => r.object_key) });
    }
    if (name === 'dating_map_photo_purge') {
      const keys = body.p_object_keys as string[];
      state.rows = state.rows.filter((r) => !(r.expired && keys.includes(r.object_key)));
      return json(keys.length);
    }
    assert.equal(name, 'dating_map_photo_add');
    if (state.addError) return json(state.addError.body, state.addError.status);
    state.who = new Headers(init?.headers).get('x-dating-map-who');
    state.addBody = body;
    let row = state.rows.find((r) => r.object_key === body.p_object_key);
    if (!row) {
      row = { object_key: String(body.p_object_key), bytes: Number(body.p_bytes) };
      state.rows.push(row);
    }
    return json(row);
  };

  const call = async (path: string, init: RequestInit = {}) => {
    const background: Promise<unknown>[] = [];
    const res = await worker.fetch(new Request(`https://photos.test${path}`, init), env, { waitUntil: (p) => void background.push(p) });
    await Promise.all(background);
    return res;
  };
  const upload = (over: Record<string, string | Uint8Array<ArrayBuffer>> = {}, headers: Record<string, string> = {}) => {
    const form = new FormData();
    const fields = { id: ID, full: jpeg(1600, 1200), thumb: jpeg(400, 300), targetKind: 'place', targetId: '361', caption: '海邊', width: '1600', height: '1200', ...over };
    for (const [name, value] of Object.entries(fields)) {
      if (typeof value === 'string') form.set(name, value);
      else form.set(name, new Blob([value], { type: 'image/jpeg' }), `${name}.jpg`);
    }
    return call('/photos', { method: 'POST', body: form, headers: { 'x-dating-map-pass': PASS, 'x-dating-map-who': 'd2hv', origin: ORIGIN, ...headers } });
  };
  return { state, env, call, upload };
}

async function errorOf(res: Response): Promise<string> {
  const { error } = (await res.json()) as { error: string };
  assert.match(error, /[一-鿿]/, '錯誤要是可以直接顯示的中文');
  return error;
}

async function checkSession() {
  const { state, env, call } = setup();
  const session = (pass?: string) => call('/session', { method: 'POST', headers: pass ? { 'x-dating-map-pass': pass } : {} });

  const ok = await session(PASS);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  const { token, expiresAt } = (await ok.json()) as { token: string; expiresAt: number };
  assert.ok(expiresAt > Date.now() + 7 * DAY && expiresAt <= Date.now() + 14 * DAY);
  assert.equal(await verifyToken(KEY, token, Date.now()), true);

  for (const bad of ['wrong', undefined]) {
    const res = await session(bad);
    assert.equal(res.status, 401);
    await errorOf(res);
  }
  state.supabaseDown = true;
  assert.equal((await session(PASS)).status, 503);
  state.supabaseDown = false;
  state.rpcFails.set('dating_map_check_passphrase', 1);
  assert.equal((await session(PASS)).status, 503, 'Supabase 回錯誤時不能當成密碼錯或密碼對');

  env.PHOTO_SIGNING_KEY = '';
  const broken = await session(PASS);
  assert.equal(broken.status, 500, '沒設密鑰不能發通行碼');
  await errorOf(broken);
}

async function checkUpload() {
  const { state, upload } = setup();
  const ok = await upload();
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as Row).object_key, ID);
  assert.deepEqual([...state.objects.keys()].sort(), [`${ID}.jpg`, `${ID}.thumb.jpg`]);
  assert.equal(state.who, 'd2hv', '上傳的人要轉給資料庫');
  assert.equal(state.addBody?.p_bytes, jpeg(1600, 1200).length + jpeg(400, 300).length);
  assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
  assert.ok(state.log.findIndex((l) => l.startsWith('put')) < state.log.indexOf('rpc dating_map_photo_add'), '先存檔再寫紀錄');

  assert.equal(state.addBody?.p_taken_at, null, '沒給拍照時間就留空');

  // 回應遺失後重試：同一個 uuid 只有一筆
  assert.equal((await upload()).status, 200);
  assert.equal(state.rows.length, 1);
  assert.equal(state.objects.size, 2);

  {
    const fresh = setup();
    assert.equal((await fresh.upload({ takenAt: '2026-10-03T14:05:09' })).status, 200);
    assert.equal(fresh.state.addBody?.p_taken_at, '2026-10-03T14:05:09');
  }

  for (const [over, status] of [
    [{ targetKind: 'guide' }, 400],
    [{ takenAt: '2026-02-30T10:00:00' }, 400],
    [{ takenAt: '2026-10-03' }, 400],
    [{ full: jpeg(1600, 1200, exif) }, 415],
    [{ full: Uint8Array.from(text('GIF89a')) }, 415],
    [{ full: new Uint8Array(FULL_MAX_BYTES + 1) }, 413],
    [{ full: new Uint8Array(4_000_000) }, 413],
  ] as const) {
    const fresh = setup();
    const res = await fresh.upload(over);
    assert.equal(res.status, status);
    await errorOf(res);
    assert.equal(fresh.state.objects.size, 0, '拒收就什麼都不能存');
    assert.equal(fresh.state.rows.length, 0);
  }
  {
    const fresh = setup();
    assert.equal((await fresh.upload({}, { 'x-dating-map-pass': 'wrong' })).status, 401);
    assert.equal(fresh.state.objects.size, 0);
    fresh.state.supabaseDown = true;
    assert.equal((await fresh.upload()).status, 503);
    assert.equal((await fresh.call('/photos', { method: 'POST', body: 'x', headers: { 'x-dating-map-pass': PASS } })).status, 503);
    fresh.state.supabaseDown = false;
    assert.equal((await fresh.call('/photos', { method: 'POST', body: 'x', headers: { 'x-dating-map-pass': PASS } })).status, 400, '不是表單');
  }
}

async function checkUploadFailures() {
  // 寫紀錄失敗：回報失敗、檔案留著，重試後只有一張
  const { state, upload } = setup();
  state.rpcFails.set('dating_map_photo_add', 1);
  const failed = await upload();
  assert.equal(failed.status, 502);
  await errorOf(failed);
  assert.equal(state.objects.size, 2);
  assert.equal(state.rows.length, 0);
  assert.equal((await upload()).status, 200);
  assert.equal(state.rows.length, 1);
  assert.equal(state.objects.size, 2);

  const r2Down = setup();
  r2Down.state.putFails = true;
  assert.equal((await r2Down.upload()).status, 502);
  assert.equal(r2Down.state.rows.length, 0, '檔案沒存成功就不能有紀錄');

  // 容量：先查用量就擋下，不白存檔案
  const size = jpeg(1600, 1200).length + jpeg(400, 300).length;
  const full = setup();
  full.state.usedBytes = 9_000_000_000 - size + 1;
  const res = await full.upload();
  assert.equal(res.status, 507);
  assert.match(await errorOf(res), /空間已滿/);
  assert.equal(full.state.objects.size, 0);
  full.state.usedBytes -= 1;
  assert.equal((await full.upload()).status, 200, '剛好 9 GB 可以存');

  // 資料庫在寫紀錄時才發現的問題
  const db = setup();
  db.state.addError = { status: 507, body: { code: 'PT507', message: '照片空間已滿，先清掉一些照片再上傳' } };
  assert.equal((await db.upload()).status, 507);
  db.state.addError = { status: 400, body: { code: 'P0001', message: '找不到要掛照片的地點或成就' } };
  const missing = await db.upload();
  assert.equal(missing.status, 400);
  assert.equal(await errorOf(missing), '找不到要掛照片的地點或成就');
  db.state.addError = { status: 400, body: { code: '23514', message: 'violates check constraint' } };
  const internal = await db.upload();
  assert.equal(internal.status, 502);
  assert.doesNotMatch(await errorOf(internal), /constraint/, '資料庫內部訊息不外露');
}

async function checkRead() {
  const { state, call, upload } = setup();
  await upload();
  const { token } = await signToken(KEY, Date.now());
  state.log.length = 0;

  const old = await signToken(KEY, Date.now() - 21 * DAY);
  for (const t of ['', '?t=', `?t=${token}x`, `?t=${old.token}`, `?t=${PASS}`]) {
    const res = await call(`/photos/${ID}.jpg${t}`);
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    await errorOf(res);
  }
  assert.deepEqual(state.log, [], '通行碼無效時不能讀 R2，也不用問 Supabase');

  for (const [name, bytes] of [[`${ID}.jpg`, jpeg(1600, 1200)], [`${ID}.thumb.jpg`, jpeg(400, 300)]] as const) {
    const res = await call(`/photos/${name}?t=${token}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/jpeg');
    assert.equal(res.headers.get('cache-control'), 'private, max-age=604800');
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), bytes);
  }
  assert.equal((await call(`/photos/${ID.replace('3f', '4f')}.jpg?t=${token}`)).status, 404);
  for (const path of ['/', '/photos/', '/photos/../secret', `/photos/${ID}.png`, `/photos/${ID}.jpg/x`]) {
    assert.equal((await call(`${path}?t=${token}`)).status, 404, path);
  }
  assert.equal((await call(`/photos/${ID}.jpg?t=${token}`, { method: 'DELETE' })).status, 404);
  assert.equal(state.objects.size, 2);
}

async function checkCors() {
  const { call } = setup();
  const preflight = (origin: string) => call('/photos', { method: 'OPTIONS', headers: { origin } });
  const ok = await preflight(ORIGIN);
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
  assert.match(ok.headers.get('access-control-allow-headers') || '', /x-dating-map-pass/);
  for (const origin of ['https://evil.test', `${ORIGIN}.evil.test`, 'null']) {
    const res = await preflight(origin);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
    assert.equal(res.headers.get('vary'), 'Origin');
  }
}

async function checkPurge() {
  const { state, call } = setup();
  const session = () => call('/session', { method: 'POST', headers: { 'x-dating-map-pass': PASS } });
  const old = ID.replace('3f', '5f');
  const add = (key: string, expired: boolean) => {
    state.rows.push({ object_key: key, bytes: 10, expired });
    state.objects.set(`${key}.jpg`, new Uint8Array(1));
    state.objects.set(`${key}.thumb.jpg`, new Uint8Array(1));
  };
  add(ID, false);
  add(old, true);

  // 刪檔失敗：紀錄要留著，下次再做；換通行碼不受影響
  state.deleteFails = true;
  assert.equal((await session()).status, 200);
  assert.equal(state.rows.length, 2);
  assert.ok(!state.log.includes('rpc dating_map_photo_purge'));
  state.deleteFails = false;

  // 刪完檔、刪紀錄時中斷：下次重跑要能完成
  state.rpcFails.set('dating_map_photo_purge', 1);
  assert.equal((await session()).status, 200);
  assert.equal(state.rows.length, 2);
  assert.equal(state.objects.size, 2);
  state.log.length = 0;
  assert.equal((await session()).status, 200);
  assert.deepEqual(state.rows.map((r) => r.object_key), [ID]);
  assert.deepEqual([...state.objects.keys()].sort(), [`${ID}.jpg`, `${ID}.thumb.jpg`], '沒到期的不能動');
  assert.ok(state.log.findIndex((l) => l.startsWith('delete')) < state.log.indexOf('rpc dating_map_photo_purge'), '先刪檔再刪紀錄');

  state.log.length = 0;
  await call('/session', { method: 'POST', headers: { 'x-dating-map-pass': 'wrong' } });
  assert.deepEqual(state.log, ['rpc dating_map_check_passphrase'], '密碼錯誤不能觸發清理');
}

async function main() {
  await checkTokens();
  // 失敗情境會寫 console.error，測試時不印
  console.error = () => {};
  for (const check of [checkSession, checkUpload, checkUploadFailures, checkRead, checkCors, checkPurge]) await check();
  console.log('✓ 照片 Worker 檢查通過');
}

main().catch((err) => {
  console.log(err);
  process.exitCode = 1;
});

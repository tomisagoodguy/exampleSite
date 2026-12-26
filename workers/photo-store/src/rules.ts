/**
 * 照片 Worker 的純規則：通行碼簽章、JPEG 與拍攝資訊檢查、上傳欄位驗證。
 * 不碰網路與 R2，用 `npx -y tsx scripts/check-photo-store.ts` 測。
 */

export const FULL_MAX_BYTES = 1_000_000;
export const THUMB_MAX_BYTES = 200_000;
const FULL_MAX_EDGE = 1600;
const THUMB_MAX_EDGE = 400;
const CAPTION_MAX = 200;
const WEEK_MS = 7 * 86_400_000;

// ─── 通行碼：`<到期毫秒>.<HMAC-SHA256 hex>` ───

/** 對齊固定的 7 天區間再加 7 天：有效 7 到 14 天，同一週內不變（圖片網址相同才吃得到快取） */
export function tokenExpiry(now: number): number {
  return (Math.floor(now / WEEK_MS) + 2) * WEEK_MS;
}

async function signingKey(secret: string): Promise<CryptoKey> {
  if (!secret || secret.length < 32) throw new Error('PHOTO_SIGNING_KEY 沒有設定或太短（至少 32 字）');
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

const tokenMessage = (expiresAt: number | string) => new TextEncoder().encode(`photo-view:${expiresAt}`);

export async function signToken(secret: string, now: number): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = tokenExpiry(now);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await signingKey(secret), tokenMessage(expiresAt)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
  return { token: `${expiresAt}.${hex}`, expiresAt };
}

export async function verifyToken(secret: string, token: string | null, now: number): Promise<boolean> {
  const key = await signingKey(secret);
  const m = /^([1-9]\d{0,15})\.([0-9a-f]{64})$/.exec(token || '');
  if (!m) return false;
  const sig = Uint8Array.from(m[2].match(/../g) || [], (h) => parseInt(h, 16));
  // subtle.verify 是固定時間比對；先驗簽章再看到期
  return (await crypto.subtle.verify('HMAC', key, sig, tokenMessage(m[1]))) && now < Number(m[1]);
}

// ─── JPEG 檢查 ───

export type JpegInspection =
  | { ok: true; width: number; height: number }
  | { ok: false; reason: 'not-jpeg' | 'metadata' };

const NOT_JPEG: JpegInspection = { ok: false, reason: 'not-jpeg' };

/**
 * 逐段走完整個檔案：必須以 SOI 開頭、EOI 剛好在檔尾（不能夾帶第二張圖），
 * 任何 APP1（EXIF、XMP）或 APP13（IPTC）都算拍攝資訊。
 */
export function inspectJpeg(bytes: Uint8Array): JpegInspection {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return NOT_JPEG;
  let pos = 2;
  let size: { width: number; height: number } | null = null;
  let scanned = false;

  while (pos + 1 < bytes.length) {
    if (bytes[pos] !== 0xff) return NOT_JPEG;
    const marker = bytes[pos + 1];
    if (marker === 0xff) {
      pos += 1; // 標記前的填充
      continue;
    }
    if (marker === 0xd9) {
      return size && scanned && pos + 2 === bytes.length ? { ok: true, ...size } : NOT_JPEG;
    }
    if (marker === 0xe1 || marker === 0xed) return { ok: false, reason: 'metadata' };

    if (pos + 4 > bytes.length) return NOT_JPEG;
    const length = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (length < 2 || pos + 2 + length > bytes.length) return NOT_JPEG;
    // SOF0–SOF15，扣掉 DHT(C4)、JPG(C8)、DAC(CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (length < 8) return NOT_JPEG;
      size = {
        height: (bytes[pos + 5] << 8) | bytes[pos + 6],
        width: (bytes[pos + 7] << 8) | bytes[pos + 8],
      };
      if (!size.width || !size.height) return NOT_JPEG;
    }
    pos += 2 + length;

    if (marker === 0xda) {
      scanned = true;
      // 影像資料：FF00 是跳脫、FFD0–FFD7 是重新同步，其他 FF 才是下一段
      for (;;) {
        pos = bytes.indexOf(0xff, pos);
        if (pos < 0 || pos + 1 >= bytes.length) return NOT_JPEG;
        const next = bytes[pos + 1];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) pos += 2;
        else if (next === 0xff) pos += 1;
        else break;
      }
    }
  }
  return NOT_JPEG;
}

// ─── 上傳欄位 ───

export type TargetKind = 'place' | 'achievement';

/** 表單原始內容；欄位沒送就是 null */
export interface UploadInput {
  id: string | null;
  full: Uint8Array<ArrayBuffer> | null;
  thumb: Uint8Array<ArrayBuffer> | null;
  targetKind: string | null;
  targetId: string | null;
  caption: string | null;
  width: string | null;
  height: string | null;
  legacyPath: string | null;
  takenAt: string | null;
}

export interface Upload {
  id: string;
  full: Uint8Array<ArrayBuffer>;
  thumb: Uint8Array<ArrayBuffer>;
  targetKind: TargetKind;
  targetId: number;
  caption: string;
  width: number;
  height: number;
  legacyPath: string | null;
  /** 拍照當地時間 `YYYY-MM-DDTHH:MM:SS`，不知道就是 null */
  takenAt: string | null;
}

export type UploadCheck = { ok: true; value: Upload } | { ok: false; status: 400 | 413 | 415; error: string };

export const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const UUID_RE = new RegExp(`^${UUID_PATTERN}$`);
const LEGACY_RE = /^(ach-)?[1-9]\d*\/\d+\.jpg$/;

/** 格式對而且真的有這個時間（2 月 30 日不算） */
function isLocalTime(text: string): boolean {
  if (!/^(19|20)\d\d-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(text)) return false;
  const date = new Date(`${text}Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 19) === text;
}

const fail = (status: 400 | 413 | 415, error: string): UploadCheck => ({ ok: false, status, error });

function positiveInt(text: string | null): number | null {
  if (!text || !/^[1-9]\d*$/.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : null;
}

export function validateUpload(input: UploadInput): UploadCheck {
  const id = (input.id || '').toLowerCase();
  if (!UUID_RE.test(id)) return fail(400, '照片編號不正確');
  const { targetKind, full, thumb } = input;
  if (targetKind !== 'place' && targetKind !== 'achievement') return fail(400, '照片只能掛在地點或成就上');
  const targetId = positiveInt(input.targetId);
  if (targetId == null) return fail(400, '沒有指定要掛在哪個地點或成就');
  const caption = (input.caption || '').trim();
  if ([...caption].length > CAPTION_MAX) return fail(400, `說明太長（最多 ${CAPTION_MAX} 字）`);
  if (input.legacyPath && !LEGACY_RE.test(input.legacyPath)) return fail(400, '舊照片路徑不正確');
  if (input.takenAt && !isLocalTime(input.takenAt)) return fail(400, '拍照時間不正確');
  if (!full || !thumb) return fail(400, '缺少照片或縮圖');

  if (full.length > FULL_MAX_BYTES) return fail(413, '照片檔案太大（上限 1 MB）');
  if (thumb.length > THUMB_MAX_BYTES) return fail(413, '縮圖檔案太大（上限 200 KB）');
  const fullInfo = inspectJpeg(full);
  const thumbInfo = inspectJpeg(thumb);
  if (!fullInfo.ok || !thumbInfo.ok) {
    const metadata = [fullInfo, thumbInfo].some((info) => !info.ok && info.reason === 'metadata');
    return fail(415, metadata ? '照片裡還有拍攝資訊（可能含位置），沒有上傳' : '只接受完整的 JPEG 照片');
  }

  const { width, height } = fullInfo;
  if (positiveInt(input.width) !== width || positiveInt(input.height) !== height) return fail(400, '照片尺寸與檔案不符');
  if (Math.max(width, height) > FULL_MAX_EDGE) return fail(400, `照片長邊不能超過 ${FULL_MAX_EDGE}`);
  if (Math.max(thumbInfo.width, thumbInfo.height) > THUMB_MAX_EDGE) return fail(400, `縮圖長邊不能超過 ${THUMB_MAX_EDGE}`);

  return { ok: true, value: { id, full, thumb, targetKind, targetId, caption, width, height, legacyPath: input.legacyPath || null, takenAt: input.takenAt || null } };
}

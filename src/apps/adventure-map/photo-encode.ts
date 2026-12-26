/** 上傳前在手機上處理照片：轉正、縮成 1600／400 兩張 JPEG、拿掉拍攝資訊（含 GPS）。 */

export const FULL_EDGE = 1600;
export const THUMB_EDGE = 400;
/** 跟 workers/photo-store/src/rules.ts 的上限一致 */
const FULL_MAX_BYTES = 1_000_000;
const THUMB_MAX_BYTES = 200_000;

export interface EncodedPhoto {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
  /** 拍照當地時間 `YYYY-MM-DDTHH:MM:SS`；照片沒寫就是 null */
  takenAt: string | null;
}

/** 長邊縮到 edge 以內，比它小就不放大 */
export function fitSize(width: number, height: number, edge: number): { width: number; height: number } {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * 拿掉 JPEG 的 APP1（EXIF、XMP）與 APP13（IPTC）。
 * canvas 重新編碼後照理沒有，但 iPhone Safari 會自己補一段（只有尺寸等資料），Worker 一律拒收，所以這裡再剝一次。
 */
export function stripJpegMetadata(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('不是 JPEG');
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;
  while (pos + 4 <= bytes.length && bytes[pos] === 0xff && bytes[pos + 1] !== 0xda) {
    const end = pos + 2 + ((bytes[pos + 2] << 8) | bytes[pos + 3]);
    if (bytes[pos + 1] !== 0xe1 && bytes[pos + 1] !== 0xed) kept.push(bytes.subarray(pos, end));
    pos = end;
  }
  kept.push(bytes.subarray(pos));
  const out = new Uint8Array(kept.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of kept) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const EXIF_HEAD = [0x45, 0x78, 0x69, 0x66, 0, 0]; // "Exif\0\0"
const TAG_EXIF_IFD = 0x8769;
/** 按下快門的時間，其次是數位化的時間；不用「修改時間」，修圖後會變 */
const TAG_TAKEN = [0x9003, 0x9004];

/** `2026:10:03 14:05:09` → `2026-10-03T14:05:09`；相機沒設時間（全是 0）或不存在的日期回 null */
function parseExifTime(text: string): string | null {
  const m = /^((?:19|20)\d\d):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(text);
  if (!m) return null;
  const local = `${m[1]}-${m[2]}-${m[3]}T${m[4]}`;
  const date = new Date(`${local}Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 19) === local ? local : null;
}

/** 從 TIFF 區段讀拍照時間；位置超出範圍時 DataView 會丟錯 */
function tiffTakenAt(view: DataView): string | null {
  const little = view.getUint16(0) === 0x4949;
  const entries = (ifd: number) =>
    Array.from({ length: view.getUint16(ifd, little) }, (_, i) => ifd + 2 + i * 12);
  const find = (ifd: number, tag: number) => entries(ifd).find((at) => view.getUint16(at, little) === tag);
  const pointer = find(view.getUint32(4, little), TAG_EXIF_IFD);
  if (pointer == null) return null;
  const exif = view.getUint32(pointer + 8, little);
  for (const tag of TAG_TAKEN) {
    const at = find(exif, tag);
    if (at == null) continue;
    const start = view.getUint32(at + 8, little);
    const text = Array.from({ length: 19 }, (_, i) => String.fromCharCode(view.getUint8(start + i))).join('');
    const time = parseExifTime(text);
    if (time) return time;
  }
  return null;
}

/** 讀拍照時間（不讀位置）。JPEG 與 HEIC 的 EXIF 前面都有同一段開頭，直接找，不必解析整個檔案格式 */
export function readTakenAt(bytes: Uint8Array<ArrayBuffer>): string | null {
  for (let at = bytes.indexOf(0x45); at >= 0; at = bytes.indexOf(0x45, at + 1)) {
    if (!EXIF_HEAD.every((b, i) => bytes[at + i] === b)) continue;
    const start = at + EXIF_HEAD.length;
    const order = (bytes[start] << 8) | bytes[start + 1];
    if (order !== 0x4949 && order !== 0x4d4d) continue;
    try {
      const time = tiffTakenAt(new DataView(bytes.buffer, bytes.byteOffset + start, bytes.length - start));
      if (time) return time;
    } catch {
      // 不是完整的 EXIF，繼續找下一段
    }
  }
  return null;
}

function draw(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('瀏覽器不能處理圖片');
  // JPEG 沒有透明，PNG 的透明處補白，不然會變黑
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/** 超過上限就逐步降品質 */
async function toJpeg(canvas: HTMLCanvasElement, quality: number, maxBytes: number): Promise<Blob> {
  for (let q = quality; q > 0.25; q -= 0.1) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));
    if (!blob) break;
    const bytes = stripJpegMetadata(new Uint8Array(await blob.arrayBuffer()));
    if (bytes.length <= maxBytes) return new Blob([bytes], { type: 'image/jpeg' });
  }
  throw new Error('照片壓縮失敗');
}

/** 讀不了的格式（例如部分 Android 瀏覽器的 HEIC）會丟錯。<img> 會依 EXIF 方向轉正，畫到 canvas 就是正的 */
export async function encodePhoto(file: Blob): Promise<EncodedPhoto> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { width, height } = fitSize(img.naturalWidth, img.naturalHeight, FULL_EDGE);
    const canvas = draw(img, width, height);
    const small = fitSize(width, height, THUMB_EDGE);
    const thumbCanvas = draw(canvas, small.width, small.height);
    return {
      full: await toJpeg(canvas, 0.82, FULL_MAX_BYTES),
      thumb: await toJpeg(thumbCanvas, 0.75, THUMB_MAX_BYTES),
      width,
      height,
      takenAt: readTakenAt(new Uint8Array(await file.arrayBuffer())),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

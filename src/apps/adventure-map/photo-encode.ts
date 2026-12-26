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
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

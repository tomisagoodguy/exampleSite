/**
 * 讀 JPEG 的 EXIF：拍攝時間（DateTimeOriginal）與 GPS 座標。只讀這幾個欄位，不解其他資料。
 * 純函式，LINE（照片打卡）與網頁（📷 照片打卡）共用；拿不到就回 null，呼叫端改用行程或位置判斷。
 * 注意：LINE 傳照片時常把 EXIF 拿掉，網頁直接選手機相簿的檔案比較讀得到。
 */

export interface PhotoInfo {
  /** 拍攝時間，照片上的當地時間 YYYY-MM-DDTHH:MM:SS（沒有時區） */
  takenAt: string | null;
  lat: number | null;
  lng: number | null;
}

const TAG_EXIF_IFD = 0x8769;
const TAG_GPS_IFD = 0x8825;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_DATETIME = 0x0132;
const GPS_LAT_REF = 0x0001;
const GPS_LAT = 0x0002;
const GPS_LNG_REF = 0x0003;
const GPS_LNG = 0x0004;

/** 在 JPEG 裡找 APP1 Exif 區段，回傳 TIFF 開頭的位置 */
function findTiff(buf: Uint8Array): number | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xda || marker === 0xd9) return null;
    const len = (buf[i + 2] << 8) | buf[i + 3];
    if (marker === 0xe1 && i + 10 <= buf.length) {
      const sig = String.fromCharCode(...buf.slice(i + 4, i + 10));
      if (sig === 'Exif\0\0') return i + 10;
    }
    i += 2 + len;
  }
  return null;
}

export function readExif(input: ArrayBuffer | Uint8Array): PhotoInfo {
  const empty: PhotoInfo = { takenAt: null, lat: null, lng: null };
  const buf = input instanceof Uint8Array ? input : new Uint8Array(input);
  const tiff = findTiff(buf);
  if (tiff == null || tiff + 8 > buf.length) return empty;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const little = buf[tiff] === 0x49;
  if (!little && buf[tiff] !== 0x4d) return empty;
  const u16 = (o: number) => view.getUint16(o, little);
  const u32 = (o: number) => view.getUint32(o, little);
  const inRange = (o: number, n: number) => o >= 0 && o + n <= buf.length;

  type Entry = { type: number; count: number; valueOffset: number };
  const readIfd = (start: number): Map<number, Entry> => {
    const out = new Map<number, Entry>();
    if (!inRange(start, 2)) return out;
    const n = u16(start);
    for (let k = 0; k < n; k++) {
      const e = start + 2 + k * 12;
      if (!inRange(e, 12)) break;
      out.set(u16(e), { type: u16(e + 2), count: u32(e + 4), valueOffset: e + 8 });
    }
    return out;
  };
  const sizeOf = (type: number) => ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 } as Record<number, number>)[type] ?? 1;
  const dataAt = (e: Entry) => (sizeOf(e.type) * e.count > 4 ? tiff + u32(e.valueOffset) : e.valueOffset);
  const ascii = (e?: Entry) => {
    if (!e || e.type !== 2) return null;
    const at = dataAt(e);
    if (!inRange(at, e.count)) return null;
    return String.fromCharCode(...buf.slice(at, at + e.count)).replace(/\0+$/, '');
  };
  const rationals = (e?: Entry): number[] | null => {
    if (!e || (e.type !== 5 && e.type !== 10) || e.count < 3) return null;
    const at = dataAt(e);
    if (!inRange(at, 24)) return null;
    return [0, 1, 2].map((k) => {
      const den = u32(at + k * 8 + 4);
      return den ? u32(at + k * 8) / den : 0;
    });
  };
  const pointer = (e?: Entry) => (e ? tiff + u32(e.valueOffset) : null);

  if (u16(tiff + 2) !== 42) return empty;
  const ifd0 = readIfd(tiff + u32(tiff + 4));
  const exifAt = pointer(ifd0.get(TAG_EXIF_IFD));
  const exif = exifAt != null ? readIfd(exifAt) : new Map<number, Entry>();
  const rawTime = ascii(exif.get(TAG_DATETIME_ORIGINAL)) ?? ascii(ifd0.get(TAG_DATETIME));
  const m = rawTime ? /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(rawTime) : null;
  const takenAt = m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null;

  let lat: number | null = null;
  let lng: number | null = null;
  const gpsAt = pointer(ifd0.get(TAG_GPS_IFD));
  if (gpsAt != null) {
    const gps = readIfd(gpsAt);
    const la = rationals(gps.get(GPS_LAT));
    const lo = rationals(gps.get(GPS_LNG));
    const laRef = gps.get(GPS_LAT_REF);
    const loRef = gps.get(GPS_LNG_REF);
    const refChar = (e?: Entry) => (e ? String.fromCharCode(buf[e.valueOffset]) : '');
    if (la && lo) {
      const toDeg = ([d, mi, s]: number[]) => d + mi / 60 + s / 3600;
      const y = toDeg(la) * (refChar(laRef) === 'S' ? -1 : 1);
      const x = toDeg(lo) * (refChar(loRef) === 'W' ? -1 : 1);
      if (Number.isFinite(y) && Number.isFinite(x) && !(y === 0 && x === 0) && Math.abs(y) <= 90 && Math.abs(x) <= 180) {
        lat = Number(y.toFixed(6));
        lng = Number(x.toFixed(6));
      }
    }
  }
  return { takenAt, lat, lng };
}

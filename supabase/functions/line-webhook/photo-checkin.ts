/**
 * LINE 傳照片打卡：讀照片開頭的 EXIF（拍攝時間、GPS）→ checkin.ts 判斷是哪個地點 →
 * 很確定就用 wish.ts 的打卡流程標成去過（點亮台灣跟著亮），不確定就列候選按鈕讓人按。
 * 照片本身不存（網站相簿在 repo 裡，LINE 照片要到網站「行程」補）。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { readExif, type PhotoInfo } from './exif.ts';
import { askText, photoDate, pickCheckin, type CheckinPlace } from './checkin.ts';
import { getSavedLocation } from './food.ts';
import { runWish, type WishReply } from './wish.ts';

/** EXIF 在 JPEG 最前面，讀前 256KB 就夠，不用整張下載 */
const HEAD_BYTES = 256 * 1024;

export async function photoHead(messageId: string, token: string): Promise<Uint8Array | null> {
  if (!/^\d{1,30}$/.test(messageId)) return null;
  const res = await fetch(`https://api-data.line.me/v2/bot/message/${messageId}/content`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok || !res.body) {
    console.error('[line-webhook] 讀照片失敗', res.status);
    return null;
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (size < HEAD_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    parts.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(size, HEAD_BYTES));
  let at = 0;
  for (const p of parts) {
    const take = Math.min(p.length, out.length - at);
    out.set(p.subarray(0, take), at);
    at += take;
    if (at >= out.length) break;
  }
  return out;
}

export async function checkinPlaces(db: SupabaseClient): Promise<CheckinPlace[]> {
  const { data, error } = await db
    .from('dating_map_places')
    .select('id,name,category,status,lat,lng,visit_date')
    .neq('status', 'done')
    .limit(1000);
  if (error) throw error;
  return (data ?? []) as CheckinPlace[];
}

export interface PhotoCheckin {
  reply: WishReply;
  /** 有沒有找到東西：群組裡找不到就不出聲 */
  found: boolean;
}

/** info 為 null（讀不到照片）時照樣用近期位置與今天行程判斷 */
export async function photoCheckin(
  db: SupabaseClient,
  pass: string,
  actor: string,
  info: PhotoInfo | null,
  today: string,
): Promise<PhotoCheckin> {
  const date = photoDate(info?.takenAt ?? null) ?? today;
  const gps = info?.lat != null && info?.lng != null ? { lat: info.lat, lng: info.lng } : null;
  const recent = gps ? null : await getSavedLocation(db, actor);
  const near = recent ? { lat: recent.lat, lng: recent.lng } : null;
  const pick = pickCheckin(await checkinPlaces(db), { gps, near, date });
  if (pick.sure) {
    const res = await runWish(db, pass, actor, { s: 'wish', a: 'done', id: pick.sure.id }, date > today ? today : date);
    return { reply: { text: `📷 照片是在「${pick.sure.name}」拍的\n${res.text}`, buttons: res.buttons }, found: true };
  }
  if (pick.options.length) {
    return {
      reply: {
        text: askText(pick, today),
        buttons: pick.options.map((p) => ({ label: `🏁 ${p.name}`, data: { s: 'wish', a: 'done', id: p.id } })),
      },
      found: true,
    };
  }
  return {
    reply: {
      text:
        '📷 看不出這張是在哪拍的\n' +
        '可以先分享目前位置再傳一次，或直接打「打卡 地點名稱」\n' +
        '（LINE 傳照片常會拿掉位置資訊，網頁的「📷 照片打卡」讀得比較準）',
      buttons: [],
    },
    found: false,
  };
}

export { readExif };

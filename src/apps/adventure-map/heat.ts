/**
 * 🔥 地點熱度：只用既有欄位（liked_by、reactions、note、created_at、stale_reason）算，不連網、不碰畫面。
 * 今天推薦（today.ts）與願望清單「💕 我們挑過的」、快速篩選共用這一份規則。
 * 表情投票的判斷沿用 LINE 與網頁共用的 reactions.ts。
 */
import { reactionsOf, whoReacted } from '../../../supabase/functions/line-webhook/reactions';
import type { PlaceEntry } from '../../shared/types';

/** 寶寶在資料裡的身分 */
export const BAOBAO = '小黃';
/** 幾天內加入算「🆕 新加入」（含今天） */
export const NEW_DAYS = 14;

const DAY_MS = 86_400_000;
const TAIPEI_OFFSET_MS = 8 * 3_600_000;

/** ISO 時間換成台北日期 YYYY-MM-DD；格式不對回 null */
export function taipeiDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t + TAIPEI_OFFSET_MS).toISOString().slice(0, 10);
}

/** 兩個 YYYY-MM-DD 相差幾天（to − from） */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** created_at 在今天往前 NEW_DAYS 天內（today 是台北日期） */
export function isNewPlace(p: Pick<PlaceEntry, 'created_at'>, today: string): boolean {
  const d = taipeiDate(p.created_at);
  if (!d) return false;
  const diff = daysBetween(d, today);
  return diff >= 0 && diff < NEW_DAYS;
}

/** 畫面上稱小黃為「寶寶」 */
export const showName = (name: string): string => (name === BAOBAO ? '寶寶' : name);

/** 備註寫了寶寶 */
const noteMentionsBaobao = (p: Pick<PlaceEntry, 'note'>): boolean => (p.note ?? '').includes('寶寶');

/** 💕 寶寶要去：備註寫了寶寶，或小黃按 🔥 */
export function isBaobaoWant(p: Pick<PlaceEntry, 'note' | 'reactions'>): boolean {
  return noteMentionsBaobao(p) || reactionsOf(p)[BAOBAO] === 'fire';
}

/** 誰表態想去（🔥 優先，❤️ 次之；同一人只列一次），給清單列上的名字小標用 */
export function placeFans(p: Pick<PlaceEntry, 'liked_by' | 'reactions'>): { name: string; fire: boolean }[] {
  const fired = whoReacted(p, 'fire');
  const liked = (p.liked_by ?? []).map((x) => x.trim()).filter((x) => x && !fired.includes(x));
  return [...fired.map((name) => ({ name, fire: true })), ...[...new Set(liked)].map((name) => ({ name, fire: false }))];
}

/**
 * 熱度：🔥 每人 +3、❤️ 每人 +2（已按 🔥 的人不重算）、備註有寶寶 +2、14 天內新加入 +1。
 * 有人按 👎 或標了歇業／暫停／展期結束 → null（推薦與「我們挑過的」都不列）。
 */
export function placeHeat(p: PlaceEntry, today: string): number | null {
  if (p.stale_reason) return null;
  if (whoReacted(p, 'nope').length) return null;
  let heat = 0;
  for (const fan of placeFans(p)) heat += fan.fire ? 3 : 2;
  if (noteMentionsBaobao(p)) heat += 2;
  if (isNewPlace(p, today)) heat += 1;
  return heat;
}

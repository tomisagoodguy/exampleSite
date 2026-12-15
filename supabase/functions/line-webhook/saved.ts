/**
 * 「我的收藏」排序：LINE「我的收藏」卡片與網頁懶人包「📌 我的收藏」共用同一份。
 * 純模組（不用 Deno 全域、不用 npm:），網頁直接 import
 */
import { weekendDates } from './ranking.ts';

export interface WeeklyPick {
  guide: number;
  date: string;
  why?: string;
}

export const SAVED_MAX = 5;
export const SAVED_WHY = '📌 你收藏的路線';
export const BOTH_SAVED_WHY = '💞 你們都收藏了';

export interface SavedRow {
  person: string;
  guide_id: number | string;
}

/**
 * 「我的收藏」：自己收藏的在前（最多 5 條），再來是對方收藏的（最多 5 條），兩人都收藏的標「💞 你們都收藏了」；
 * rows 要依收藏時間新到舊，日期排在最近能出門的週末那天。label 把對方的資料名字換成稱呼（小黃 → 寶寶）
 */
export function savedPicks(rows: SavedRow[], me: string, now: Date, label: (person: string) => string = (p) => p): WeeklyPick[] {
  const date = weekendDates(now)[0];
  if (!date) return [];
  const savers = new Map<number, Set<string>>();
  const order: { id: number; person: string }[] = [];
  for (const r of rows) {
    const id = Number(r.guide_id);
    const person = String(r.person ?? '').trim();
    if (!Number.isInteger(id) || id <= 0 || !person) continue;
    if (!savers.has(id)) savers.set(id, new Set());
    savers.get(id)!.add(person);
    order.push({ id, person });
  }
  const seen = new Set<number>();
  const mine: WeeklyPick[] = [];
  const theirs: WeeklyPick[] = [];
  for (const { id, person } of order) {
    if (seen.has(id)) continue;
    const who = savers.get(id)!;
    if (who.has(me)) {
      if (mine.length >= SAVED_MAX) continue;
      seen.add(id);
      mine.push({ guide: id, date, why: who.size > 1 ? BOTH_SAVED_WHY : SAVED_WHY });
    } else if (person !== me) {
      if (theirs.length >= SAVED_MAX) continue;
      seen.add(id);
      theirs.push({ guide: id, date, why: `📌 ${label(person)}收藏的路線` });
    }
  }
  return [...mine, ...theirs];
}

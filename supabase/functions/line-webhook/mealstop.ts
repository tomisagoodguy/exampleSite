/**
 * 🍴 吃飯站：懶人包沒排吃的時，在適合的兩站之間插一家店（午餐或晚餐）。
 * 插在哪、怎麼選、怎麼寫只有這一份，LINE 卡片與網頁時間軸共用；不查資料（mealdb.ts 負責），網頁可直接 import。
 * 不改懶人包資料，每次推薦當下才算
 */
import { MEALS, clockText, fitBoost, type OpenFit } from './foodrules.ts';

export type MealKind = 'lunch' | 'dinner';

export interface MealSlot {
  /** 插在第幾站後面（0 起算的索引） */
  after: number;
  meal: MealKind;
}

/** alts：沒寫時間的路線，這個空檔附近沒店時依序改看的空檔 */
export interface PlannedSlot extends MealSlot {
  alts: number[];
}

export interface MealStop extends MealSlot {
  name: string;
  lat: number;
  lng: number;
  /** saved＝自己存過的；list＝只在美食名單上 */
  source: 'saved' | 'list';
  /** 來源文字：「⭐ 你們存過的」「📌 Google 收藏・🥟 台式小吃」「🍽️ 必比登」 */
  from: string;
  /** 離前後兩站中較近那站的直線距離（公里）與那站的站號（1 起算） */
  km: number;
  nearSeq: number;
  /** 那一餐的營業狀態；unknown＝沒確認 */
  open: 'open' | 'closing' | 'unknown';
  closesAt: number | null;
  url: string;
}

export interface MealCandidate extends Omit<MealStop, 'after' | 'meal' | 'open' | 'closesAt'> {
  fit: OpenFit;
}

/** 判斷要不要插、插在哪，只需要這幾個欄位 */
export interface MealSlotStop {
  label: string;
  time_text: string | null;
  tip: string | null;
  must_try: string | null;
  place: { category: string } | null;
}

/** 前後兩站多遠以內的店才算順路 */
export const MEAL_KM = 0.8;
/** 沒寫時間時，離正中間幾個空檔以內都算中午 */
const ALT_GAPS = 2;
const NOON = 12 * 60;
const DINNER = 18 * 60;
/** 路線走到這麼晚才插晚餐 */
const DINNER_FROM = 16 * 60 + 30;

const MEAL_WORDS = /早午餐|午餐|晚餐|午飯|晚飯|吃飯|用餐|中餐/;
const EAT_LABEL = /夜市|餐廳|小吃|美食|食堂|麵店|麵館|火鍋|燒肉|拉麵|牛肉麵|便當|熱炒/;

/** 路線本來就排了吃的 */
const eatsAt = (s: MealSlotStop): boolean =>
  s.place?.category === 'food' || EAT_LABEL.test(s.label) || MEAL_WORDS.test([s.label, s.time_text, s.tip, s.must_try].filter(Boolean).join(' '));

/** 「10:00–12:30」→ [600, 750]；沒寫結束就兩個一樣，不是 HH:MM 回 null */
function span(timeText: string | null): [number, number] | null {
  const found = [...(timeText ?? '').matchAll(/(\d{1,2})[:：](\d{2})/g)].map((m) => Number(m[1]) * 60 + Number(m[2]));
  if (!found.length) return null;
  return [found[0], Math.max(found[0], found[1] ?? found[0])];
}

export function planMealSlots(stops: MealSlotStop[]): PlannedSlot[] {
  if (stops.length < 2 || stops.some(eatsAt)) return [];
  const timed = stops.flatMap((s, i) => {
    const t = span(s.time_text);
    return t ? [{ i, start: t[0], end: t[1] }] : [];
  });
  const ascending = timed.every((t, k) => k === 0 || t.start > timed[k - 1].start);
  if (timed.length < 2 || !ascending) {
    const after = Math.floor((stops.length - 1) / 2);
    const alts = stops.slice(0, -1).map((_, i) => i)
      .filter((i) => i !== after && Math.abs(i - after) <= ALT_GAPS)
      .sort((a, b) => Math.abs(a - after) - Math.abs(b - after));
    return [{ after, meal: 'lunch', alts }];
  }

  const until = Math.max(...timed.map((t) => t.end));
  const lastBefore = (minute: number) => timed.filter((t) => t.start < minute).pop();
  const slots: PlannedSlot[] = [];
  const noon = lastBefore(NOON);
  if (noon && until >= NOON) slots.push({ after: noon.i, meal: 'lunch', alts: [] });
  const evening = lastBefore(DINNER);
  if (evening && until >= DINNER_FROM && slots[0]?.after !== evening.i) slots.push({ after: evening.i, meal: 'dinner', alts: [] });
  return slots;
}

/** 照順序（呼叫端已把自己存的排前面）挑一家：確定有開的先，再來是沒確認的；那一餐沒開的不要 */
export function chooseMeal(slot: MealSlot, candidates: MealCandidate[]): MealStop | null {
  const usable = candidates.filter((c) => c.fit.fit !== 'no');
  const tier = (c: MealCandidate) => (c.fit.fit === 'unknown' ? 0 : 1);
  const best = [...usable].sort(
    (a, b) => tier(b) - tier(a) || Number(b.source === 'saved') - Number(a.source === 'saved') || fitBoost(b.fit) - fitBoost(a.fit)
  )[0];
  if (!best || best.fit.fit === 'no') return null;
  const { fit, ...shop } = best;
  return { ...slot, ...shop, open: best.fit.fit, closesAt: fit.fit === 'unknown' ? null : fit.closesAt };
}

const distanceText = (km: number) => `${Math.max(50, Math.round(km * 20) * 50)} 公尺`;

/** 卡片與網頁共用的三行：餐別店名、來源與距離、那一餐有沒有開 */
export function mealLines(m: MealStop): { title: string; note: string; hours: string } {
  const { label, at } = MEALS[m.meal];
  const hours = m.open === 'unknown'
    ? '🕒 營業時間沒確認，出發前看一下'
    : m.open === 'closing'
      ? `⏰ ${clockText(at)} 有開，${clockText(m.closesAt ?? at)} 就關`
      : `🟢 ${clockText(at)} 有開`;
  return { title: `${label}：${m.name}`, note: `${m.from}・離第 ${m.nearSeq} 站約 ${distanceText(m.km)}`, hours };
}

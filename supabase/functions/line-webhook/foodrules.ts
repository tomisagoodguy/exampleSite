/**
 * 「去哪吃」的共用規則：料理種類、價位、早午晚餐時段、美食名單、某個時間有沒有開。
 * LINE bot（food.ts、cards.ts、pick.ts）和網頁（src/apps/adventure-map/foodfinder.ts）都用這一支，
 * 所以這裡不能 import 任何東西、不能碰 Deno 或 DOM。
 */

/** 網頁的 tsc 目標是 es2020，沒有 Object.hasOwn */
const hasKey = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);

export const FOOD = {
  breakfast: { label: '🥪 早餐', query: '早餐店 早午餐' },
  cafe: { label: '☕ 咖啡廳', query: '咖啡廳' },
  snack: { label: '🍜 小吃', query: '小吃 麵店' },
  chinese: { label: '🥢 中式', query: '中式餐廳 台菜' },
  japanese: { label: '🍣 日式', query: '日式料理' },
  western: { label: '🍝 西式', query: '西式餐廳 義大利麵 排餐' },
  hotpot: { label: '🍲 火鍋', query: '火鍋' },
  bbq: { label: '🍖 燒肉', query: '燒肉' },
  dessert: { label: '🍰 甜點', query: '甜點店' },
  night: { label: '🌙 宵夜', query: '宵夜' },
} as const;

export type FoodKind = keyof typeof FOOD;

export const isFoodKind = (v: unknown): v is FoodKind => typeof v === 'string' && hasKey(FOOD, v);

export type PriceTier = 'low' | 'mid' | 'high';

export const PRICE_TIER: Record<PriceTier, { label: string; short: string; levels: readonly string[] }> = {
  low: { label: '💵 平價', short: '平價', levels: ['PRICE_LEVEL_INEXPENSIVE'] },
  mid: { label: '💰 中價', short: '中價', levels: ['PRICE_LEVEL_MODERATE'] },
  high: { label: '🥂 偏高', short: '偏高', levels: ['PRICE_LEVEL_EXPENSIVE', 'PRICE_LEVEL_VERY_EXPENSIVE'] },
};

export const isPriceTier = (v: unknown): v is PriceTier => typeof v === 'string' && hasKey(PRICE_TIER, v);

// ───────────── 早午晚餐 ─────────────

export type Meal = 'breakfast' | 'lunch' | 'tea' | 'dinner' | 'night';

/**
 * from／to 是這一餐的時段（當天 0 點起算的分鐘，宵夜跨到隔天清晨 5 點）；
 * at 是「選了這一餐、但現在不是這個時段」時拿來檢查有沒有開的時間；
 * kinds 是這一餐先列的料理種類，其餘的排後面
 */
export const MEALS: Record<Meal, { label: string; short: string; from: number; to: number; at: number; kinds: FoodKind[] }> = {
  breakfast: { label: '🍳 早餐', short: '早餐', from: 5 * 60, to: 10 * 60 + 30, at: 8 * 60, kinds: ['breakfast', 'cafe', 'snack', 'western'] },
  lunch: { label: '🍱 午餐', short: '午餐', from: 10 * 60 + 30, to: 14 * 60, at: 12 * 60, kinds: ['chinese', 'japanese', 'snack', 'western', 'hotpot'] },
  tea: { label: '🧁 下午茶', short: '下午茶', from: 14 * 60, to: 17 * 60, at: 15 * 60 + 30, kinds: ['cafe', 'dessert', 'snack', 'western'] },
  dinner: { label: '🍽️ 晚餐', short: '晚餐', from: 17 * 60, to: 21 * 60, at: 18 * 60 + 30, kinds: ['hotpot', 'bbq', 'japanese', 'chinese', 'western', 'snack'] },
  night: { label: '🌙 宵夜', short: '宵夜', from: 21 * 60, to: 29 * 60, at: 22 * 60 + 30, kinds: ['night', 'snack', 'hotpot', 'bbq', 'dessert'] },
};

export const MEAL_ORDER: Meal[] = ['breakfast', 'lunch', 'tea', 'dinner', 'night'];

export const isMeal = (v: unknown): v is Meal => typeof v === 'string' && hasKey(MEALS, v);

const DAY = 1440;

/** 台北時間的日期與當天第幾分鐘 */
export function taipeiClock(now: Date): { date: string; minute: number } {
  const t = new Date(now.getTime() + 8 * 3600_000);
  return { date: t.toISOString().slice(0, 10), minute: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

export const shiftDate = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** 這個時間是哪一餐；凌晨 0–5 點算前一晚的宵夜 */
export function mealOf(minute: number): Meal {
  const m = minute < 5 * 60 ? minute + DAY : minute;
  return MEAL_ORDER.find((k) => m >= MEALS[k].from && m < MEALS[k].to) ?? 'night';
}

/** 料理種類照這一餐排：這一餐常吃的在前，其餘照原本順序 */
export function kindsFor(meal: Meal): FoodKind[] {
  const first = MEALS[meal].kinds;
  return [...first, ...(Object.keys(FOOD) as FoodKind[]).filter((k) => !first.includes(k))];
}

export interface When {
  /** 拿哪一天的營業時間比 */
  date: string;
  /** 那天 0 點起算第幾分鐘；跨午夜的宵夜會超過 1440。null＝不看幾點，只看那天有沒有開 */
  minute: number | null;
  meal: Meal | null;
  /** 是不是「現在」：卡片寫「現在有開」還是「12:00 有開」 */
  isNow: boolean;
}

/**
 * 要用哪個時間檢查有沒有開：
 * - 今天、沒選餐別：現在，餐別依現在時段自動判斷
 * - 今天、選的餐別就是現在這個時段：現在
 * - 今天、選了晚一點的餐別：今天那一餐的代表時間；那一餐已經過了就看明天
 * - 別天（行程卡片點進來）：選了餐別看那一餐的代表時間，沒選就只看那天有沒有開
 * 凌晨的宵夜拿前一天的營業時間（前一晚開到半夜的店才算得到）
 */
export function resolveWhen(now: Date, meal?: Meal | null, day?: string | null): When {
  const clock = taipeiClock(now);
  const date = day && day > clock.date ? day : clock.date;
  if (date !== clock.date) {
    return meal ? { date, minute: MEALS[meal].at, meal, isNow: false } : { date, minute: null, meal: null, isNow: false };
  }
  const current = mealOf(clock.minute);
  const late = clock.minute < 5 * 60;
  const nowWhen: When = late
    ? { date: shiftDate(date, -1), minute: clock.minute + DAY, meal: current, isNow: true }
    : { date, minute: clock.minute, meal: current, isNow: true };
  if (!meal || meal === current) return nowWhen;
  const target = MEALS[meal];
  const nowOnMealScale = late ? clock.minute + DAY : clock.minute;
  const baseDate = late ? shiftDate(date, -1) : date;
  // 選的這一餐今天還沒過（凌晨時「今天」是前一天的營業日）
  if (target.to > nowOnMealScale) return { date: baseDate, minute: target.at, meal, isNow: false };
  return { date: shiftDate(baseDate, 1), minute: target.at, meal, isNow: false };
}

export const clockText = (m: number): string => {
  const d = ((m % DAY) + DAY) % DAY;
  return `${m >= DAY ? '隔天 ' : ''}${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`;
};

/** 跟 hours.ts 的 DayHours 同形狀（這支不能 import） */
export type HoursLike =
  | { state: 'open'; spans: [number, number][] }
  | { state: 'closed'; reason: string }
  | { state: 'no-hours' }
  | { state: 'unknown' };

/** 剩不到這麼久就打烊的不推 */
export const CLOSING_CUTOFF = 30;
/** 剩不到這麼久就打烊的照推，但排後面、標「快打烊」 */
export const CLOSING_SOON = 75;

export type OpenFit =
  | { fit: 'open'; closesAt: number | null }
  | { fit: 'closing'; closesAt: number }
  /** Google 沒有營業時間：照推但排在有開的後面，提醒出發前看一下 */
  | { fit: 'unknown' }
  | { fit: 'no'; why: string };

/** 這家店在 when 那個時間能不能去 */
export function openFit(hours: HoursLike, when: Pick<When, 'minute'>): OpenFit {
  if (hours.state === 'closed') return { fit: 'no', why: hours.reason };
  if (hours.state !== 'open') return { fit: 'unknown' };
  if (when.minute == null) return { fit: 'open', closesAt: null };
  const at = when.minute;
  const span = hours.spans.find(([start, end]) => start <= at && at < end);
  if (!span) {
    const next = hours.spans.find(([start]) => start > at);
    return { fit: 'no', why: next ? `${clockText(next[0])} 才開` : '已經打烊' };
  }
  const left = span[1] - at;
  if (span[0] === 0 && span[1] >= DAY - 1 && left >= CLOSING_SOON) return { fit: 'open', closesAt: null };
  if (left < CLOSING_CUTOFF) return { fit: 'no', why: `${clockText(span[1])} 就打烊` };
  if (left < CLOSING_SOON) return { fit: 'closing', closesAt: span[1] };
  return { fit: 'open', closesAt: span[1] };
}

/** 排序加分：有開 > 快打烊 > 沒有營業時間 */
export const fitBoost = (f: OpenFit): number => (f.fit === 'open' ? 2 : f.fit === 'closing' ? 0.5 : f.fit === 'unknown' ? -1.5 : -99);

/** 卡片上那一行營業狀態 */
export function fitText(f: OpenFit, when: When, spans: string | null): string {
  if (f.fit === 'unknown') return '🕒 Google 沒寫營業時間，出發前看一下';
  if (f.fit === 'no') return `🕒 ${f.why}`;
  // 凌晨用前一天的營業時間算，時間要換回今天的寫法
  const late = when.minute != null && when.minute >= DAY;
  if (f.fit === 'closing') return `⏰ 快打烊，${clockText(late ? f.closesAt - DAY : f.closesAt)} 關`;
  const prefix = when.isNow ? '🟢 現在有開' : when.minute != null ? `🟢 ${clockText(when.minute)} 有開` : '🕒';
  return spans ? `${prefix}・${spans}` : prefix;
}

/** 卡片副標：「現在 12:05・午餐」「明天 8:00 早餐」 */
export function whenText(when: When, today: string): string {
  const label = when.meal ? MEALS[when.meal].short : '';
  if (when.minute == null) return `${dayWord(when.date, today)}有開`;
  if (when.isNow) return `現在 ${clockText(when.minute % DAY)}${label ? `・${label}` : ''}`;
  const real = when.minute >= DAY ? shiftDate(when.date, 1) : when.date;
  return `${dayWord(real, today)} ${clockText(when.minute)} ${label}`.trim();
}

const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];
function dayWord(date: string, today: string): string {
  if (date === today) return '今天';
  if (date === shiftDate(today, 1)) return '明天';
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}）`;
}

// ───────────── 美食名單 ─────────────

export type ListKey = 'michelin' | 'bib' | 'jensen' | 'bowl500' | 'plate500' | 'sweet500';

/** url 是名單的整理頁（匯入來源，dating_map_food_awards.source_url） */
export const LISTS: Record<ListKey, { label: string; short: string; url: string }> = {
  michelin: { label: '🌟 米其林', short: '米其林', url: 'https://www.jacksu.tw/tool/life/michelin-restaurant' },
  bib: { label: '🍽️ 必比登', short: '必比登', url: 'https://www.jacksu.tw/tool/life/michelin-bib-gourmand' },
  bowl500: { label: '🥣 500碗', short: '500碗', url: 'https://www.jacksu.tw/tool/life/tw-500-bowl' },
  plate500: { label: '🍛 500盤', short: '500盤', url: 'https://www.jacksu.tw/tool/life/tw-500-plate' },
  sweet500: { label: '🍰 500甜', short: '500甜', url: 'https://www.jacksu.tw/tool/life/tw-500-sweet' },
  jensen: { label: '🧑‍🍳 黃仁勳吃過', short: '黃仁勳吃過', url: 'https://www.jacksu.tw/tool/life/jensen-huang-food-map' },
};

export const LIST_ORDER: ListKey[] = ['michelin', 'bib', 'bowl500', 'plate500', 'sweet500', 'jensen'];

export const isListKey = (v: unknown): v is ListKey => typeof v === 'string' && hasKey(LISTS, v);

/**
 * 「🏅 專家說好吃的」：六份名單一起看，不用先挑哪一份。
 * 按鈕、待定位意圖、網頁都用 'expert' 這個代號，名單本身還是上面六份
 */
export type ListPick = ListKey | 'expert';

export const EXPERT = { label: '🏅 專家說好吃的', short: '專家推薦' } as const;

export const isListPick = (v: unknown): v is ListPick => v === 'expert' || isListKey(v);

/** 名單的顯示名稱與整理頁；專家推薦是六份合起來，沒有單一整理頁 */
export function listInfo(l: ListPick): { label: string; short: string; url: string | null } {
  return l === 'expert' ? { ...EXPERT, url: null } : LISTS[l];
}

/** 一般找吃的結果下面「附近也有專家名單店」的範圍與家數 */
export const NEAR_LIST_KM = 1;
export const NEAR_LIST_MAX = 3;

/** 名單店沒有 Google 地點代碼時的連結：用店名＋地址查 */
export const shopSearchUrl = (name: string, address?: string | null): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address ?? ''}`.trim())}`;

/** 有 Google 地點代碼時直接開那家店 */
export const placeUrl = (name: string, googleId: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(googleId)}`;

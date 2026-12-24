/** LINE 訊息的文字解析：固定規則、無副作用；之後接 Gemini 只換這一層 */
import type { FoodKind, PriceTier } from './food.ts';
import type { ListPick, Meal } from './foodrules.ts';
import type { OutingStep } from './cards.ts';
import type { EventCategory, EventStep } from './events.ts';
import type { SuggestKind, SuggestWhen } from './suggest.ts';
import { NAME_MAX as WISH_NAME_MAX, type WishAction } from './wish.ts';
import { parseReactionCommand, type Reaction } from './reactions.ts';
import { parsePickInput } from './pick.ts';
import { parseDayRequest, parseRouteRequest, type DayRequest } from './dayplan-parse.ts';
import { futureDate } from './checkup-date.ts';
import { parseRecall } from './recall.ts';
import { parseTripRequest, type TripRequest } from './tripplan.ts';

export type Method = 'card' | 'account' | 'own';

export const METHOD_LABEL: Record<Method, string> = {
  card: '公帳卡',
  account: '公帳帳戶',
  own: '自己付',
};

export interface Draft {
  note: string;
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  method?: Method;
}

export type Parsed =
  | { type: 'draft'; draft: Draft }
  | { type: 'form' }
  | { type: 'undo' }
  | { type: 'month' }
  | { type: 'balance' }
  | { type: 'food_ask'; meal?: Meal }
  | { type: 'food_list'; list: ListPick }
  | { type: 'food_kind'; kind: FoodKind; price?: PriceTier }
  | { type: 'food_blind'; kind?: FoodKind; price?: PriceTier; meal?: Meal }
  | { type: 'mid_ask'; price?: PriceTier }
  | { type: 'mid_kind'; kind: FoodKind; price?: PriceTier }
  | { type: 'mid_blind'; kind?: FoodKind; price?: PriceTier }
  | { type: 'pick'; options: string[] }
  | { type: 'pick_help' }
  | { type: 'outing'; step: OutingStep }
  | { type: 'outing_menu' }
  /** 🌟 本月首選（month-picks.ts）；month 是 1–12；page 是第幾批，第一批不帶 */
  | { type: 'month_picks'; month: number; page?: number }
  | { type: 'events'; step: EventStep }
  | { type: 'wish_list' }
  | { type: 'light_up' }
  | { type: 'explore' }
  | { type: 'transit' }
  | { type: 'food_lists' }
  /** 🥂 吃大餐（feast.ts） */
  | { type: 'feast' }
  | { type: 'wish'; a: WishAction; q: string }
  | { type: 'react'; r: Reaction; q: string }
  | { type: 'rain_check' }
  | { type: 'duel' }
  | { type: 'taste_report'; who: 'baby' | 'self' }
  | { type: 'accuracy' }
  | { type: 'saved_guides' }
  | { type: 'day_plan'; req: DayRequest }
  | { type: 'route'; names: string[] }
  | { type: 'checkup'; date: string | null }
  | { type: 'offline'; date: string | null }
  | { type: 'tripnext' }
  | { type: 'trip_plan'; req: TripRequest }
  | { type: 'trip_help' }
  | { type: 'feedback' }
  | { type: 'recall'; q: string }
  | { type: 'year_ago' }
  | { type: 'travel_news' }
  | { type: 'nearby' }
  | { type: 'link_help' }
  | { type: 'group_bind' }
  | { type: 'group_unbind' }
  | { type: 'group_status' }
  | { type: 'night_check' }
  | { type: 'vote' }
  /** 📋 全部功能（menu.ts） */
  | { type: 'menu' };

const NOTE_MAX = 60;
const AMOUNT_MAX = 9_999_999;

/** 「早餐」「午餐去哪吃」→ 找那一餐有開的店；「午餐吃什麼」→ 那一餐的盲抽 */
const MEAL_WORDS: Record<string, Meal> = { 早餐: 'breakfast', 早午餐: 'breakfast', 午餐: 'lunch', 下午茶: 'tea', 晚餐: 'dinner', 宵夜: 'night' };

function mealCommands(): Record<string, Parsed> {
  const out: Record<string, Parsed> = {};
  for (const [w, meal] of Object.entries(MEAL_WORDS)) {
    for (const t of [w, `${w}去哪吃`, `${w}吃哪裡`, `找${w}`, `${w}要吃哪`]) out[t] = { type: 'food_ask', meal };
    for (const t of [`${w}吃什麼`, `${w}隨便吃`]) out[t] = { type: 'food_blind', meal };
  }
  return out;
}

/** 直接點名單：「米其林」「附近必比登」「500碗」 */
const LIST_WORDS: Record<string, ListPick> = {
  米其林: 'michelin',
  米其林餐廳: 'michelin',
  必比登: 'bib',
  '500碗': 'bowl500',
  '500盤': 'plate500',
  '500甜': 'sweet500',
  黃仁勳: 'jensen',
  黃仁勳吃過: 'jensen',
  黃仁勳美食: 'jensen',
  // 六份名單一起看
  專家推薦: 'expert',
  專家說好吃的: 'expert',
  專家名單: 'expert',
  名單推薦: 'expert',
};

function listCommands(): Record<string, Parsed> {
  const out: Record<string, Parsed> = {};
  for (const [w, list] of Object.entries(LIST_WORDS)) {
    for (const t of [w, `附近${w}`, `找${w}`]) out[t] = { type: 'food_list', list };
  }
  return out;
}

const go = (k: SuggestKind, w?: SuggestWhen): Parsed => ({ type: 'outing', step: { s: 'go', k, x: [], ...(w ? { w } : {}) } });
const food = (kind: FoodKind): Parsed => ({ type: 'food_kind', kind });
const ev = (c: EventCategory, extra: Partial<Omit<EventStep, 's' | 'c' | 'o'>> = {}): Parsed => ({
  type: 'events',
  step: { s: 'ev', c, ...extra, o: 0 },
});

/** 加新指令時 menu.ts 也要加一顆按鈕，menu_test.ts 會檢查 */
export const COMMANDS: Record<string, Parsed> = {
  全部功能: { type: 'menu' },
  功能: { type: 'menu' },
  功能選單: { type: 'menu' },
  選單: { type: 'menu' },
  說明: { type: 'menu' },
  使用說明: { type: 'menu' },
  怎麼用: { type: 'menu' },
  指令: { type: 'menu' },
  你會什麼: { type: 'menu' },
  help: { type: 'menu' },
  Help: { type: 'menu' },
  '?': { type: 'menu' },
  '？': { type: 'menu' },
  記帳: { type: 'form' },
  復原: { type: 'undo' },
  這個月: { type: 'month' },
  餘額: { type: 'balance' },
  去哪玩: { type: 'outing_menu' },
  明天去哪玩: go('any'),
  明天隨便挑: go('any'),
  隨便挑: go('any'),
  週末去哪玩: go('any', 'wknd'),
  這週末去哪玩: go('any', 'wknd'),
  這週去哪玩: go('any', 'wknd'),
  換一個: go('any'),
  要室內的: go('in'),
  室內的: go('in'),
  週末室內的: go('in', 'wknd'),
  近一點: go('near'),
  遠一點: go('far'),
  動態的: go('act'),
  靜態的: go('calm'),
  多日行程: go('multi'),
  多日的: go('multi'),
  多日去哪玩: go('multi'),
  兩天一夜: go('multi'),
  過夜: go('multi'),
  找吃的: { type: 'food_ask' },
  去哪吃: { type: 'food_ask' },
  吃哪裡: { type: 'food_ask' },
  要去哪吃: { type: 'food_ask' },
  咖啡廳: food('cafe'),
  火鍋: food('hotpot'),
  中式: food('chinese'),
  西式: food('western'),
  日式: food('japanese'),
  燒肉: food('bbq'),
  甜點: food('dessert'),
  約中間: { type: 'mid_ask' },
  找中間: { type: 'mid_ask' },
  中間點: { type: 'mid_ask' },
  中間吃什麼: { type: 'mid_ask' },
  中間找吃的: { type: 'mid_ask' },
  兩人中間: { type: 'mid_ask' },
  隨便吃: { type: 'food_blind' },
  隨便吃什麼: { type: 'food_blind' },
  盲抽吃的: { type: 'food_blind' },
  吃什麼: { type: 'food_blind' },
  今天吃什麼: { type: 'food_blind' },
  ...mealCommands(),
  中間隨便吃: { type: 'mid_blind' },
  約中間隨便吃: { type: 'mid_blind' },
  最近活動: ev('all'),
  有什麼活動: ev('all'),
  活動: ev('all'),
  週末活動: ev('all', { w: 'wknd' }),
  這週末活動: ev('all', { w: 'wknd' }),
  這週活動: ev('all', { w: 'wknd' }),
  展覽: ev('exhibition'),
  最近展覽: ev('exhibition'),
  看展: ev('exhibition'),
  快閃: ev('exhibition'),
  快閃店: ev('exhibition'),
  市集: ev('market'),
  週末市集: ev('market'),
  文創市集: ev('market'),
  花季: ev('season'),
  季節活動: ev('season'),
  燈會: ev('season'),
  音樂祭: ev('music'),
  演出: ev('music'),
  講座: ev('music'),
  演唱會: ev('music'),
  室內活動: ev('all', { in: 1 }),
  免費活動: ev('all', { fr: 1 }),
  Threads: ev('all', { th: 1 }),
  threads: ev('all', { th: 1 }),
  Threads推薦: ev('all', { th: 1 }),
  threads推薦: ev('all', { th: 1 }),
  'Threads 推薦': ev('all', { th: 1 }),
  附近名店: { type: 'food_lists' },
  名店: { type: 'food_lists' },
  名單美食: { type: 'food_lists' },
  附近名單美食: { type: 'food_lists' },
  ...listCommands(),
  吃大餐: { type: 'feast' },
  平日大餐: { type: 'feast' },
  約會餐廳: { type: 'feast' },
  過節大餐: { type: 'feast' },
  節日大餐: { type: 'feast' },
  慶生餐廳: { type: 'feast' },
  生日大餐: { type: 'feast' },
  約會大餐: { type: 'feast' },
  附近交通: { type: 'transit' },
  即時交通: { type: 'transit' },
  附近公車: { type: 'transit' },
  公車: { type: 'transit' },
  YouBike: { type: 'transit' },
  youbike: { type: 'transit' },
  Ubike: { type: 'transit' },
  ubike: { type: 'transit' },
  微笑單車: { type: 'transit' },
  想做清單: { type: 'wish_list' },
  想去清單: { type: 'wish_list' },
  一起想做清單: { type: 'wish_list' },
  清單: { type: 'wish_list' },
  點亮: { type: 'light_up' },
  點亮地圖: { type: 'light_up' },
  點亮台灣: { type: 'light_up' },
  還沒去過哪: { type: 'light_up' },
  還沒去過哪裡: { type: 'light_up' },
  '還沒去過哪?': { type: 'light_up' },
  '還沒去過哪？': { type: 'light_up' },
  // 📊 探索雷達與等級卡（explore.ts）
  探索: { type: 'explore' },
  探索等級: { type: 'explore' },
  探索雷達: { type: 'explore' },
  雷達圖: { type: 'explore' },
  等級卡: { type: 'explore' },
  我們幾級: { type: 'explore' },
  '我們幾級?': { type: 'explore' },
  '我們幾級？': { type: 'explore' },
  // ☔ 雨天 B 計畫：當場檢查明天排好的出遊（rain.ts）
  明天會下雨嗎: { type: 'rain_check' },
  '明天會下雨嗎?': { type: 'rain_check' },
  '明天會下雨嗎？': { type: 'rain_check' },
  B計畫: { type: 'rain_check' },
  b計畫: { type: 'rain_check' },
  'B 計畫': { type: 'rain_check' },
  雨天備案: { type: 'rain_check' },
  // 🌙 出發前一晚檢查（nightcheck.ts）：明天排好的出遊逐站看有沒有開、天氣、要不要先訂
  出發前檢查: { type: 'night_check' },
  行前檢查: { type: 'night_check' },
  明天檢查: { type: 'night_check' },
  // 🗳️ 意見不同時投票（vote.ts）：最近的週末，兩人最想去的各一條
  投票: { type: 'vote' },
  來投票: { type: 'vote' },
  週末投票: { type: 'vote' },
  這週末投票: { type: 'vote' },
  // 📴 離線行程（offline.ts）：今天起第一個有計畫的日子寫成一則文字，留在聊天室沒訊號也看得到
  // 🎒 出遊當天：今天走到哪、下一站（網頁旅途中首頁同一套）
  // 📝 出遊回饋：補答週一問過的、看最近的回饋（網頁懶人包分頁的回饋卡同一份）
  回饋: { type: 'feedback' },
  出遊回饋: { type: 'feedback' },
  週末回饋: { type: 'feedback' },
  下一站: { type: 'tripnext' },
  今天行程: { type: 'tripnext' },
  今天走到哪: { type: 'tripnext' },
  走到哪: { type: 'tripnext' },
  離線行程: { type: 'offline', date: null },
  離線看行程: { type: 'offline', date: null },
  存行程: { type: 'offline', date: null },
  行程文字: { type: 'offline', date: null },
  健檢: { type: 'checkup', date: null },
  行程健檢: { type: 'checkup', date: null },
  檢查行程: { type: 'checkup', date: null },
  一年前的今天: { type: 'year_ago' },
  去年今天: { type: 'year_ago' },
  去年的今天: { type: 'year_ago' },
  那年今天: { type: 'year_ago' },
  旅遊快訊: { type: 'travel_news' },
  旅遊新聞: { type: 'travel_news' },
  國旅優惠: { type: 'travel_news' },
  旅遊優惠: { type: 'travel_news' },
  二選一: { type: 'duel' },
  偵探遊戲: { type: 'duel' },
  猜猜我喜歡: { type: 'duel' },
  寶寶喜歡什麼: { type: 'taste_report', who: 'baby' },
  偏好偵探: { type: 'taste_report', who: 'baby' },
  我喜歡什麼: { type: 'taste_report', who: 'self' },
  推薦準不準: { type: 'accuracy' },
  推薦準確度: { type: 'accuracy' },
  我的收藏: { type: 'saved_guides' },
  收藏的路線: { type: 'saved_guides' },
  附近有什麼: { type: 'nearby' },
  附近有啥: { type: 'nearby' },
  這附近有什麼: { type: 'nearby' },
  收藏連結: { type: 'link_help' },
  怎麼收藏: { type: 'link_help' },
  綁定群組: { type: 'group_bind' },
  解除群組: { type: 'group_unbind' },
  解除綁定群組: { type: 'group_unbind' },
  群組狀態: { type: 'group_status' },
};

const METHOD_WORDS = new Map(
  (Object.entries(METHOD_LABEL) as [Method, string][]).map(([method, label]) => [label, method])
);

/** 午餐120 這種沒空格的寫法；數字前是 / : . - 的是日期或時間，不算 */
const GLUED_AMOUNT = /^(.*[^\d,+\/:.\-])([\d,+]+)$/;

const DAYS_AGO: Record<string, number> = { 今天: 0, 昨天: 1, 前天: 2 };

/** 台北今天的 YYYY-MM-DD */
export function todayInTaipei(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(now);
}

function shiftDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

/** 正整數用 + 連起來，每個可有千分位逗號；不是金額回 null */
function parseAmount(token: string): number | null {
  let sum = 0;
  for (const term of token.split('+')) {
    if (!/^(\d+|\d{1,3}(,\d{3})+)$/.test(term)) return null;
    const value = Number(term.replaceAll(',', ''));
    if (value < 1) return null;
    sum += value;
  }
  return sum <= AMOUNT_MAX ? sum : null;
}

/** M/D 取不晚於今天的最近一次；2/29 會往前找到閏年，不存在的日期回 null */
function resolveMonthDay(token: string, today: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(token);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const thisYear = Number(today.slice(0, 4));

  for (let year = thisYear; year >= thisYear - 8; year--) {
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) continue;
    const date = utc.toISOString().slice(0, 10);
    if (date <= today) return date;
  }
  return null;
}

function resolveDate(token: string, today: string): string | null {
  if (Object.hasOwn(DAYS_AGO, token)) return shiftDays(today, DAYS_AGO[token]);
  return resolveMonthDay(token, today);
}

const FOOD_WORDS: Record<string, FoodKind> = {
  咖啡廳: 'cafe',
  火鍋: 'hotpot',
  中式: 'chinese',
  西式: 'western',
  日式: 'japanese',
  燒肉: 'bbq',
  甜點: 'dessert',
};

const PRICE_WORDS: Record<string, PriceTier> = {
  平價: 'low',
  中價: 'mid',
  中等: 'mid',
  偏高: 'high',
  高檔: 'high',
  高級: 'high',
  慶祝: 'high',
};

/** 從去掉前綴後的殘餘字串中抽出可選的「價位」與「料理種類」，必須整段完全匹配才算 */
function matchFoodAndPrice(rest: string): { kind?: FoodKind; price?: PriceTier } | null {
  const s = rest.trim();
  if (!s) return {};
  if (Object.hasOwn(FOOD_WORDS, s)) return { kind: FOOD_WORDS[s] };
  if (Object.hasOwn(PRICE_WORDS, s)) return { price: PRICE_WORDS[s] };
  for (const [pw, price] of Object.entries(PRICE_WORDS)) {
    for (const [fw, kind] of Object.entries(FOOD_WORDS)) {
      if (s === `${pw}${fw}` || s === `${fw}${pw}`) return { kind, price };
      const parts = s.split(/\s+/);
      if (parts.length === 2 && ((parts[0] === pw && parts[1] === fw) || (parts[0] === fw && parts[1] === pw))) {
        return { kind, price };
      }
    }
  }
  return null;
}

/**
 * 解析兩人中間點與盲抽組合寫法：
 * - 中間點：「中間吃火鍋」「約中間 火鍋」「中間平價火鍋」「中間隨便吃」「中間平價隨便吃」「約中間 隨便吃」
 * - 盲抽：「平價隨便吃」「隨便吃火鍋」「平價隨便吃火鍋」「高檔吃什麼」
 */
function parseMidOrBlindFood(trimmed: string): Parsed | null {
  // 1) 中間點系列
  const midMatch = /^(?:約中間|找中間|兩人中間|中間點|中間)\s*(.*)$/.exec(trimmed);
  if (midMatch) {
    let rest = midMatch[1].trim();
    const isBlind = /(?:隨便吃|盲抽|吃什麼)/.test(rest);
    if (isBlind) {
      rest = rest.replace(/(?:隨便吃|盲抽吃的|盲抽|吃什麼)/g, ' ').replace(/\s+/g, ' ').trim();
      const matched = matchFoodAndPrice(rest);
      if (matched) return { type: 'mid_blind', ...matched };
      return null;
    }
    rest = rest.replace(/^(?:吃|找)\s*/, '').trim();
    const matched = matchFoodAndPrice(rest);
    if (!matched) return null;
    if (matched.kind) return { type: 'mid_kind', kind: matched.kind, ...(matched.price ? { price: matched.price } : {}) };
    return { type: 'mid_ask', ...(matched.price ? { price: matched.price } : {}) };
  }

  // 2) 盲抽系列（非中間點）
  if (/(?:隨便吃|盲抽|吃什麼)/.test(trimmed)) {
    const mealWord = /(早午餐|早餐|午餐|下午茶|晚餐|宵夜)/.exec(trimmed)?.[1];
    const meal = mealWord ? { meal: MEAL_WORDS[mealWord] } : {};
    const rest = trimmed
      .replace(/(?:今天|早午餐|早餐|午餐|下午茶|晚餐|宵夜)?(?:隨便吃什麼|隨便吃|盲抽吃的|盲抽|吃什麼)/g, ' ')
      .replace(/(?:早午餐|早餐|午餐|下午茶|晚餐|宵夜)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rest) return { type: 'food_blind', ...meal };
    const matched = matchFoodAndPrice(rest);
    if (matched) return { type: 'food_blind', ...matched, ...meal };
  }

  return null;
}

/** 支援「平價火鍋」「中價 咖啡廳」「燒肉 高檔」這類寫法，不影響帶金額的記帳文字 */
function parseFoodWithPrice(trimmed: string): Parsed | null {
  const matched = matchFoodAndPrice(trimmed);
  if (matched?.kind && matched.price) {
    return { type: 'food_kind', kind: matched.kind, price: matched.price };
  }
  return null;
}

/** 「想去 XX」「去過 XX」「不想去 XX」；先比不想去，免得被想去吃掉 */
const WISH_PATTERNS: [RegExp, WishAction][] = [
  [/^(?:不想去了?|不去了|取消想去|不想做了?)\s*(.+)$/, 'drop'],
  [/^(?:想去|想做|想一起去|想一起做)\s*(.+)$/, 'add'],
  [/^(?:去過了?|打卡)\s*(.+)$/, 'done'],
];

/** 「想去哪」「去過了嗎」這類問句不是地名，交給後面照舊處理；一個字的也不算 */
const NOT_A_NAME = /^(哪|什麼|甚麼|啥|嗎|了|過|沒)/;

export function parseWish(trimmed: string): Parsed | null {
  for (const [re, a] of WISH_PATTERNS) {
    const m = re.exec(trimmed);
    if (!m) continue;
    const q = m[1].trim().replace(/^[「『"]|[」』"]$/g, '').trim();
    const len = Array.from(q).length;
    if (len < 2 || len > WISH_NAME_MAX || NOT_A_NAME.test(q)) return null;
    // 「想去 淡水 300」這種結尾是金額的留給記帳
    if (/\s[\d,+]+$/.test(q)) return null;
    return { type: 'wish', a, q };
  }
  return null;
}

/** 不是指令也不是記帳格式就回 null，bot 不回應 */
/**
 * 「這個月去哪」「本月首選」「每月首選」＝今天的月份；「3月去哪玩」「12月去哪」＝那個月（1–12）。
 * 後面可接「第2批」（卡片最後一張「再看」送的）。整句相符才算；「這個月」三個字是記帳月報，在 COMMANDS 裡先被接走
 */
export function parseMonthPicks(text: string, today: string): { month: number; page?: number } | null {
  if (/^(?:這個月去哪(?:玩)?|本月首選|每月首選)$/.test(text)) return { month: Number(today.slice(5, 7)) };
  const m = /^(\d{1,2})月去哪(?:玩)?(?:\s*第\s*(\d{1,3})\s*批)?$/.exec(text);
  if (!m) return null;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return null;
  const page = Number(m[2] ?? 1);
  return page > 1 ? { month, page } : { month };
}

export function parseText(text: string, today: string): Parsed | null {
  const trimmed = text.trim();
  if (Object.hasOwn(COMMANDS, trimmed)) return COMMANDS[trimmed];
  const monthPick = parseMonthPicks(trimmed, today);
  if (monthPick) return { type: 'month_picks', ...monthPick };
  // 「連假 3天 預算20000」：要在記帳之前比，結尾的預算數字才不會被當成一筆帳
  const trip = parseTripRequest(trimmed, today);
  if (trip) return 'help' in trip ? { type: 'trip_help' } : { type: 'trip_plan', req: trip };
  // 「離線行程 明天」「存行程 12/20」
  const offline = /^(?:離線行程|存行程)\s*(.+)$/.exec(trimmed);
  if (offline) {
    const date = futureDate(offline[1], today);
    if (date) return { type: 'offline', date };
  }
  // 「健檢 12/20」「行程健檢 週六」；日期看不懂就不當健檢
  const checkup = /^(?:行程)?健檢\s*(.+)$/.exec(trimmed);
  if (checkup) {
    const date = futureDate(checkup[1], today);
    if (date) return { type: 'checkup', date };
  }
  // 「回憶 樂成宮」「上次去樂成宮」；要在想去／記帳之前比
  const recall = parseRecall(trimmed);
  if (recall) return { type: 'recall', q: recall };
  // 一句話排一天要在記帳之前比：「預算1000」結尾是數字，會被當成一筆 1000 元
  const route = parseRouteRequest(trimmed);
  if (route) return { type: 'route', names: route.names };
  const day = parseDayRequest(trimmed, today);
  if (day) return { type: 'day_plan', req: day };
  // 在記帳之前比，「想去101」才不會被當成 101 元
  const wish = parseWish(trimmed);
  if (wish) return wish;
  // 😀 表情投票：「超想去 XX」「太貴 XX」「不要 XX」（reactions.ts）
  const react = parseReactionCommand(trimmed);
  if (react && !NOT_A_NAME.test(react.q)) return { type: 'react', r: react.r, q: react.q };
  const midOrBlind = parseMidOrBlindFood(trimmed);
  if (midOrBlind) return midOrBlind;
  const pick = parsePickInput(trimmed);
  if (pick) return pick;
  const pricedFood = parseFoodWithPrice(trimmed);
  if (pricedFood) return pricedFood;

  let method: Method | undefined;
  const tokens = trimmed.split(/\s+/).filter((token) => {
    const found = METHOD_WORDS.get(token);
    if (found) method = found;
    return !found;
  });

  const last = tokens.at(-1) ?? '';
  const rest = tokens.slice(0, -1);
  let amount = parseAmount(last);

  if (amount === null) {
    const glued = GLUED_AMOUNT.exec(last);
    if (!glued) return null;
    amount = parseAmount(glued[2]);
    if (amount === null) return null;
    rest.push(glued[1]);
  }

  const date = rest.length > 1 ? resolveDate(rest[0], today) : null;
  const noteTokens = date ? rest.slice(1) : rest;
  if (noteTokens.length === 0) return null;

  const note = Array.from(noteTokens.join(' ')).slice(0, NOTE_MAX).join('');
  return { type: 'draft', draft: { note, amount, date: date ?? today, method } };
}

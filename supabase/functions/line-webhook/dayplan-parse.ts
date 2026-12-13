/**
 * 「一句話排出一天」與「排順序」的文字解析：固定規則、無副作用。
 * 例：「週六下午吃甜點再散步，預算一千」→ 哪天、幾點到幾點、想做的事（依說的順序）、預算、地區。
 */

export type Act = 'dessert' | 'cafe' | 'meal' | 'night' | 'walk' | 'shop' | 'museum' | 'nature' | 'diy' | 'spa';

export interface ActRule {
  act: Act;
  re: RegExp;
  /** 對應 dating_map_places.category */
  categories: string[];
  /** 預估待多久（分鐘） */
  minutes: number;
  /** 兩個人大概花多少；只拿來估預算，卡片會寫「估」 */
  cost: number;
  label: string;
  emoji: string;
  /** 地點名稱符合的優先；required 時一定要符合 */
  name?: RegExp;
  nameRequired?: boolean;
}

/** 越前面越具體：先比到的字會遮掉，「吃甜點」才不會又算成吃飯、「夜市」不會被「市集」吃掉 */
export const ACT_RULES: ActRule[] = [
  {
    act: 'dessert', re: /甜點|甜食|蛋糕|冰品|剉冰|吃冰|下午茶|鬆餅|豆花|甜甜圈|可麗餅|冰淇淋/g, categories: ['cafe'],
    minutes: 60, cost: 400, label: '甜點', emoji: '🍰',
    name: /甜|冰|蛋糕|鬆餅|豆花|甜甜圈|可麗|布丁|塔|巧克力|冰淇淋|gelato|點心|下午茶|烘焙|麵包|patisserie|dessert/i,
  },
  { act: 'night', re: /夜市/g, categories: ['food'], minutes: 90, cost: 500, label: '夜市', emoji: '🏮', name: /夜市/ },
  { act: 'spa', re: /泡湯|溫泉|泡腳/g, categories: ['diy', 'scenery'], minutes: 120, cost: 1200, label: '泡湯', emoji: '♨️', name: /湯|溫泉/, nameRequired: true },
  { act: 'cafe', re: /咖啡廳|咖啡|cafe|café/gi, categories: ['cafe'], minutes: 60, cost: 400, label: '咖啡', emoji: '☕' },
  {
    act: 'meal', re: /早午餐|午餐|晚餐|宵夜|吃飯|吃東西|吃好料|大餐|美食|小吃|餐廳|火鍋|燒肉|拉麵|牛排|居酒屋|義大利麵|壽司|吃晚飯|吃午飯/g,
    categories: ['food'], minutes: 80, cost: 800, label: '吃飯', emoji: '🍽️',
  },
  { act: 'museum', re: /看展|逛展|展覽|博物館|美術館|藝文|古蹟/g, categories: ['museum'], minutes: 90, cost: 400, label: '看展', emoji: '🖼️' },
  { act: 'shop', re: /逛街|買東西|逛市集|市集|老街|逛書店|書店|百貨|商圈|逛逛/g, categories: ['shop'], minutes: 60, cost: 0, label: '逛街', emoji: '🛍️' },
  { act: 'nature', re: /爬山|登山|步道|健行|看海|海邊|看風景|賞花|看夕陽|夕陽|夜景|踏青|森林|瀑布/g, categories: ['scenery'], minutes: 120, cost: 0, label: '看風景', emoji: '⛰️' },
  { act: 'walk', re: /散散步|散步|走走|晃晃|漫步|河濱|公園|騎腳踏車/g, categories: ['walk'], minutes: 60, cost: 0, label: '散步', emoji: '🚶' },
  { act: 'diy', re: /手作|DIY|體驗|密室|桌遊|保齡球|射箭|看電影|電影/gi, categories: ['diy'], minutes: 120, cost: 1000, label: '體驗', emoji: '🎨' },
];

export const ACT_RULE = Object.fromEntries(ACT_RULES.map((r) => [r.act, r])) as Record<Act, ActRule>;

/** 懶人包裡沒指定的站，依地點分類當成哪一種 */
export const CATEGORY_ACT: Record<string, Act> = {
  food: 'meal', cafe: 'cafe', shop: 'shop', walk: 'walk', museum: 'museum', scenery: 'nature', diy: 'diy', quest: 'diy',
};

export interface TimeWindow {
  /** 當天 0 點起算的分鐘 */
  start: number;
  end: number;
  label: string;
}

export interface DayRequest {
  /** 原句，卡片標題用 */
  raw: string;
  /** YYYY-MM-DD */
  date: string;
  window: TimeWindow;
  /** 想做的事，依句子裡出現的順序 */
  acts: Act[];
  /** 句子用「再／然後／接著」串起來的，照說的順序走，不另外排 */
  fixedOrder: boolean;
  /** 兩個人的預算（元） */
  budget: number | null;
  /** 「在大稻埕」「信義區附近」；要對得到地點或懶人包才會用 */
  near: string | null;
  /** 有說晚餐或夜市：吃的那站排最後 */
  dinnerLast: boolean;
}

export interface RouteRequest {
  /** 使用者列的地點名稱；空陣列＝排最近一天行程裡的地點 */
  names: string[];
}

const WEEKDAY_INDEX: Record<string, number> = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 };
const CN_DIGIT: Record<string, number> = { 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000, 萬: 10000 };

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** 週一＝0 … 週日＝6 */
const mondayIndex = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

/** 「一千五」1500、「三百五」350、「兩萬」20000、「十五」15；不是中文數字回 null */
export function parseChineseNumber(s: string): number | null {
  if (!s || !/^[零一二兩三四五六七八九十百千萬]+$/.test(s)) return null;
  let total = 0;
  let section = 0;
  let digit: number | null = null;
  let lastUnit = 1;
  for (const ch of s) {
    if (ch in CN_DIGIT) {
      digit = CN_DIGIT[ch];
      continue;
    }
    const unit = CN_UNIT[ch];
    if (unit === 10000) {
      total += (section + (digit ?? 0)) * unit;
      section = 0;
      digit = null;
      lastUnit = unit;
      continue;
    }
    section += (digit ?? 1) * unit;
    digit = null;
    lastUnit = unit;
  }
  // 「一千五」：結尾單獨一個數字＝上一個單位的十分之一
  if (digit != null) section += lastUnit >= 100 ? digit * (lastUnit / 10) : digit;
  return total + section;
}

/** 「1000」「1,500」「1.5k」「一千五」「兩千塊」；讀不出來回 null */
export function parseAmount(raw: string, unit = ''): number | null {
  const s = raw.replace(/,/g, '');
  let n = /^\d+(\.\d+)?$/.test(s) ? Number(s) : parseChineseNumber(s);
  if (n == null || !Number.isFinite(n)) return null;
  if (/^[kK千]$/.test(unit)) n *= 1000;
  if (unit === '萬') n *= 10000;
  n = Math.round(n);
  return n > 0 && n <= 1_000_000 ? n : null;
}

const NUM = '[\\d.,]+|[零一二兩三四五六七八九十百千萬]+';

export function parseBudget(text: string): number | null {
  const m =
    new RegExp(`預算\\s*(?:大概|約|抓|是|在|:|：)?\\s*(${NUM})\\s*(k|K|千|萬|元|塊)?`).exec(text) ??
    new RegExp(`(${NUM})\\s*(k|K|千|萬)?\\s*(?:元|塊)?\\s*(?:以內|以下|內)`).exec(text);
  return m ? parseAmount(m[1], m[2] ?? '') : null;
}

/** 句子裡指的日期；沒提到回 null */
export function parseDate(text: string, today: string): { date: string; explicit: boolean } | null {
  if (/大後天/.test(text)) return { date: addDays(today, 3), explicit: true };
  if (/後天/.test(text)) return { date: addDays(today, 2), explicit: true };
  if (/明天|明晚|明早/.test(text)) return { date: addDays(today, 1), explicit: true };
  if (/今天|今晚|今日|等一下|待會/.test(text)) return { date: today, explicit: true };
  const monday = addDays(today, -mondayIndex(today));
  const wk = /(這|本|下下|下)?(?:個)?(?:週|星期|禮拜)([一二三四五六日天])/.exec(text);
  if (wk) {
    const weeks = wk[1] === '下下' ? 2 : wk[1] === '下' ? 1 : 0;
    let date = addDays(monday, WEEKDAY_INDEX[wk[2]] + 7 * weeks);
    if (!weeks && date < today) date = addDays(date, 7);
    return { date, explicit: true };
  }
  const weekend = /(這|本|下)?(?:個)?週末/.exec(text);
  if (weekend) {
    const sat = addDays(monday, 5 + (weekend[1] === '下' ? 7 : 0));
    // 週日說「週末」就是今天
    return { date: sat < today ? today : sat, explicit: true };
  }
  const md = /(\d{1,2})[/月](\d{1,2})(?:日|號)?/.exec(text);
  if (md) {
    const month = Number(md[1]);
    const day = Number(md[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const year = Number(today.slice(0, 4));
      const pad = (n: number) => String(n).padStart(2, '0');
      let date = `${year}-${pad(month)}-${pad(day)}`;
      if (date < today) date = `${year + 1}-${pad(month)}-${pad(day)}`;
      return { date, explicit: true };
    }
  }
  return null;
}

const WINDOWS: [RegExp, TimeWindow][] = [
  [/一整天|整天|全天|一天/, { start: 600, end: 1200, label: '一整天' }],
  [/早上|上午|一早|明早/, { start: 570, end: 720, label: '上午' }],
  [/中午/, { start: 690, end: 840, label: '中午' }],
  [/下午(?!茶)/, { start: 810, end: 1080, label: '下午' }],
  [/傍晚/, { start: 990, end: 1170, label: '傍晚' }],
  [/晚上|今晚|明晚|晚餐後|夜晚/, { start: 1080, end: 1320, label: '晚上' }],
  [/午餐|午飯|早午餐/, { start: 690, end: 840, label: '中午' }],
  [/晚餐|晚飯/, { start: 1050, end: 1260, label: '晚餐' }],
];

const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

/** 幾點到幾點；沒說就看要做的事加起來多久，短的排下午、長的排一整天 */
export function parseWindow(text: string, acts: Act[]): TimeWindow {
  const hits = WINDOWS.filter(([re]) => re.test(text)).map(([, w]) => w);
  const needed = acts.reduce((sum, a) => sum + ACT_RULE[a].minutes, 0) + Math.max(0, acts.length - 1) * 20;
  let window: TimeWindow;
  if (hits.length) {
    const first = hits.reduce((a, b) => (b.start < a.start ? b : a));
    const last = hits.reduce((a, b) => (b.end > a.end ? b : a));
    window = {
      start: first.start,
      end: last.end,
      label: first === last ? first.label : `${first.label}到${last.label}`,
    };
  } else if (acts.includes('night')) {
    window = { start: 1080, end: 1320, label: '晚上' };
  } else {
    window = needed <= 270 ? { start: 810, end: 1080, label: '下午' } : { start: 600, end: 1200, label: '一整天' };
  }
  const at = /(\d{1,2})[:：](\d{2})/.exec(text) ?? /(\d{1,2}|[一二兩三四五六七八九十]{1,2})點(半)?/.exec(text);
  if (at) {
    let hour = /^\d+$/.test(at[1]) ? Number(at[1]) : parseChineseNumber(at[1]) ?? -1;
    const minute = at[2] === '半' ? 30 : /^\d{2}$/.test(at[2] ?? '') ? Number(at[2]) : 0;
    if (hour >= 1 && hour <= 11 && /下午|晚上|傍晚|今晚|明晚/.test(text)) hour += 12;
    if (hour >= 6 && hour <= 23 && minute < 60) {
      const start = hour * 60 + minute;
      window = { start, end: Math.max(window.end, start + Math.max(needed, 180)), label: `${hhmm(start)} 起` };
    }
  }
  return window;
}

/** 依出現順序列出想做的事；同一種只算一次 */
export function parseActs(text: string): Act[] {
  let masked = text;
  const found: { act: Act; at: number }[] = [];
  for (const rule of ACT_RULES) {
    for (const m of masked.matchAll(rule.re)) {
      if (!found.some((f) => f.act === rule.act)) found.push({ act: rule.act, at: m.index ?? 0 });
    }
    masked = masked.replace(rule.re, (s) => '＿'.repeat(Array.from(s).length));
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.act);
}

const NOT_PLACE = /^(週|星期|禮拜|今天|明天|後天|週末|下午|上午|晚上|中午|早上|傍晚|一天|整天|附近|外面|家裡|哪裡|哪邊)/;

export function parseNear(text: string): string | null {
  const patterns = [
    /在([一-鿿]{2,6}?)(?:附近|一帶|周邊|那邊|那裡|吃|逛|散步|走走|喝|看|玩|，|,|\s|$)/,
    /([一-鿿]{2,5}?)(?:附近|一帶|周邊)/,
    /去([一-鿿]{2,5}?)(?:吃|逛|散步|走走|喝|看|玩|，|,|\s|$)/,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const name = m[1].replace(/^(那個|那間)/, '');
    if (Array.from(name).length < 2 || NOT_PLACE.test(name)) continue;
    // 抓到的其實是想做的事（「去散步」「在吃甜點」）就不是地名
    if (parseActs(name).length) continue;
    return name;
  }
  return null;
}

/** 明確叫排行程的開頭；「排順序」另外處理 */
const PLAN_PREFIX = /^(?:幫我排(?:一天|行程|個行程|一下|個)?|排(?:一天|行程|個行程)|一句話排)[\s:：,，]*|^排[\s:：]+/;
const ROUTE_PREFIX = /^(?:幫我)?(?:排順序|排順路|順路排|怎麼走最順|最順路線|排路線)[\s:：,，]*/;
const SEQUENCE = /再|然後|接著|之後|完再|最後/;

/**
 * 一句話排出一天。開頭是「排」「幫我排」「排一天」的一定是；
 * 沒有開頭的要同時有日期＋想做的事，而且有「預算」或兩件以上的事，免得把「週六 咖啡 120」這種記帳搶走。
 */
export function parseDayRequest(text: string, today: string): DayRequest | null {
  const trimmed = text.trim();
  if (ROUTE_PREFIX.test(trimmed)) return null;
  const prefixed = PLAN_PREFIX.exec(trimmed);
  const body = prefixed ? trimmed.slice(prefixed[0].length) : trimmed;
  const acts = parseActs(body);
  const budget = parseBudget(body);
  const when = parseDate(body, today);
  if (!prefixed) {
    // 「甜點還是火鍋」是要幫忙選一個，留給抽籤
    if (!when || !acts.length || /還是/.test(body)) return null;
    if (budget == null && acts.length < 2) return null;
    // 結尾是金額但沒說預算，是記帳
    if (budget == null && /\d\s*$/.test(body)) return null;
  }
  if (Array.from(body).length > 80) return null;
  return {
    raw: body || trimmed,
    date: when?.date ?? addDays(today, 1),
    window: parseWindow(body, acts),
    acts,
    fixedOrder: acts.length > 1 && SEQUENCE.test(body),
    budget,
    near: parseNear(body),
    dinnerLast: /晚餐|晚飯|宵夜/.test(body) || acts.includes('night'),
  };
}

/** 「排順序 A、B、C」；只打「排順序」＝排最近一天行程裡的地點 */
export function parseRouteRequest(text: string): RouteRequest | null {
  const trimmed = text.trim();
  const m = ROUTE_PREFIX.exec(trimmed);
  if (!m) return null;
  const names = trimmed
    .slice(m[0].length)
    .split(/[、,，;；/\s]+|→|->|>/)
    .map((s) => s.trim())
    .filter((s) => Array.from(s).length >= 2 && Array.from(s).length <= 40);
  if (names.length > 10) return null;
  return { names: [...new Set(names)] };
}

export { hhmm };

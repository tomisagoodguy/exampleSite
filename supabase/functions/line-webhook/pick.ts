/** 選擇困難終結者：自訂選項轉盤抽籤（無狀態 Postback）＋ 附近美食單家盲抽 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  FOOD,
  PRICE_TIER,
  findFood,
  type FoodKind,
  type NearListed,
  type PriceTier,
  type Restaurant,
} from './food.ts';
import { MEALS, mealOf, taipeiClock, type Meal, type When } from './foodrules.ts';

/** 轉盤按鈕的 postback：o 還沒抽過的選項、x 已拒絕／抽過的選項（超長時自動省略） */
export interface PickStep {
  s: 'pick';
  o: string[];
  x?: string[];
}

export type PickParsed =
  | { type: 'pick'; options: string[] }
  | { type: 'pick_help' };

export interface BlindStep {
  s: 'blind';
  c: FoodKind;
  p: [lat: number, lng: number];
  n: string;
  d?: string;
  o: number;
  pr?: PriceTier;
  /** 1 表示不限料理種類盲抽（結果卡片提供「🎲 換種料理」按鈕） */
  any?: 1;
  /** 從問定位的備援按鈕點入時清掉待定位意圖 */
  clr?: 1;
  /** 早午晚餐（沒有就看現在） */
  m?: Meal;
}

export interface BlindResult {
  item: Restaurant | null;
  kind: FoodKind;
  date: string;
  today: boolean;
  when: When;
  todayDate: string;
  next: number;
  total: number;
  notice: string | null;
  /** 附近 1 公里內的專家名單店（米其林、必比登、500碗…），沒有是空陣列 */
  nearListed?: NearListed[];
}

type Flex = Record<string, unknown>;
type PickMessage = { type: 'text'; text: string } | { type: 'flex'; altText: string; contents: Flex };

/** 破關地圖白天的日系繪本色（與 cards.ts 一致） */
const C = {
  paper: '#FFFCF6',
  ink: '#3E3A39',
  soft: '#6F6764',
  line: '#E6DDD0',
  sky: '#DDEFF5',
  yellow: '#FFE39A',
  green: '#D5E8CF',
  coral: '#B8432F',
};

const OPTION_MAX = 20;
const OPTIONS_LIMIT = 12;
/** LINE Postback data 上限 300 字元，留 20 字元餘裕 */
const POSTBACK_MAX = 280;
const ALT_MAX = 300;
const NAME_MAX = 20;
/** 初次盲抽從前幾名高分／收藏店隨機挑 1 家，兼顧驚喜感與品質 */
const BLIND_TOP_POOL = 5;

const HELP_WORDS = new Set(['抽', '抽籤', '轉盤', '幫我選', '幫我抽', '選擇困難']);
const PREFIX_RE = /^(?:抽籤|轉盤|幫我選|幫我抽|選一個|抽)\s+([\s\S]+)$/;
const EXPLICIT_SEP = /[、,，/｜|]|(?:\s+(?:還是|或)\s+)|還是|(?<![a-zA-Z])vs\.?(?![a-zA-Z])/i;
const AMOUNT_LIKE = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\+(?:\d+|\d{1,3}(?:,\d{3})+))*$/;
const INLINE_VS_RE = /^[^，。！？\n]{1,60}(?:\s*還是\s*|\s*(?<![a-zA-Z])vs\.?(?![a-zA-Z])\s*)[^，。！？\n]{1,60}$/i;

/** 抽中特定食物關鍵字時，附上一顆「找附近這類餐廳」彩蛋按鈕 */
const WINNER_FOOD_HINTS: [RegExp, FoodKind][] = [
  [/咖啡|下午茶|cafe|coffee/i, 'cafe'],
  [/火鍋|麻辣鍋|刷刷鍋|涮涮鍋|石頭鍋|小火鍋|壽喜燒/, 'hotpot'],
  [/中式|台菜|熱炒|滷肉飯|牛肉麵|水餃|麵食|港式|飲茶|合菜/, 'chinese'],
  [/西式|義大利麵|義式|牛排|排餐|漢堡|披薩|pizza|早午餐|brunch/i, 'western'],
  [/日式|拉麵|壽司|生魚片|丼飯|居酒屋|咖哩|豬排|烏龍麵|定食/, 'japanese'],
  [/燒肉|烤肉|燒烤|串燒|韓式烤肉/, 'bbq'],
  [/甜點|蛋糕|冰|豆花|鬆餅|可頌|布丁|麵包/, 'dessert'],
];

const ALL_FOOD_KINDS = Object.keys(FOOD) as FoodKind[];

const clip = (s: string, max: number) =>
  Array.from(s).length > max ? `${Array.from(s).slice(0, max - 1).join('')}…` : s;

export const PICK_USAGE = [
  '🎲 這樣用轉盤抽籤：',
  '・抽 拉麵 咖哩 麥當勞',
  '・抽 火鍋、燒肉、壽司',
  '・拉麵 還是 咖哩',
  '',
  '連選項都想不到？直接傳「隨便吃」或「平價隨便吃」，幫你從附近盲抽 1 家現在有開的店！',
].join('\n');

function cleanOption(raw: string): string {
  return clip(
    raw
      .trim()
      .replace(/^[「『"'(（]+|[」』"')）?？!！。]+$/g, '')
      .trim(),
    OPTION_MAX
  );
}

function dedupeOptions(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const opt = cleanOption(raw);
    if (!opt) continue;
    const key = opt.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(opt);
    if (out.length >= OPTIONS_LIMIT) break;
  }
  return out;
}

/** 解析自訂抽籤指令；不誤吃結尾是金額的記帳文字（如「抽 扭蛋 100」） */
export function parsePickInput(trimmed: string): PickParsed | null {
  if (HELP_WORDS.has(trimmed)) return { type: 'pick_help' };

  const prefix = PREFIX_RE.exec(trimmed);
  if (prefix) {
    const body = prefix[1].trim();
    const hasExplicit = EXPLICIT_SEP.test(body);
    const rawParts = hasExplicit ? body.split(EXPLICIT_SEP) : body.split(/\s+/);
    if (!hasExplicit && rawParts.length >= 2) {
      const last = rawParts.at(-1) ?? '';
      const earlier = rawParts.slice(0, -1);
      // 只有純空白分隔、最後像金額且前面不都是數字時，留給記帳（例如「抽 扭蛋 100」）
      if (AMOUNT_LIKE.test(last) && !earlier.every((t) => AMOUNT_LIKE.test(t))) {
        return null;
      }
    }
    const options = dedupeOptions(rawParts);
    return options.length >= 2 ? { type: 'pick', options } : { type: 'pick_help' };
  }

  // 免前綴的簡短二選一／多選一：「拉麵 還是 咖哩」「火鍋vs燒肉？」
  const stripped = trimmed.replace(/[?？]+$/, '').trim();
  if (INLINE_VS_RE.test(stripped)) {
    const rawParts = stripped.split(/\s*還是\s*|\s*(?<![a-zA-Z])vs\.?(?![a-zA-Z])\s*/i);
    if (rawParts.every((p) => Array.from(p.trim()).length >= 1 && Array.from(p.trim()).length <= 16)) {
      const options = dedupeOptions(rawParts);
      if (options.length >= 2 && options.length <= 6) {
        return { type: 'pick', options };
      }
    }
  }

  return null;
}

export function isPickStep(data: unknown): data is PickStep {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.s !== 'pick' || !Array.isArray(d.o) || d.o.length === 0 || d.o.length > OPTIONS_LIMIT) return false;
  const validStr = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && Array.from(v).length <= OPTION_MAX;
  if (!d.o.every(validStr)) return false;
  if (d.x !== undefined && (!Array.isArray(d.x) || d.x.length > OPTIONS_LIMIT || !d.x.every(validStr))) return false;
  return true;
}

/** 確保序列化後的 Postback 嚴格不超過 LINE 300 字元上限 */
export function fitPickPostback(remaining: string[], rejected: string[] = []): PickStep | null {
  if (!remaining.length) return null;
  if (rejected.length) {
    const full: PickStep = { s: 'pick', o: remaining, x: rejected };
    if (JSON.stringify(full).length <= POSTBACK_MAX) return full;
    // 先縮減歷史拒絕列表（保留最近抽過的）
    for (let keep = rejected.length - 1; keep >= 1; keep--) {
      const trimmed: PickStep = { s: 'pick', o: remaining, x: rejected.slice(-keep) };
      if (JSON.stringify(trimmed).length <= POSTBACK_MAX) return trimmed;
    }
  }
  const plain: PickStep = { s: 'pick', o: remaining };
  if (JSON.stringify(plain).length <= POSTBACK_MAX) return plain;

  // 若連剩餘選項都過長，盡可能保留放得下的選項
  const slim: string[] = [];
  for (const item of remaining) {
    const next = [...slim, item];
    if (JSON.stringify({ s: 'pick', o: next }).length > POSTBACK_MAX) break;
    slim.push(item);
  }
  return slim.length ? { s: 'pick', o: slim } : null;
}

export function foodHintForWinner(winner: string): FoodKind | null {
  for (const [re, kind] of WINNER_FOOD_HINTS) {
    if (re.test(winner)) return kind;
  }
  return null;
}

const fText = (value: string, style: Flex = {}): Flex => ({
  type: 'text',
  text: value,
  wrap: true,
  size: 'sm',
  color: C.ink,
  ...style,
});

const fCol = (contents: Flex[], style: Flex = {}): Flex => ({
  type: 'box',
  layout: 'vertical',
  contents,
  ...style,
});

const fRow = (contents: Flex[], style: Flex = {}): Flex => ({
  type: 'box',
  layout: 'horizontal',
  contents,
  ...style,
});

function cardBtn(label: string, action: Flex, bg = C.yellow): Flex {
  return fCol([fText(label, { align: 'center', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
    backgroundColor: bg,
    cornerRadius: 'lg',
    height: '46px',
    justifyContent: 'center',
    paddingStart: 'sm',
    paddingEnd: 'sm',
    flex: 1,
    action,
  });
}

/** 執行一次轉盤抽籤並回傳日系繪本風 Flex 卡片 */
export function pickMessage(
  options: string[],
  rejected: string[] = [],
  random: () => number = Math.random
): PickMessage {
  const pool = options.length ? options : rejected;
  if (!pool.length) return { type: 'text', text: PICK_USAGE };

  const idx = Math.min(pool.length - 1, Math.floor(random() * pool.length));
  const winner = pool[idx];
  const remaining = pool.filter((_, i) => i !== idx);
  const nextRejected = [...rejected, winner];
  const allOptions = [...rejected, ...pool];
  const round = rejected.length + 1;
  const total = allOptions.length;

  const body: Flex[] = [
    fText(remaining.length ? '🎲 命運轉盤決定了！' : '🎲 只剩最後一個啦！', { weight: 'bold', size: 'lg' }),
    fText(`第 ${round}／${total} 輪`, { color: C.soft, size: 'xs', margin: 'xs' }),
    fCol([fText(`👉 ${winner}`, { weight: 'bold', size: 'xl', align: 'center', color: C.ink })], {
      backgroundColor: C.yellow,
      cornerRadius: 'lg',
      paddingAll: 'lg',
      margin: 'lg',
    }),
    { type: 'separator', color: C.line, margin: 'lg' },
  ];

  const listLines: Flex[] = [];
  if (remaining.length) {
    listLines.push(fText(`⏳ 還沒抽：${remaining.join('・')}`, { size: 'xs', color: C.soft, margin: 'md' }));
  }
  if (rejected.length) {
    listLines.push(fText(`❌ 已跳過：${rejected.join('・')}`, { size: 'xs', color: C.soft, margin: 'xs' }));
  }
  if (!listLines.length) {
    listLines.push(fText('所有選項都抽過一輪了', { size: 'xs', color: C.soft, margin: 'md' }));
  }
  body.push(...listLines);

  const buttons: Flex[] = [];
  if (remaining.length) {
    const nextStep = fitPickPostback(remaining, nextRejected);
    if (nextStep) {
      buttons.push(
        cardBtn(
          '🔄 不想這個，重抽',
          { type: 'postback', label: '🔄 重抽', data: JSON.stringify(nextStep), displayText: '🔄 不想這個，重抽' },
          C.yellow
        )
      );
    }
  } else if (allOptions.length >= 2) {
    const restart = fitPickPostback(allOptions, []);
    if (restart) {
      buttons.push(
        cardBtn(
          '🎲 重新再轉',
          { type: 'postback', label: '🎲 重新再轉', data: JSON.stringify(restart), displayText: '🎲 重新再轉' },
          C.yellow
        )
      );
    }
  }

  const foodKind = foodHintForWinner(winner);
  if (foodKind) {
    const foodWord = FOOD[foodKind].label.replace(/^\S+\s+/, '');
    buttons.push(
      cardBtn(
        `🍴 找附近${foodWord}`,
        { type: 'message', label: clip(`找${foodWord}`, NAME_MAX), text: foodWord },
        C.green
      )
    );
  }

  const rows: Flex[] = [];
  for (let i = 0; i < buttons.length; i += 2) {
    const pair = buttons.slice(i, i + 2);
    rows.push(fRow(pair.length === 2 ? pair : [...pair, { type: 'filler' }], { spacing: 'sm' }));
  }

  return {
    type: 'flex',
    altText: clip(`🎲 命運轉盤：${winner}`, ALT_MAX),
    contents: {
      type: 'bubble',
      size: 'mega',
      body: fCol(body, { backgroundColor: C.paper, paddingAll: 'xl', paddingBottom: 'md' }),
      ...(rows.length
        ? {
            footer: fCol(rows, { spacing: 'sm', paddingAll: 'lg', paddingTop: 'md', backgroundColor: C.paper }),
            styles: { footer: { backgroundColor: C.paper } },
          }
        : {}),
    },
  };
}

// ─── 附近美食單家盲抽 ───

/** 依這一餐加權挑料理種類：這一餐常吃的（foodrules MEALS.kinds）權重 3，其他 1；早餐、宵夜這種專門的只在那一餐出現 */
export function pickBlindKind(
  now: Date = new Date(),
  exclude?: FoodKind,
  random: () => number = Math.random,
  meal?: Meal
): FoodKind {
  const m = meal ?? mealOf(taipeiClock(now).minute);
  const favored = MEALS[m].kinds;
  const weighted: { kind: FoodKind; weight: number }[] = [];
  for (const kind of ALL_FOOD_KINDS) {
    if (kind === exclude) continue;
    if ((kind === 'breakfast' || kind === 'night') && !favored.includes(kind)) continue;
    weighted.push({ kind, weight: favored.includes(kind) ? 3 : 1 });
  }
  const total = weighted.reduce((sum, x) => sum + x.weight, 0);
  let target = random() * total;
  for (const entry of weighted) {
    target -= entry.weight;
    if (target <= 0) return entry.kind;
  }
  return weighted[0].kind;
}

const GREETING: Record<Meal, string> = {
  breakfast: '🎲 早餐吃這家！',
  lunch: '🎲 午餐吃這家！',
  tea: '🎲 下午茶去這家！',
  dinner: '🎲 晚餐吃這家！',
  night: '🎲 宵夜吃這家！',
};

export function mealGreeting(now: Date = new Date(), meal?: Meal | null): string {
  return GREETING[meal ?? mealOf(taipeiClock(now).minute)];
}

/** 執行單家美食盲抽：初次從前 5 強隨機抽 1 家，之後按 offset 輪播不重複；不限分類且該類沒店時自動改試另 1 類 */
export async function findBlindFood(
  db: SupabaseClient,
  step: BlindStep,
  now: Date = new Date(),
  random: () => number = Math.random
): Promise<BlindResult | { failure: string }> {
  const tryKind = async (kind: FoodKind, offset: number) => {
    const pageSize = offset === 0 ? BLIND_TOP_POOL : 1;
    return await findFood(
      db,
      {
        s: 'food', c: kind, p: step.p, n: step.n, o: offset,
        ...(step.d ? { d: step.d } : {}), ...(step.pr ? { pr: step.pr } : {}), ...(step.m ? { m: step.m } : {}),
      },
      now,
      pageSize
    );
  };

  let activeKind = step.c;
  let res = await tryKind(activeKind, step.o);
  if ('failure' in res) return res;

  // 不限種類盲抽若首個分類找不到營業中店家，自動再換一個分類補查 1 次
  if (!res.items.length && step.any === 1) {
    activeKind = pickBlindKind(now, activeKind, random, step.m ?? res.when.meal ?? undefined);
    res = await tryKind(activeKind, 0);
    if ('failure' in res) return res;
  }

  if (!res.items.length) {
    return {
      item: null,
      kind: activeKind,
      date: res.date,
      today: res.today,
      when: res.when,
      todayDate: res.todayDate,
      next: 0,
      total: 0,
      notice: res.notice,
    };
  }

  // 初次（offset === 0）從前幾名高分／收藏店中隨機挑 1 家；後續（offset > 0）照順序往下一家抽
  // 初抽只從「現在有開」的裡面挑；都不是才從快打烊、沒寫營業時間的挑
  const openCount = res.items.filter((r) => r.fit.fit === 'open').length || res.items.length;
  const pickIdx = step.o === 0 ? Math.min(openCount - 1, Math.floor(random() * openCount)) : 0;
  const chosen = res.items[pickIdx];
  const absoluteIdx = step.o === 0 ? pickIdx : step.o < res.total ? step.o : 0;
  const next = res.total > 1 ? (absoluteIdx + 1) % res.total : 0;

  return {
    item: chosen,
    kind: activeKind,
    date: res.date,
    today: res.today,
    when: res.when,
    todayDate: res.todayDate,
    next,
    total: res.total,
    notice: res.notice,
    nearListed: res.nearListed.filter((x) => x.name !== chosen.name),
  };
}

export const blindFoodAt = (
  p: [number, number],
  n: string,
  opts: { kind?: FoodKind; price?: PriceTier; clr?: 1; now?: Date; meal?: Meal } = {}
): BlindStep => {
  const kind = opts.kind ?? pickBlindKind(opts.now, undefined, Math.random, opts.meal);
  return {
    s: 'blind',
    c: kind,
    p,
    n,
    o: 0,
    ...(opts.price ? { pr: opts.price } : {}),
    ...(opts.kind ? {} : { any: 1 as const }),
    ...(opts.clr ? { clr: 1 as const } : {}),
    ...(opts.meal ? { m: opts.meal } : {}),
  };
};

export const blindTitle = (kind: FoodKind, price?: PriceTier): string =>
  price ? `${PRICE_TIER[price].short} ${FOOD[kind].label}` : FOOD[kind].label;

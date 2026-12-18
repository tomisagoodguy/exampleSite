/**
 * 🥂 吃大餐（平常日、過節都能挑）：日期、類型、每人預算、排序與訂位提醒。網頁 feast.ts 與 LINE feast.ts 都直接 import，
 * 兩邊不會各算一套。純模組：不用 Deno 全域、不用 npm:，不查資料
 */
import { placeUrl, shopSearchUrl, LISTS } from './foodrules.ts';
import { distanceKm, ORIGIN, shiftDate, type OccasionRow } from './ranking.ts';
import { pairScore } from './taste.ts';

const hasKey = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** 過節想吃的類型；鍵與 dating_map_feast_shops.kinds 的 CHECK 一致 */
export const FEAST_KINDS = {
  teppanyaki: '🔥 鐵板燒',
  steak: '🥩 牛排',
  hotpot: '🍲 火鍋',
  italian: '🍝 義式',
  japanese: '🍣 日式',
  french: '🥐 法式・歐陸',
  omakase: '👨‍🍳 無菜單・板前',
  bistro: '🍷 餐酒館',
  chinese: '🥢 中餐・粵菜',
  taiwanese: '🍚 台菜',
} as const;
export type FeastKind = keyof typeof FEAST_KINDS;
export const FEAST_KIND_ORDER = Object.keys(FEAST_KINDS) as FeastKind[];
export const isFeastKind = (v: unknown): v is FeastKind => typeof v === 'string' && hasKey(FEAST_KINDS, v);
export type FeastKindPick = FeastKind | 'all';
export const kindPickLabel = (k: FeastKindPick): string => (k === 'all' ? '✨ 都可以' : FEAST_KINDS[k]);

/** 每人、未含服務費 */
export const BUDGETS = {
  any: { label: '不限預算', min: 0, max: Infinity },
  b1: { label: '1,500 元以下', min: 0, max: 1500 },
  b2: { label: '1,501–3,000 元', min: 1501, max: 3000 },
  b3: { label: '3,001 元以上', min: 3001, max: Infinity },
} as const;
export type Budget = keyof typeof BUDGETS;
export const BUDGET_ORDER = Object.keys(BUDGETS) as Budget[];
export const isBudget = (v: unknown): v is Budget => typeof v === 'string' && hasKey(BUDGETS, v);

export const FEAST_TITLE = '🥂 吃大餐';
/** 沒選日子＝平常日：不看那天公休，改在店家下面寫固定公休日 */
export const ANY_DAY = '🍽️ 平常日';
export const REMIND_DAYS = 21;
const FEAST_OCCASIONS = ['xmas', 'newyear', 'valentine'];
const SAME_SHOP_KM = 0.15;
const AREA_RE = /^(台北市|新北市|基隆市)/;
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

export interface FeastSource {
  title: string;
  url: string;
}

/** dating_map_feast_shops 的一列 */
export interface FeastShop {
  name: string;
  google_place_id: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  kinds: string[];
  price_min: number | null;
  price_max: number | null;
  price_note: string | null;
  phone: string | null;
  /** 0 是週日；null＝沒確認，空陣列＝沒有固定公休 */
  closed_weekdays: number[] | null;
  reason: string;
  buzz: string | null;
  sources: FeastSource[];
  checked_at: string;
}
export const FEAST_SHOP_COLUMNS =
  'name,google_place_id,address,area,lat,lng,kinds,price_min,price_max,price_note,phone,closed_weekdays,reason,buzz,sources,checked_at';

/** view dating_map_food_list_spots 裡米其林的一列 */
export interface FeastListed {
  id: number;
  name: string;
  address: string | null;
  area: string | null;
  lat: number | null;
  lng: number | null;
  badges: string[] | null;
  dishes: string | null;
  rank: number;
  cuisine: string | null;
  list_keys: string[] | null;
}
export const FEAST_LIST_COLUMNS = 'id,name,address,area,lat,lng,badges,dishes,rank,cuisine,list_keys';
/** PostgREST 的 or 條件：只要雙北與基隆 */
export const FEAST_AREA_FILTER = 'area.like.台北市*,area.like.新北市*,area.like.基隆市*';

// ───────────── 日期 ─────────────

export interface SavedFeastDate {
  key: string;
  label: string;
  md: string;
}

export interface FeastDate {
  key: string;
  label: string;
  emoji: string;
  date: string;
  daysLeft: number;
}

/** dating_map_settings 的 feast_dates；壞掉的項目直接略過 */
export function parseSavedDates(value: unknown): SavedFeastDate[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v: unknown) => {
    const { key, label, md } = (v ?? {}) as Record<string, unknown>;
    const ok = typeof key === 'string' && key && typeof label === 'string' && label && typeof md === 'string' && /^\d{2}-\d{2}$/.test(md);
    return ok ? [{ key, label, md } as SavedFeastDate] : [];
  });
}

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const isLeap = (y: number): boolean => new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;

/** 某月日的下一次（今天也算）；2/29 在平年用 2/28 */
function nextYearly(md: string, today: string): string {
  const on = (y: number) => `${y}-${md === '02-29' && !isLeap(y) ? '02-28' : md}`;
  const year = Number(today.slice(0, 4));
  return on(year) >= today ? on(year) : on(year + 1);
}

const savedEmoji = (label: string): string => (label.includes('生日') ? '🎂' : label.includes('紀念') ? '💍' : '🎉');

/** 聖誕、跨年、情人節最近一次還沒過的，加上存的生日與紀念日；依日期排 */
export function feastDates(occasions: OccasionRow[], saved: SavedFeastDate[], today: string): FeastDate[] {
  const out: FeastDate[] = [];
  const add = (key: string, label: string, emoji: string, date: string) =>
    out.push({ key, label, emoji, date, daysLeft: daysBetween(today, date) });
  for (const key of FEAST_OCCASIONS) {
    const next = occasions
      .filter((o) => o.key === key && o.end_date >= today)
      .sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
    if (next) add(key, next.label, next.emoji, next.start_date > today ? next.start_date : today);
  }
  for (const s of saved) add(s.key, s.label, savedEmoji(s.label), nextYearly(s.md, today));
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** 「12/24（四）」 */
export const feastDay = (date: string): string =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}）`;
export const daysLeftText = (n: number): string => (n === 0 ? '就是今天' : n === 1 ? '明天' : `還有 ${n} 天`);

/** 聖誕、跨年店家常只賣節日套餐；依日期判斷，自己選到那幾天也會提醒 */
export const holidayNote = (date: string | null): string | null =>
  date && ['12-24', '12-25', '12-31'].includes(date.slice(5))
    ? '聖誕、跨年很多店只賣節日套餐，價格會不一樣，訂位時先問清楚'
    : null;

// ───────────── 店 ─────────────

/** 名單店算哪幾種過節類型：看店名與名單寫的料理類型，對不到回空陣列 */
export function feastKindsOf(name: string, cuisine: string | null): FeastKind[] {
  if (name.includes('鐵板')) return ['teppanyaki'];
  const c = cuisine ?? '';
  if (/牛排/.test(name + c)) return ['steak'];
  const out: FeastKind[] = [];
  if (/火鍋|涮/.test(c)) out.push('hotpot');
  if (/義大利|義式/.test(c)) out.push('italian');
  if (/日式|日本|壽司|割烹|天婦羅|歐日/.test(c)) {
    out.push('japanese');
    if (/鮨|壽司|割烹|懷石/.test(name + c)) out.push('omakase');
  }
  if (/法式|法國|歐/.test(c)) out.push('french');
  if (/餐酒/.test(name + c)) out.push('bistro');
  if (/中式|中菜|中餐|粵|港式|江浙|上海|川菜|湘菜/.test(c)) out.push('chinese');
  if (/台式|台灣菜|台菜|客家/.test(c)) out.push('taiwanese');
  return out;
}

/** 米其林入選的小吃、麵店不算大餐；其他分不進類型的照樣在「都可以」列出 */
const notFeast = (cuisine: string | null): boolean => /小吃|麵食/.test(cuisine ?? '');

// ───────────── 回饋與喜好 ─────────────

export type FeastReaction = 'want' | 'good' | 'ok' | 'nope';
export const FEAST_REACTIONS: Record<FeastReaction, { emoji: string; label: string }> = {
  want: { emoji: '🔥', label: '想吃' },
  good: { emoji: '😋', label: '好吃' },
  ok: { emoji: '😐', label: '普通' },
  nope: { emoji: '👎', label: '不要' },
};
export const FEAST_REACTION_ORDER = Object.keys(FEAST_REACTIONS) as FeastReaction[];
export const isFeastReaction = (v: unknown): v is FeastReaction => typeof v === 'string' && hasKey(FEAST_REACTIONS, v);
export const reactionLabel = (r: FeastReaction): string => `${FEAST_REACTIONS[r].emoji} ${FEAST_REACTIONS[r].label}`;

/** dating_map_feast_reactions 的一列 */
export interface FeastReactionRow {
  shop_key: string;
  person: string;
  reaction: FeastReaction;
  updated_at: string;
}
export const FEAST_REACTION_COLUMNS = 'shop_key,person,reaction,updated_at';

/** view dating_map_feast_taste 的一列：一個人對一種類型 */
export interface FeastTasteRow {
  person: string;
  kind: string;
  weight: number;
  confidence: number;
}
export const FEAST_TASTE_COLUMNS = 'person,kind,weight,confidence';

export interface FeastLearned {
  reactions: FeastReactionRow[];
  taste: FeastTasteRow[];
  /** 對得上自己 Google 收藏的店鍵（view dating_map_saved_matches kind = 'feast'）；讀不到是空的 */
  saved?: string[];
}
export const FEAST_LEARN_FAILED = '你們的喜好這次沒讀到，先照原本的順序';
export const EXPLORE_TEXT = '🧭 換換口味';

/** 直接按過的影響比類型喜好（−1 到 1）大 */
const REACTION_SCORE: Record<FeastReaction, number> = { want: 3, good: 2, ok: -0.5, nope: 0 };
/** 收藏過的店：比想吃（3）、好吃（2）輕，排在沒人按過的前面 */
export const SAVED_SCORE = 1;
/** 每幾家留一家給沒試過的類型 */
const EXPLORE_EVERY = 5;

/** 每個人最後按的；同一家有新舊兩個鍵時看比較新的 */
export function reactionsFor(keys: string[], rows: FeastReactionRow[]): Record<string, FeastReaction> {
  const mine = rows.filter((r) => keys.includes(r.shop_key) && isFeastReaction(r.reaction));
  mine.sort((a, b) => Date.parse(a.updated_at) - Date.parse(b.updated_at));
  return Object.fromEntries(mine.map((r) => [r.person, r.reaction]));
}

/** 「🔥 想吃 阿康・👎 不要 小黃」；沒人按是空字串 */
export const reactionText = (rx: Record<string, FeastReaction>): string =>
  FEAST_REACTION_ORDER.flatMap((r) => {
    const who = Object.keys(rx).filter((p) => rx[p] === r);
    return who.length ? [`${reactionLabel(r)} ${who.join('、')}`] : [];
  }).join('・');

/** 按完的回覆，LINE 與網頁共用；after 是按完之後的狀態 */
export function feastReactReply(name: string, person: string, r: FeastReaction, after: Record<string, FeastReaction>): string {
  if (after[person] !== r) return `已取消 ${reactionLabel(r)}：${name}`;
  const wanted = Object.values(after).filter((x) => x === 'want').length;
  const tail = { want: '之後會排前面', good: '記住了，同類型的也會多推', ok: '記住了，會排後面一點', nope: '之後不再列，到網頁「🥂 吃大餐」最下面可以改回來' }[r];
  return `${reactionLabel(r)}：${name}\n${r === 'want' && wanted > 1 ? '💞 你們都想吃！挑個日子去吧' : tail}`;
}

/** 兩人對這家店類型的喜好；每個人先把這家的類型平均（沒線索算 0），再用 pairScore 合起來 */
function kindScore(kinds: string[], taste: FeastTasteRow[]): number {
  if (!kinds.length) return 0;
  return pairScore(
    [...new Set(taste.map((t) => t.person))].map((person) => {
      const mine = taste.filter((t) => t.person === person);
      const sum = kinds.reduce((n, k) => n + (mine.find((t) => t.kind === k)?.weight ?? 0), 0);
      return { score: sum / kinds.length, confidence: mine[0].confidence };
    }),
  );
}

/** 分數高的在前，同分照原本順序；每 5 家留 1 家給兩人都沒線索的類型。沒有回饋也沒有收藏過的店時原樣回傳 */
function learnOrder(picks: FeastPick[], learned: FeastLearned): FeastPick[] {
  const saved = new Set(learned.saved ?? []);
  if (!learned.reactions.length && !learned.taste.length && !picks.some((p) => p.keys.some((k) => saved.has(k)))) return picks;
  const score = (p: FeastPick): number =>
    Object.values(p.reactions).reduce((n, r) => n + REACTION_SCORE[r], 0) +
    (p.keys.some((k) => saved.has(k)) ? SAVED_SCORE : 0) +
    kindScore(p.kinds, learned.taste);
  const out = picks
    .map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);

  const known = new Set(learned.taste.map((t) => t.kind));
  const untried = (p: FeastPick): boolean => !p.kinds.some((k) => known.has(k));
  for (let slot = EXPLORE_EVERY - 1; slot < out.length; slot += EXPLORE_EVERY) {
    if (out.slice(slot - EXPLORE_EVERY + 1, slot).some(untried)) continue;
    // 有人想吃的不往後推
    if (!untried(out[slot])) {
      if (Object.values(out[slot].reactions).includes('want')) continue;
      const next = out.findIndex((p, i) => i > slot && untried(p));
      if (next < 0) break;
      out.splice(slot, 0, ...out.splice(next, 1));
    }
    out[slot] = { ...out[slot], explore: true };
  }
  return out;
}

export interface FeastPick {
  /** 這家店的鍵：第一個是主要的，後面是同一家在米其林名單的鍵 */
  keys: string[];
  /** 誰按了什麼 */
  reactions: Record<string, FeastReaction>;
  /** 這個位置是留給沒試過的類型 */
  explore: boolean;
  name: string;
  area: string;
  kinds: FeastKind[];
  /** 「每人 2,280–3,880 元・另加 10%」；沒有資料是「價格沒查到」 */
  price: string;
  reason: string | null;
  buzz: string | null;
  /** 米其林徽章 */
  badges: string[];
  phone: string | null;
  /** 「週一、週二公休」；沒有固定公休或沒確認是 null */
  closedText: string | null;
  closedUnknown: boolean;
  /** 精選店的查證日期；名單店沒有逐家查過是 null */
  checkedAt: string | null;
  url: string;
  sources: FeastSource[];
  /** 離起點幾公里（直線）；店沒有座標是 null */
  km: number | null;
}

export interface FeastOrigin {
  lat: number;
  lng: number;
  /** 「士林站」「你」 */
  label: string;
}
/** 沒有定位時從士林站算 */
export const FEAST_HOME: FeastOrigin = { lat: ORIGIN.lat, lng: ORIGIN.lng, label: '士林站' };

export interface FeastQuery {
  kind: FeastKindPick;
  budget: Budget;
  /** null＝平常日，不看公休 */
  date: string | null;
  /** 距離從哪裡算；沒給＝士林站 */
  origin?: FeastOrigin;
}

const kmFrom = (origin: FeastOrigin, lat: number | null, lng: number | null): number | null =>
  lat == null || lng == null ? null : distanceKm(origin, { lat, lng });

/** 「📍 離士林站約 3.2 公里」；沒座標回 null */
export function feastDistanceText(km: number | null, origin: FeastOrigin = FEAST_HOME): string | null {
  if (km == null) return null;
  const n = km < 10 ? km.toFixed(1) : String(Math.round(km));
  return `📍 離${origin.label}約 ${n} 公里`;
}

export interface FeastResult {
  /** 符合條件的；不限預算時也包含價格沒查到的 */
  picks: FeastPick[];
  /** 有選預算時，價格沒查到、沒辦法判斷的 */
  unknownPrice: FeastPick[];
  /** 那天固定公休而拿掉的店名 */
  closed: string[];
  /** 有人按 👎、符合條件但不列的 */
  hidden: FeastPick[];
}

const closedText = (days: number[] | null): string | null =>
  days?.length ? `${[...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => `週${WEEKDAY[d]}`).join('、')}公休` : null;

const money = (n: number): string => n.toLocaleString('en-US');

function priceText(s: FeastShop): string {
  if (s.price_min == null || s.price_max == null) return s.price_note ? `每人價格沒查到（${s.price_note}）` : '價格沒查到';
  const range = s.price_min === s.price_max ? money(s.price_min) : `${money(s.price_min)}–${money(s.price_max)}`;
  return [`每人 ${range} 元`, s.price_note].filter(Boolean).join('・');
}

const norm = (s: string): string =>
  s.normalize('NFKC').toLowerCase().replace(/臺/g, '台').replace(/[（(].*?[)）]/g, '').replace(/[^\p{L}\p{N}]/gu, '');

/** 同一家：店名一樣，或 150 公尺內店名互相包含 */
function sameShop(a: FeastShop, b: FeastListed): boolean {
  const [x, y] = [norm(a.name), norm(b.name)];
  if (!x || !y) return false;
  if (x === y) return true;
  if (b.lat == null || b.lng == null || distanceKm(a, { lat: b.lat, lng: b.lng }) > SAME_SHOP_KM) return false;
  return Math.min(x.length, y.length) >= 2 && (x.includes(y) || y.includes(x));
}

/** 只留米其林那份的徽章，其他名單（500盤…）不混進來 */
const michelinBadges = (l: FeastListed): string[] => {
  const only = (l.badges ?? []).filter((b) => b.includes('米其林'));
  return only.length ? only : [LISTS.michelin.label];
};

const isFeastListed = (l: FeastListed): boolean =>
  Boolean(l.list_keys?.includes('michelin')) && AREA_RE.test(l.area ?? l.address ?? '');

type Found = (keys: string[], lat: number | null, lng: number | null) => Pick<FeastPick, 'keys' | 'reactions' | 'explore' | 'km'>;

const fromShop = (s: FeastShop, twins: FeastListed[], found: Found): FeastPick => ({
  ...found([`g:${s.google_place_id}`, ...twins.map((l) => `m:${l.id}`)], s.lat, s.lng),
  name: s.name,
  area: s.area,
  kinds: s.kinds.filter(isFeastKind),
  price: priceText(s),
  reason: s.reason,
  buzz: s.buzz,
  badges: twins.length ? michelinBadges(twins[0]) : [],
  phone: s.phone,
  closedText: closedText(s.closed_weekdays),
  closedUnknown: s.closed_weekdays == null,
  checkedAt: s.checked_at,
  url: placeUrl(s.name, s.google_place_id),
  sources: s.sources,
});

const fromListed = (l: FeastListed, kinds: FeastKind[], found: Found): FeastPick => ({
  ...found([`m:${l.id}`], l.lat, l.lng),
  name: l.name,
  area: l.area ?? '',
  kinds,
  price: '價格沒查到',
  reason: null,
  buzz: null,
  badges: michelinBadges(l),
  phone: null,
  closedText: null,
  closedUnknown: true,
  checkedAt: null,
  url: shopSearchUrl(l.name, l.address),
  sources: [{ title: '米其林名單整理', url: LISTS.michelin.url }],
});

/**
 * 精選店在前（照資料庫給的順序，價格沒查到的排後面）、米其林名單在後（分數高的先，同分照店名）。
 * 兩邊都有的只留精選那筆並加上徽章。有回饋時再照 learnOrder 重排，有人按 👎 的移到 hidden；沒給 learned 就是原本順序
 */
export function pickFeast(shops: FeastShop[], listed: FeastListed[], { kind, budget, date, origin = FEAST_HOME }: FeastQuery, learned: FeastLearned = { reactions: [], taste: [] }): FeastResult {
  const found: Found = (keys, lat, lng) => ({ keys, reactions: reactionsFor(keys, learned.reactions), explore: false, km: kmFrom(origin, lat, lng) });
  const weekday = date ? new Date(`${date}T00:00:00Z`).getUTCDay() : null;
  const { min, max } = BUDGETS[budget];
  const michelin = listed.filter(isFeastListed);
  const priced: FeastPick[] = [];
  const unpriced: FeastPick[] = [];
  const closed: string[] = [];

  for (const s of shops) {
    if (kind !== 'all' && !s.kinds.includes(kind)) continue;
    const known = s.price_min != null && s.price_max != null;
    if (known && !((s.price_max as number) >= min && (s.price_min as number) <= max)) continue;
    if (weekday != null && s.closed_weekdays?.includes(weekday)) {
      closed.push(s.name);
      continue;
    }
    (known ? priced : unpriced).push(fromShop(s, michelin.filter((l) => sameShop(s, l)), found));
  }
  for (const l of [...michelin].sort((a, b) => b.rank - a.rank || (a.name < b.name ? -1 : 1))) {
    const kinds = feastKindsOf(l.name, l.cuisine);
    if (notFeast(l.cuisine) || (kind !== 'all' && !kinds.includes(kind)) || shops.some((s) => sameShop(s, l))) continue;
    unpriced.push(fromListed(l, kinds, found));
  }
  const noped = (p: FeastPick): boolean => Object.values(p.reactions).includes('nope');
  const order = (list: FeastPick[]): FeastPick[] => learnOrder(list.filter((p) => !noped(p)), learned);
  const hidden = [...priced, ...unpriced].filter(noped);
  return budget === 'any'
    ? { picks: order([...priced, ...unpriced]), unknownPrice: [], closed, hidden }
    : { picks: order(priced), unknownPrice: order(unpriced), closed, hidden };
}

/** 哪份資料沒讀到；都讀到是 null */
export function missingNote(shopsOk: boolean, listedOk: boolean): string | null {
  if (shopsOk && listedOk) return null;
  return shopsOk ? '米其林名單這次沒讀到，先列精選的店' : '精選店這次沒讀到，先列米其林名單的店';
}
export const FEAST_FAILED = '餐廳資料暫時讀不到，晚點再試';

// ───────────── 訂位提醒 ─────────────

export const dismissKey = (d: Pick<FeastDate, 'key' | 'date'>): string => `${d.key}:${d.date}`;

/** 0 到 21 天內、還沒被關掉的最近一個日子 */
export function bookingReminder(dates: FeastDate[], today: string, dismissed: string[]): FeastDate | null {
  const last = shiftDate(today, REMIND_DAYS);
  return (
    dates
      .filter((d) => d.date >= today && d.date <= last && !dismissed.includes(dismissKey(d)))
      .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
  );
}

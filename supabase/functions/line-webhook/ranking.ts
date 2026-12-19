/**
 * 懶人包推薦的排序規則（純邏輯，不查資料、不用 Deno／npm）：LINE 去哪玩（suggest.ts）與網頁懶人包分頁「💞 適合我們」共用。
 * 網頁直接 import 這支（src/apps/adventure-map/pairtaste.ts），改這裡兩邊一起變；不要在網頁另抄一份。
 * 按讚、想做清單、節慶期間、兩人喜好、省錢月份加分；去過一部分、距離、最近推過扣分
 */
import { reactionScore } from './reactions.ts';
import { guideFeatures, pairGuideTaste, personGuideTaste, type PersonTaste } from './taste.ts';

export type SuggestKind = 'any' | 'in' | 'near' | 'far' | 'act' | 'calm' | 'multi';
export interface Place {
  id: number;
  name: string;
  category: string;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean | null;
  liked_by: string[] | null;
  /** 網站的狀態：proposed／confirmed＝想做清單，done＝去過 */
  status?: string | null;
  /** 縣市＋鄉鎮區，例如「新北市瑞芳區」；查氣象署預報、特報與空品區用 */
  area?: string | null;
  /** 網頁填的去過日期；季節路線隔年回訪用 */
  visit_date?: string | null;
  updated_at?: string | null;
  /** 網頁的多次造訪紀錄（LINE 沒讀） */
  visits?: { date: string }[] | null;
  /** 表情投票 {人: 'fire'|'pricey'|'nope'}；👎 的路線由呼叫端排除，🔥／💸 在 candidateScore 加減分 */
  reactions?: unknown;
}

/** 想做清單裡的（網站「提案中」或已排進行程） */
export const isWish = (p: Place | null): boolean => p?.status === 'proposed' || p?.status === 'confirmed';
export const isDone = (p: Place | null): boolean => p?.status === 'done';

export interface Stop {
  seq: number;
  label: string;
  time_text: string | null;
  transit: string | null;
  tip: string | null;
  must_try: string | null;
  cost: string | null;
  place: Place | null;
}

export interface GuideRow {
  id: number;
  title: string;
  summary: string | null;
  duration: string;
  region: string | null;
  seasons: string[] | null;
  scenes: string[] | null;
  trip_key: string | null;
  sort_order?: number | null;
  /** 適合的節慶（dating_map_occasions.key）；有標的只在節慶推薦期間推 */
  occasions?: string[] | null;
  stops: Stop[];
}

/** 節慶時令表的一列；推薦期間＝start_date − lead_days 到 end_date */
export interface OccasionRow {
  key: string;
  label: string;
  emoji: string;
  kind: 'festival' | 'bloom';
  start_date: string;
  end_date: string;
  lead_days: number;
}

export type LocatedPlace = Place & { lat: number; lng: number };

export interface Candidate {
  guide: GuideRow;
  /** 最遠一站離起點的直線距離 */
  km: number;
  indoorShare: number;
  /** 爬山、運動、動手做 */
  active: boolean;
  /** 看展、咖啡、散步；動態和靜態都不算的也有，例如海邊看風景 */
  calm: boolean;
  outdoor: string[];
  liked: boolean;
  /** 查天氣用的站：優先第一個戶外站 */
  spot: LocatedPlace;
  /** 在想做清單裡的站名，有的話優先推 */
  wish: string[];
  /** 有對到地點的站裡去過的比例；全部去過的不會進候選 */
  doneShare: number;
  /** 目標日期內在推薦期間的節慶 key；有的話排序加權 */
  occasions: string[];
}

export const ORIGIN = { lat: 25.0936, lng: 121.5262 };
/** 一日來回的範圍；去哪玩只推這個距離內的，距離扣分也以此為準 */
export const DAY_TRIP_KM = 50;
/**
 * 以下加減分都是「偏好分數」，抽樣時換成權重 e^分數 做加權隨機（candidateOrder）：
 * 加 1 分約是 2.7 倍機率、加 1.5 分約 4.5 倍，但不會保證每次都排第一，才不會一直推同一條
 */
/** 有想做清單的路線（約 2.7 倍機率） */
export const WISH_BOOST = 1;
/** 節慶期間的節慶路線，比想做清單更優先（約 4.5 倍機率） */
export const OCCASION_BOOST = 1.5;
/** 有一站是自己 Google 收藏過的地點（約 1.6 倍機率，比想做清單低）；一條只加一次 */
export const SAVED_BOOST = 0.5;
/** 按讚的路線（約 1.16 倍機率） */
export const LIKED_BOOST = 0.15;
/** 最近推過的路線減分：今天推過扣滿，之後每天少扣一點，RECENT_DAYS 天後不扣 */
export const RECENT_PENALTY = 2.5;
export const RECENT_DAYS = 7;
/** 去過一部分的路線減分（整條去過約 0.6 倍機率），整條都去過的直接排除 */
export const DONE_PENALTY = 0.5;
/** 距離越遠略微扣分（50 公里處扣 0.3，約 0.74 倍機率）；far 不套用 */
export const DISTANCE_PENALTY = 0.3;
/** 喜好分數加權（小於想做清單 1 與節慶 1.5）；guideTaste 介於 -1 到 1，最多影響 ±0.5（約 0.6–1.65 倍機率） */
export const TASTE_BOOST = 0.5;
/** 寶寶個人喜好（偏好偵探 dating_map_taste_person）的額外加權，比兩人合計的 TASTE_BOOST 小；personGuideTaste 介於 -1 到 1 */
export const PERSON_TASTE_BOOST = 0.3;
/**
 * 兩人都喜歡（pairGuideTaste，依出遊日的季節與平假日取情境喜好）的加權；有個人喜好時取代 TASTE_BOOST＋PERSON_TASTE_BOOST，
 * 最多影響 ±0.7（約 0.5–2 倍機率），仍小於想做清單的 1
 */
export const PAIR_TASTE_BOOST = 0.7;
/** 查到天氣後，依「下雨天／好天氣出遊學到的喜好」比平常多或少的部分微調（rank 的適合分數，分數差 0.3 內算同一級） */
export const WEATHER_TASTE_BOOST = 0.5;
/** 偏好偵探看誰的喜好：寶寶（資料裡的身分名） */
export const DETECTIVE_PERSON = '小黃';
/** 省錢月份對便宜路線的加權（小於想做清單 1，約 2.2 倍機率） */
export const THRIFTY_BOOST = 0.8;
export const THRIFTY_BADGE = '💸 這個月省一點';
const ACTIVE_TITLE = /步道|古道|登山|健行|縱走|單車|自行車/;
/** diy 分類裡坐著就好的 */
const PASSIVE_DIY = /影城|電影|戲院|live house|拍貼|貓|湯|溫泉/i;
const CALM_CATEGORY = ['museum', 'cafe', 'food', 'shop', 'walk'];
export const MONTH_SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const isLocated = (p: Place | null): p is LocatedPlace => p != null && p.lat != null && p.lng != null;
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** start_date − lead_days ≤ date ≤ end_date */
export function occasionActiveOn(o: OccasionRow, date: string): boolean {
  return date <= o.end_date && shiftDate(o.start_date, -o.lead_days) <= date;
}

/** 推薦期間內的節慶 key；starts 記每個 key 這一輪推薦期間的開始日，季節路線隔年回訪用 */
export class ActiveOccasions extends Set<string> {
  readonly starts = new Map<string, string>();
}

/** 任一目標日期在推薦期間的節慶 key */
export function activeOccasionKeys(rows: OccasionRow[], dates: string[]): ActiveOccasions {
  const active = new ActiveOccasions();
  for (const o of rows) {
    if (!dates.some((d) => occasionActiveOn(o, d))) continue;
    active.add(o.key);
    const start = shiftDate(o.start_date, -o.lead_days);
    const prev = active.starts.get(o.key);
    if (!prev || start > prev) active.starts.set(o.key, start);
  }
  return active;
}

/** 節日寫「限定」、花季寫「季」，例如「🎄 聖誕限定」「🌸 櫻花季」；網頁懶人包卡也用這支 */
export function occasionBadgeText(o: Pick<OccasionRow, 'emoji' | 'label' | 'kind'>): string {
  return `${o.emoji} ${o.label}${o.kind === 'festival' ? '限定' : '季'}`;
}

/** 卡片標籤：這條路線在這天推薦期間內的節慶，例如「🎄 聖誕限定」「🌸 櫻花季」 */
export function occasionBadges(guide: GuideRow, rows: OccasionRow[], date: string): string[] {
  const tags = new Set(guide.occasions ?? []);
  const seen = new Set<string>();
  return rows
    .filter((o) => tags.has(o.key) && occasionActiveOn(o, date) && !seen.has(o.key) && (seen.add(o.key), true))
    .map(occasionBadgeText);
}

/** 有標節慶的路線只能排在該節慶推薦期間的日子；沒標的哪天都行。rows 為 null（讀不到節慶表）時有標的一律不行 */
export function occasionDateOk(guide: GuideRow, rows: OccasionRow[] | null, date: string): boolean {
  return !guide.occasions?.length || occasionBadges(guide, rows ?? [], date).length > 0;
}

/** 一站座標都沒有的回 null */
export function toCandidate(guide: GuideRow, origin: { lat: number; lng: number } = ORIGIN): Candidate | null {
  const places = guide.stops.map((s) => s.place).filter((p): p is Place => p != null);
  const located = places.filter(isLocated);
  if (!located.length) return null;
  // 山上、海邊沒有對到地點的站（岔路、登山口）都是戶外；城鎮的多半是捷運站，不計
  const wild = Boolean(guide.scenes?.some((x) => x === 'mountain' || x === 'sea'));
  const counted = guide.stops.filter((s) => s.place || wild);
  const outdoor = counted.filter((s) => s.place?.is_indoor !== true);
  const active =
    Boolean(guide.scenes?.includes('mountain')) ||
    ACTIVE_TITLE.test(guide.title) ||
    places.some((p) => p.category === 'diy' && !PASSIVE_DIY.test(p.name));
  return {
    guide,
    km: Math.max(...located.map((p) => distanceKm(origin, p))),
    indoorShare: 1 - outdoor.length / counted.length,
    active,
    calm: !active && places.filter((p) => CALM_CATEGORY.includes(p.category)).length / places.length >= 0.5,
    outdoor: outdoor.map((s) => s.label),
    liked: places.some((p) => Boolean(p.liked_by?.length)),
    spot: located.find((p) => p.is_indoor !== true) ?? located[0],
    wish: [...new Set(places.filter(isWish).map((p) => p.name))],
    doneShare: places.filter(isDone).length / places.length,
    occasions: [],
  };
}

export interface RankingContext {
  taste?: ReadonlyMap<string, number>;
  thrifty?: boolean;
  /** 懶人包 id → 距離上次推給發話者幾天（小數）；沒推過的不在裡面 */
  recent?: ReadonlyMap<number, number>;
  /** 寶寶個人喜好 key → weight（偏好偵探）；讀不到是空 Map */
  personTaste?: ReadonlyMap<string, number>;
  /** 每人喜好（已依出遊日季節與平假日取情境）；有人有線索時用「兩人都喜歡」取代 taste＋personTaste */
  pair?: readonly PersonTaste[];
  /** 再加上天氣情境的每人喜好：wet 下雨天、dry 好天氣 */
  pairWeather?: { wet: readonly PersonTaste[]; dry: readonly PersonTaste[] };
  /** 對得上自己 Google 收藏的地點 id（view dating_map_saved_matches）；讀不到是空的，分數不變 */
  saved?: ReadonlySet<number>;
}

/** 這條懶人包有幾站（地點去重）是收藏過的 */
export function savedStops(guide: GuideRow, saved?: ReadonlySet<number>): number {
  if (!saved?.size) return 0;
  return new Set(guide.stops.flatMap((s) => (s.place && saved.has(s.place.id) ? [s.place.id] : []))).size;
}

export const hasPair = (ctx?: RankingContext): ctx is RankingContext & { pair: readonly PersonTaste[] } =>
  Boolean(ctx?.pair?.some((p) => p.confidence > 0));

/** 懶人包喜好分數：各站地點去重分類與懶人包場景的平均 weight；view 裡沒有的 key 當 0 */
export function guideTaste(guide: GuideRow, taste: ReadonlyMap<string, number>): number {
  if (!taste.size) return 0;
  const keys = new Set<string>();
  for (const s of guide.stops) {
    if (s.place?.category) keys.add(s.place.category);
  }
  for (const sc of guide.scenes ?? []) {
    if (sc) keys.add(sc);
  }
  if (!keys.size) return 0;
  let sum = 0;
  for (const k of keys) sum += taste.get(k) ?? 0;
  return sum / keys.size;
}

/** 便宜路線：各站地點不含 stay／diy，且每站 cost 為空或含「免費」 */
export function isCheapGuide(guide: GuideRow): boolean {
  if (!guide.stops.length) return false;
  for (const s of guide.stops) {
    const cat = s.place?.category;
    if (cat === 'stay' || cat === 'diy') return false;
    if (s.cost != null && s.cost.trim() !== '' && !s.cost.includes('免費')) return false;
  }
  return true;
}

/** 最近推過的扣分：ageDays 天前推過，今天推的扣滿 RECENT_PENALTY，線性遞減到 RECENT_DAYS 天後為 0 */
export function recentPenalty(ageDays: number | undefined): number {
  if (ageDays == null || !Number.isFinite(ageDays)) return 0;
  return RECENT_PENALTY * Math.max(0, 1 - Math.max(0, ageDays) / RECENT_DAYS);
}

/** 喜好加分：有個人喜好時用「兩人都喜歡」，否則退回兩人合計＋寶寶個人 */
export function tasteScore(c: Candidate, ctx?: RankingContext): number {
  if (hasPair(ctx)) return PAIR_TASTE_BOOST * pairGuideTaste(guideFeatures(c.guide), ctx.pair);
  const tasteTerm = ctx?.taste?.size ? TASTE_BOOST * guideTaste(c.guide, ctx.taste) : 0;
  const personTerm = ctx?.personTaste?.size ? PERSON_TASTE_BOOST * personGuideTaste(guideFeatures(c.guide), ctx.personTaste) : 0;
  return tasteTerm + personTerm;
}

/** 偏好分數：按讚、想做清單、節慶期間、收藏過的站、喜好分數（兩人都喜歡，或兩人合計＋寶寶個人）與省錢加分，去過一部分、距離與最近推過扣分（far 不套用距離扣分） */
export function candidateScore(c: Candidate, kind: SuggestKind = 'any', ctx?: RankingContext): number {
  const distPenalty = kind === 'far' ? 0 : (DISTANCE_PENALTY * c.km) / DAY_TRIP_KM;
  const thriftyTerm = ctx?.thrifty && isCheapGuide(c.guide) ? THRIFTY_BOOST : 0;
  return (
    (c.liked ? LIKED_BOOST : 0) +
    (c.wish.length ? WISH_BOOST : 0) +
    (c.occasions.length ? OCCASION_BOOST : 0) +
    (savedStops(c.guide, ctx?.saved) ? SAVED_BOOST : 0) +
    tasteScore(c, ctx) +
    thriftyTerm +
    reactionScore(c.guide, ctx?.thrifty) -
    c.doneShare * DONE_PENALTY -
    distPenalty -
    recentPenalty(ctx?.recent?.get(c.guide.id))
  );
}

/**
 * 加權隨機抽樣的排序鍵（Efraimidis–Spirakis）：u^(1/w)，w = e^score。
 * 照鍵由大到小排，等於依權重不放回抽樣，被排第一的機率跟 w 成正比；分數高的常排前面但不是每次。
 */
export function weightedKey(score: number, random: () => number = Math.random): number {
  const u = Math.min(1, Math.max(Number.MIN_VALUE, random()));
  return u ** Math.exp(-score);
}

/** 抽樣排序值：偏好分數換成權重後加權隨機，越大越先 */
export function candidateOrder(
  c: Candidate,
  kind: SuggestKind = 'any',
  random: () => number = Math.random,
  ctx?: RankingContext
): number {
  return weightedKey(candidateScore(c, kind, ctx), random);
}

/** 最晚幾點前還算今天出得了門 */
const LATEST_START_HOUR = 15;

/** 還來得及出門的週末日期；今天過了下午三點就不算，週日傍晚之後看下週 */
export function weekendDates(now: Date): string[] {
  const taipei = new Date(now.getTime() + 8 * 3600_000);
  const dates: string[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(taipei.getTime() + i * 86400_000);
    const weekday = d.getUTCDay();
    if (weekday !== 0 && weekday !== 6) continue;
    if (i === 0 && taipei.getUTCHours() >= LATEST_START_HOUR) continue;
    dates.push(d.toISOString().slice(0, 10));
    if (weekday === 0) break;
  }
  return dates;
}

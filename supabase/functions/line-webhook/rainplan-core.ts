/**
 * ☔ 雨天備案的挑選規則，網頁行程分頁（src/apps/adventure-map/rainplan.ts）與 LINE 雨天 B 計畫（rain.ts）共用這一份：
 * 那天行程的中心點、哪些懶人包能當備案、戶外站附近哪些室內地點能當備案、排序與分類錯開。
 * 純函式，不碰資料庫與網路；LINE 另外在上面疊營業時間檢查與照口味抽一條（一次只推一條），網頁列出前幾名。
 */
import { ORIGIN, distanceKm, isDone, isLocated, type Candidate, type LocatedPlace, type Place } from './ranking.ts';
import { guideHasNope, isNoped } from './reactions.ts';

/** 備案懶人包最遠一站離行程中心幾公里內 */
export const B_GUIDE_KM = 15;
/** 備案室內地點離任一戶外站幾公里內 */
export const B_PLACE_KM = 3;
/** 懶人包至少幾成在室內才算室內為主 */
export const B_INDOOR_SHARE = 0.5;
/** 網頁每類列幾個、LINE 最多推幾個室內地點 */
export const B_PICKS = 3;
/** 能當備案的室內地點分類 */
export const B_PLACE_CATEGORIES = ['museum', 'cafe', 'shop', 'diy', 'food'];
/** 只挑願望清單／提案中的：去過的不推，已排在別天的也不搶 */
export const B_PLACE_STATUSES = ['idea', 'proposed'];

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RainDayShape {
  /** 有座標的戶外站 */
  outdoor: LocatedPlace[];
  /** 找室內地點時量距離的點：戶外站，沒有就全部有座標的站，都沒有就士林 */
  around: LatLng[];
  /** 那天的室內比例（沒對到地點的不算） */
  indoorShare: number;
  /** 查天氣與找懶人包的中心：around 的平均座標 */
  anchor: LatLng;
  anchorLabel: string;
}

const isOutdoor = (p: Place) => p.is_indoor !== true;
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** 行程裡那天的地點 → 中心點與量距離的戶外站 */
export function rainDayShape(places: Place[]): RainDayShape {
  const located = places.filter(isLocated);
  const outdoor = located.filter(isOutdoor);
  const center = outdoor.length ? outdoor : located;
  const indoorShare = places.length ? 1 - places.filter(isOutdoor).length / places.length : 1;
  if (!center.length) {
    return { outdoor, around: [{ ...ORIGIN }], indoorShare, anchor: { ...ORIGIN }, anchorLabel: '士林' };
  }
  return {
    outdoor,
    around: center.map((p) => ({ lat: p.lat, lng: p.lng })),
    indoorShare,
    anchor: { lat: mean(center.map((p) => p.lat)), lng: mean(center.map((p) => p.lng)) },
    anchorLabel: center.length === 1 ? center[0].name : '原行程',
  };
}

export interface RainExclude {
  /** 那天行程已經有的地點 */
  placeIds?: ReadonlySet<number>;
  /** 跟這天有關、不再推的懶人包 */
  guideIds?: readonly number[];
}

/**
 * 能當備案的懶人包：半天或一天、室內為主、最遠一站離中心 15 公里內（候選要用 toCandidate(guide, anchor) 算 km）、
 * 不是這天的懶人包、不是每一站都去過或已經排在這天
 */
export function rainGuideOk(c: Candidate, exclude: RainExclude = {}): boolean {
  const g = c.guide;
  if (g.trip_key || (g.duration !== 'half' && g.duration !== 'day')) return false;
  if (c.km > B_GUIDE_KM || c.indoorShare < B_INDOOR_SHARE) return false;
  if (exclude.guideIds?.includes(g.id)) return false;
  // 有人按 👎 的站
  if (guideHasNope(g)) return false;
  const stops = g.stops.map((s) => s.place).filter(isLocated);
  return !stops.length || !stops.every((p) => isDone(p) || Boolean(exclude.placeIds?.has(p.id)));
}

/** 能當備案的懶人包，近的先 */
export function rainGuidePool(candidates: Candidate[], exclude: RainExclude = {}): Candidate[] {
  return candidates.filter((c) => rainGuideOk(c, exclude)).sort((a, b) => a.km - b.km);
}

export interface RainPlacePick {
  place: LocatedPlace;
  km: number;
}

/** 室內地點能不能當備案（不看距離） */
export function rainPlaceOk(p: Place, exclude: RainExclude = {}): p is LocatedPlace {
  return (
    isLocated(p) &&
    p.is_indoor === true &&
    B_PLACE_STATUSES.includes(p.status ?? '') &&
    B_PLACE_CATEGORIES.includes(p.category) &&
    !exclude.placeIds?.has(p.id) &&
    !isNoped(p)
  );
}

/**
 * 戶外站附近 3 公里內的室內地點，依推薦順序：提案中的先、再看距離，前面幾個分類盡量不重複。
 * 網頁取前 B_PICKS 個；LINE 照順序一個個看營業時間，沒開的跳過
 */
export function rainPlaceOrder(places: Place[], around: LatLng[], exclude: RainExclude = {}): RainPlacePick[] {
  const near = places
    .filter((p): p is LocatedPlace => rainPlaceOk(p, exclude))
    .map((place) => ({ place, km: Math.min(...around.map((o) => distanceKm(o, place))) }))
    .filter((x) => x.km <= B_PLACE_KM)
    .sort((a, b) => Number(b.place.status === 'proposed') - Number(a.place.status === 'proposed') || a.km - b.km);
  const seen = new Set<string>();
  const varied = [...near.filter((x) => !seen.has(x.place.category) && seen.add(x.place.category)), ...near];
  return [...new Map(varied.map((x) => [x.place.id, x])).values()];
}

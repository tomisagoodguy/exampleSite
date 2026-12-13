/**
 * 多站自動排順序＋順路推薦：只算距離，不查資料、不呼叫外部服務。
 * 距離用直線乘 ROAD_FACTOR 估路程；一日行程站數少，8 站以內直接試遍所有順序，保證最短。
 */
import { distanceKm } from './suggest.ts';

export interface LatLng {
  lat: number;
  lng: number;
}

/** 要排的一站；pin first／last 的站固定排在最前／最後（例如晚餐排最後） */
export interface RouteStop<T> {
  item: T;
  at: LatLng;
  pin?: 'first' | 'last';
}

export interface OrderedRoute<T> {
  stops: RouteStop<T>[];
  /** 估計路程（公里，已乘 ROAD_FACTOR）；有起點時含起點到第一站 */
  km: number;
}

/** 直線距離換算成大概的路程 */
export const ROAD_FACTOR = 1.3;
/** 這個路程以內算走路 */
export const WALK_KM = 1.2;
/** 試遍所有順序的上限（8! = 40320） */
const BRUTE_MAX = 8;

export const roadKm = (a: LatLng, b: LatLng) => distanceKm(a, b) * ROAD_FACTOR;

/** 兩站之間大概幾分鐘：近的用走的（每公里 15 分），遠的捷運公車或開車（等車 10 分＋時速 20 公里） */
export function legMinutes(km: number): number {
  if (km <= WALK_KM) return Math.max(3, Math.round(km * 15));
  return Math.round(10 + (km / 20) * 60);
}

export function legText(km: number): string {
  const min = legMinutes(km);
  return km <= WALK_KM ? `走路 ${min} 分` : `車程約 ${min} 分`;
}

function pathKm<T>(stops: RouteStop<T>[], start: LatLng | null): number {
  let total = 0;
  let prev = start;
  for (const s of stops) {
    if (prev) total += roadKm(prev, s.at);
    prev = s.at;
  }
  return total;
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])
  );
}

/** 最近鄰居先排一遍，再用 2-opt 把交叉的路線解開；站多時用 */
function heuristic<T>(stops: RouteStop<T>[], start: LatLng | null): RouteStop<T>[] {
  if (!stops.length) return [];
  const left = [...stops];
  const out: RouteStop<T>[] = [];
  let at = start ?? left[0].at;
  while (left.length) {
    let best = 0;
    left.forEach((s, i) => {
      if (roadKm(at, s.at) < roadKm(at, left[best].at)) best = i;
    });
    const [next] = left.splice(best, 1);
    out.push(next);
    at = next.at;
  }
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < out.length - 1; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const flipped = [...out.slice(0, i), ...out.slice(i, j + 1).reverse(), ...out.slice(j + 1)];
        if (pathKm(flipped, start) + 1e-9 < pathKm(out, start)) {
          out.splice(0, out.length, ...flipped);
          improved = true;
        }
      }
    }
  }
  return out;
}

const PIN_RANK = { first: 0, middle: 1, last: 2 } as const;
const pinRank = <T>(s: RouteStop<T>) => PIN_RANK[s.pin ?? 'middle'];

/**
 * 排出最順的走法（不繞回起點）。pin first 的站排最前、pin last 的排最後，中間的照最短排；
 * 給 start 時從那裡出發（例如目前位置），沒給就從第一站開始算。
 * 8 站以內試遍所有符合固定位置的順序；更多站時分段用近似解。
 */
export function orderStops<T>(stops: RouteStop<T>[], start: LatLng | null = null): OrderedRoute<T> {
  if (stops.length <= BRUTE_MAX) {
    let best = [...stops].sort((a, b) => pinRank(a) - pinRank(b));
    let bestKm = pathKm(best, start);
    for (const order of permutations(stops)) {
      if (order.some((s, i) => i && pinRank(order[i - 1]) > pinRank(s))) continue;
      const km = pathKm(order, start);
      if (km < bestKm - 1e-9) {
        best = order;
        bestKm = km;
      }
    }
    return { stops: best, km: bestKm };
  }
  const head = heuristic(stops.filter((s) => s.pin === 'first'), start);
  const headEnd = head.at(-1)?.at ?? start;
  const middle = stops.filter((s) => !s.pin);
  const mid = heuristic(middle, headEnd);
  const midEnd = mid.at(-1)?.at ?? headEnd;
  const last = stops.filter((s) => s.pin === 'last');
  const tail = heuristic(last, midEnd);
  const ordered = [...head, ...mid, ...tail];
  return { stops: ordered, km: pathKm(ordered, start) };
}

/** 照給的順序算路程，跟 orderStops 的結果比較用 */
export function routeKm<T>(stops: RouteStop<T>[], start: LatLng | null = null): number {
  return pathKm(stops, start);
}

export interface Detour<P> {
  place: P;
  /** 多繞的路程（公里） */
  extraKm: number;
  /** 插在第幾站之後（0＝第一站之前，只有有起點時會出現） */
  after: number;
}

/** 順路的門檻：多繞不超過這麼多公里，且不超過原本路程的一半（短路線不要為了順路變兩倍長） */
export const DETOUR_KM = 1.2;

/**
 * 路上順便可去的地點：每個候選找最省的插入位置，多繞的路程在門檻內才算。
 * 依多繞多少排序；同樣近的，score 高（例如在想做清單）的排前面。
 */
export function onTheWay<P extends LatLng & { id: number }>(
  route: LatLng[],
  candidates: P[],
  opts: { start?: LatLng | null; maxExtraKm?: number; limit?: number; score?: (p: P) => number; exclude?: Set<number> } = {}
): Detour<P>[] {
  const points = opts.start ? [opts.start, ...route] : route;
  if (!points.length) return [];
  const total = pathKm(points.map((at) => ({ item: null, at })), null);
  const limit = Math.min(opts.maxExtraKm ?? DETOUR_KM, Math.max(0.4, total / 2));
  const offset = opts.start ? 1 : 0;
  const found: Detour<P>[] = [];
  for (const place of candidates) {
    if (opts.exclude?.has(place.id)) continue;
    let best: { extra: number; after: number } | null = null;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[i + 1];
      // 最後一站之後也可以接，只算過去的距離
      const extra = b ? roadKm(a, place) + roadKm(place, b) - roadKm(a, b) : roadKm(a, place);
      if (!best || extra < best.extra) best = { extra, after: i + 1 - offset };
    }
    if (best && best.extra <= limit) found.push({ place, extraKm: best.extra, after: best.after });
  }
  const score = opts.score ?? (() => 0);
  // 每 200 公尺一級：同一級裡 score 高的先，再比誰繞得少
  const tier = (d: Detour<P>) => Math.floor(d.extraKm / 0.2);
  return found
    .sort((a, b) => tier(a) - tier(b) || score(b.place) - score(a.place) || a.extraKm - b.extraKm)
    .slice(0, opts.limit ?? 3);
}

/** 「多繞 300 公尺」「多繞 1.1 公里」 */
export function extraText(km: number): string {
  return km < 1 ? `多繞 ${Math.max(100, Math.round(km * 10) * 100)} 公尺` : `多繞 ${km.toFixed(1)} 公里`;
}

/** Google 地圖多站路線網址（最多 9 個中途點）；全程都走得到時用步行 */
export function directionsUrl(points: LatLng[], walking = false): string | null {
  if (points.length < 2) return null;
  const fmt = (p: LatLng) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
  const params = new URLSearchParams({
    api: '1',
    origin: fmt(points[0]),
    destination: fmt(points[points.length - 1]),
  });
  const mid = points.slice(1, -1).slice(0, 9);
  if (mid.length) params.set('waypoints', mid.map(fmt).join('|'));
  if (walking) params.set('travelmode', 'walking');
  return `https://www.google.com/maps/dir/?${params}`;
}

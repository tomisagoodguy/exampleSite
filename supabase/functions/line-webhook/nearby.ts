/**
 * 📍 附近有什麼：給一個位置，挑出附近的美食名單店、想做清單的地點、有經過附近的懶人包。
 * 純邏輯，不查資料、不 import 執行期的值；LINE（傳位置）與網頁（📍 附近有什麼）共用同一套門檻與排序。
 */

export interface NearPoint {
  lat: number;
  lng: number;
}

export interface NearPlace {
  id: number;
  name: string;
  category: string;
  lat: number | null;
  lng: number | null;
  status: string;
  /** 網頁連到 Google 地圖用；LINE 沒讀這欄 */
  address?: string | null;
  /** 縣市＋行政區，LINE 的地圖連結用（比完整地址短，整則訊息才不會超過 LINE 5000 字上限） */
  area?: string | null;
  liked_by?: string[] | null;
  reactions?: unknown;
}

export interface NearGuideStop {
  lat: number | null;
  lng: number | null;
}

export interface NearGuide {
  id: number;
  title: string;
  duration: string;
  stops: NearGuideStop[];
}

export interface NearListed {
  name: string;
  lat: number;
  lng: number;
  address: string | null;
  badges: string[];
  dishes: string | null;
  rank: number;
}

export interface Near<T> {
  item: T;
  km: number;
}

export interface NearbyPicks {
  food: Near<NearListed>[];
  /** 名單店的搜尋半徑（附近太少會放大） */
  foodKm: number;
  wish: Near<NearPlace>[];
  guides: Near<NearGuide>[];
  /** 這附近已經去過幾個 */
  doneCount: number;
}

/** 名單店先找 2 公里，少於 3 家放大到 6 公里（同 LINE「附近名店」） */
export const FOOD_KM = 2;
export const FOOD_WIDE_KM = 6;
export const WISH_KM = 3;
export const GUIDE_KM = 5;
const FOOD_MAX = 5;
const WISH_MAX = 5;
const GUIDE_MAX = 3;
const WISH_STATUS = new Set(['idea', 'proposed', 'confirmed']);

export function distanceKm(a: NearPoint, lat: number, lng: number): number {
  const rad = Math.PI / 180;
  return 6371 * rad * Math.hypot(lat - a.lat, (lng - a.lng) * Math.cos(a.lat * rad));
}

/** 查名單店用的框（南北東西） */
export function nearBox(at: NearPoint, radiusKm: number): { south: number; north: number; west: number; east: number } {
  const dLat = radiusKm / 111;
  const dLng = dLat / Math.cos((at.lat * Math.PI) / 180);
  return { south: at.lat - dLat, north: at.lat + dLat, west: at.lng - dLng, east: at.lng + dLng };
}

export function nearbyPicks(
  at: NearPoint,
  data: { listed: NearListed[]; places: NearPlace[]; guides: NearGuide[] },
): NearbyPicks {
  const shops = data.listed.map((item) => ({ item, km: distanceKm(at, item.lat, item.lng) }));
  let foodKm = FOOD_KM;
  let food = shops.filter((x) => x.km <= FOOD_KM);
  if (food.length < 3) {
    foodKm = FOOD_WIDE_KM;
    food = shops.filter((x) => x.km <= FOOD_WIDE_KM);
  }
  food = food.sort((a, b) => b.item.rank - a.item.rank || a.km - b.km).slice(0, FOOD_MAX);

  const located = data.places.flatMap((p) => (p.lat != null && p.lng != null ? [{ item: p, km: distanceKm(at, p.lat, p.lng) }] : []));
  // 有人按讚的同距離排前面；500 公尺內算同一圈
  const ring = (x: Near<NearPlace>) => Math.floor(x.km / 0.5);
  const wish = located
    .filter((x) => x.km <= WISH_KM && WISH_STATUS.has(x.item.status))
    .sort((a, b) => ring(a) - ring(b) || (b.item.liked_by?.length ?? 0) - (a.item.liked_by?.length ?? 0) || a.km - b.km)
    .slice(0, WISH_MAX);
  const doneCount = located.filter((x) => x.km <= WISH_KM && x.item.status === 'done').length;

  const guides = data.guides
    .filter((g) => g.duration !== 'multi')
    .flatMap((g) => {
      const d = Math.min(...g.stops.flatMap((s) => (s.lat != null && s.lng != null ? [distanceKm(at, s.lat, s.lng)] : [])));
      return Number.isFinite(d) && d <= GUIDE_KM ? [{ item: g, km: d }] : [];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, GUIDE_MAX);

  return { food, foodKm, wish, guides, doneCount };
}

export const distanceText = (d: number) => (d < 1 ? `${Math.max(50, Math.round(d * 20) * 50)} 公尺` : `${d.toFixed(1)} 公里`);

const CAT_EMOJI: Record<string, string> = {
  food: '🍜', cafe: '☕', shop: '🛍️', walk: '🚶', museum: '🏛️', diy: '🎨', scenery: '🏞️', stay: '🏨', quest: '🎯',
};
export const categoryEmoji = (c: string) => CAT_EMOJI[c] ?? '📍';

const mapsLink = (name: string, extra = '') =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${extra}`.trim())}`;

/** LINE 的文字版：三段，各段沒有就不寫；全空時說一聲 */
export function nearbyText(label: string, picks: NearbyPicks): string {
  const where = label === '目前位置' ? '你' : label;
  const lines: string[] = [`📍 ${where}附近有什麼`];
  if (picks.wish.length) {
    lines.push('', `📝 想做清單（${WISH_KM} 公里內）`);
    for (const { item, km } of picks.wish) {
      const likes = item.liked_by?.length ? `・👍 ${item.liked_by.join('、')}` : '';
      const plan = item.status === 'confirmed' ? '・📅 已排行程' : '';
      lines.push(`${categoryEmoji(item.category)} ${item.name}・${distanceText(km)}${likes}${plan}`, `   ${mapsLink(item.name, item.area ?? '')}`);
    }
  }
  if (picks.food.length) {
    lines.push('', `🏅 名單美食（${picks.foodKm} 公里內，名氣高的先）`);
    picks.food.forEach(({ item, km }, i) => {
      lines.push(`${i + 1}. ${item.name}・${distanceText(km)}`, `   ${item.badges.slice(0, 2).join('・')}${item.dishes ? `｜👍 ${item.dishes.slice(0, 24)}` : ''}`);
      lines.push(`   ${mapsLink(item.name, item.address ?? '')}`);
    });
  }
  if (picks.guides.length) {
    lines.push('', `📚 經過這附近的懶人包`);
    for (const { item, km } of picks.guides) lines.push(`・${item.title}（最近一站 ${distanceText(km)}）`);
  }
  if (lines.length === 1) {
    lines.push('', `${WISH_KM} 公里內還沒有想做清單的地點，也沒有米其林、必比登或 500 碗／盤／甜名單上的店`);
  }
  if (picks.doneCount) lines.push('', `🏁 這附近你們已經去過 ${picks.doneCount} 個地方`);
  return lines.join('\n');
}

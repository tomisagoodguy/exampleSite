/** 「找吃的」：用 Google 找附近的店，破關地圖存過的排前面。只推薦，不寫進資料庫 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { failureText, hoursOn, km, mapsAccess, nameMatch, searchText, type DayHours, type GooglePlace } from './hours.ts';
import { ORIGIN } from './suggest.ts';

export const FOOD = {
  cafe: { label: '☕ 咖啡廳', query: '咖啡廳' },
  hotpot: { label: '🍲 火鍋', query: '火鍋' },
  chinese: { label: '🥢 中式', query: '中式餐廳 台菜' },
  western: { label: '🍝 西式', query: '西式餐廳 義大利麵 排餐' },
  japanese: { label: '🍣 日式', query: '日式料理' },
  bbq: { label: '🍖 燒肉', query: '燒肉' },
  dessert: { label: '🍰 甜點', query: '甜點店' },
} as const;

export type FoodKind = keyof typeof FOOD;

/** 找哪一種、以哪裡為中心（n 是顯示用的地名）、哪一天（沒有就是今天）、從第幾家開始 */
export interface FoodStep {
  s: 'food';
  c: FoodKind;
  p: [lat: number, lng: number];
  n: string;
  d?: string;
  o: number;
}

export const foodNearHome = (c: FoodKind): FoodStep => ({ s: 'food', c, p: [ORIGIN.lat, ORIGIN.lng], n: '士林站', o: 0 });

/** Google 只查得到台灣附近的店；按鈕帶來的座標與 LINE 傳來的位置都先過這關 */
export const inTaiwan = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v[0] > 20 && v[0] < 27 && v[1] > 117 && v[1] < 123;

interface FoodPlace extends GooglePlace {
  id: string;
  rating?: number;
  userRatingCount?: number;
  primaryTypeDisplayName?: { text: string };
}

export interface Restaurant {
  name: string;
  /** Google 的店家類型；小地方沒有火鍋店時會找到別種餐廳，要讓人看得出來 */
  type: string | null;
  rating: number | null;
  reviews: number;
  km: number;
  hours: DayHours;
  saved: boolean;
  url: string;
}

export interface FoodResult {
  items: Restaurant[];
  date: string;
  today: boolean;
  /** 下一頁從第幾家開始；沒有更多就回 0 從頭輪 */
  next: number;
  total: number;
  notice: string | null;
}

export const FOOD_PAGE = 3;
/** 先找走得到的，太少才放大 */
const RADIUS_KM = [1.5, 5];
const SAVED_KM = 0.15;
const MIN_REVIEWS = 20;
/** 今天剩不到這麼久就打烊的不推薦 */
const CLOSING_MINUTES = 45;

function box([lat, lng]: [number, number], radius: number) {
  const dLat = radius / 111;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  return { south: lat - dLat, north: lat + dLat, west: lng - dLng, east: lng + dLng };
}

async function fetchSaved(db: SupabaseClient, area: ReturnType<typeof box>): Promise<{ name: string; lat: number; lng: number }[]> {
  const { data, error } = await db
    .from('dating_map_places')
    .select('name,lat,lng')
    .in('category', ['food', 'cafe'])
    .gte('lat', area.south).lte('lat', area.north)
    .gte('lng', area.west).lte('lng', area.east)
    .limit(500);
  if (error) {
    console.error('[line-webhook] 存過的店查詢失敗', error.message);
    return [];
  }
  return data ?? [];
}

/** 評論少的往平均拉，免得 5 顆星 3 則評論排第一 */
const score = (r: Restaurant) => ((r.rating ?? 0) * r.reviews + 4 * 100) / (r.reviews + 100) - r.km * 0.1;

function stillOpen(hours: DayHours, nowMinutes: number | null): boolean {
  if (hours.state === 'closed') return false;
  return hours.state !== 'open' || nowMinutes === null || hours.spans.some(([, end]) => end >= nowMinutes + CLOSING_MINUTES);
}

export async function findFood(db: SupabaseClient, step: FoodStep, now: Date = new Date()): Promise<FoodResult | { failure: string }> {
  const taipei = new Date(now.getTime() + 8 * 3600_000);
  const today = taipei.toISOString().slice(0, 10);
  // 舊卡片上的日期過了就看今天
  const date = step.d && step.d > today ? step.d : today;
  const nowMinutes = date === today ? taipei.getUTCHours() * 60 + taipei.getUTCMinutes() : null;
  const [lat, lng] = step.p;

  let found: Restaurant[] = [];
  for (const radius of RADIUS_KM) {
    const access = await mapsAccess(db, 1);
    if ('failure' in access) return access;
    const area = box(step.p, radius);
    let places: FoodPlace[];
    let saved: Awaited<ReturnType<typeof fetchSaved>>;
    try {
      [places, saved] = await Promise.all([
        searchText<FoodPlace>(access.key, {
          textQuery: FOOD[step.c].query,
          pageSize: 20,
          locationRestriction: {
            rectangle: {
              low: { latitude: area.south, longitude: area.west },
              high: { latitude: area.north, longitude: area.east },
            },
          },
        }, ['id', 'rating', 'userRatingCount', 'primaryTypeDisplayName']),
        fetchSaved(db, area),
      ]);
    } catch (err) {
      console.error('[line-webhook] 找吃的失敗', err instanceof Error ? err.message : 'unknown');
      return { failure: failureText(err) };
    }
    found = places.flatMap((p) => {
      if (!p.displayName || !p.location) return [];
      const at = { lat: p.location.latitude, lng: p.location.longitude };
      const name = p.displayName.text;
      const item: Restaurant = {
        name,
        type: p.primaryTypeDisplayName?.text ?? null,
        rating: p.rating ?? null,
        reviews: p.userRatingCount ?? 0,
        km: km({ lat, lng }, at.lat, at.lng),
        hours: hoursOn(p, date, today),
        saved: saved.some((s) => km(s, at.lat, at.lng) <= SAVED_KM && nameMatch(s.name, name) >= 0.5),
        url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${p.id}`,
      };
      return stillOpen(item.hours, nowMinutes) && (item.saved || item.reviews >= MIN_REVIEWS) ? [item] : [];
    });
    if (found.length >= FOOD_PAGE) break;
  }

  const order = (r: Restaurant) => (r.saved ? 10 : 0) + (r.hours.state === 'open' ? 1 : 0) + score(r);
  found.sort((a, b) => order(b) - order(a));
  const start = step.o < found.length ? step.o : 0;
  const next = start + FOOD_PAGE;
  return {
    items: found.slice(start, next),
    date,
    today: date === today,
    next: next < found.length ? next : 0,
    total: found.length,
    notice: step.o > 0 && start === 0 ? '附近的都看過了，從頭再輪一次' : null,
  };
}

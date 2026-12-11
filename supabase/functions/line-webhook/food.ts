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
  /** 從問定位的「士林站附近」點入時帶 1，順手清掉待定位的食物類型 */
  clr?: 1;
}

export interface SavedLocation {
  lat: number;
  lng: number;
  label: string;
}

const LABEL_CLIP = 16;
const GENERIC_TITLES = new Set(['位置資訊', '我的位置', '目前位置', 'Location', 'My Location', 'Pinned Location']);

export const roundCoord = (n: number) => Number(n.toFixed(5));

export function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
    typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180
  );
}

export const isInTaiwan = (lat: number, lng: number) => lat > 20 && lat < 27 && lng > 117 && lng < 123;

const clipLabel = (s: string, max = LABEL_CLIP) => {
  const chars = Array.from(s.trim());
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
};

/** 從 LINE location 訊息抽出精簡地名（16 字內），方便顯示與放進 postback */
export function locationLabel(title?: string | null, address?: string | null): string {
  const t = title?.trim() ?? '';
  if (t && !GENERIC_TITLES.has(t)) return clipLabel(t);

  let addr = (address ?? '').trim().replaceAll('臺', '台');
  if (!addr) return '目前位置';
  addr = addr
    .replace(/^\d{3,6}\s*台灣\s*/, '')
    .replace(/^(?:中華民國\s*)?台灣\s*/, '')
    .replace(/^\d{3,6}\s+/, '')
    .replace(/\d+(?:之\d+)?號.*$/, '')
    .trim();
  // 去掉開頭縣市（若後面還有區與路名），讓卡片標題更精簡
  const withoutCity = addr.replace(/^[\u4e00-\u9fff]{2}[縣市](?=[\u4e00-\u9fff]{1,4}[區鄉鎮市].+)/, '');
  return withoutCity ? clipLabel(withoutCity) : addr ? clipLabel(addr) : '目前位置';
}

export const foodAt = (c: FoodKind, p: [number, number], n: string, clr?: 1): FoodStep => ({
  s: 'food',
  c,
  p: [roundCoord(p[0]), roundCoord(p[1])],
  n: clipLabel(n),
  o: 0,
  ...(clr ? { clr } : {}),
});

export const foodNearHome = (c: FoodKind, clr?: 1): FoodStep => foodAt(c, [ORIGIN.lat, ORIGIN.lng], '士林站', clr);

/** 讀取操作者 30 分鐘內分享過的定位；查不到或失敗回 null */
export async function getSavedLocation(db: SupabaseClient, actor: string): Promise<SavedLocation | null> {
  const { data, error } = await db.rpc('dating_map_line_get_location', { p_actor: actor });
  if (error) {
    console.error('[line-webhook] 讀取近期定位失敗', error.message);
    return null;
  }
  const row = (data as { lat?: number; lng?: number; label?: string }[] | null)?.[0];
  if (!row || !isValidCoord(row.lat, row.lng)) return null;
  return { lat: row.lat!, lng: row.lng!, label: clipLabel(row.label || '目前位置') };
}

/** 儲存定位並回傳（同時消費）5 分鐘內的待找食物類型 */
export async function setSavedLocation(
  db: SupabaseClient,
  actor: string,
  loc: SavedLocation
): Promise<{ ok: boolean; pending: FoodKind | null }> {
  const { data, error } = await db.rpc('dating_map_line_set_location', {
    p_actor: actor,
    p_lat: roundCoord(loc.lat),
    p_lng: roundCoord(loc.lng),
    p_label: clipLabel(loc.label || '目前位置'),
  });
  if (error) {
    console.error('[line-webhook] 儲存定位失敗', error.message);
    return { ok: false, pending: null };
  }
  const raw = (data as { pending_kind?: string | null }[] | null)?.[0]?.pending_kind ?? null;
  const pending = raw && Object.hasOwn(FOOD, raw) ? (raw as FoodKind) : null;
  return { ok: true, pending };
}

/** 記錄或清除待定位的食物類型（5 分鐘內傳位置會直接查該類型） */
export async function setPendingFood(db: SupabaseClient, actor: string, kind: FoodKind | null): Promise<void> {
  const { error } = await db.rpc('dating_map_line_set_pending_food', {
    p_actor: actor,
    p_kind: kind,
  });
  if (error) console.error('[line-webhook] 更新待找類型失敗', error.message);
}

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
        }, ['id', 'rating', 'userRatingCount', 'primaryTypeDisplayName'], isInTaiwan(lat, lng) ? 'TW' : null),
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

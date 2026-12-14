/** 「找吃的」：用 Google 找附近的店，並融合破關地圖與 Google Maps 個人收藏。只推薦，不寫進資料庫 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  failureText,
  hoursOn,
  km,
  mapsAccess,
  nameMatch,
  sameSpotMatch,
  searchText,
  type DayHours,
  type GooglePlace,
} from './hours.ts';
import { ORIGIN } from './suggest.ts';
import { fetchListed, matchListed, type ListedShop } from './foodlists.ts';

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

export type PriceTier = 'low' | 'mid' | 'high';

export const PRICE_TIER: Record<PriceTier, { label: string; short: string; levels: readonly string[] }> = {
  low: { label: '💵 平價', short: '平價', levels: ['PRICE_LEVEL_INEXPENSIVE'] },
  mid: { label: '💰 中價', short: '中價', levels: ['PRICE_LEVEL_MODERATE'] },
  high: { label: '🥂 偏高', short: '偏高', levels: ['PRICE_LEVEL_EXPENSIVE', 'PRICE_LEVEL_VERY_EXPENSIVE'] },
};

/** 找哪一種、以哪裡為中心（n 是顯示用的地名）、哪一天（沒有就是今天）、從第幾家開始、價位（不限省略） */
export interface FoodStep {
  s: 'food';
  c: FoodKind;
  p: [lat: number, lng: number];
  n: string;
  d?: string;
  o: number;
  pr?: PriceTier;
  /** 從問定位的「士林站附近」點入時帶 1，順手清掉待定位的食物類型 */
  clr?: 1;
}

export type PendingMode = 'food' | 'mid' | 'rnd' | 'midrnd';

export interface PendingFood {
  mode: PendingMode;
  kind?: FoodKind;
  price?: PriceTier;
}

export interface SavedLocation {
  lat: number;
  lng: number;
  label: string;
}

export interface ActorLocation extends SavedLocation {
  actor: string;
  locAt: string;
}

export type MidpointResult =
  | { status: 'none' }
  | { status: 'need_other'; mine: ActorLocation }
  | { status: 'need_self'; other: ActorLocation }
  | { status: 'too_far'; mine: ActorLocation; other: ActorLocation; km: number }
  | {
      status: 'ok';
      lat: number;
      lng: number;
      label: string;
      mine: ActorLocation;
      other: ActorLocation;
      halfKm: number;
      totalKm: number;
      note: string;
    };

const MIDPOINT_MAX_KM = 100;
const MIDPOINT_WINDOW_MIN = 60;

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

export const foodAt = (c: FoodKind, p: [number, number], n: string, clr?: 1, pr?: PriceTier): FoodStep => ({
  s: 'food',
  c,
  p: [roundCoord(p[0]), roundCoord(p[1])],
  n: clipLabel(n),
  o: 0,
  ...(pr ? { pr } : {}),
  ...(clr ? { clr } : {}),
});

export const foodNearHome = (c: FoodKind, clr?: 1, pr?: PriceTier): FoodStep =>
  foodAt(c, [ORIGIN.lat, ORIGIN.lng], '士林站', clr, pr);

/**
 * 編碼進 pending_kind（最長 mr:japanese:high 16 字，不超過資料庫 20 字限制）
 * - food: {kind} 或 {kind}:{price}（向下相容既有資料）
 * - mid: m / m:{kind} / m:{kind}:{price}
 * - rnd: r / r:{price} / r:{kind} / r:{kind}:{price}
 * - midrnd: mr / mr:{price} / mr:{kind} / mr:{kind}:{price}
 */
export function encodePendingFood(pending: PendingFood): string | null {
  const { mode, kind, price } = pending;
  if (mode === 'food') {
    if (!kind) return null;
    return price ? `${kind}:${price}` : kind;
  }
  const prefix = mode === 'mid' ? 'm' : mode === 'rnd' ? 'r' : 'mr';
  return [prefix, kind, price].filter(Boolean).join(':');
}

export function decodePendingFood(raw: string | null | undefined): PendingFood | null {
  if (!raw) return null;
  const parts = raw.trim().split(':').filter(Boolean);
  if (!parts.length) return null;

  const first = parts[0];
  if (first === 'm' || first === 'r' || first === 'mr') {
    const mode: PendingMode = first === 'm' ? 'mid' : first === 'r' ? 'rnd' : 'midrnd';
    let kind: FoodKind | undefined;
    let price: PriceTier | undefined;
    for (const part of parts.slice(1)) {
      if (!kind && Object.hasOwn(FOOD, part)) kind = part as FoodKind;
      else if (!price && Object.hasOwn(PRICE_TIER, part)) price = part as PriceTier;
    }
    return { mode, ...(kind ? { kind } : {}), ...(price ? { price } : {}) };
  }

  // 既有格式：{kind} 或 {kind}:{price}
  if (!Object.hasOwn(FOOD, first)) return null;
  const kind = first as FoodKind;
  const second = parts[1];
  const price = second && Object.hasOwn(PRICE_TIER, second) ? (second as PriceTier) : undefined;
  return { mode: 'food', kind, ...(price ? { price } : {}) };
}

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

/** 讀取所有成員近期定位（預設 60 分鐘內），供兩人中間點計算 */
export async function getRecentLocations(
  db: SupabaseClient,
  windowMinutes = MIDPOINT_WINDOW_MIN
): Promise<ActorLocation[]> {
  const { data, error } = await db.rpc('dating_map_line_get_all_locations', {
    p_window_minutes: windowMinutes,
  });
  if (error) {
    console.error('[line-webhook] 讀取多人定位失敗', error.message);
    return [];
  }
  const rows = (data as { actor?: string; lat?: number; lng?: number; label?: string; loc_at?: string }[] | null) ?? [];
  return rows.flatMap((row) =>
    row.actor && isValidCoord(row.lat, row.lng)
      ? [
          {
            actor: row.actor,
            lat: row.lat!,
            lng: row.lng!,
            label: clipLabel(row.label || '目前位置'),
            locAt: row.loc_at ?? '',
          },
        ]
      : []
  );
}

/** 依兩位成員近期定位計算地理中點；缺一人或距離過遠回傳明確狀態 */
export function computeMidpoint(actor: string, locations: ActorLocation[]): MidpointResult {
  const mine = locations.find((l) => l.actor === actor);
  const other = locations.find((l) => l.actor !== actor);
  if (!mine && !other) return { status: 'none' };
  if (mine && !other) return { status: 'need_other', mine };
  if (!mine && other) return { status: 'need_self', other };

  const totalKm = km(mine!, other!.lat, other!.lng);
  if (totalKm > MIDPOINT_MAX_KM) {
    return { status: 'too_far', mine: mine!, other: other!, km: totalKm };
  }

  const lat = roundCoord((mine!.lat + other!.lat) / 2);
  const lng = roundCoord((mine!.lng + other!.lng) / 2);
  const halfKm = totalKm / 2;
  const distDesc = halfKm < 0.5 ? '兩人就在附近' : `各約 ${halfKm.toFixed(1)} 公里`;
  const note = `${mine!.actor}（${mine!.label}）× ${other!.actor}（${other!.label}）・${distDesc}`;
  return {
    status: 'ok',
    lat,
    lng,
    label: '兩人中間',
    mine: mine!,
    other: other!,
    halfKm,
    totalKm,
    note,
  };
}

/** 儲存定位並回傳（同時消費）5 分鐘內的待找意圖 */
export async function setSavedLocation(
  db: SupabaseClient,
  actor: string,
  loc: SavedLocation
): Promise<{ ok: boolean; pending: PendingFood | null }> {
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
  return { ok: true, pending: decodePendingFood(raw) };
}

/** 記錄或清除待定位的找吃的／中間點／盲抽意圖（5 分鐘內傳位置會直接接續） */
export async function setPendingFood(
  db: SupabaseClient,
  actor: string,
  pending: PendingFood | null
): Promise<void> {
  const encoded = pending ? encodePendingFood(pending) : null;
  const { error } = await db.rpc('dating_map_line_set_pending_food', {
    p_actor: actor,
    p_kind: encoded,
  });
  if (error) console.error('[line-webhook] 更新待找類型失敗', error.message);
}

interface GoogleMoney {
  currencyCode?: string;
  units?: string;
}

interface FoodPlace extends GooglePlace {
  id: string;
  rating?: number;
  userRatingCount?: number;
  primaryTypeDisplayName?: { text: string };
  priceLevel?: string;
  priceRange?: { startPrice?: GoogleMoney; endPrice?: GoogleMoney };
}

export interface Restaurant {
  name: string;
  /** Google 的店家類型；小地方沒有火鍋店時會找到別種餐廳，要讓人看得出來 */
  type: string | null;
  /** 優先顯示 Google 人均區間（如 $200–400），否則退回價位符號（$–$$$$） */
  price: string | null;
  rating: number | null;
  reviews: number;
  km: number;
  hours: DayHours;
  saved: boolean;
  /** 破關地圖（dating_map_places）有存過 */
  inDatingMap: boolean;
  /** Google Maps 個人收藏（dating_map_google_saved）命中的清單名（優先非預設清單） */
  googleLists: string[];
  /** 美食名單徽章（🌟 米其林一星、🍽️ 必比登、🥣 500碗 3 碗…），分數高的先；不在名單上是空陣列 */
  listBadges: string[];
  /** 名單分數（view dating_map_food_list_spots.rank），不在名單上是 0 */
  listRank: number;
  url: string;
}

interface SavedPlaceRow {
  name: string;
  lat: number;
  lng: number;
}

interface GoogleSavedRow {
  name: string;
  lat: number;
  lng: number;
  list_names: string[] | null;
  food_kinds: string[] | null;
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

export const FOOD_PAGE = 5;
/** 先找走得到的，太少才放大 */
const RADIUS_KM = [1.5, 5];
const SAVED_KM = 0.15;
const SAME_SPOT_KM = 0.1;
const EXTRA_SAVED_KM = 0.25;
/** 沒排進 Google 前 20 名的近距離同類收藏，每次最多補查幾家以控管 API 配額 */
const EXTRA_SAVED_MAX = 3;
/** 同類型但沒排進 Google 前 20 名的名單店，每次最多補查幾家 */
const EXTRA_LISTED_MAX = 2;
const MIN_REVIEWS = 20;
/** 今天剩不到這麼久就打烊的不推薦 */
const CLOSING_MINUTES = 45;
const FOOD_FIELDS = ['id', 'rating', 'userRatingCount', 'primaryTypeDisplayName', 'priceLevel', 'priceRange'];
const GENERIC_GOOGLE_LISTS = new Set([
  '想去的地方',
  '喜愛地點',
  '已加星號的地點',
  '最愛',
  'Want to go',
  'Favorites',
  'Favorite places',
  'Starred places',
]);

const PRICE_SYMBOL: Record<string, string> = {
  PRICE_LEVEL_FREE: '免費',
  PRICE_LEVEL_INEXPENSIVE: '$',
  PRICE_LEVEL_MODERATE: '$$',
  PRICE_LEVEL_EXPENSIVE: '$$$',
  PRICE_LEVEL_VERY_EXPENSIVE: '$$$$',
};

const parseUnits = (m?: GoogleMoney): number | null => {
  if (!m?.units) return null;
  const n = Number(m.units);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

/** 優先用 Google 人均區間（如 $200–400），沒有就用 $–$$$$ */
export function formatPrice(
  range?: { startPrice?: GoogleMoney; endPrice?: GoogleMoney },
  level?: string
): string | null {
  const start = parseUnits(range?.startPrice);
  const end = parseUnits(range?.endPrice);
  if (start != null || end != null) {
    const cur = range?.startPrice?.currencyCode ?? range?.endPrice?.currencyCode ?? 'TWD';
    const prefix = cur === 'TWD' ? '$' : `${cur} `;
    const fmt = (n: number) => n.toLocaleString('en-US');
    if (start != null && end != null) return `${prefix}${fmt(start)}–${fmt(end)}`;
    if (start != null) return `${prefix}${fmt(start)}+`;
    return `${prefix}${fmt(end!)} 以下`;
  }
  return level && Object.hasOwn(PRICE_SYMBOL, level) ? PRICE_SYMBOL[level] : null;
}

function box([lat, lng]: [number, number], radius: number) {
  const dLat = radius / 111;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  return { south: lat - dLat, north: lat + dLat, west: lng - dLng, east: lng + dLng };
}

async function fetchSaved(db: SupabaseClient, area: ReturnType<typeof box>): Promise<SavedPlaceRow[]> {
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
  return (data ?? []) as SavedPlaceRow[];
}

async function fetchGoogleSaved(db: SupabaseClient, area: ReturnType<typeof box>): Promise<GoogleSavedRow[]> {
  const { data, error } = await db
    .from('dating_map_google_saved')
    .select('name,lat,lng,list_names,food_kinds')
    .gte('lat', area.south).lte('lat', area.north)
    .gte('lng', area.west).lte('lng', area.east)
    .limit(500);
  if (error) {
    console.error('[line-webhook] Google 收藏查詢失敗', error.message);
    return [];
  }
  return (data ?? []) as GoogleSavedRow[];
}

function matchesSaved(saved: { name: string; lat: number; lng: number }, name: string, at: { lat: number; lng: number }): boolean {
  const away = km(saved, at.lat, at.lng);
  if (away <= SAVED_KM && nameMatch(saved.name, name) >= 0.5) return true;
  return away <= SAME_SPOT_KM && sameSpotMatch(saved.name, name);
}

/** 優先呈現自訂分類清單名，預設清單（如「想去的地方」）放後面 */
function pickDisplayLists(raw: string[] | null | undefined): string[] {
  if (!raw?.length) return [];
  const unique = [...new Set(raw.map((s) => s.trim()).filter(Boolean))];
  const custom = unique.filter((s) => !GENERIC_GOOGLE_LISTS.has(s));
  const generic = unique.filter((s) => GENERIC_GOOGLE_LISTS.has(s));
  return [...custom, ...generic];
}

function pickExtraMatch(target: { name: string; lat: number; lng: number }, candidates: FoodPlace[]): FoodPlace | null {
  const near = candidates.flatMap((place) => {
    if (!place.displayName || !place.location) return [];
    const away = km(target, place.location.latitude, place.location.longitude);
    return away <= EXTRA_SAVED_KM ? [{ place, away, name: place.displayName.text }] : [];
  });
  return (
    near.find((p) => nameMatch(target.name, p.name) >= 0.5) ??
    near.find((p) => p.away <= SAME_SPOT_KM && sameSpotMatch(target.name, p.name))
  )?.place ?? null;
}

/** 評論少的往平均拉，免得 5 顆星 3 則評論排第一 */
const score = (r: Restaurant) => ((r.rating ?? 0) * r.reviews + 4 * 100) / (r.reviews + 100) - r.km * 0.1;

function stillOpen(hours: DayHours, nowMinutes: number | null): boolean {
  if (hours.state === 'closed') return false;
  return hours.state !== 'open' || nowMinutes === null || hours.spans.some(([, end]) => end >= nowMinutes + CLOSING_MINUTES);
}

function toRestaurant(
  p: FoodPlace,
  origin: { lat: number; lng: number },
  date: string,
  today: string,
  datingMapSaved: SavedPlaceRow[],
  googleSaved: GoogleSavedRow[],
  listed: ListedShop[],
  forcedGoogle?: GoogleSavedRow,
  forcedListed?: ListedShop
): Restaurant | null {
  if (!p.displayName || !p.location) return null;
  const at = { lat: p.location.latitude, lng: p.location.longitude };
  const name = p.displayName.text;
  const inDatingMap = datingMapSaved.some((s) => matchesSaved(s, name, at));
  const googleHit = forcedGoogle ?? googleSaved.find((g) => matchesSaved(g, name, at));
  const googleLists = pickDisplayLists(googleHit?.list_names);
  const listHit = forcedListed ?? matchListed(listed, name, at);
  return {
    name,
    type: p.primaryTypeDisplayName?.text ?? null,
    price: formatPrice(p.priceRange, p.priceLevel),
    rating: p.rating ?? null,
    reviews: p.userRatingCount ?? 0,
    km: km(origin, at.lat, at.lng),
    hours: hoursOn(p, date, today),
    saved: inDatingMap || googleLists.length > 0,
    inDatingMap,
    googleLists,
    listBadges: listHit?.badges ?? [],
    listRank: listHit?.rank ?? 0,
    url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${p.id}`,
  };
}

export async function findFood(
  db: SupabaseClient,
  step: FoodStep,
  now: Date = new Date(),
  pageSize: number = FOOD_PAGE
): Promise<FoodResult | { failure: string }> {
  const taipei = new Date(now.getTime() + 8 * 3600_000);
  const today = taipei.toISOString().slice(0, 10);
  // 舊卡片上的日期過了就看今天
  const date = step.d && step.d > today ? step.d : today;
  const nowMinutes = date === today ? taipei.getUTCHours() * 60 + taipei.getUTCMinutes() : null;
  const [lat, lng] = step.p;
  const origin = { lat, lng };
  const regionCode = isInTaiwan(lat, lng) ? 'TW' : null;
  // 跨半徑放大時避免對同一家收藏重複消耗 Google Places 配額
  const extraLookupCache = new Map<string, FoodPlace | null>();

  let found: Restaurant[] = [];
  for (const radius of RADIUS_KM) {
    const access = await mapsAccess(db, 1);
    if ('failure' in access) return access;
    const area = box(step.p, radius);
    let places: FoodPlace[];
    let saved: SavedPlaceRow[];
    let googleSaved: GoogleSavedRow[];
    let listed: ListedShop[];
    try {
      [places, saved, googleSaved, listed] = await Promise.all([
        searchText<FoodPlace>(access.key, {
          textQuery: FOOD[step.c].query,
          pageSize: 20,
          ...(step.pr ? { priceLevels: [...PRICE_TIER[step.pr].levels] } : {}),
          locationRestriction: {
            rectangle: {
              low: { latitude: area.south, longitude: area.west },
              high: { latitude: area.north, longitude: area.east },
            },
          },
        }, FOOD_FIELDS, regionCode),
        fetchSaved(db, area),
        fetchGoogleSaved(db, area),
        fetchListed(db, area),
      ]);
    } catch (err) {
      console.error('[line-webhook] 找吃的失敗', err instanceof Error ? err.message : 'unknown');
      return { failure: failureText(err) };
    }

    const seenIds = new Set<string>();
    found = places.flatMap((p) => {
      const item = toRestaurant(p, origin, date, today, saved, googleSaved, listed);
      if (!item) return [];
      seenIds.add(p.id);
      return stillOpen(item.hours, nowMinutes) && (item.saved || item.listRank > 0 || item.reviews >= MIN_REVIEWS) ? [item] : [];
    });

    // 收藏優先融合：把同類型但沒排進 Google 前 20 名的近距離收藏店補查營業時間後納入候選
    const notInGoogle = (row: { name: string; lat: number; lng: number }) =>
      !places.some((p) => p.displayName && p.location && matchesSaved(row, p.displayName.text, { lat: p.location.latitude, lng: p.location.longitude }));
    const savedExtras = googleSaved
      .filter((g) => g.food_kinds?.includes(step.c))
      .map((g) => ({ row: g, away: km(origin, g.lat, g.lng) }))
      .filter((x) => x.away <= radius)
      .filter((x) => notInGoogle(x.row))
      .sort((a, b) => a.away - b.away)
      .slice(0, EXTRA_SAVED_MAX)
      .map((x) => x.row);
    // 名單店：同類型、在範圍內、Google 前 20 名沒有的，分數高的先補查
    const listedExtras = listed
      .filter((l) => l.food_kinds.includes(step.c))
      .filter((l) => km(origin, l.lat, l.lng) <= radius)
      .filter((l) => notInGoogle(l))
      .filter((l) => !savedExtras.some((g) => matchesSaved(g, l.name, l)))
      .sort((a, b) => b.rank - a.rank)
      .slice(0, EXTRA_LISTED_MAX);
    const extraCandidates: { name: string; lat: number; lng: number }[] = [...savedExtras, ...listedExtras];

    const cacheKey = (g: { name: string; lat: number; lng: number }) => `${g.name}@${g.lat.toFixed(4)},${g.lng.toFixed(4)}`;
    const toFetch = extraCandidates.filter((g) => !extraLookupCache.has(cacheKey(g)));
    if (toFetch.length) {
      const extraAccess = await mapsAccess(db, toFetch.length);
      if (!('failure' in extraAccess)) {
        const settled = await Promise.allSettled(
          toFetch.map((g) =>
            searchText<FoodPlace>(
              extraAccess.key,
              {
                textQuery: g.name,
                pageSize: 3,
                locationBias: { circle: { center: { latitude: g.lat, longitude: g.lng }, radius: 300 } },
              },
              FOOD_FIELDS,
              regionCode
            ).then((cands) => pickExtraMatch(g, cands))
          )
        );
        settled.forEach((res, idx) => {
          const key = cacheKey(toFetch[idx]);
          if (res.status === 'fulfilled') extraLookupCache.set(key, res.value);
          else console.error('[line-webhook] 收藏店補查失敗', res.reason instanceof Error ? res.reason.message : 'unknown');
        });
      }
    }

    for (const g of extraCandidates) {
      const matched = extraLookupCache.get(cacheKey(g));
      if (!matched || seenIds.has(matched.id)) continue;
      if (step.pr && (!matched.priceLevel || !PRICE_TIER[step.pr].levels.includes(matched.priceLevel))) continue;
      const isSaved = savedExtras.includes(g as GoogleSavedRow);
      const item = toRestaurant(
        matched, origin, date, today, saved, googleSaved, listed,
        isSaved ? (g as GoogleSavedRow) : undefined,
        isSaved ? undefined : (g as ListedShop)
      );
      if (!item || !stillOpen(item.hours, nowMinutes)) continue;
      seenIds.add(matched.id);
      found.push(item);
    }

    if (found.length >= FOOD_PAGE) break;
  }

  const savedBoost = (r: Restaurant) =>
    r.inDatingMap && r.googleLists.length > 0 ? 12 : r.inDatingMap ? 11 : r.googleLists.length > 0 ? 10 : 0;
  // 名單店排在一般店前面（自己存過的仍最前），名氣越高越前面
  const listBoost = (r: Restaurant) => (r.listRank > 0 ? 8 + r.listRank / 50 : 0);
  const order = (r: Restaurant) => savedBoost(r) + listBoost(r) + (r.hours.state === 'open' ? 1 : 0) + score(r);
  found.sort((a, b) => order(b) - order(a));
  const start = step.o < found.length ? step.o : 0;
  const next = start + pageSize;
  return {
    items: found.slice(start, next),
    date,
    today: date === today,
    next: next < found.length ? next : 0,
    total: found.length,
    notice: step.o > 0 && start === 0 ? '附近的都看過了，從頭再輪一次' : null,
  };
}

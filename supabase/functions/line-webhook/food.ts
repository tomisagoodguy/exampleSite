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
  spansText,
  type DayHours,
  type GooglePlace,
} from './hours.ts';
import { ORIGIN } from './suggest.ts';
import { isNoped } from './reactions.ts';
import { boxAround, fetchListed, matchListed, type ListedShop } from './foodlists.ts';

import {
  EXPERT,
  FOOD,
  PRICE_TIER,
  fitBoost,
  fitText,
  isFoodKind,
  isListPick,
  isPriceTier,
  NEAR_LIST_KM,
  NEAR_LIST_MAX,
  openFit,
  placeUrl,
  resolveWhen,
  shopSearchUrl,
  taipeiClock,
  type FoodKind,
  type ListKey,
  type ListPick,
  type Meal,
  type OpenFit,
  type PriceTier,
  type When,
} from './foodrules.ts';

export { FOOD, PRICE_TIER, type FoodKind, type ListKey, type ListPick, type Meal, type PriceTier };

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
  /** 早午晚餐：選了就看那一餐的時間有沒有開，沒選就看現在 */
  m?: Meal;
  /** 只找美食名單上的店：某一份（米其林、必比登、500碗…），或 'expert' 六份一起；有這個就不看 c */
  l?: ListPick;
}

export type PendingMode = 'food' | 'mid' | 'rnd' | 'midrnd' | 'list' | 'ask';

export interface PendingFood {
  mode: PendingMode;
  kind?: FoodKind;
  price?: PriceTier;
  list?: ListPick;
  meal?: Meal;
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

export const foodAt = (
  c: FoodKind,
  p: [number, number],
  n: string,
  clr?: 1,
  pr?: PriceTier,
  l?: ListPick,
  m?: Meal
): FoodStep => ({
  s: 'food',
  c,
  p: [roundCoord(p[0]), roundCoord(p[1])],
  n: clipLabel(n),
  o: 0,
  ...(pr ? { pr } : {}),
  ...(clr ? { clr } : {}),
  ...(l ? { l } : {}),
  ...(m ? { m } : {}),
});

export const foodNearHome = (c: FoodKind, clr?: 1, pr?: PriceTier, l?: ListPick, m?: Meal): FoodStep =>
  foodAt(c, [ORIGIN.lat, ORIGIN.lng], '士林站', clr, pr, l, m);

/** 餐別在 pending_kind 裡用一碼，避開 breakfast/night 跟食物種類撞名，也守住 20 字上限 */
const MEAL_CODE: Record<Meal, string> = { breakfast: '@b', lunch: '@l', tea: '@t', dinner: '@d', night: '@n' };
const CODE_MEAL = Object.fromEntries(Object.entries(MEAL_CODE).map(([m, c]) => [c, m])) as Record<string, Meal>;

/**
 * 編碼進 pending_kind（最長 mr:breakfast:high:@b 20 字，不超過資料庫 20 字限制）
 * - food: {kind} 或 {kind}:{price}（向下相容既有資料），可再帶 :@{餐別}
 * - mid: m / m:{kind} / m:{kind}:{price}
 * - rnd: r / r:{price} / r:{kind} / r:{kind}:{price}，可再帶 :@{餐別}
 * - midrnd: mr / mr:{price} / mr:{kind} / mr:{kind}:{price}
 * - list: l:{名單}
 * - ask: a 或 a:@{餐別}（「早餐去哪吃」還沒選種類）
 */
export function encodePendingFood(pending: PendingFood): string | null {
  const { mode, kind, price, list, meal } = pending;
  const m = meal ? MEAL_CODE[meal] : undefined;
  if (mode === 'list') return list ? `l:${list}` : null;
  if (mode === 'ask') return ['a', m].filter(Boolean).join(':');
  if (mode === 'food') {
    if (!kind) return null;
    return [kind, price, m].filter(Boolean).join(':');
  }
  const prefix = mode === 'mid' ? 'm' : mode === 'rnd' ? 'r' : 'mr';
  return [prefix, kind, price, m].filter(Boolean).join(':');
}

export function decodePendingFood(raw: string | null | undefined): PendingFood | null {
  if (!raw) return null;
  const parts = raw.trim().split(':').filter(Boolean);
  if (!parts.length) return null;
  const mealPart = parts.find((p) => Object.hasOwn(CODE_MEAL, p));
  const meal = mealPart ? CODE_MEAL[mealPart] : undefined;
  const withMeal = meal ? { meal } : {};

  const first = parts[0];
  if (first === 'l') return isListPick(parts[1]) ? { mode: 'list', list: parts[1] } : null;
  if (first === 'a') return { mode: 'ask', ...withMeal };
  if (first === 'm' || first === 'r' || first === 'mr') {
    const mode: PendingMode = first === 'm' ? 'mid' : first === 'r' ? 'rnd' : 'midrnd';
    let kind: FoodKind | undefined;
    let price: PriceTier | undefined;
    for (const part of parts.slice(1)) {
      if (!kind && isFoodKind(part)) kind = part;
      else if (!price && isPriceTier(part)) price = part;
    }
    return { mode, ...(kind ? { kind } : {}), ...(price ? { price } : {}), ...withMeal };
  }

  // 既有格式：{kind} 或 {kind}:{price}
  if (!isFoodKind(first)) return null;
  const kind = first;
  const second = parts[1];
  const price = isPriceTier(second) ? second : undefined;
  return { mode: 'food', kind, ...(price ? { price } : {}), ...withMeal };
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
  /** 在要去的那個時間（現在或選的那一餐）有沒有開 */
  fit: OpenFit;
  saved: boolean;
  /** 破關地圖（dating_map_places）有存過 */
  inDatingMap: boolean;
  /** Google Maps 個人收藏（dating_map_google_saved）命中的清單名（優先非預設清單） */
  googleLists: string[];
  /** 美食名單徽章（🌟 米其林一星、🍽️ 必比登、🥣 500碗 3 碗…），分數高的先；不在名單上是空陣列 */
  listBadges: string[];
  /** 名單分數（view dating_map_food_list_spots.rank），不在名單上是 0 */
  listRank: number;
  /** Google 地圖連結：有地點代碼開那家店，沒有用店名＋地址查 */
  url: string;
}

interface SavedPlaceRow {
  name: string;
  lat: number;
  lng: number;
  category?: string;
  /** 表情投票；有 👎 的店不推 */
  reactions?: unknown;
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
  /** 拿哪個時間檢查有沒有開（現在，或選的那一餐） */
  when: When;
  /** 查的時候台北的今天，卡片寫「今天／明天」用 */
  todayDate: string;
  /** 只找名單店時是哪份名單（'expert'＝六份一起） */
  list?: ListPick;
  /** 一般找吃的：附近 1 公里內、這頁沒列到的專家名單店（最多 3 家），不另外查 Google */
  nearListed: NearListed[];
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

export async function fetchSaved(db: SupabaseClient, area: ReturnType<typeof box>): Promise<SavedPlaceRow[]> {
  const { data, error } = await db
    .from('dating_map_places')
    .select('name,lat,lng,category,reactions')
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

export async function fetchGoogleSaved(db: SupabaseClient, area: ReturnType<typeof box>): Promise<GoogleSavedRow[]> {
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

export function matchesSaved(saved: { name: string; lat: number; lng: number }, name: string, at: { lat: number; lng: number }): boolean {
  const away = km(saved, at.lat, at.lng);
  if (away <= SAVED_KM && nameMatch(saved.name, name) >= 0.5) return true;
  return away <= SAME_SPOT_KM && sameSpotMatch(saved.name, name);
}

/** 優先呈現自訂分類清單名，預設清單（如「想去的地方」）放後面 */
export function pickDisplayLists(raw: string[] | null | undefined): string[] {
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

function toRestaurant(
  p: FoodPlace,
  origin: { lat: number; lng: number },
  when: When,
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
  const hits = datingMapSaved.filter((s) => matchesSaved(s, name, at));
  // 破關地圖上有人按 👎 的店：找吃的、盲抽都不推
  if (hits.some((s) => isNoped(s))) return null;
  const inDatingMap = hits.length > 0;
  const googleHit = forcedGoogle ?? googleSaved.find((g) => matchesSaved(g, name, at));
  const googleLists = pickDisplayLists(googleHit?.list_names);
  const listHit = forcedListed ?? matchListed(listed, name, at);
  const hours = hoursOn(p, when.date, today);
  // 名單店在資料庫已經連好破關地圖地點和 Google 收藏：這附近沒對到時也算，兩邊顯示一樣
  const linkedInMap = inDatingMap || listHit?.place_id != null;
  const linkedLists = googleLists.length ? googleLists : pickDisplayLists(listHit?.google_lists);
  return {
    name,
    type: p.primaryTypeDisplayName?.text ?? null,
    price: formatPrice(p.priceRange, p.priceLevel),
    rating: p.rating ?? null,
    reviews: p.userRatingCount ?? 0,
    km: km(origin, at.lat, at.lng),
    hours,
    fit: openFit(hours, when),
    saved: linkedInMap || linkedLists.length > 0,
    inDatingMap: linkedInMap,
    googleLists: linkedLists,
    listBadges: listHit?.badges ?? [],
    listRank: listHit?.rank ?? 0,
    url: placeUrl(name, p.id),
  };
}

export async function findFood(
  db: SupabaseClient,
  step: FoodStep,
  now: Date = new Date(),
  pageSize: number = FOOD_PAGE
): Promise<FoodResult | { failure: string }> {
  if (step.l) return findListedFood(db, step, now, pageSize);
  const today = taipeiClock(now).date;
  // 舊卡片上的日期過了就看今天；凌晨的宵夜拿前一天的營業時間
  const when = resolveWhen(now, step.m, step.d);
  const date = when.date;
  const [lat, lng] = step.p;
  const origin = { lat, lng };
  const regionCode = isInTaiwan(lat, lng) ? 'TW' : null;
  // 跨半徑放大時避免對同一家收藏重複消耗 Google Places 配額
  const extraLookupCache = new Map<string, FoodPlace | null>();

  let found: Restaurant[] = [];
  /** 最後一輪查到的名單店，拿來找「附近也有」 */
  let lastListed: ListedShop[] = [];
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
    lastListed = listed;

    const seenIds = new Set<string>();
    found = places.flatMap((p) => {
      const item = toRestaurant(p, origin, when, today, saved, googleSaved, listed);
      if (!item) return [];
      seenIds.add(p.id);
      return item.fit.fit !== 'no' && (item.saved || item.listRank > 0 || item.reviews >= MIN_REVIEWS) ? [item] : [];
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
        matched, origin, when, today, saved, googleSaved, listed,
        isSaved ? (g as GoogleSavedRow) : undefined,
        isSaved ? undefined : (g as ListedShop)
      );
      if (!item || item.fit.fit === 'no') continue;
      seenIds.add(matched.id);
      found.push(item);
    }

    if (found.filter((r) => r.fit.fit === 'open').length >= FOOD_PAGE) break;
  }

  const savedBoost = (r: Restaurant) =>
    r.inDatingMap && r.googleLists.length > 0 ? 12 : r.inDatingMap ? 11 : r.googleLists.length > 0 ? 10 : 0;
  // 名單店排在一般店前面（自己存過的仍最前），名氣越高越前面
  const listBoost = (r: Restaurant) => (r.listRank > 0 ? 8 + r.listRank / 50 : 0);
  // 營業狀態壓過收藏與名單：現在有開的一定排在快打烊、沒寫營業時間的前面
  const order = (r: Restaurant) => fitBoost(r.fit) * 20 + savedBoost(r) + listBoost(r) + score(r);
  found.sort((a, b) => order(b) - order(a));
  const result = page(found, step, pageSize, when, today);
  const nearListed = await nearListedFor(db, lastListed, result.items, step.c, origin, when, today, now);
  return { ...result, nearListed };
}

// ───────────── 附近也有專家名單店 ─────────────

export interface NearListed {
  name: string;
  /** 最有名的那個徽章，例如「🍽️ 必比登」 */
  badge: string;
  km: number;
  /** 營業時間有查過才有：「🟢 現在有開・11:00–21:00」；沒查過是 null，不亂猜 */
  hours: string | null;
  url: string;
}

/**
 * 從已經查到的名單店挑 NEAR_LIST_KM 內、這一頁沒列到的，最多 NEAR_LIST_MAX 家：
 * 同類的先、再來名氣高、再來近。只讀營業時間快取，不另外花 Google 額度；
 * 快取說那個時間沒開的不列，沒查過的照列但不寫營業時間
 */
export function pickNearListed(
  listed: ListedShop[],
  shown: { name: string; listRank: number }[],
  kind: FoodKind,
  origin: { lat: number; lng: number },
  limit = NEAR_LIST_MAX * 3
): { shop: ListedShop; away: number }[] {
  const shownNames = shown.filter((r) => r.listRank > 0).map((r) => r.name);
  return listed
    .map((shop) => ({ shop, away: km(origin, shop.lat, shop.lng) }))
    .filter((x) => x.away <= NEAR_LIST_KM)
    .filter((x) => !shownNames.some((n) => nameMatch(x.shop.name, n) >= 0.5 || sameSpotMatch(x.shop.name, n)))
    .sort(
      (a, b) =>
        Number(b.shop.food_kinds.includes(kind)) - Number(a.shop.food_kinds.includes(kind)) ||
        b.shop.rank - a.shop.rank ||
        a.away - b.away
    )
    .slice(0, limit);
}

async function nearListedFor(
  db: SupabaseClient,
  listed: ListedShop[],
  shown: Restaurant[],
  kind: FoodKind,
  origin: { lat: number; lng: number },
  when: When,
  today: string,
  now: Date
): Promise<NearListed[]> {
  const picks = pickNearListed(listed, shown, kind, origin);
  if (!picks.length) return [];
  const ids = picks.flatMap((x) => (x.shop.id != null ? [x.shop.id] : []));
  const cache = await readShopGoogle(db, ids);
  const out: NearListed[] = [];
  for (const { shop } of picks) {
    if (out.length >= NEAR_LIST_MAX) break;
    const row = shop.id != null ? cache.get(shop.id) : undefined;
    const known = row?.place && isFresh(row, now) ? row.place : null;
    const r = listedRestaurant(shop, known, origin, when, today);
    if (known && r.fit.fit === 'no') continue;
    out.push({
      name: shop.name,
      badge: shop.badges[0] ?? EXPERT.label,
      km: r.km,
      hours: known && r.fit.fit !== 'unknown' ? fitText(r.fit, when, r.hours.state === 'open' ? spansText(r.hours.spans) : null) : null,
      url: r.url,
    });
  }
  return out;
}

function page(found: Restaurant[], step: FoodStep, pageSize: number, when: When, today: string, list?: ListPick): FoodResult {
  const start = step.o < found.length ? step.o : 0;
  const next = start + pageSize;
  return {
    items: found.slice(start, next),
    date: when.date,
    today: when.date === today,
    when,
    todayDate: today,
    ...(list ? { list } : {}),
    next: next < found.length ? next : 0,
    total: found.length,
    notice: step.o > 0 && start === 0 ? '附近的都看過了，從頭再輪一次' : null,
    nearListed: [],
  };
}

// ───────────── 只找某份名單上的店 ─────────────

/** 名單店先在近的範圍找，不夠再放大 */
const LIST_RADIUS_KM = [2, 6, 20];
/** 一次最多幫幾家名單店查 Google（營業時間、評分），查過的存起來 */
const LIST_LOOKUP_MAX = 6;
/** 查到的營業時間存 30 天、Google 找不到的 14 天後再試 */
const FOUND_TTL_DAYS = 30;
const MISSING_TTL_DAYS = 14;

interface ShopGoogleRow {
  shop_id: number;
  google_id: string | null;
  place: FoodPlace | null;
  checked_at: string;
}

export async function readShopGoogle(db: SupabaseClient, ids: number[]): Promise<Map<number, ShopGoogleRow>> {
  if (!ids.length) return new Map();
  const { data, error } = await db.from('dating_map_food_shop_google').select('shop_id,google_id,place,checked_at').in('shop_id', ids);
  if (error) {
    // 表還沒建：當作都沒查過，照樣去 Google 查，只是不會存
    console.error('[line-webhook] 名單店營業時間快取讀取失敗', error.message);
    return new Map();
  }
  return new Map(((data ?? []) as ShopGoogleRow[]).map((r) => [r.shop_id, r]));
}

async function saveShopGoogle(db: SupabaseClient, rows: { shop_id: number; google_id: string | null; place: FoodPlace | null }[]): Promise<void> {
  if (!rows.length) return;
  const { error } = await db.rpc('dating_map_save_food_shop_google', { p_rows: rows });
  if (error) console.error('[line-webhook] 名單店營業時間快取寫入失敗', error.message);
}

export function isFresh(row: Pick<ShopGoogleRow, 'place' | 'checked_at'> | undefined, now: Date): boolean {
  if (!row) return false;
  const days = (now.getTime() - Date.parse(row.checked_at)) / 86_400_000;
  return days < (row.place ? FOUND_TTL_DAYS : MISSING_TTL_DAYS);
}

/** 存起來的只留平常的營業時間：currentOpeningHours 是那一週的實際時間，存久了會錯 */
export function cacheablePlace(p: FoodPlace): FoodPlace {
  const { currentOpeningHours: _skip, ...rest } = p;
  return rest;
}

/** 名單店 → Google 的那一家：名單座標附近、店名像 */
async function lookupShop(key: string, shop: ListedShop, regionCode: string | null): Promise<FoodPlace | null> {
  const cands = await searchText<FoodPlace>(
    key,
    { textQuery: shop.name, pageSize: 3, locationBias: { circle: { center: { latitude: shop.lat, longitude: shop.lng }, radius: 300 } } },
    FOOD_FIELDS,
    regionCode
  );
  return pickExtraMatch(shop, cands);
}

/** 名單店排序：近的、有名的先（名氣每 10 分約等於近 1 公里） */
const listOrder = (shop: ListedShop, away: number) => shop.rank / 10 - away;

export function listedRestaurant(shop: ListedShop, place: FoodPlace | null, origin: { lat: number; lng: number }, when: When, today: string): Restaurant {
  const hours: DayHours = place ? hoursOn(place, when.date, today) : { state: 'unknown' };
  return {
    name: shop.name,
    type: place?.primaryTypeDisplayName?.text ?? shop.cuisine ?? null,
    price: place ? formatPrice(place.priceRange, place.priceLevel) : null,
    rating: place?.rating ?? null,
    reviews: place?.userRatingCount ?? 0,
    km: km(origin, shop.lat, shop.lng),
    hours,
    fit: openFit(hours, when),
    saved: shop.place_id != null || (shop.google_lists?.length ?? 0) > 0,
    inDatingMap: shop.place_id != null,
    googleLists: pickDisplayLists(shop.google_lists),
    listBadges: shop.badges,
    listRank: shop.rank,
    url: place?.id ? placeUrl(shop.name, place.id) : shopSearchUrl(shop.name, shop.address),
  };
}

async function findListedFood(db: SupabaseClient, step: FoodStep, now: Date, pageSize: number): Promise<FoodResult | { failure: string }> {
  const list = step.l!;
  const today = taipeiClock(now).date;
  const when = resolveWhen(now, step.m, step.d);
  const origin = { lat: step.p[0], lng: step.p[1] };
  const regionCode = isInTaiwan(origin.lat, origin.lng) ? 'TW' : null;
  const want = step.o + pageSize;

  let near: { shop: ListedShop; away: number }[] = [];
  for (const radius of LIST_RADIUS_KM) {
    const shops = await fetchListed(db, boxAround(origin, radius), 300, list);
    near = shops
      .map((shop) => ({ shop, away: km(origin, shop.lat, shop.lng) }))
      .filter((x) => x.away <= radius && x.shop.id != null);
    if (near.length >= want * 2) break;
  }
  near.sort((a, b) => listOrder(b.shop, b.away) - listOrder(a.shop, a.away));
  // 只看前面幾家：營業時間要一家一家查，看太多會用掉 Google 額度
  const pool = near.slice(0, Math.max(want * 2, 10));
  const cache = await readShopGoogle(db, pool.map((x) => x.shop.id!));
  const stale = pool.filter((x) => !isFresh(cache.get(x.shop.id!), now)).slice(0, LIST_LOOKUP_MAX);

  let notice: string | null = null;
  const checked = new Set(pool.filter((x) => isFresh(cache.get(x.shop.id!), now)).map((x) => x.shop.id!));
  if (stale.length) {
    const access = await mapsAccess(db, stale.length);
    if ('failure' in access) {
      notice = `${access.failure}，有幾家的營業時間沒查到`;
    } else {
      const settled = await Promise.allSettled(stale.map((x) => lookupShop(access.key, x.shop, regionCode)));
      const rows: { shop_id: number; google_id: string | null; place: FoodPlace | null }[] = [];
      settled.forEach((res, i) => {
        const id = stale[i].shop.id!;
        if (res.status === 'rejected') {
          console.error('[line-webhook] 名單店查營業時間失敗', res.reason instanceof Error ? res.reason.message : 'unknown');
          return;
        }
        const place = res.value ? cacheablePlace(res.value) : null;
        rows.push({ shop_id: id, google_id: res.value?.id ?? null, place });
        // 這次查到的用完整資料（含這週國定假日的實際時間）
        cache.set(id, { shop_id: id, google_id: res.value?.id ?? null, place: res.value, checked_at: now.toISOString() });
        checked.add(id);
      });
      await saveShopGoogle(db, rows);
    }
  }

  // 沒查過營業時間的先不推，除非這次是 Google 不能查（那就照推、標營業時間沒查到）
  const found = pool
    .filter((x) => checked.has(x.shop.id!) || notice)
    .map((x) => listedRestaurant(x.shop, cache.get(x.shop.id!)?.place ?? null, origin, when, today))
    .filter((r) => r.fit.fit !== 'no')
    .sort((a, b) => fitBoost(b.fit) * 20 + b.listRank / 10 - b.km - (fitBoost(a.fit) * 20 + a.listRank / 10 - a.km));
  const result = page(found, step, pageSize, when, today, list);
  return notice && !result.notice ? { ...result, notice } : result;
}

/**
 * 美食名單（米其林、必比登、黃仁勳吃過、500碗／500盤／500甜）：讀 view dating_map_food_list_spots。
 * 只讀不寫；view 還沒建或讀不到時一律當沒有名單，其他功能照常。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { km, nameMatch, sameSpotMatch } from './hours.ts';
import { shopSearchUrl } from './foodrules.ts';

export interface ListedShop {
  name: string;
  lat: number;
  lng: number;
  address: string | null;
  area: string | null;
  badges: string[];
  dishes: string | null;
  rank: number;
  food_kinds: string[];
  /** 下面幾個是「去哪吃」選名單時用的；舊的呼叫端不一定有 */
  id?: number;
  list_keys?: string[];
  cuisine?: string | null;
  place_id?: number | null;
  /** 這家店在 Google 收藏的哪些清單（資料庫匯入時就連好，跟破關地圖地點的連結一樣） */
  google_lists?: string[];
}

export interface Box {
  south: number;
  north: number;
  west: number;
  east: number;
}

const LIST_COLUMNS = 'id,name,lat,lng,address,area,badges,dishes,rank,food_kinds,list_keys,cuisine,place_id,google_lists';
/** 名單店跟 Google 店是同一家：150 公尺內店名像，或 100 公尺內是簡稱／分店名 */
const MATCH_KM = 0.15;
const SAME_SPOT_KM = 0.1;

export function boxAround(at: { lat: number; lng: number }, radiusKm: number): Box {
  const dLat = radiusKm / 111;
  const dLng = dLat / Math.cos((at.lat * Math.PI) / 180);
  return { south: at.lat - dLat, north: at.lat + dLat, west: at.lng - dLng, east: at.lng + dLng };
}

/** 一個框裡有座標的名單店（最多 limit 家，分數高的先）；給 list 就只要那份名單上的（'expert' 是全部） */
export async function fetchListed(db: SupabaseClient, area: Box, limit = 500, list?: string): Promise<ListedShop[]> {
  let query = db
    .from('dating_map_food_list_spots')
    .select(LIST_COLUMNS)
    .not('lat', 'is', null)
    .gte('lat', area.south).lte('lat', area.north)
    .gte('lng', area.west).lte('lng', area.east);
  // 'expert'＝六份名單一起看，不篩
  if (list && list !== 'expert') query = query.contains('list_keys', [list]);
  const { data, error } = await query.order('rank', { ascending: false }).limit(limit);
  if (error) {
    console.error('[line-webhook] 美食名單查詢失敗', error.message);
    return [];
  }
  return ((data ?? []) as ListedShop[]).map((r) => ({
    ...r,
    badges: r.badges ?? [],
    food_kinds: r.food_kinds ?? [],
    list_keys: r.list_keys ?? [],
    google_lists: r.google_lists ?? [],
  }));
}

/** Google 的這家店是不是名單上的店；同時符合好幾家取分數最高的 */
export function matchListed(listed: ListedShop[], name: string, at: { lat: number; lng: number }): ListedShop | null {
  let best: ListedShop | null = null;
  for (const shop of listed) {
    const away = km(shop, at.lat, at.lng);
    const hit = (away <= MATCH_KM && nameMatch(shop.name, name) >= 0.5) || (away <= SAME_SPOT_KM && sameSpotMatch(shop.name, name));
    if (hit && (!best || shop.rank > best.rank)) best = shop;
  }
  return best;
}

/** 徽章最多 n 個，用「・」接起來 */
export const badgeLine = (badges: string[], n = 2): string => badges.slice(0, n).join('・');

const meters = (d: number) => (d < 1 ? `${Math.max(50, Math.round(d * 20) * 50)} 公尺` : `${d.toFixed(1)} 公里`);

export interface NearShop {
  shop: ListedShop;
  km: number;
}

/** 離某點 radiusKm 內的名單店：分數高的先，同分近的先 */
export function nearest(listed: ListedShop[], at: { lat: number; lng: number }, radiusKm: number, limit: number): NearShop[] {
  return listed
    .map((shop) => ({ shop, km: km(at, shop.lat, shop.lng) }))
    .filter((x) => x.km <= radiusKm)
    .sort((a, b) => b.shop.rank - a.shop.rank || a.km - b.km)
    .slice(0, limit);
}

export const mapsUrl = (shop: ListedShop) => shopSearchUrl(shop.name, shop.address);

/** 「附近名店」：只讀資料庫、不用 Google 配額。找不到或名單還沒匯入就說一聲 */
export async function listedNearText(
  db: SupabaseClient,
  at: { lat: number; lng: number },
  label: string,
  radiusKm = 2,
  limit = 8
): Promise<{ text: string; count: number }> {
  let listed = await fetchListed(db, boxAround(at, radiusKm));
  let radius = radiusKm;
  if (listed.length < 3) {
    radius = radiusKm * 3;
    listed = await fetchListed(db, boxAround(at, radius));
  }
  const near = nearest(listed, at, radius, limit);
  if (!near.length) return { text: `🏅 ${label}附近 ${radius} 公里內沒有米其林、必比登或 500 碗／盤／甜名單上的店`, count: 0 };
  const lines = [`🏅 ${label}附近的名單美食（${radius} 公里內，名氣高的先）`];
  near.forEach(({ shop, km: d }, i) => {
    lines.push('', `${i + 1}. ${shop.name}・${meters(d)}`, badgeLine(shop.badges, 3));
    if (shop.dishes) lines.push(`👍 ${shop.dishes.slice(0, 40)}`);
    lines.push(mapsUrl(shop));
  });
  lines.push(
    '',
    '這份不看營業時間；打「米其林」「必比登」「500碗」「500盤」「500甜」可以只看那份名單現在有開的店',
    '名單來自米其林指南、500輯與黃仁勳美食地圖整理'
  );
  return { text: lines.join('\n'), count: near.length };
}

/** 懶人包或行程每站附近（radiusKm 內）分數最高的名單店，每站最多 perStop 家、整條最多 total 家，同一家不重複 */
export async function listedNearStops(
  db: SupabaseClient,
  stops: { lat: number | null; lng: number | null }[],
  radiusKm = 0.8,
  perStop = 1,
  total = 5
): Promise<Map<number, NearShop[]>> {
  const pts = stops.flatMap((s, i) => (s.lat != null && s.lng != null ? [{ i, lat: s.lat, lng: s.lng }] : []));
  const out = new Map<number, NearShop[]>();
  if (!pts.length) return out;
  const pad = radiusKm / 111;
  const area: Box = {
    south: Math.min(...pts.map((p) => p.lat)) - pad,
    north: Math.max(...pts.map((p) => p.lat)) + pad,
    west: Math.min(...pts.map((p) => p.lng)) - pad * 1.2,
    east: Math.max(...pts.map((p) => p.lng)) + pad * 1.2,
  };
  // 跨縣市的多日路線框很大，分數高的先取 500 家就夠
  const listed = await fetchListed(db, area);
  if (!listed.length) return out;
  const used = new Set<string>();
  let count = 0;
  for (const p of pts) {
    if (count >= total) break;
    const picks = nearest(listed.filter((s) => !used.has(s.name)), p, radiusKm, perStop);
    if (!picks.length) continue;
    picks.forEach((x) => used.add(x.shop.name));
    out.set(p.i, picks);
    count += picks.length;
  }
  return out;
}

/** 一站附近的名單店寫成一行：「🍜 附近名單：阿明豬心冬粉（必比登）300 公尺」 */
export const nearLine = (picks: NearShop[]): string =>
  `🍜 附近名單：${picks.map(({ shop, km: d }) => `${shop.name}（${badgeLine(shop.badges, 1).replace(/^\p{Extended_Pictographic}️?\s*/u, '')}）${meters(d)}`).join('、')}`;

/**
 * 破關地圖地點在美食名單上的徽章（名單店匯入時已用 place_id 連好地點，見 #42）：給誠實提醒判斷要不要訂位、排隊。
 * 只查吃的、喝的；沒連到或查失敗就是空的，不讓整則回覆失敗
 */
export async function badgesByPlace(db: SupabaseClient, places: { id: number; category: string }[]): Promise<Map<number, string[]>> {
  const ids = [...new Set(places.filter((p) => p.category === 'food' || p.category === 'cafe').map((p) => p.id))];
  const out = new Map<number, string[]>();
  if (!ids.length) return out;
  const { data, error } = await db.from('dating_map_food_list_spots').select('place_id,badges').in('place_id', ids);
  if (error) {
    console.error('[line-webhook] 名單徽章查詢失敗', error.message);
    return out;
  }
  for (const row of (data ?? []) as { place_id: number | null; badges: string[] | null }[]) {
    if (row.place_id == null || !row.badges?.length) continue;
    out.set(row.place_id, [...new Set([...(out.get(row.place_id) ?? []), ...row.badges])]);
  }
  return out;
}

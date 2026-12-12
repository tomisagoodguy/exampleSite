/** 雙北／北北基近期活動：文化部 Open Data 同步、資料庫查詢排序與 LINE 繪本風卡片 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { distanceKm, ORIGIN, shiftDate, weekendDates } from './suggest.ts';
import { todayInTaipei } from './parse.ts';

export type EventCategory = 'all' | 'exhibition' | 'market' | 'season' | 'music';
export type RealEventCategory = Exclude<EventCategory, 'all'>;

export interface EventStep {
  s: 'ev';
  c: EventCategory;
  /** wknd 表示只看這週末進行中的活動 */
  w?: 'wknd';
  /** 1 表示只看室內（下雨備案） */
  in?: 1;
  /** 1 表示只看免費 */
  fr?: 1;
  /** 分頁偏移量 */
  o: number;
}

export interface EventRow {
  id: number;
  source: 'iculture' | 'curated' | 'manual';
  external_id: string;
  title: string;
  category: RealEventCategory;
  start_date: string;
  end_date: string;
  area: string | null;
  venue: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean;
  is_free: boolean;
  cost: string | null;
  summary: string | null;
  url: string | null;
  featured: boolean;
}

export interface EventQuickButton {
  label: string;
  data: EventStep;
}

type Flex = Record<string, unknown>;
type EventMessage = { type: 'text'; text: string } | { type: 'flex'; altText: string; contents: Flex };

export interface EventReply {
  message: EventMessage;
  buttons: EventQuickButton[];
}

export const EVENT_CATEGORY_META: Record<EventCategory, { label: string; short: string; emoji: string }> = {
  all: { label: '🎪 全部活動', short: '全部活動', emoji: '🎪' },
  exhibition: { label: '🖼️ 展覽快閃', short: '展覽快閃', emoji: '🖼️' },
  market: { label: '🛍️ 市集', short: '市集', emoji: '🛍️' },
  season: { label: '🌸 花季限定', short: '花季限定', emoji: '🌸' },
  music: { label: '🎵 演出講座', short: '演出講座', emoji: '🎵' },
};

const EVENT_PAGE = 5;
const SYNC_HORIZON_DAYS = 45;
const MUSIC_HORIZON_DAYS = 21;
const MUSIC_MAX = 25;
const FETCH_TIMEOUT_MS = 18_000;

/** 破關地圖白天的日系繪本色（與 cards.ts 一致） */
const C = {
  paper: '#FFFCF6',
  ink: '#3E3A39',
  soft: '#6F6764',
  line: '#E6DDD0',
  sky: '#DDEFF5',
  yellow: '#FFE39A',
  green: '#D5E8CF',
  coral: '#B8432F',
  coralBg: '#FBE3DC',
  link: '#1F6E8C',
};

const clip = (s: string, max: number) =>
  Array.from(s).length > max ? `${Array.from(s).slice(0, max - 1).join('')}…` : s;

const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  return Math.round((tb - ta) / 86_400_000);
}

function safeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    return new URL(trimmed).toString();
  } catch {
    try {
      return new URL(encodeURI(trimmed)).toString();
    } catch {
      return null;
    }
  }
}

function mapUrlForEvent(ev: EventRow): string | null {
  if (ev.lat != null && ev.lng != null) {
    return `https://maps.google.com/?q=${ev.lat.toFixed(5)},${ev.lng.toFixed(5)}`;
  }
  const q = [ev.venue, ev.address].filter(Boolean).join(' ').trim();
  return q ? `https://maps.google.com/?q=${encodeURIComponent(q)}` : null;
}

export function isEventStep(data: unknown): data is EventStep {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.s !== 'ev') return false;
  if (!Object.hasOwn(EVENT_CATEGORY_META, String(d.c))) return false;
  if (d.w !== undefined && d.w !== 'wknd') return false;
  if (d.in !== undefined && d.in !== 1) return false;
  if (d.fr !== undefined && d.fr !== 1) return false;
  return Number.isInteger(d.o) && (d.o as number) >= 0;
}

// ─── 文化部全國藝文活動 Open Data 同步 ───

interface CultureShowInfo {
  time?: string;
  endTime?: string;
  location?: string;
  locationName?: string;
  onSales?: string;
  price?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
}

interface CultureItem {
  UID?: string;
  title?: string;
  category?: string;
  showInfo?: CultureShowInfo[];
  descriptionFilterHtml?: string;
  webSales?: string;
  sourceWebPromote?: string;
  startDate?: string;
  endDate?: string;
  hitRate?: number;
}

const NORTH_RE = /(?:臺北|台北|新北|基隆)/;
const AREA_RE = /(臺北市|台北市|新北市|基隆市)([^\s\d,，、()（）]{1,3}區)?/;
const ONLINE_RE = /線上展|線上攝影展|線上直播|線上講座|線上課程|網路活動|雲端展/;
const MARKET_RE = /市集|擺攤|手作市集|文創市集|蚤物|跳蚤市場|夜市祭/;
const SEASON_RE = /花季|花展|櫻花|杜鵑|繡球|海芋|落羽松|鬱金香|燈會|燈節|耶誕|聖誕|跨年|煙火|藝術節|文化節|嘉年華/;
const EXHIBITION_RE = /特展|個展|聯展|美展|攝影展|常設展|展覽|快閃|pop-?up|主題展|特賣/i;
const OUTDOOR_RE = /公園|廣場|河濱|老街|步道|戶外|植物園|官邸|市集|花季|燈會|燈節|音樂祭|碼頭|夜市|海邊|園區戶外|親水|農場/;

function parseSlashDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const m = /(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/.exec(raw);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

function parseCoord(latRaw: string | number | null | undefined, lngRaw: string | number | null | undefined): { lat: number; lng: number } | null {
  if (latRaw == null || lngRaw == null || latRaw === '' || lngRaw === '') return null;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // 合理範圍檢查：台灣本島＋離島附近（避免來源把經緯度填反或填 0）
  if (lat < 21.5 || lat > 26.5 || lng < 118 || lng > 123) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

function extractArea(text: string): string | null {
  const m = AREA_RE.exec(text);
  if (!m) return null;
  return `${m[1].replace('臺', '台')}${m[2] ?? ''}`;
}

function formatPrice(raw: string | undefined, onSales: string | undefined): { isFree: boolean; cost: string | null } {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return onSales === 'Y' ? { isFree: false, cost: '需購票' } : { isFree: true, cost: '免費入場' };
  }
  if (/免費|自由入場|免票|0元/.test(cleaned) && onSales !== 'Y') {
    return { isFree: true, cost: clip(cleaned, 40) };
  }
  // 文化部常出現「300,500,800,1200,1500」這類逗號分隔數字，簡化為區間
  if (/^[\d,;\s元NT$]+$/i.test(cleaned)) {
    const nums = [...cleaned.matchAll(/\d+/g)].map((m) => Number(m[0])).filter((n) => n > 0 && n < 100_000);
    if (nums.length === 1) return { isFree: false, cost: `$${nums[0]}` };
    if (nums.length > 1) {
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      return { isFree: false, cost: min === max ? `$${min}` : `$${min}–$${max}` };
    }
  }
  return { isFree: /免費|自由入場/.test(cleaned), cost: clip(cleaned, 40) };
}

function inferCategory(sourceCat: number, title: string, desc: string): RealEventCategory {
  const text = `${title} ${desc.slice(0, 120)}`;
  if (MARKET_RE.test(text)) return 'market';
  if (SEASON_RE.test(text)) return 'season';
  if (sourceCat === 6 || EXHIBITION_RE.test(title)) return 'exhibition';
  return 'music';
}

function cleanSummary(raw: string | undefined): string | null {
  if (!raw) return null;
  const plain = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain ? clip(plain, 220) : null;
}

interface SyncItem {
  external_id: string;
  title: string;
  category: RealEventCategory;
  start_date: string;
  end_date: string;
  area: string | null;
  venue: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean;
  is_free: boolean;
  cost: string | null;
  summary: string | null;
  url: string | null;
  featured: boolean;
  _rank: number;
}

async function fetchCultureCategory(cat: number): Promise<CultureItem[]> {
  const url = `https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=${cat}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AdventureMapBot/1.0)', Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as CultureItem[]) : [];
  } catch (err) {
    console.error(`[events] 抓取文化部 cat=${cat} 失敗`, err instanceof Error ? err.message : 'unknown');
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function normalizeCultureItems(items: CultureItem[], sourceCat: number, today: string): SyncItem[] {
  const horizon = shiftDate(today, sourceCat === 1 ? MUSIC_HORIZON_DAYS : SYNC_HORIZON_DAYS);
  const out: SyncItem[] = [];

  for (const item of items) {
    const uid = item.UID?.trim();
    const title = item.title?.replace(/\s+/g, ' ').trim();
    if (!uid || !title) continue;
    if (ONLINE_RE.test(title)) continue;

    const shows = (item.showInfo ?? []).filter((s) =>
      NORTH_RE.test(`${s.location ?? ''} ${s.locationName ?? ''}`)
    );
    if (!shows.length) continue;

    // 優先選未來還有場次、且有座標的那一場
    const showDates = shows
      .map((s) => ({
        show: s,
        start: parseSlashDate(s.time),
        end: parseSlashDate(s.endTime) ?? parseSlashDate(s.time),
      }))
      .filter((x) => !x.end || x.end >= today);

    const picked =
      showDates.find((x) => parseCoord(x.show.latitude, x.show.longitude) != null)?.show ??
      showDates[0]?.show ??
      shows[0];

    const allStarts = showDates.map((x) => x.start).filter((x): x is string => Boolean(x));
    const allEnds = showDates.map((x) => x.end).filter((x): x is string => Boolean(x));
    const startDate =
      parseSlashDate(item.startDate) ?? (allStarts.length ? allStarts.sort()[0] : null);
    const endDate =
      parseSlashDate(item.endDate) ?? (allEnds.length ? allEnds.sort().at(-1)! : startDate);

    if (!startDate || !endDate || endDate < today || startDate > horizon) continue;

    const venue = picked.locationName?.replace(/\s+/g, ' ').trim() || null;
    const address = picked.location?.replace(/\s+/g, ' ').trim() || null;
    const area = extractArea(`${address ?? ''} ${venue ?? ''}`);
    const coord = parseCoord(picked.latitude, picked.longitude);
    const desc = item.descriptionFilterHtml ?? '';
    const category = inferCategory(sourceCat, title, desc);
    const { isFree, cost } = formatPrice(picked.price, picked.onSales);
    const isIndoor = !OUTDOOR_RE.test(`${title} ${venue ?? ''} ${address ?? ''}`);
    const url = safeUrl(item.sourceWebPromote) ?? safeUrl(item.webSales);
    const hit = Number(item.hitRate ?? 0) || 0;

    out.push({
      external_id: uid,
      title: clip(title, 160),
      category,
      start_date: startDate,
      end_date: endDate < startDate ? startDate : endDate,
      area,
      venue: venue ? clip(venue, 80) : null,
      address: address ? clip(address, 160) : null,
      lat: coord?.lat ?? null,
      lng: coord?.lng ?? null,
      is_indoor: isIndoor,
      is_free: isFree,
      cost,
      summary: cleanSummary(desc),
      url,
      featured: false,
      _rank: (isFree ? 200 : 0) + (!isIndoor ? 80 : 0) + Math.min(hit, 500),
    });
  }

  // cat=1（音樂）筆數多，限制只留最相關的近期演出，避免把展覽／市集淹沒
  if (sourceCat === 1 && out.length > MUSIC_MAX) {
    out.sort((a, b) => b._rank - a._rank || a.start_date.localeCompare(b.start_date));
    return out.slice(0, MUSIC_MAX);
  }
  return out;
}

// ─── 同步時替沒座標的活動補座標（ArcGIS，免金鑰） ───
type SyncPayload = Omit<SyncItem, '_rank'>;
const ARCGIS_FIND = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates';
const GEOCODE_MIN_SCORE = 90;
const GEOCODE_MAX_PER_SYNC = 30;
const GEOCODE_CONCURRENCY = 4;
const GEOCODE_TIMEOUT_MS = 5000;
/** 北北基範圍；同名地點（例如高雄的同名場館）落在框外就不採用 */
const NBK_BOX = { minLat: 24.6, maxLat: 25.35, minLng: 121.25, maxLng: 122.05 };
/** 只命中縣市／鄉鎮／郵遞區這種面的結果不採用：地址只寫「臺北市」會落在市中心，距離排序就錯了 */
const COARSE_ADDR_TYPES = new Set(['Locality', 'Region', 'Zone', 'Postal', 'PostalLoc', 'PostalExt', 'Country']);

function inNbk(lat: number, lng: number): boolean {
  return lat >= NBK_BOX.minLat && lat <= NBK_BOX.maxLat && lng >= NBK_BOX.minLng && lng <= NBK_BOX.maxLng;
}

async function arcgisFind(query: string): Promise<{ lat: number; lng: number } | null> {
  const params = new URLSearchParams({
    f: 'json',
    SingleLine: query,
    countryCode: 'TWN',
    langCode: 'zh',
    maxLocations: '1',
    outFields: 'Addr_type',
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEOCODE_TIMEOUT_MS);
  try {
    const res = await fetch(`${ARCGIS_FIND}?${params}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`ArcGIS ${res.status}`);
    const data = (await res.json()) as {
      candidates?: { score: number; location: { x: number; y: number }; attributes?: { Addr_type?: string } }[];
    };
    const best = data.candidates?.[0];
    if (!best || best.score < GEOCODE_MIN_SCORE) return null;
    if (COARSE_ADDR_TYPES.has(best.attributes?.Addr_type ?? '')) return null;
    const { y: lat, x: lng } = best.location;
    if (!inNbk(lat, lng)) return null;
    return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  } finally {
    clearTimeout(timer);
  }
}

/** 先地址、再場地名；查不到或失敗回 null，不讓同步失敗 */
async function geocodeEvent(item: SyncPayload): Promise<{ lat: number; lng: number } | null> {
  const queries = [...new Set([item.address?.trim(), item.venue?.trim()].filter((q): q is string => !!q))];
  for (const q of queries) {
    try {
      const hit = await arcgisFind(q);
      if (hit) return hit;
    } catch (err) {
      console.warn('[events-sync] 補座標失敗', q, err instanceof Error ? err.message : String(err));
    }
  }
  return null;
}

/** 對來源與資料庫都沒座標的活動補座標（依結束日由近到遠，最多 GEOCODE_MAX_PER_SYNC 筆）；回傳補到幾筆 */
async function fillMissingCoords(db: SupabaseClient, items: SyncPayload[]): Promise<number> {
  const missing = items.filter((it) => it.lat == null || it.lng == null);
  if (!missing.length) return 0;

  const { data, error } = await db
    .from('dating_map_events')
    .select('external_id')
    .eq('source', 'iculture')
    .not('lat', 'is', null)
    .in('external_id', missing.map((it) => it.external_id));
  if (error) {
    console.warn('[events-sync] 讀不到現有座標，這次不補', error.message);
    return 0;
  }
  const hasCoord = new Set((data ?? []).map((r: { external_id: string }) => r.external_id));

  const todo = missing
    .filter((it) => !hasCoord.has(it.external_id) && (it.address || it.venue))
    .sort((a, b) => a.end_date.localeCompare(b.end_date))
    .slice(0, GEOCODE_MAX_PER_SYNC);

  let filled = 0;
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const item = todo[next++];
      const hit = await geocodeEvent(item);
      if (hit) {
        item.lat = hit.lat;
        item.lng = hit.lng;
        filled += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(GEOCODE_CONCURRENCY, todo.length) }, worker));
  return filled;
}

export async function syncEvents(
  db: SupabaseClient,
  now: Date = new Date()
): Promise<{ fetched: number; upserted: number; geocoded: number; byCategory: Record<string, number> }> {
  const today = todayInTaipei(now);
  const categories = [6, 5, 17, 7, 15, 1];
  const lists = await Promise.all(categories.map((cat) => fetchCultureCategory(cat)));

  const dedup = new Map<string, SyncItem>();
  categories.forEach((cat, idx) => {
    for (const item of normalizeCultureItems(lists[idx], cat, today)) {
      if (!dedup.has(item.external_id)) dedup.set(item.external_id, item);
    }
  });

  const payload = [...dedup.values()].map(({ _rank: _, ...rest }) => rest);
  const byCategory: Record<string, number> = {};
  for (const item of payload) {
    byCategory[item.category] = (byCategory[item.category] ?? 0) + 1;
  }

  if (!payload.length) {
    return { fetched: 0, upserted: 0, geocoded: 0, byCategory };
  }

  const geocoded = await fillMissingCoords(db, payload);

  const { data, error } = await db.rpc('dating_map_upsert_events', {
    p_source: 'iculture',
    p_items: payload,
    p_today: today,
  });
  if (error) throw error;
  return { fetched: payload.length, upserted: Number(data ?? 0), geocoded, byCategory };
}

// ─── 查詢、排序與 LINE 卡片 ───

function scoreEvent(ev: EventRow, today: string, wknd: string[]): number {
  let score = 0;
  if (ev.featured) score += 120;
  if (ev.source === 'curated') score += 90;
  if (ev.source === 'manual') score += 100;

  const daysLeft = daysBetween(today, ev.end_date);
  const daysToStart = daysBetween(today, ev.start_date);
  const ongoing = daysToStart <= 0 && daysLeft >= 0;

  // 快結束的活動最具時效性
  if (daysLeft >= 0 && daysLeft <= 7) score += 55;
  else if (daysLeft <= 14) score += 25;

  // 正在進行中或本週末開跑的優先
  if (ongoing) score += 30;
  else if (wknd.some((d) => ev.start_date <= d && ev.end_date >= d)) score += 35;

  // 剛開展 7 天內
  if (daysToStart <= 0 && daysToStart >= -7) score += 15;

  // 展覽、市集、花季權重略高於一般講座音樂會（在「全部」檢視時更符合約會逛街期待）
  if (ev.category === 'market' || ev.category === 'season') score += 20;
  if (ev.category === 'exhibition') score += 15;

  if (ev.is_free) score += 10;
  if (ev.lat != null && ev.lng != null) score += 8;

  // 超過 120 天的常設型展覽略降權，讓短期特展先出現
  const span = daysBetween(ev.start_date, ev.end_date);
  if (span > 120) score -= 25;

  return score;
}

async function queryEvents(db: SupabaseClient, step: EventStep, now: Date): Promise<{ items: EventRow[]; total: number; today: string }> {
  const today = todayInTaipei(now);
  const wknd = weekendDates(now);
  const horizon = shiftDate(today, 30);

  let q = db
    .from('dating_map_events')
    .select('id,source,external_id,title,category,start_date,end_date,area,venue,address,lat,lng,is_indoor,is_free,cost,summary,url,featured')
    .gte('end_date', today)
    .lte('start_date', horizon);

  if (step.c !== 'all') q = q.eq('category', step.c);
  if (step.in === 1) q = q.eq('is_indoor', true);
  if (step.fr === 1) q = q.eq('is_free', true);

  const { data, error } = await q.limit(300);
  if (error) throw error;

  let rows = (data ?? []) as EventRow[];
  if (step.w === 'wknd' && wknd.length) {
    rows = rows.filter((ev) => wknd.some((d) => ev.start_date <= d && ev.end_date >= d));
  }

  rows.sort((a, b) => {
    const diff = scoreEvent(b, today, wknd) - scoreEvent(a, today, wknd);
    if (diff !== 0) return diff;
    const endCmp = a.end_date.localeCompare(b.end_date);
    if (endCmp !== 0) return endCmp;
    const da = a.lat != null && a.lng != null ? distanceKm(ORIGIN, { lat: a.lat, lng: a.lng }) : 999;
    const dbKm = b.lat != null && b.lng != null ? distanceKm(ORIGIN, { lat: b.lat, lng: b.lng }) : 999;
    return da - dbKm;
  });

  const offset = step.o < rows.length ? step.o : 0;
  return { items: rows.slice(offset, offset + EVENT_PAGE), total: rows.length, today };
}

const fText = (value: string, style: Flex = {}): Flex => ({
  type: 'text',
  text: value,
  wrap: true,
  size: 'sm',
  color: C.ink,
  ...style,
});

const fCol = (contents: Flex[], style: Flex = {}): Flex => ({
  type: 'box',
  layout: 'vertical',
  contents,
  ...style,
});

const fRow = (contents: Flex[], style: Flex = {}): Flex => ({
  type: 'box',
  layout: 'horizontal',
  contents,
  ...style,
});

function badgeText(ev: EventRow, today: string): { label: string; bg: string; color: string } | null {
  const daysLeft = daysBetween(today, ev.end_date);
  const daysToStart = daysBetween(today, ev.start_date);
  if (daysLeft === 0) return { label: '🔥 今天最後一天', bg: C.coralBg, color: C.coral };
  if (daysLeft > 0 && daysLeft <= 7) return { label: `🔥 剩 ${daysLeft} 天結束`, bg: C.coralBg, color: C.coral };
  if (ev.featured || ev.source === 'curated') return { label: '⭐ 精選推薦', bg: C.yellow, color: C.ink };
  if (daysToStart > 0 && daysToStart <= 7) return { label: `🆕 ${shortDate(ev.start_date)} 開始`, bg: C.green, color: C.ink };
  if (daysToStart <= 0 && daysToStart >= -7) return { label: '🆕 新開展', bg: C.green, color: C.ink };
  return null;
}

function actionBtn(label: string, action: Flex, bg = C.sky): Flex {
  return fCol([fText(label, { align: 'center', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
    backgroundColor: bg,
    cornerRadius: 'lg',
    height: '44px',
    justifyContent: 'center',
    paddingStart: 'sm',
    paddingEnd: 'sm',
    flex: 1,
    action,
  });
}

function eventBubble(ev: EventRow, today: string, size: string): Flex {
  const catMeta = EVENT_CATEGORY_META[ev.category];
  const badge = badgeText(ev, today);
  const period = ev.start_date === ev.end_date
    ? shortDate(ev.start_date)
    : `${shortDate(ev.start_date)}–${shortDate(ev.end_date)}`;
  const km = ev.lat != null && ev.lng != null ? distanceKm(ORIGIN, { lat: ev.lat, lng: ev.lng }) : null;
  const distText = km != null ? `離士林約 ${Math.max(1, Math.round(km))} 公里` : null;
  const placeLine = [ev.area, ev.venue].filter(Boolean).join('・') || ev.address || '雙北地區';
  const tags = [
    catMeta.label,
    ev.is_indoor ? '🏠 室內' : '☀️ 戶外',
    ev.is_free ? '🆓 免費' : ev.cost ? `🎫 ${clip(ev.cost, 24)}` : '🎫 售票',
  ].join('・');

  const body: Flex[] = [];
  if (badge) {
    body.push(
      fRow([
        fCol([fText(badge.label, { size: 'xs', weight: 'bold', color: badge.color, wrap: false })], {
          backgroundColor: badge.bg,
          cornerRadius: 'md',
          paddingTop: 'xs',
          paddingBottom: 'xs',
          paddingStart: 'sm',
          paddingEnd: 'sm',
          flex: 0,
        }),
      ])
    );
  }

  body.push(
    fText(clip(ev.title, 70), { weight: 'bold', size: 'lg', margin: badge ? 'sm' : 'none', maxLines: 2 }),
    fText(`📅 ${period}${distText ? `・${distText}` : ''}`, { color: C.soft, size: 'xs', margin: 'sm' }),
    fText(tags, { color: C.ink, size: 'xs', margin: 'xs' }),
    { type: 'separator', color: C.line, margin: 'md' },
    fText(`📍 ${clip(placeLine, 50)}`, { weight: 'bold', size: 'sm', margin: 'md', maxLines: 2 })
  );

  if (ev.address && ev.address !== ev.venue) {
    body.push(fText(clip(ev.address, 50), { color: C.soft, size: 'xs', margin: 'xs', maxLines: 1 }));
  }
  if (ev.summary) {
    body.push(
      fCol([fText(clip(ev.summary, 88), { size: 'xs', color: C.ink, maxLines: 4 })], {
        backgroundColor: C.sky,
        cornerRadius: 'md',
        paddingAll: 'sm',
        margin: 'md',
      })
    );
  }

  const buttons: Flex[] = [];
  const link = safeUrl(ev.url);
  if (link) {
    buttons.push(actionBtn('🔗 活動詳情', { type: 'uri', label: '活動詳情', uri: link }, C.yellow));
  }
  const mapUrl = mapUrlForEvent(ev);
  if (mapUrl) {
    buttons.push(actionBtn('📍 地圖', { type: 'uri', label: '地圖', uri: mapUrl }, C.sky));
  }
  if (ev.lat != null && ev.lng != null) {
    const eatStep = {
      s: 'eat',
      c: 'cafe',
      p: [Number(ev.lat.toFixed(5)), Number(ev.lng.toFixed(5))],
      n: clip(ev.venue || ev.title, 20),
      o: 0,
    };
    buttons.push(
      actionBtn(
        '🍴 找吃的',
        { type: 'postback', label: '🍴 找吃的', data: JSON.stringify(eatStep), displayText: '🍴 找吃的' },
        C.green
      )
    );
  }

  const rows: Flex[] = [];
  for (let i = 0; i < buttons.length; i += 2) {
    const pair = buttons.slice(i, i + 2);
    rows.push(fRow(pair.length === 2 ? pair : [...pair, { type: 'filler' }], { spacing: 'sm' }));
  }

  return {
    type: 'bubble',
    size,
    body: fCol(body, { backgroundColor: C.paper, paddingAll: 'lg', paddingBottom: 'md' }),
    ...(rows.length
      ? {
          footer: fCol(rows, { spacing: 'sm', paddingAll: 'md', paddingTop: 'sm', backgroundColor: C.paper }),
          styles: { footer: { backgroundColor: C.paper } },
        }
      : {}),
  };
}

function buildQuickButtons(step: EventStep, total: number, shownCount: number): EventQuickButton[] {
  const buttons: EventQuickButton[] = [];
  const nextOffset = step.o + shownCount;
  if (total > EVENT_PAGE && nextOffset < total) {
    buttons.push({ label: `🔄 看更多（${nextOffset}/${total}）`, data: { ...step, o: nextOffset } });
  } else if (total > EVENT_PAGE && step.o > 0) {
    buttons.push({ label: '🔄 回第一頁', data: { ...step, o: 0 } });
  }

  const cats: EventCategory[] = ['all', 'exhibition', 'market', 'season', 'music'];
  for (const c of cats) {
    if (c === step.c && !step.w && !step.in && !step.fr) continue;
    buttons.push({
      label: EVENT_CATEGORY_META[c].label,
      data: { s: 'ev', c, ...(step.w ? { w: step.w } : {}), o: 0 },
    });
  }

  if (step.w !== 'wknd') {
    buttons.push({ label: '🗓️ 這週末', data: { s: 'ev', c: step.c, w: 'wknd', o: 0 } });
  }
  if (step.in !== 1) {
    buttons.push({ label: '☔ 室內活動', data: { s: 'ev', c: step.c, ...(step.w ? { w: step.w } : {}), in: 1, o: 0 } });
  }
  if (step.fr !== 1) {
    buttons.push({ label: '🆓 免費活動', data: { s: 'ev', c: step.c, ...(step.w ? { w: step.w } : {}), fr: 1, o: 0 } });
  }
  return buttons.slice(0, 10);
}

export async function eventReply(db: SupabaseClient, step: EventStep, now: Date = new Date()): Promise<EventReply> {
  const { items, total, today } = await queryEvents(db, step, now);
  const titleParts = [
    step.w === 'wknd' ? '這週末' : '最近',
    step.in === 1 ? '室內' : '',
    step.fr === 1 ? '免費' : '',
    EVENT_CATEGORY_META[step.c].short,
  ].filter(Boolean);

  if (!items.length) {
    const hint =
      step.c === 'market' || step.c === 'season'
        ? `目前資料庫還沒有符合「${titleParts.join('')}」的近期活動。\n這類活動主要由每週排程或網頁手動補進來，可以先點下面看其他分類！`
        : `雙北／北北基目前沒有符合「${titleParts.join('')}」的近期活動，試試換個分類或看全部！`;
    return {
      message: { type: 'text', text: hint },
      buttons: buildQuickButtons({ s: 'ev', c: 'all', o: 0 }, 0, 0),
    };
  }

  const alt = clip(`🎪 ${titleParts.join('')}：${items.map((e) => e.title).join('、')}`, 300);
  const message: EventMessage = {
    type: 'flex',
    altText: alt,
    contents:
      items.length === 1
        ? eventBubble(items[0], today, 'giga')
        : { type: 'carousel', contents: items.map((ev) => eventBubble(ev, today, 'mega')) },
  };
  return { message, buttons: buildQuickButtons(step, total, items.length) };
}

/** 每週四「每週去哪玩」推播用：自動挑本週末進行中＆即將結束的精選活動 */
export async function weeklyEventsMessage(
  db: SupabaseClient,
  now: Date = new Date()
): Promise<{ message: EventMessage; summary: { id: number; title: string; end_date: string; category: string }[] } | null> {
  const { items, today } = await queryEvents(db, { s: 'ev', c: 'all', w: 'wknd', o: 0 }, now);
  if (!items.length) return null;
  const alt = clip(`🎪 這週末精選活動：${items.map((e) => e.title).join('、')}`, 300);
  return {
    message: {
      type: 'flex',
      altText: alt,
      contents:
        items.length === 1
          ? eventBubble(items[0], today, 'giga')
          : { type: 'carousel', contents: items.map((ev) => eventBubble(ev, today, 'mega')) },
    },
    summary: items.map((e) => ({ id: e.id, title: e.title, end_date: e.end_date, category: e.category })),
  };
}

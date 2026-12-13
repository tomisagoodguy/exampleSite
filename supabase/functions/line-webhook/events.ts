/** 雙北／北北基近期活動：文化部＋觀光署＋新北文化局 Open Data 同步、依兩人喜好排序與 LINE 繪本風卡片 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { distanceKm, ORIGIN, shiftDate, weekendDates } from './suggest.ts';
import { todayInTaipei } from './parse.ts';
import {
  type AutoSource,
  type SourceResult,
  type SyncItem,
  cleanSummary,
  clip,
  dedupAcrossSources,
  dedupKey,
  extractArea,
  fetchNtpcEvents,
  fetchTourismEvents,
  inferCategory,
  NORTH_RE,
  ONLINE_RE,
  OUTDOOR_RE,
  parseCoord,
  safeUrl,
  TAG_LABEL,
  tagsFor,
} from './event-sources.ts';
import { ensureLike } from './wish.ts';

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
  source: 'iculture' | 'tourism' | 'ntpc' | 'curated' | 'manual';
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
  tags: string[] | null;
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
/**
 * 文化部分類：6 展覽、5 獨立音樂、17 演唱會、7 講座、15 其他、1 音樂（原有）；
 * 2 戲劇、3 舞蹈、8 電影、19 研習課程（新增，約會常去的看戲、看電影、手作課）
 */
const CULTURE_CATEGORIES = [6, 5, 17, 7, 15, 1, 2, 3, 8, 19];
/** 筆數多的分類只留最相關的近期場次，避免把展覽／市集淹沒 */
const CULTURE_CAP: Record<number, number> = { 1: MUSIC_MAX, 2: 15, 3: 10, 8: 10, 19: 12 };
const CULTURE_SHORT_HORIZON = new Set([1, 2, 3, 8, 19]);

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

const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  return Math.round((tb - ta) / 86_400_000);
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

async function fetchCultureCategory(cat: number): Promise<CultureItem[] | null> {
  const url = `https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=${cat}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AdventureMapBot/1.0)', Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as CultureItem[]) : null;
  } catch (err) {
    console.error(`[events] 抓取文化部 cat=${cat} 失敗`, err instanceof Error ? err.message : 'unknown');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeCultureItems(items: CultureItem[], sourceCat: number, today: string): SyncItem[] {
  const horizon = shiftDate(today, CULTURE_SHORT_HORIZON.has(sourceCat) ? MUSIC_HORIZON_DAYS : SYNC_HORIZON_DAYS);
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
      tags: tagsFor(title, desc, venue),
      dedup_key: dedupKey(title),
      _rank: (isFree ? 200 : 0) + (!isIndoor ? 80 : 0) + Math.min(hit, 500),
    });
  }

  const cap = CULTURE_CAP[sourceCat];
  if (cap && out.length > cap) {
    out.sort((a, b) => b._rank - a._rank || a.start_date.localeCompare(b.start_date));
    return out.slice(0, cap);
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
async function fillMissingCoords(
  db: SupabaseClient,
  items: { source: AutoSource; item: SyncPayload }[]
): Promise<number> {
  const missing = items.filter(({ item }) => item.lat == null || item.lng == null);
  if (!missing.length) return 0;

  const { data, error } = await db
    .from('dating_map_events')
    .select('source,external_id')
    .not('lat', 'is', null)
    .in('external_id', missing.map(({ item }) => item.external_id));
  if (error) {
    console.warn('[events-sync] 讀不到現有座標，這次不補', error.message);
    return 0;
  }
  const hasCoord = new Set(
    (data ?? []).map((r: { source: string; external_id: string }) => `${r.source}:${r.external_id}`)
  );

  const todo = missing
    .filter(({ source, item }) => !hasCoord.has(`${source}:${item.external_id}`) && (item.address || item.venue))
    .map(({ item }) => item)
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

async function fetchCultureEvents(today: string): Promise<SourceResult> {
  const lists = await Promise.all(CULTURE_CATEGORIES.map((cat) => fetchCultureCategory(cat)));
  const failed = CULTURE_CATEGORIES.filter((_, idx) => lists[idx] == null);
  const dedup = new Map<string, SyncItem>();
  CULTURE_CATEGORIES.forEach((cat, idx) => {
    for (const item of normalizeCultureItems(lists[idx] ?? [], cat, today)) {
      if (!dedup.has(item.external_id)) dedup.set(item.external_id, item);
    }
  });
  return {
    source: 'iculture',
    // 任何一個分類沒抓到就不整批取代，免得把那個分類的活動全刪掉
    ok: failed.length === 0,
    items: [...dedup.values()],
    ...(failed.length ? { note: `分類 ${failed.join(',')} 沒抓到` } : {}),
  };
}

export interface SyncStats {
  fetched: number;
  upserted: number;
  geocoded: number;
  /** 跨來源判定為同一個活動、這次沒寫入的筆數 */
  duplicates: number;
  byCategory: Record<string, number>;
  bySource: Record<string, { ok: boolean; fetched: number; kept: number; upserted: number; note?: string }>;
}

/** 三個官方來源一起抓：各自正規化 → 跨來源去重（也比對手動、精選）→ 補座標 → 每個來源各自整批寫入 */
export async function syncEvents(db: SupabaseClient, now: Date = new Date()): Promise<SyncStats> {
  const today = todayInTaipei(now);
  const results = await Promise.all([fetchCultureEvents(today), fetchTourismEvents(today), fetchNtpcEvents(today)]);

  const { data: fixedRows, error: fixedErr } = await db
    .from('dating_map_events')
    .select('source,external_id,title,start_date,end_date,dedup_key')
    .in('source', ['manual', 'curated'])
    .gte('end_date', today);
  if (fixedErr) console.warn('[events-sync] 讀不到手動／精選活動，這次只做來源之間的去重', fixedErr.message);

  const { keep, dropped } = dedupAcrossSources(
    results.map((r) => ({ source: r.source, items: r.items })),
    (fixedRows ?? []) as { source: string; external_id: string; title: string; start_date: string; end_date: string; dedup_key: string | null }[]
  );

  const batches = results.map((r) => {
    const keepSet = keep.get(r.source) ?? new Set<string>();
    const payload: SyncPayload[] = r.items
      .filter((it) => keepSet.has(it.external_id))
      .map(({ _rank: _, ...rest }) => rest);
    return { result: r, payload };
  });

  const geocoded = await fillMissingCoords(
    db,
    batches.flatMap((b) => b.payload.map((item) => ({ source: b.result.source, item })))
  );

  const stats: SyncStats = { fetched: 0, upserted: 0, geocoded, duplicates: dropped, byCategory: {}, bySource: {} };
  for (const { result, payload } of batches) {
    stats.fetched += result.items.length;
    let upserted = 0;
    if (payload.length) {
      const { data, error } = await db.rpc('dating_map_upsert_events', {
        p_source: result.source,
        p_items: payload,
        p_today: today,
        p_prune: result.ok,
      });
      if (error) {
        console.error(`[events-sync] 寫入 ${result.source} 失敗`, error.message);
        result.ok = false;
        result.note = [result.note, `寫入失敗：${error.message}`].filter(Boolean).join('；');
      } else {
        upserted = Number(data ?? 0);
      }
    }
    stats.upserted += upserted;
    for (const item of payload) stats.byCategory[item.category] = (stats.byCategory[item.category] ?? 0) + 1;
    stats.bySource[result.source] = {
      ok: result.ok,
      fetched: result.items.length,
      kept: payload.length,
      upserted,
      ...(result.note ? { note: result.note } : {}),
    };
  }
  return stats;
}

// ─── 兩人喜好（dating_map_event_taste＋dating_map_event_signals） ───

/** 喜好分數換成排序分：最喜歡的特徵大約抵得上「快結束」加「這週末」 */
const TASTE_POINTS = 80;
/** 有人按過「想去」的活動再往前排 */
const WANT_POINTS = 40;
/** 特徵在喜好分數裡的份量：分類最重、標籤其次，場地、地區、票價、室內外是輔助 */
const FEATURE_COEF = { category: 1, tag: 0.8, venue: 0.5, area: 0.3, price: 0.2, setting: 0.2 } as const;
/** 權重絕對值小於這個算「還沒學過」，換換口味的名額就從這種活動挑 */
const UNEXPLORED_EPS = 0.05;

export interface EventTaste {
  /** `${kind}:${key}` → weight（-1～1） */
  weights: Map<string, number>;
  /** 活動 id → 按過「想去」的人 */
  want: Map<number, string[]>;
  /** 有人按過「沒興趣」的活動 id，不再推 */
  skip: Set<number>;
  /** 有沒有任何活動反應；沒有時不做換換口味 */
  hasSignals: boolean;
}

const EMPTY_TASTE: EventTaste = { weights: new Map(), want: new Map(), skip: new Set(), hasSignals: false };

/** 讀不到（還沒跑 SQL、網路問題）就當沒有喜好，照原本規則排序，不讓活動查詢失敗 */
export async function loadEventTaste(db: SupabaseClient): Promise<EventTaste> {
  try {
    const [tasteRes, sigRes] = await Promise.all([
      db.from('dating_map_event_taste').select('kind,key,weight'),
      db.from('dating_map_event_signals').select('event_id,person,signal').not('event_id', 'is', null).limit(1000),
    ]);
    if (tasteRes.error) throw tasteRes.error;
    if (sigRes.error) throw sigRes.error;
    const weights = new Map<string, number>();
    for (const r of (tasteRes.data ?? []) as { kind: string; key: string; weight: number | string }[]) {
      const w = Number(r.weight);
      if (Number.isFinite(w)) weights.set(`${r.kind}:${r.key}`, w);
    }
    const want = new Map<number, string[]>();
    const skip = new Set<number>();
    const sigs = (sigRes.data ?? []) as { event_id: number; person: string; signal: 'want' | 'skip' }[];
    for (const r of sigs) {
      if (r.signal === 'skip') skip.add(r.event_id);
      else want.set(r.event_id, [...(want.get(r.event_id) ?? []), r.person]);
    }
    return { weights, want, skip, hasSignals: sigs.length > 0 };
  } catch (err) {
    console.warn('[events] 讀不到活動喜好，先不加權', err instanceof Error ? err.message : JSON.stringify(err));
    return EMPTY_TASTE;
  }
}

function featureList(ev: EventRow): { kind: keyof typeof FEATURE_COEF; keys: string[] }[] {
  const tags = ev.tags ?? [];
  return [
    { kind: 'category', keys: [ev.category] },
    ...(tags.length ? [{ kind: 'tag' as const, keys: tags }] : []),
    ...(ev.venue ? [{ kind: 'venue' as const, keys: [ev.venue] }] : []),
    ...(ev.area ? [{ kind: 'area' as const, keys: [ev.area] }] : []),
    { kind: 'price', keys: [ev.is_free ? 'free' : 'paid'] },
    { kind: 'setting', keys: [ev.is_indoor ? 'indoor' : 'outdoor'] },
  ];
}

/** 這個活動合兩人口味的程度（-1～1）：各特徵權重的加權平均，多個標籤取平均 */
export function tasteOf(ev: EventRow, taste: EventTaste): number {
  if (!taste.weights.size) return 0;
  let sum = 0;
  let coef = 0;
  for (const f of featureList(ev)) {
    const ws = f.keys.map((k) => taste.weights.get(`${f.kind}:${k}`) ?? 0);
    sum += FEATURE_COEF[f.kind] * (ws.reduce((a, b) => a + b, 0) / ws.length);
    coef += FEATURE_COEF[f.kind];
  }
  return coef ? sum / coef : 0;
}

/** 分類與標籤都還沒學過（權重接近 0）的活動，拿來換換口味，避免越推越窄 */
function isUnexplored(ev: EventRow, taste: EventTaste): boolean {
  const keys = [`category:${ev.category}`, ...(ev.tags ?? []).map((t) => `tag:${t}`)];
  return keys.every((k) => Math.abs(taste.weights.get(k) ?? 0) < UNEXPLORED_EPS);
}

/** 卡片上說明「為什麼推這個」：挑權重最高的正向標籤或分類 */
function tasteReason(ev: EventRow, taste: EventTaste): string | null {
  const cands: { label: string; w: number }[] = [
    { label: EVENT_CATEGORY_META[ev.category].short, w: taste.weights.get(`category:${ev.category}`) ?? 0 },
    ...(ev.tags ?? []).map((t) => ({ label: TAG_LABEL[t] ?? t, w: taste.weights.get(`tag:${t}`) ?? 0 })),
  ].filter((c) => c.w >= 0.2);
  if (!cands.length) return null;
  cands.sort((a, b) => b.w - a.w);
  return cands[0].label;
}

// ─── 查詢、排序與 LINE 卡片 ───

function scoreEvent(ev: EventRow, today: string, wknd: string[], taste: EventTaste = EMPTY_TASTE): number {
  let score = Math.round(TASTE_POINTS * tasteOf(ev, taste));
  if (taste.want.has(ev.id)) score += WANT_POINTS;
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

interface EventPage {
  items: EventRow[];
  total: number;
  today: string;
  taste: EventTaste;
  /** 放在最後一格的「換換口味」活動 */
  exploreId: number | null;
}

async function queryEvents(db: SupabaseClient, step: EventStep, now: Date): Promise<EventPage> {
  const today = todayInTaipei(now);
  const wknd = weekendDates(now);
  const horizon = shiftDate(today, 30);

  let q = db
    .from('dating_map_events')
    .select('id,source,external_id,title,category,start_date,end_date,area,venue,address,lat,lng,is_indoor,is_free,cost,summary,url,featured,tags')
    .gte('end_date', today)
    .lte('start_date', horizon);

  if (step.c !== 'all') q = q.eq('category', step.c);
  if (step.in === 1) q = q.eq('is_indoor', true);
  if (step.fr === 1) q = q.eq('is_free', true);

  const [{ data, error }, taste] = await Promise.all([q.limit(400), loadEventTaste(db)]);
  if (error) throw error;

  let rows = ((data ?? []) as EventRow[]).filter((ev) => !taste.skip.has(ev.id));
  if (step.w === 'wknd' && wknd.length) {
    rows = rows.filter((ev) => wknd.some((d) => ev.start_date <= d && ev.end_date >= d));
  }

  const scores = new Map(rows.map((ev) => [ev.id, scoreEvent(ev, today, wknd, taste)]));
  rows.sort((a, b) => {
    const diff = scores.get(b.id)! - scores.get(a.id)!;
    if (diff !== 0) return diff;
    const endCmp = a.end_date.localeCompare(b.end_date);
    if (endCmp !== 0) return endCmp;
    const da = a.lat != null && a.lng != null ? distanceKm(ORIGIN, { lat: a.lat, lng: a.lng }) : 999;
    const dbKm = b.lat != null && b.lng != null ? distanceKm(ORIGIN, { lat: b.lat, lng: b.lng }) : 999;
    return da - dbKm;
  });

  // 第一頁留最後一格給還沒學過的類型（換換口味），讓喜好有機會長出新方向
  let exploreId: number | null = null;
  if (step.o === 0 && taste.hasSignals && rows.length > EVENT_PAGE) {
    const head = rows.slice(0, EVENT_PAGE - 1);
    if (!head.some((ev) => isUnexplored(ev, taste))) {
      const idx = rows.findIndex((ev, i) => i >= EVENT_PAGE - 1 && isUnexplored(ev, taste));
      if (idx >= 0) {
        const [pick] = rows.splice(idx, 1);
        rows.splice(EVENT_PAGE - 1, 0, pick);
        exploreId = pick.id;
      }
    }
  }

  const offset = step.o < rows.length ? step.o : 0;
  return { items: rows.slice(offset, offset + EVENT_PAGE), total: rows.length, today, taste, exploreId };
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

interface CardContext {
  today: string;
  taste: EventTaste;
  exploreId: number | null;
}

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

/** 喜好相關的小標：誰想去、合你們口味、換換口味 */
function tasteLine(ev: EventRow, ctx: CardContext): string | null {
  const wanted = ctx.taste.want.get(ev.id);
  if (wanted?.length) return `💖 ${[...new Set(wanted)].join('、')}想去`;
  if (ev.id === ctx.exploreId) return '🧭 換換口味，沒推過這類';
  const reason = tasteReason(ev, ctx.taste);
  return reason ? `✨ 你們最近常選「${reason}」` : null;
}

/** 回饋按鈕用字串 postback（短、好驗證）：evr:<活動 id>:w 想去／k 沒興趣 */
export const EVENT_REACT_RE = /^evr:(\d{1,12}):([wk])$/;

function eventBubble(ev: EventRow, ctx: CardContext, size: string): Flex {
  const today = ctx.today;
  const catMeta = EVENT_CATEGORY_META[ev.category];
  const badge = badgeText(ev, today);
  const why = tasteLine(ev, ctx);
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
    ...(why ? [fText(why, { color: C.coral, size: 'xs', margin: 'xs', weight: 'bold' })] : []),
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
  // 按了才學得到喜好：想去順便收進想做清單，沒興趣這個活動不再推
  rows.push(
    fRow(
      [
        actionBtn(
          '💖 想去',
          { type: 'postback', label: '想去', data: `evr:${ev.id}:w`, displayText: `💖 想去：${clip(ev.title, 30)}` },
          C.coralBg
        ),
        actionBtn(
          '🙅 沒興趣',
          { type: 'postback', label: '沒興趣', data: `evr:${ev.id}:k`, displayText: `🙅 沒興趣：${clip(ev.title, 30)}` },
          C.line
        ),
      ],
      { spacing: 'sm' }
    )
  );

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
  const { items, total, today, taste, exploreId } = await queryEvents(db, step, now);
  const ctx: CardContext = { today, taste, exploreId };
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
        ? eventBubble(items[0], ctx, 'giga')
        : { type: 'carousel', contents: items.map((ev) => eventBubble(ev, ctx, 'mega')) },
  };
  return { message, buttons: buildQuickButtons(step, total, items.length) };
}

/** 每週四「每週去哪玩」推播用：自動挑本週末進行中＆即將結束的精選活動 */
export async function weeklyEventsMessage(
  db: SupabaseClient,
  now: Date = new Date()
): Promise<{ message: EventMessage; summary: { id: number; title: string; end_date: string; category: string }[] } | null> {
  const { items, today, taste, exploreId } = await queryEvents(db, { s: 'ev', c: 'all', w: 'wknd', o: 0 }, now);
  if (!items.length) return null;
  const ctx: CardContext = { today, taste, exploreId };
  const alt = clip(`🎪 這週末精選活動：${items.map((e) => e.title).join('、')}`, 300);
  return {
    message: {
      type: 'flex',
      altText: alt,
      contents:
        items.length === 1
          ? eventBubble(items[0], ctx, 'giga')
          : { type: 'carousel', contents: items.map((ev) => eventBubble(ev, ctx, 'mega')) },
    },
    summary: items.map((e) => ({ id: e.id, title: e.title, end_date: e.end_date, category: e.category })),
  };
}

// ─── 卡片上的「💖 想去」「🙅 沒興趣」 ───

/** 活動分類對到願望清單的地點分類（跟網頁「➕ 收進願望」同一套） */
const EVENT_TO_PLACE_CATEGORY: Record<RealEventCategory, string> = {
  exhibition: 'museum',
  market: 'shop',
  season: 'scenery',
  music: 'diy',
};

/**
 * 記下反應並回一句話。想去：同名地點已在網站就沿用（點子改成提案中並按讚），沒有就照網頁格式新增到想做清單；
 * 再寫一筆 dating_map_event_signals。沒興趣只寫反應，活動不刪（另一個人可能想去）。
 */
export async function reactToEvent(
  db: SupabaseClient,
  pass: string,
  actor: string,
  eventId: number,
  action: 'w' | 'k'
): Promise<string> {
  const { data: ev, error } = await db
    .from('dating_map_events')
    .select('id,title,category,start_date,end_date,venue,address,lat,lng,cost,url,tags')
    .eq('id', eventId)
    .maybeSingle();
  if (error) throw error;
  if (!ev) return '這個活動已經結束或下架了，看看其他的吧';
  const row = ev as Pick<EventRow, 'id' | 'title' | 'category' | 'start_date' | 'end_date' | 'venue' | 'address' | 'lat' | 'lng' | 'cost' | 'url' | 'tags'>;

  if (action === 'k') {
    const { error: sigErr } = await db.rpc('dating_map_event_signal', { p_event_id: row.id, p_signal: 'skip' });
    if (sigErr) throw sigErr;
    return `🙅 好，「${clip(row.title, 30)}」不再推給你們，類似的也會往後排`;
  }

  const { data: found, error: findErr } = await db
    .from('dating_map_places')
    .select('id,name,category,status,liked_by,proposed_by,area,visit_date,note')
    .eq('name', row.title)
    .limit(1);
  if (findErr) throw findErr;
  let place = (found ?? [])[0] as
    | { id: number; name: string; category: string; status: string; liked_by: string[] | null; proposed_by: string | null; area: string | null; visit_date: string | null; note: string | null }
    | undefined;

  if (!place) {
    const period = row.start_date === row.end_date ? row.start_date : `${row.start_date}～${row.end_date}`;
    const note = [`🎪 活動期間：${period}`, row.venue ? `地點：${row.venue}` : '', row.cost ?? '', row.url ?? '', '📱 從 LINE 活動卡加的']
      .filter(Boolean)
      .join('｜');
    const { data: created, error: propErr } = await db.rpc('dating_map_propose', {
      p_passphrase: pass,
      p_name: row.title,
      p_category: EVENT_TO_PLACE_CATEGORY[row.category],
      p_note: note,
      p_proposed_by: actor,
      p_lat: row.lat,
      p_lng: row.lng,
      p_address: row.address,
      p_status: 'proposed',
    });
    if (propErr) throw propErr;
    place = created as typeof place;
  } else if (place.status === 'idea') {
    const { error: updErr } = await db.rpc('dating_map_update', {
      p_passphrase: pass,
      p_id: place.id,
      p_status: 'proposed',
      p_proposed_by: place.proposed_by || actor,
    });
    if (updErr) throw updErr;
  }
  if (place) await ensureLike(db, pass, place as Parameters<typeof ensureLike>[2], actor);

  const { error: sigErr } = await db.rpc('dating_map_event_signal', {
    p_event_id: row.id,
    p_signal: 'want',
    p_place_id: place?.id ?? null,
  });
  if (sigErr) throw sigErr;

  const labels = (row.tags ?? []).map((t) => TAG_LABEL[t]).filter(Boolean).slice(0, 2);
  const more = labels.length ? `，之後多推「${labels.join('、')}」這類` : '，之後會多推類似的';
  return `💖 記下了：「${clip(row.title, 30)}」\n已放進想做清單${more}。去過後在網站標成去過，或在 LINE 打「去過」加活動名稱，下次推得更準`;
}

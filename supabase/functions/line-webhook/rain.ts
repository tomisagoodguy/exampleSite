/**
 * ☔ 雨天 B 計畫：前一晚看明天排好的出遊（行程定案、每週推薦、去哪玩），戶外為主又會下雨時，
 * 在同一區找室內為主的懶人包（找不到就找幾個室內地點）當 B 計畫。排版在 cards.ts rainPlanMessage。
 * Google 營業時間每天只有 100 次，一次檢查最多查 HOURS_BUDGET 個地點
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { HoursLookup, type HoursTarget } from './hours.ts';
import {
  MONTH_SEASON,
  ORIGIN,
  activeOccasionKeys,
  distanceKm,
  fetchGuides,
  fetchOccasions,
  fetchTaste,
  isLocated,
  isWet,
  occasionDateOk,
  sampleCandidates,
  summarizeWeather,
  toCandidate,
  toCandidates,
  type Candidate,
  type DayWeather,
  type GuideRow,
  type HourlyForecast,
  type LocatedPlace,
  type Place,
} from './suggest.ts';

/** B 計畫懶人包離原行程中心最遠幾公里（以最遠一站算） */
export const B_GUIDE_KM = 15;
/** 找不到懶人包時，室內地點離任一戶外站幾公里內 */
const B_PLACE_KM = 3;
const B_PLACES_MAX = 3;
/** 一次檢查最多查幾個地點的營業時間 */
const HOURS_BUDGET = 8;
/** 雨停的那一小時：降雨機率低於這個、雨量低於 DRY_MM */
const DRY_CHANCE = 40;
const DRY_MM = 0.3;
const DRY_MIN_HOURS = 2;
/** 看白天 9:00–18:00 */
export const DAY_FROM = 9;
export const DAY_TO = 18;
const RESET_MAX = 20;
const POSTBACK_MAX = 300;

/** 明天的一個出遊計畫；day＝行程裡那天定案的地點（含「照這個排行程」排進去的），g:＝每週推薦／去哪玩推過的懶人包 */
export interface OutingPlan {
  key: string;
  source: 'itinerary' | 'outing';
  title: string;
  date: string;
  places: Place[];
  /** 有座標的戶外站 */
  outdoor: LocatedPlace[];
  indoorShare: number;
  /** 查天氣與找 B 計畫的中心：戶外站的平均座標 */
  anchor: { lat: number; lng: number };
  anchorLabel: string;
  /** 跟這個計畫有關的懶人包，B 計畫不再推它們 */
  guideIds: number[];
  /** 換成 B 計畫時要退回願望清單的（只有行程裡那天的戶外站） */
  resetIds: number[];
}

export interface HourSlot {
  hour: number;
  chance: number | null;
  mm: number | null;
}

export interface AreaForecast {
  day: DayWeather;
  hours: HourSlot[];
}

export interface DryWindow {
  start: number;
  end: number;
}

export type BPlan =
  | { kind: 'guide'; candidate: Candidate }
  | { kind: 'places'; places: { place: LocatedPlace; km: number }[] };

export interface RainCheck {
  plan: OutingPlan;
  forecast: AreaForecast | null;
  wet: boolean;
  mostlyOutdoor: boolean;
  dry: DryWindow | null;
  b: BPlan | null;
  hours: HoursLookup;
}

/** 按「📅 換成 B 計畫」：哪天、換成哪條懶人包（g）或哪幾個地點（p）、原本要退回的地點 */
export interface RainSwap {
  date: string;
  guide?: number;
  places?: number[];
  reset: number[];
  /** 哪個計畫（day／g:<懶人包 id>）；舊卡片沒有 */
  plan?: string;
}

/** 換成 B 計畫的結果：訊息與換了什麼（記到 dating_map_rain_swaps，換回原計畫靠它） */
export interface SwapResult {
  text: string;
  changed: boolean;
  bTitle: string | null;
  bGuideId: number | null;
  added: { id: number; status: 'idea' | 'proposed' }[];
  reset: { id: number; sort_order: number | null }[];
}

const PLACE_COLUMNS = 'id,name,category,lat,lng,is_indoor,liked_by,status';
const isOutdoor = (p: Place) => p.is_indoor !== true;
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

// ───────────────────────── 純邏輯（可單獨測） ─────────────────────────

/** 9:00–18:00 裡最長一段連續 2 小時以上幾乎不下雨的時段；同長取早的 */
export function dryWindow(hours: HourSlot[]): DryWindow | null {
  let best: DryWindow | null = null;
  let start: number | null = null;
  let prev: number | null = null;
  for (const h of [...hours].sort((a, b) => a.hour - b.hour)) {
    const dry = h.chance != null && h.chance < DRY_CHANCE && (h.mm ?? 0) < DRY_MM;
    if (!dry) start = null;
    else if (start === null || prev !== h.hour - 1) start = h.hour;
    prev = h.hour;
    if (start !== null && (!best || h.hour + 1 - start > best.end - best.start)) best = { start, end: h.hour + 1 };
  }
  return best && best.end - best.start >= DRY_MIN_HOURS ? best : null;
}

/** 一行要帶的東西 */
export function rainPackLine(w: DayWeather): string {
  const items = [
    w.gust >= 50 ? '雨衣（風大傘會翻）' : '雨傘',
    w.rainMm >= 5 ? '防水鞋或涼鞋' : '防水鞋',
    ...(w.rainMm >= 10 ? ['換洗襪子'] : []),
    ...(w.feelsMin <= 18 ? ['外套'] : []),
  ];
  return `🎒 記得帶${items.join('、')}`;
}

/** 雨停時段的說明；沒有就說整天都有雨 */
export function dryText(dry: DryWindow | null, outdoorName?: string): string {
  if (!dry) return '🌧 9 點到 6 點都有雨，戶外站建議整個換掉';
  const spot = outdoorName ? `戶外的${outdoorName}` : '戶外那站';
  return `⛅ ${dry.start}:00–${dry.end}:00 雨可能會停，${spot}可以挪到這段`;
}

/** 計畫代號在 postback 裡的短寫：day → d、g:12 → g12 */
export function planCode(key: string): string | null {
  if (key === 'day') return 'd';
  const m = /^g:(\d+)$/.exec(key);
  return m ? `g${m[1]}` : null;
}

export function planFromCode(code: string): string | null {
  if (code === 'd') return 'day';
  const m = /^g(\d+)$/.exec(code);
  return m ? `g:${m[1]}` : null;
}

/** postback：rb:s:<日期>:<g懶人包 id 或 p地點 id.id>:<退回的地點 id.id>[:<計畫 d／g12>]；超過 300 字就少退幾個 */
export function encodeSwap(swap: RainSwap): string {
  const target = swap.guide != null ? `g${swap.guide}` : `p${(swap.places ?? []).join('.')}`;
  const code = swap.plan ? planCode(swap.plan) : null;
  const tail = code ? `:${code}` : '';
  let reset = swap.reset.slice(0, RESET_MAX);
  let raw = `rb:s:${swap.date}:${target}:${reset.join('.')}${tail}`;
  while (raw.length > POSTBACK_MAX && reset.length) {
    reset = reset.slice(0, -1);
    raw = `rb:s:${swap.date}:${target}:${reset.join('.')}${tail}`;
  }
  return raw;
}

const ids = (text: string) => (text ? text.split('.').map(Number) : []);
const validIds = (list: number[]) => list.every((n) => Number.isInteger(n) && n > 0);

export function decodeSwap(raw: string): RainSwap | null {
  const m = /^rb:s:(\d{4}-\d{2}-\d{2}):([gp])([\d.]+):([\d.]*)(?::(d|g\d+))?$/.exec(raw);
  if (!m || Number.isNaN(Date.parse(m[1]))) return null;
  const target = ids(m[3]);
  const reset = ids(m[4]);
  if (!target.length || !validIds(target) || !validIds(reset) || reset.length > RESET_MAX) return null;
  const plan = m[5] ? planFromCode(m[5]) ?? undefined : undefined;
  if (m[2] === 'g') return target.length === 1 ? { date: m[1], guide: target[0], reset, ...(plan ? { plan } : {}) } : null;
  return target.length <= B_PLACES_MAX ? { date: m[1], places: target, reset, ...(plan ? { plan } : {}) } : null;
}

/** 「☀️ 照原計畫」：rb:k:<降雨>[:<日期>:<計畫 d／g12>]；舊卡片只有降雨 */
export function encodeKeep(chance: number, date: string, planKey: string): string {
  const code = planCode(planKey);
  return code ? `rb:k:${chance}:${date}:${code}` : `rb:k:${chance}`;
}

export function decodeKeep(raw: string): { chance: number | null; date: string | null; plan: string | null } | null {
  const m = /^rb:k(?::(\d{1,3}))?(?::(\d{4}-\d{2}-\d{2}):(d|g\d+))?$/.exec(raw);
  if (!m) return null;
  return { chance: m[1] ? Number(m[1]) : null, date: m[2] ?? null, plan: m[3] ? planFromCode(m[3]) : null };
}

/** 「↩️ 換回原計畫」：rb:u:<換 B 計畫紀錄 id> */
export const encodeUndo = (swapId: number) => `rb:u:${swapId}`;
export function decodeUndo(raw: string): number | null {
  const m = /^rb:u:(\d{1,12})$/.exec(raw);
  return m ? Number(m[1]) : null;
}

/** 行程裡那天的地點：室內比例、戶外站、中心點 */
function shapePlaces(places: Place[]) {
  const located = places.filter(isLocated);
  const outdoor = located.filter(isOutdoor);
  const center = outdoor.length ? outdoor : located;
  const indoorShare = places.length ? 1 - places.filter(isOutdoor).length / places.length : 1;
  const anchor = center.length
    ? { lat: mean(center.map((p) => p.lat)), lng: mean(center.map((p) => p.lng)) }
    : { lat: ORIGIN.lat, lng: ORIGIN.lng };
  return { outdoor, indoorShare, anchor, anchorLabel: center.length ? (center.length === 1 ? center[0].name : '原行程') : '士林' };
}

// ───────────────────────── 讀資料 ─────────────────────────

/** 明天的出遊計畫，每個計畫一筆；沒有就回空陣列 */
export async function loadPlans(db: SupabaseClient, date: string): Promise<{ plans: OutingPlan[]; guides: GuideRow[] }> {
  const [placesRes, logsRes] = await Promise.all([
    db.from('dating_map_places').select(`${PLACE_COLUMNS},sort_order`).eq('status', 'confirmed').eq('visit_date', date)
      .order('sort_order', { ascending: true, nullsFirst: false }),
    db.from('dating_map_outing_log').select('id,guide_id,kind').eq('target_date', date),
  ]);
  if (placesRes.error) throw placesRes.error;
  if (logsRes.error) throw logsRes.error;
  const dayPlaces = (placesRes.data ?? []) as Place[];
  const logs = (logsRes.data ?? []) as { id: number; guide_id: number; kind: string }[];

  // 被「換一個」換掉的推薦不算數
  let liveLogs = logs;
  if (logs.length) {
    const { data, error } = await db.from('dating_map_outing_log').select('replaced_log_id').in('replaced_log_id', logs.map((l) => l.id));
    if (error) throw error;
    const replaced = new Set((data ?? []).map((r: { replaced_log_id: number }) => r.replaced_log_id));
    liveLogs = logs.filter((l) => !replaced.has(l.id));
  }
  if (!dayPlaces.length && !liveLogs.length) return { plans: [], guides: [] };

  const guides = await fetchGuides(db, { mode: 'all' });
  const guidePlaceIds = (g: GuideRow) => [...new Set(g.stops.flatMap((s) => (s.place ? [s.place.id] : [])))];
  const plans: OutingPlan[] = [];
  const dayIds = new Set(dayPlaces.map((p) => p.id));

  if (dayPlaces.length) {
    // 行程大多是照某條懶人包排的，就用它的標題
    const best = guides
      .map((g) => ({ g, hit: guidePlaceIds(g).filter((id) => dayIds.has(id)).length }))
      .sort((a, b) => b.hit - a.hit)[0];
    const named = best && best.hit >= Math.max(1, Math.ceil(dayPlaces.length / 2)) ? best.g : null;
    const names = dayPlaces.map((p) => p.name);
    const shape = shapePlaces(dayPlaces);
    plans.push({
      key: 'day',
      source: 'itinerary',
      title: named?.title ?? `${names.slice(0, 3).join('、')}${names.length > 3 ? ` 等 ${names.length} 站` : ''}`,
      date,
      places: dayPlaces,
      ...shape,
      guideIds: named ? [named.id] : [],
      resetIds: dayPlaces.filter(isOutdoor).map((p) => p.id),
    });
  }

  for (const guideId of [...new Set(liveLogs.map((l) => l.guide_id))]) {
    const guide = guides.find((g) => g.id === guideId);
    if (!guide) continue;
    const placeIds = guidePlaceIds(guide);
    // 已經用「照這個排行程」排進那天的，算在行程那筆
    if (placeIds.length && placeIds.filter((id) => dayIds.has(id)).length * 2 >= placeIds.length) continue;
    const places = guide.stops.flatMap((s) => (s.place ? [s.place] : []));
    const shape = shapePlaces(places);
    const candidate = toCandidate(guide, shape.anchor);
    plans.push({
      key: `g:${guide.id}`,
      source: 'outing',
      title: guide.title,
      date,
      places,
      ...shape,
      // 懶人包的室內比例照推薦的算法（山上海邊沒對到地點的站也算戶外）
      indoorShare: candidate?.indoorShare ?? shape.indoorShare,
      guideIds: [guide.id],
      resetIds: [],
    });
  }
  return { plans, guides };
}

/** 一個點那天 9–18 點的逐時天氣；查不到回 null */
export async function fetchAreaForecast(at: { lat: number; lng: number }, date: string): Promise<AreaForecast | null> {
  const params = new URLSearchParams({
    latitude: at.lat.toFixed(4),
    longitude: at.lng.toFixed(4),
    hourly: 'apparent_temperature,precipitation_probability,precipitation,wind_gusts_10m',
    timezone: 'Asia/Taipei',
    start_date: date,
    end_date: date,
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const forecast = (await res.json()) as HourlyForecast;
    const day = summarizeWeather(forecast, [date], DAY_FROM, DAY_TO)[0];
    if (!day) return null;
    const { hourly } = forecast;
    const hours = hourly.time.flatMap((t, i) => {
      const hour = Number(t.slice(11, 13));
      return t.startsWith(date) && hour >= DAY_FROM && hour < DAY_TO
        ? [{ hour, chance: hourly.precipitation_probability[i], mm: hourly.precipitation[i] }]
        : [];
    });
    return { day, hours };
  } catch (err) {
    console.error('[line-webhook] 雨天檢查天氣查詢失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

/** 營業時間查詢的額度：整次檢查共用，超過就不查（卡片會寫沒查到） */
class HoursBudget {
  private asked = new Set<number>();
  private hours: HoursLookup;
  private left: number;

  constructor(hours: HoursLookup, left: number) {
    this.hours = hours;
    this.left = left;
  }

  async load(targets: HoursTarget[]): Promise<void> {
    const todo = targets.filter((t) => !this.asked.has(t.id)).slice(0, this.left);
    if (!todo.length) return;
    todo.forEach((t) => this.asked.add(t.id));
    this.left -= todo.length;
    await this.hours.load(todo);
  }

  closed(places: LocatedPlace[], date: string): number {
    return places.filter((p) => this.hours.on(p.id, date).state === 'closed').length;
  }
}

interface RankInputs {
  guides: GuideRow[];
  taste: Map<string, number>;
  occasions: Awaited<ReturnType<typeof fetchOccasions>>;
}

/** 室內為主、離原行程 15 公里內的懶人包，照「☔ 室內的」排序；那天有站沒開就換下一條 */
async function findGuide(plan: OutingPlan, inputs: RankInputs, budget: HoursBudget): Promise<Candidate | null> {
  const season = MONTH_SEASON[Number(plan.date.slice(5, 7)) - 1];
  const keys = activeOccasionKeys(inputs.occasions ?? [], [plan.date]);
  const pool = toCandidates(inputs.guides, season, keys, plan.anchor).filter(
    (c) =>
      (c.guide.duration === 'half' || c.guide.duration === 'day') &&
      c.km <= B_GUIDE_KM &&
      c.indoorShare >= 0.5 &&
      !plan.guideIds.includes(c.guide.id) &&
      occasionDateOk(c.guide, inputs.occasions, plan.date)
  );
  if (!pool.length) return null;
  const { sample } = sampleCandidates(pool, { kind: 'in', shown: [] }, Math.random, { taste: inputs.taste });
  let fallback: { c: Candidate; closed: number } | null = null;
  for (const c of sample.slice(0, 2)) {
    const stops = c.guide.stops.map((s) => s.place).filter(isLocated);
    await budget.load(stops);
    const closed = budget.closed(stops, plan.date);
    if (!closed) return c;
    if (!fallback || closed < fallback.closed) fallback = { c, closed };
  }
  return fallback?.c ?? sample[0];
}

/** 沒有合適的懶人包時：戶外站附近 3 公里內的室內地點，分類盡量不重複，去過的與排在別天的不推 */
async function findPlaces(db: SupabaseClient, plan: OutingPlan, budget: HoursBudget): Promise<{ place: LocatedPlace; km: number }[]> {
  const around = plan.outdoor.length ? plan.outdoor : [{ ...plan.anchor }];
  const lats = around.map((p) => p.lat);
  const lngs = around.map((p) => p.lng);
  const pad = 0.03;
  const { data, error } = await db
    .from('dating_map_places')
    .select(PLACE_COLUMNS)
    .eq('is_indoor', true)
    // 只挑願望清單／提案中的：去過的不推，已排在別天的也不搶
    .in('status', ['idea', 'proposed'])
    .in('category', ['museum', 'cafe', 'shop', 'diy', 'food'])
    .gte('lat', Math.min(...lats) - pad).lte('lat', Math.max(...lats) + pad)
    .gte('lng', Math.min(...lngs) - pad).lte('lng', Math.max(...lngs) + pad)
    .limit(500);
  if (error) {
    console.error('[line-webhook] 雨天備案地點查詢失敗', error.message);
    return [];
  }
  const inPlan = new Set(plan.places.map((p) => p.id));
  const near = ((data ?? []) as Place[])
    .filter(isLocated)
    .filter((p) => !inPlan.has(p.id))
    .map((place) => ({ place, km: Math.min(...around.map((o) => distanceKm(o, place))) }))
    .filter((x) => x.km <= B_PLACE_KM)
    // 想做清單裡的先、再看距離
    .sort((a, b) => Number(b.place.status === 'proposed') - Number(a.place.status === 'proposed') || a.km - b.km);
  const seen = new Set<string>();
  const varied = [...near.filter((x) => !seen.has(x.place.category) && seen.add(x.place.category)), ...near];
  const picked: { place: LocatedPlace; km: number }[] = [];
  for (const x of varied) {
    if (picked.length >= B_PLACES_MAX) break;
    if (picked.some((p) => p.place.id === x.place.id)) continue;
    await budget.load([x.place]);
    if (budget.closed([x.place], plan.date)) continue;
    picked.push(x);
  }
  return picked;
}

/** 檢查那天每個計畫；會下雨又戶外為主的才找 B 計畫 */
export async function checkRain(db: SupabaseClient, date: string, today: string): Promise<RainCheck[]> {
  const { plans, guides } = await loadPlans(db, date);
  const hours = new HoursLookup(db, today);
  if (!plans.length) return [];
  const budget = new HoursBudget(hours, HOURS_BUDGET);
  let inputs: RankInputs | null = null;
  const results: RainCheck[] = [];
  for (const plan of plans) {
    const forecast = await fetchAreaForecast(plan.anchor, date);
    const wet = forecast ? isWet(forecast.day) : false;
    const mostlyOutdoor = plan.indoorShare < 0.5;
    if (!forecast || !wet || !mostlyOutdoor) {
      results.push({ plan, forecast, wet, mostlyOutdoor, dry: null, b: null, hours });
      continue;
    }
    inputs ??= { guides, taste: await fetchTaste(db), occasions: await fetchOccasions(db, [date]) };
    const guide = await findGuide(plan, inputs, budget);
    const b: BPlan | null = guide
      ? { kind: 'guide', candidate: guide }
      : await findPlaces(db, plan, budget).then((places) => (places.length ? { kind: 'places' as const, places } : null));
    results.push({ plan, forecast, wet, mostlyOutdoor, dry: dryWindow(forecast.hours), b, hours });
  }
  return results;
}

export const needsPlanB = (r: RainCheck) => r.wet && r.mostlyOutdoor && r.forecast != null;

/** 「📅 換成 B 計畫」要送的資料 */
export function swapFor(r: RainCheck): RainSwap | null {
  if (!r.b) return null;
  const base = { date: r.plan.date, reset: r.plan.resetIds, plan: r.plan.key };
  return r.b.kind === 'guide'
    ? { ...base, guide: r.b.candidate.guide.id }
    : { ...base, places: r.b.places.map((p) => p.place.id) };
}

// ───────────────────────── 換成 B 計畫 ─────────────────────────

/**
 * 原本那天的戶外站用網頁「↩️ 退回」同一支 RPC（dating_map_reset_to_idea）退回願望清單，只動那天還排著的；
 * B 計畫的站照網頁「📅 照這個排行程」：願望清單／提案中的依順序定案到那天、排在那天最後，已在行程或去過的不動。
 * 回傳換了什麼，呼叫端用 recordSwap 記下來（換回原計畫靠它）
 */
export async function swapToPlanB(db: SupabaseClient, pass: string, swap: RainSwap, today: string): Promise<SwapResult> {
  const none = (text: string): SwapResult => ({ text, changed: false, bTitle: null, bGuideId: null, added: [], reset: [] });
  if (swap.date < today) return none('這個 B 計畫的日期已經過了');

  let resetRows: { id: number; name: string; sort_order: number | null }[] = [];
  if (swap.reset.length) {
    const { data, error } = await db
      .from('dating_map_places')
      .select('id,name,sort_order')
      .in('id', swap.reset)
      .eq('status', 'confirmed')
      .eq('visit_date', swap.date);
    if (error) throw error;
    resetRows = (data ?? []) as typeof resetRows;
  }

  let order: number[] = swap.places ?? [];
  let title = '附近的室內地點';
  let bTitle: string | null = null;
  if (swap.guide != null) {
    const guide = (await fetchGuides(db, { id: swap.guide }))[0];
    if (!guide) return none('這條懶人包已經刪掉了，到網頁挑別的');
    title = `「${guide.title}」`;
    bTitle = guide.title;
    order = [...new Set(guide.stops.flatMap((s) => (s.place ? [s.place.id] : [])))];
  }

  if (resetRows.length) {
    const { error: resetError } = await db.rpc('dating_map_reset_to_idea', { p_passphrase: pass, p_ids: resetRows.map((r) => r.id) });
    if (resetError) throw resetError;
  }

  const { data: rowsData, error: rowsError } = await db.from('dating_map_places').select('id,name,status').in('id', order);
  if (rowsError) throw rowsError;
  const rows = (rowsData ?? []) as { id: number; name: string; status: string }[];
  const resetIds = new Set(resetRows.map((r) => r.id));
  const todo = order
    .map((id) => rows.find((r) => r.id === id))
    .filter((r): r is { id: number; name: string; status: 'idea' | 'proposed' } =>
      r != null && (r.status === 'idea' || r.status === 'proposed') && !resetIds.has(r.id));
  if (bTitle === null) bTitle = todo.map((r) => r.name).slice(0, 3).join('、') || null;

  const { data: dayData, error: dayError } = await db
    .from('dating_map_places')
    .select('sort_order')
    .eq('visit_date', swap.date)
    .in('status', ['confirmed', 'done']);
  if (dayError) throw dayError;
  const orders = (dayData ?? []).map((r: { sort_order: number | null }) => r.sort_order ?? 0);
  const start = orders.length ? Math.max(...orders) + 1 : 0;
  const added: SwapResult['added'] = [];
  for (const [i, place] of todo.entries()) {
    const { error } = await db.rpc('dating_map_update', {
      p_passphrase: pass,
      p_id: place.id,
      p_status: 'confirmed',
      p_visit_date: swap.date,
      p_sort_order: start + i,
    });
    if (error) throw error;
    added.push({ id: place.id, status: place.status });
  }

  const resetNames = resetRows.map((r) => r.name);
  const reset = resetRows.map((r) => ({ id: r.id, sort_order: r.sort_order }));
  const base = { changed: added.length > 0 || reset.length > 0, bTitle, bGuideId: swap.guide ?? null, added, reset };
  const day = `${Number(swap.date.slice(5, 7))}/${Number(swap.date.slice(8, 10))}`;
  if (!todo.length && !resetNames.length) return { ...base, text: `✅ 已經換好了，${day} 的行程就是 B 計畫` };
  const skipped = rows.length - todo.length;
  return {
    ...base,
    text: [
      `📅 換好了：${title}${todo.length ? ` ${todo.length} 站排進 ${day}` : ''}`,
      ...(skipped > 0 ? [`（${skipped} 站原本就在行程裡或去過）`] : []),
      ...(resetNames.length ? [`↩️ ${resetNames.join('、')} 退回願望清單，天氣好再去`] : []),
    ].join('\n'),
  };
}

/** 記下這次換了什麼；回傳紀錄 id（失敗回 null，只是不能一鍵換回） */
export async function recordSwap(
  db: SupabaseClient,
  pass: string,
  info: { date: string; planKey: string; planTitle: string | null; rainChance: number | null },
  result: SwapResult,
  how: 'auto' | 'line' | 'web',
  by: string | null,
): Promise<number | null> {
  if (!result.changed) return null;
  const { data, error } = await db.rpc('dating_map_rain_swap_record', {
    p_passphrase: pass,
    p_target_date: info.date,
    p_plan_key: info.planKey,
    p_plan_title: info.planTitle,
    p_b_guide_id: result.bGuideId,
    p_b_title: result.bTitle,
    p_added: result.added,
    p_reset: result.reset,
    p_how: how,
    p_rain_chance: info.rainChance,
    p_by: by,
  });
  if (error) {
    console.error('[line-webhook] 換 B 計畫紀錄失敗', error.message);
    return null;
  }
  return typeof data === 'number' ? data : Number(data) || null;
}

export interface UndoResult {
  ok: boolean;
  already: boolean;
  removed: number;
  back: number;
  date: string;
  plan_title: string | null;
  b_title: string | null;
}

/** 換回原計畫（dating_map_rain_swap_undo，LINE 與網頁同一支）；回一句話 */
export async function undoSwap(db: SupabaseClient, pass: string, swapId: number, by: string | null): Promise<string> {
  const { data, error } = await db.rpc('dating_map_rain_swap_undo', { p_passphrase: pass, p_swap_id: swapId, p_by: by });
  if (error) {
    if (/日期已經過了/.test(error.message)) return '那天已經過了，不用換回來';
    if (/找不到/.test(error.message)) return '找不到這次換的紀錄，到網頁行程手動調整';
    throw error;
  }
  return undoText(data as UndoResult);
}

export function undoText(r: UndoResult): string {
  const day = `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8, 10))}`;
  const original = r.plan_title ? `「${r.plan_title}」` : '原計畫';
  if (r.already) return `✅ ${day} 已經換回${original}了`;
  if (!r.removed && !r.back) return `↩️ ${day} 的行程後來有改過，沒有東西要換回；照原計畫就好`;
  return [
    `↩️ 換回${original}了`,
    ...(r.back ? [`${r.back} 站排回 ${day}`] : []),
    ...(r.removed ? [`B 計畫的 ${r.removed} 站放回原本的清單`] : []),
    '☂️ 記得帶傘',
  ].join('\n');
}

/** 按「☀️ 照原計畫」記下來，當天早上不自動換；失敗只記 log */
export async function keepPlan(db: SupabaseClient, pass: string, date: string, planKey: string, by: string): Promise<void> {
  const { error } = await db.rpc('dating_map_rain_keep', { p_passphrase: pass, p_target_date: date, p_plan_key: planKey, p_by: by });
  if (error) console.error('[line-webhook] 照原計畫紀錄失敗', error.message);
}

/**
 * 推播收件人：dating_map_settings 的 key（預設 rain_check_recipients；名字陣列，要在 LINE_USER_MAP 裡），沒設就只推阿康。
 * 早上自動換用 rain_auto_recipients、出發前一晚檢查用 night_check_recipients
 */
export async function rainRecipients(db: SupabaseClient, key = 'rain_check_recipients'): Promise<string[]> {
  const fallback = ['阿康'];
  const { data, error } = await db.from('dating_map_settings').select('value').eq('key', key).maybeSingle();
  if (error) {
    console.error('[line-webhook] 雨天推播收件人讀取失敗', error.message);
    return fallback;
  }
  const value = (data as { value?: unknown } | null)?.value;
  return Array.isArray(value) && value.length && value.every((v) => typeof v === 'string') ? (value as string[]) : fallback;
}

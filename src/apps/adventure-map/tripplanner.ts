/**
 * 🧳 長假規劃器：輸入放幾天、兩人總預算、出發日與交通方式，從全台懶人包組出 3 個多日方案。
 *
 * 不是隨機抽（LINE 的 suggestMulti 才是），而是把每個候選都算分：
 * (a) 現成的多日旅行（同 trip_key）裁成 N 天，不夠就接附近的一日懶人包；
 * (b) 依縣市聚落自己拼：同縣市（＋40 公里內）的一日懶人包，從離台北近的那條開始一路接最近的，不重複地點。
 * 分數看季節、節慶、預算、從士林出發的辛苦程度、沒去過的縣市。
 *
 * 上半部是純函式（不碰 DOM，方便之後搬到 LINE bot），下半部是 modal。由 index.ts 動態載入；
 * 只從共用模組（ui／data／occasions）拿東西，寫入（排行程、存旅行卡片）都交給呼叫端的 callback。
 *
 * 連假快捷鍵：原本想列 2027 年的連續假期，但人事行政總處的辦公日曆表網頁與 PDF 都擋自動讀取，
 * 沒辦法對官方來源核對，所以先不做，只預設「下一個週末」。
 */
import type { PlaceEntry } from '../../shared/types';
import type { Guide, Occasion, TripInput } from './supabase';
import {
  guideDay,
  tripTransportRule,
  TRIP_FOOD_PER_DAY,
  TRIP_STAY_PER_NIGHT,
  type TripTransportPref,
  type TripTransportRule,
} from './data';
import { esc, openModal, showToast } from './ui';
import { occasionPhase, todayTaipei, RAIN_CHANCE } from './occasions';
import { guideTasteScore, hasTaste, peopleOn, TASTE_BADGE_MIN, type TasteBundle } from './pairtaste';
import { seasonalRevisit } from '../../../supabase/functions/line-webhook/revisit';
import type { PersonTaste } from '../../../supabase/functions/line-webhook/taste';

// ───────────────────────── 常數 ─────────────────────────

/** 士林站，與 LINE 去哪玩的 ORIGIN 相同 */
const ORIGIN = { lat: 25.0936, lng: 121.5262 };
export const MIN_DAYS = 2;
export const MAX_DAYS = 5;
/** 縣市聚落：同縣市以外，離聚落中心這麼近的一日懶人包也拿來拼 */
const CLUSTER_KM = 40;
/** 現成多日旅行不夠天數時，接這麼近的一日懶人包 */
const EXTEND_KM = 40;
/** 拼行程時跨縣市的距離懲罰（公里），讓同縣市的優先 */
const CROSS_COUNTY_KM = 15;
/** 住宿提示、雨天備案地點的範圍 */
const NEAR_KM = 5;
const TOP_OPTIONS = 3;
/** 兩人喜好（−1 到 1）在規劃分數的比重：跟當季加分同級，不會蓋過季節與預算 */
const PLANNER_TASTE_WEIGHT = 0.8;
/** 出發日在今天起 7 天內才查天氣 */
const FORECAST_DAYS = 7;
const WEATHER_TTL_MS = 60 * 60 * 1000;
/** 天氣重排：省下的「戶外比例 × 降雨機率」總和要超過這個才換順序，免得為了一兩成的差別亂動 */
const REORDER_GAIN = 15;
/** 住家附近的縣市不當成長假目的地（還是可以被別的聚落借去用） */
const HOME_COUNTIES = new Set(['台北市', '新北市', '基隆市']);
/** 與 LINE suggest.ts NOT_CASUAL 同精神：要申請入山、住山屋、攀岩溯溪的不排進一般長假 */
const NOT_CASUAL =
  /入山證|入園證|入山申請|入園申請|申請入山|申請入園|需申請|申請許可|線上申請|山莊|山屋|排雲|抽籤|拉繩|繩索|攀繩|垂降|攀爬|攀岩|岩場|溯溪|野溪|登山經驗|紮營|野營/;
const MONTH_SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

// ───────────────────────── 型別 ─────────────────────────

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PlannerInput {
  days: number;
  /** 兩人總預算（元）；null＝不比預算 */
  budget: number | null;
  /** YYYY-MM-DD */
  startDate: string;
  transport: TripTransportPref;
  preferNew: boolean;
}

/** 一條懶人包算好的屬性 */
export interface GuideInfo {
  guide: Guide;
  /** 有座標的站對到的地點（去重） */
  places: PlaceEntry[];
  placeIds: Set<number>;
  /** 各站地點最多的縣市 */
  county: string | null;
  /** 各站地點最多的「縣市＋鄉鎮區」 */
  district: string | null;
  centroid: LatLng | null;
  /** 有連地點的站裡室內的比例（沒有地點為 0） */
  indoorShare: number;
  /** time_text 解析出的時段，例如「09:00–18:00」 */
  span: string | null;
  /** 各站 cost 解析出的金額（兩人），解析不到的站不算 */
  stopCost: number;
  /** 要申請、要經驗的路線 */
  risky: boolean;
}

export type RainBackup =
  | { kind: 'self' }
  | { kind: 'guide'; guide: Guide }
  | { kind: 'places'; places: PlaceEntry[] }
  | { kind: 'none' };

export interface DayForecast {
  date: string;
  max: number | null;
  min: number | null;
  rainChance: number | null;
}

export interface PlanDay {
  date: string;
  info: GuideInfo;
  /** 這晚住哪一區；最後一天不住 */
  stay: { area: string; hints: PlaceEntry[] } | null;
  rain: RainBackup;
  weather: DayForecast | null;
}

export interface Budget {
  transport: number;
  stay: number;
  food: number;
  tickets: number;
  total: number;
  budget: number | null;
  /** null＝沒填預算 */
  ok: boolean | null;
}

export interface PlanOption {
  key: string;
  title: string;
  source: 'trip' | 'cluster';
  /** 主要縣市（area_prefix 用） */
  county: string;
  days: PlanDay[];
  rule: TripTransportRule;
  /** 實際採用的交通方式說明 */
  transportText: string;
  budget: Budget;
  score: number;
  /** 卡片上的推薦理由 */
  reasons: string[];
  /** 要提醒的事（季節不合、天氣重排、改搭大眾運輸…） */
  notes: string[];
}

export interface PlannerData {
  guides: Guide[];
  places: PlaceEntry[];
  occasions: Occasion[];
  /** 兩人的個人與情境喜好（偵探、回饋、二選一）；沒有或讀不到就不列入分數 */
  taste?: TasteBundle | null;
}

// ───────────────────────── 小工具 ─────────────────────────

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function seasonOf(date: string): string {
  return MONTH_SEASON[Number(date.slice(5, 7)) - 1];
}

/** 下一個週六；今天就是週六時排下週（當天才規劃長假來不及） */
export function nextWeekend(today: string): string {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, (6 - dow + 7) % 7 || 7);
}

function shortDate(date: string): string {
  const dow = WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${dow}）`;
}

function mode<T>(values: T[]): T | null {
  const counts = new Map<T, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  let best: T | null = null;
  let bestN = 0;
  counts.forEach((n, v) => {
    if (n > bestN) {
      best = v;
      bestN = n;
    }
  });
  return best;
}

function centroidOf(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

const isLocated = (p: PlaceEntry | undefined): p is PlaceEntry & LatLng => p != null && p.lat != null && p.lng != null;

/** 縣市名去掉「縣／市」，標題用 */
function countyShort(county: string): string {
  return county.replace(/[縣市]$/, '');
}

/** 金額顯示：$12,300 */
export function money(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/**
 * 解析懶人包一站的 cost（來源原文）成兩人的金額：
 * 有「免費／無門票」又沒數字＝0；取第一個「N 元」，停車費算一台車（只有開車才算），其餘當每人價格 ×2。
 * 解析不到（「需購票」「自費行程」）回 null，不算進門票。
 */
export function parseStopCost(text: string | null, transport: TripTransportPref): number | null {
  if (!text) return null;
  const m = /(\d[\d,]*)\s*元/.exec(text);
  if (!m) return /免費|無門票|免門票/.test(text) ? 0 : null;
  const amount = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(amount)) return null;
  const parking = /停車/.test(text.slice(0, m.index));
  if (parking) return transport === 'drive' ? amount : 0;
  return amount * 2;
}

/** 各站 time_text 第一個與最後一個 HH:MM */
export function guideSpan(guide: Guide): string | null {
  const times = guide.stops.flatMap((s) => [...(s.time_text || '').matchAll(/(\d{1,2}):(\d{2})/g)].map((m) => `${m[1].padStart(2, '0')}:${m[2]}`));
  if (!times.length) return null;
  const first = times[0];
  const last = times[times.length - 1];
  return first === last ? first : `${first}–${last}`;
}

function riskText(g: Guide): string {
  return [g.title, g.summary, ...g.stops.flatMap((s) => [s.label, s.tip, s.transit])].filter(Boolean).join(' ');
}

export function guideInfo(guide: Guide, placeById: Map<number, PlaceEntry>, transport: TripTransportPref): GuideInfo {
  const linked = guide.stops
    .map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined))
    .filter((p): p is PlaceEntry => p != null)
    .filter((p, i, arr) => arr.indexOf(p) === i);
  const located = linked.filter(isLocated);
  const areas = linked.map((p) => p.area).filter((a): a is string => !!a);
  const stopCost = guide.stops.reduce((sum, s) => sum + (parseStopCost(s.cost, transport) ?? 0), 0);
  return {
    guide,
    places: linked,
    placeIds: new Set(linked.map((p) => p.id)),
    county: mode(areas.map((a) => a.slice(0, 3))),
    district: mode(areas),
    centroid: centroidOf(located),
    indoorShare: linked.length ? linked.filter((p) => p.is_indoor === true).length / linked.length : 0,
    span: guideSpan(guide),
    stopCost,
    risky: NOT_CASUAL.test(riskText(guide)),
  };
}

/** 同一天的路線 A／B 只留一條；排序同 LINE buildMultiTrips：Day N → 路線 → sort_order → id */
function tripDays(list: Guide[]): Guide[] {
  const sorted = [...list].sort((a, b) => {
    const da = guideDay(a.title);
    const db = guideDay(b.title);
    if (da && db && da.day !== db.day) return da.day - db.day;
    if (da && db && da.route !== db.route) return da.route.localeCompare(db.route);
    return a.id - b.id;
  });
  const seen = new Set<number>();
  return sorted.filter((g, i) => {
    const day = guideDay(g.title)?.day ?? i + 1;
    if (seen.has(day)) return false;
    seen.add(day);
    return true;
  });
}

/** 有標節慶的路線只在節慶推薦期間內排；節慶表讀不到時一律不排（同 LINE） */
function occasionOk(g: Guide, occasions: Occasion[], dates: string[]): boolean {
  if (!g.occasions.length) return true;
  return occasions.some((o) => g.occasions.includes(o.key) && dates.some((d) => occasionPhase(o, d) != null));
}

function occasionHits(g: Guide, occasions: Occasion[], dates: string[]): Occasion[] {
  return occasions.filter((o) => g.occasions.includes(o.key) && dates.some((d) => occasionPhase(o, d) != null));
}

/** 節慶路線的站全都去過，但最近一次都早於這次推薦期間開始 → 去年去過、今年可以再去（同 LINE toCandidates） */
function revisitable(g: Guide, occasions: Occasion[], dates: string[], placeById: ReadonlyMap<number, PlaceEntry>): boolean {
  const starts = occasionHits(g, occasions, dates).map((o) => addDays(o.start_date, -o.lead_days));
  const places = g.stops.map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined)).filter((p): p is PlaceEntry => p != null);
  return starts.length > 0 && seasonalRevisit(places, starts.sort()[0]);
}

function seasonFit(g: Guide, season: string): 1 | 0 | -1 {
  if (!g.seasons.length) return 0;
  return g.seasons.includes(season as Guide['seasons'][number]) ? 1 : -1;
}

/** 同一個交通分區（data.ts TRIP_TRANSPORT_RULES）才能接在一起：直線 40 公里內也可能隔著中央山脈或海 */
function zoneOf(i: GuideInfo): string {
  return tripTransportRule(i.district).key;
}

/** 一日、半日、沒寫天數的單條懶人包才拿來拼（多日旅行的各天另外處理） */
function isSingleDay(g: Guide): boolean {
  return !g.trip_key && g.duration !== 'multi';
}

// ───────────────────────── 組方案 ─────────────────────────

interface Draft {
  key: string;
  title: string;
  source: 'trip' | 'cluster';
  infos: GuideInfo[];
  extended: number;
}

/** 從 start 起一路接最近的，不重複地點；pool 裡同縣市的優先 */
function greedyChain(start: GuideInfo, pool: GuideInfo[], need: number, used: Set<number>, county: string | null): GuideInfo[] {
  const chain: GuideInfo[] = [];
  const usedPlaces = new Set(used);
  let last = start;
  const remaining = [...pool];
  while (chain.length < need) {
    let best: GuideInfo | null = null;
    let bestKm = Infinity;
    for (const g of remaining) {
      if (!g.centroid || !last.centroid) continue;
      if ([...g.placeIds].some((id) => usedPlaces.has(id))) continue;
      const km = distanceKm(last.centroid, g.centroid) + (county && g.county !== county ? CROSS_COUNTY_KM : 0);
      if (km < bestKm) {
        best = g;
        bestKm = km;
      }
    }
    if (!best) break;
    chain.push(best);
    best.placeIds.forEach((id) => usedPlaces.add(id));
    remaining.splice(remaining.indexOf(best), 1);
    last = best;
  }
  return chain;
}

function tripTitle(first: Guide): string {
  const base = first.title.split(/[・\s]*Day\s*\d+/)[0].trim();
  return base || first.title;
}

/** (a) 現成多日旅行，裁成或延長到 N 天 */
function tripDrafts(infos: GuideInfo[], singles: GuideInfo[], n: number): Draft[] {
  const groups = new Map<string, GuideInfo[]>();
  infos.forEach((i) => {
    const k = i.guide.trip_key;
    if (!k) return;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const drafts: Draft[] = [];
  groups.forEach((list, tripKey) => {
    if (list.some((i) => i.risky)) return;
    const byId = new Map(list.map((i) => [i.guide.id, i]));
    const days = tripDays(list.map((i) => i.guide)).map((g) => byId.get(g.id)!);
    let chosen = days.slice(0, n);
    let extended = 0;
    if (chosen.length < n) {
      const center = centroidOf(chosen.map((d) => d.centroid).filter((c): c is LatLng => c != null));
      if (!center) return;
      const zone = zoneOf(chosen[0]);
      const near = singles.filter((s) => s.centroid && zoneOf(s) === zone && distanceKm(center, s.centroid) <= EXTEND_KM);
      const used = new Set(chosen.flatMap((d) => [...d.placeIds]));
      const more = greedyChain(chosen[chosen.length - 1], near, n - chosen.length, used, chosen[0].county);
      extended = more.length;
      chosen = [...chosen, ...more];
    }
    if (chosen.length < n) return;
    const title = tripTitle(days[0].guide);
    drafts.push({
      key: `trip:${tripKey}`,
      title: extended ? `${title}＋附近 ${extended} 天` : days.length > n ? `${title}（前 ${n} 天）` : title,
      source: 'trip',
      infos: chosen,
      extended,
    });
  });
  return drafts;
}

/** (b) 依縣市聚落拼：從離士林最近的那條開始，一路接最近的 */
function clusterDrafts(singles: GuideInfo[], n: number): Draft[] {
  const counties = [...new Set(singles.map((s) => s.county).filter((c): c is string => !!c && !HOME_COUNTIES.has(c)))];
  const drafts: Draft[] = [];
  for (const county of counties) {
    const own = singles.filter((s) => s.county === county && s.centroid);
    const center = centroidOf(own.map((s) => s.centroid!));
    if (!center) continue;
    const zone = zoneOf(own[0]);
    const pool = singles.filter(
      (s) => s.centroid && (s.county === county || (zoneOf(s) === zone && distanceKm(center, s.centroid) <= CLUSTER_KM))
    );
    if (pool.length < n) continue;
    const start = [...own].sort((a, b) => distanceKm(ORIGIN, a.centroid!) - distanceKm(ORIGIN, b.centroid!))[0];
    const chain = [start, ...greedyChain(start, pool.filter((p) => p !== start), n - 1, new Set(start.placeIds), county)];
    if (chain.length < n) continue;
    // 標題列出實際經過的縣市（同交通分區可能跨縣市，例如新竹尖石接桃園復興）
    const passed = [...new Set(chain.map((c) => c.county).filter((c): c is string => !!c))].slice(0, 3).map(countyShort);
    drafts.push({ key: `cluster:${county}`, title: `${passed.join('・')} ${n} 天（懶人包拼的）`, source: 'cluster', infos: chain, extended: 0 });
  }
  return drafts;
}

function rainBackup(day: GuideInfo, usedGuides: Set<number>, indoorPool: GuideInfo[], places: PlaceEntry[]): RainBackup {
  if (day.indoorShare >= 0.5) return { kind: 'self' };
  if (day.centroid) {
    const c = day.centroid;
    const guide = indoorPool
      .filter((g) => g.county === day.county && !usedGuides.has(g.guide.id) && g.centroid)
      .sort((a, b) => distanceKm(c, a.centroid!) - distanceKm(c, b.centroid!))[0];
    if (guide) {
      usedGuides.add(guide.guide.id);
      return { kind: 'guide', guide: guide.guide };
    }
    const near = places
      .filter((p): p is PlaceEntry & LatLng => isLocated(p) && p.is_indoor === true && p.category !== 'stay' && !day.placeIds.has(p.id))
      .map((p) => ({ p, km: distanceKm(c, p) }))
      .filter((x) => x.km <= NEAR_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, 2)
      .map((x) => x.p);
    if (near.length) return { kind: 'places', places: near };
  }
  return { kind: 'none' };
}

function stayFor(day: GuideInfo, stays: (PlaceEntry & LatLng)[]): { area: string; hints: PlaceEntry[] } | null {
  if (!day.district && !day.centroid) return null;
  const c = day.centroid;
  const hints = c
    ? stays
        .map((p) => ({ p, km: distanceKm(c, p) }))
        .filter((x) => x.km <= NEAR_KM)
        .sort((a, b) => a.km - b.km)
        .slice(0, 2)
        .map((x) => x.p)
    : [];
  return { area: day.district || day.county || '當天最後一站附近', hints };
}

interface Context {
  input: PlannerInput;
  dates: string[];
  season: string;
  occasions: Occasion[];
  places: PlaceEntry[];
  stays: (PlaceEntry & LatLng)[];
  indoorPool: GuideInfo[];
  visitedCounties: Set<string>;
  /** 兩人在出發日（季節、平假日）的喜好；沒有線索是 null */
  people: PersonTaste[] | null;
  placeById: ReadonlyMap<number, PlaceEntry>;
  /** 去年去過、今年節慶再去的懶人包 id：不當作去過 */
  revisit: Set<number>;
}

/** 依天的順序把 infos 排成方案：日期、住宿、雨天備案、預算（分數另算） */
function assemble(draft: Draft, ctx: Context): Omit<PlanOption, 'score' | 'reasons'> {
  const { input, dates } = ctx;
  const usedGuides = new Set(draft.infos.map((i) => i.guide.id));
  const days: PlanDay[] = draft.infos.map((info, i) => ({
    date: dates[i],
    info,
    stay: i < draft.infos.length - 1 ? stayFor(info, ctx.stays) : null,
    rain: rainBackup(info, usedGuides, ctx.indoorPool, ctx.places),
    weather: null,
  }));

  const mainArea = mode(draft.infos.flatMap((i) => i.places.map((p) => p.area).filter((a): a is string => !!a)));
  const county = mainArea?.slice(0, 3) || draft.infos[0].county || '';
  const rule = tripTransportRule(mainArea);
  const notes: string[] = [];
  const canDrive = input.transport === 'drive' && rule.drive != null;
  if (input.transport === 'drive' && !rule.drive) notes.push(`${rule.label}開車去不了，交通改用大眾運輸估算`);
  const transport = canDrive ? rule.drivePerCar : rule.publicPerPerson * 2 + rule.localPerDay * input.days;
  const transportText = canDrive ? `🚗 ${rule.drive}` : `${rule.label}：${rule.public}`;
  const stay = (input.days - 1) * TRIP_STAY_PER_NIGHT;
  const food = input.days * TRIP_FOOD_PER_DAY;
  const tickets = draft.infos.reduce((s, i) => s + i.stopCost, 0);
  const total = transport + stay + food + tickets;
  const budget: Budget = {
    transport,
    stay,
    food,
    tickets,
    total,
    budget: input.budget,
    ok: input.budget != null ? total <= input.budget : null,
  };

  const offSeason = draft.infos.filter((i) => seasonFit(i.guide, ctx.season) < 0);
  if (offSeason.length) notes.push(`${offSeason.map((i) => `「${i.guide.title}」`).join('、')}不是這個季節最好的時候`);
  if (draft.extended) notes.push(`後 ${draft.extended} 天是附近的一日懶人包接上去的`);

  return { key: draft.key, title: draft.title, source: draft.source, county, days, rule, transportText, budget, notes };
}

function scoreOption(opt: Omit<PlanOption, 'score' | 'reasons'>, draft: Draft, ctx: Context): { score: number; reasons: string[] } {
  const n = ctx.input.days;
  const reasons: string[] = [];
  let score = 0;

  // 季節：當季 +1、全年 0、不合 -2，取平均
  const fits = draft.infos.map((i) => seasonFit(i.guide, ctx.season));
  const seasonAvg = fits.reduce<number>((s, f) => s + (f < 0 ? -2 : f), 0) / n;
  score += seasonAvg * 0.8;
  if (fits.some((f) => f > 0)) reasons.push('🍂 正是季節');

  // 節慶
  const hits = [...new Map(draft.infos.flatMap((i) => occasionHits(i.guide, ctx.occasions, ctx.dates)).map((o) => [o.key, o])).values()];
  if (hits.length) {
    score += Math.min(1.5, hits.length * 1);
    reasons.push(hits.map((o) => `${o.emoji} ${o.label}`).join('、'));
  }

  // 預算
  if (opt.budget.ok === true) {
    score += 0.8;
    reasons.push('💰 預算內');
  } else if (opt.budget.ok === false && opt.budget.budget) {
    score -= Math.min(2, ((opt.budget.total - opt.budget.budget) / opt.budget.budget) * 4);
  }

  // 從士林出發的辛苦程度：來回時數攤到每一天；反過來，近郊排 4、5 天有點浪費長假
  score -= ((opt.rule.hours * 2) / n) * 0.25;
  if (opt.rule.hours < 2 && n >= 4) score -= (n - 3) * 0.3;

  // 沒去過的縣市
  const visited = ctx.visitedCounties.has(opt.county);
  if (ctx.input.preferNew) {
    score += visited ? -0.3 : 1.2;
    if (!visited) reasons.push('🗺️ 還沒去過');
  } else if (!visited) {
    score += 0.15;
  }

  // 兩人都喜歡：同 LINE 去哪玩用的分數（偵探、回饋、二選一、按讚），各天平均；口味只加減分，不蓋過季節與預算
  if (ctx.people) {
    const avg = draft.infos.reduce((s, i) => s + guideTasteScore(i.guide, ctx.placeById, ctx.people!), 0) / draft.infos.length;
    score += PLANNER_TASTE_WEIGHT * avg;
    if (avg >= TASTE_BADGE_MIN) reasons.push('💞 合你們口味');
  }

  // 去過的地點、想做清單
  const located = draft.infos.filter((i) => !ctx.revisit.has(i.guide.id)).flatMap((i) => i.places);
  if (located.length) score -= (located.filter((p) => p.status === 'done').length / located.length) * 0.8;
  const wish = located.filter((p) => p.status === 'proposed' || p.status === 'confirmed').length;
  if (wish) {
    score += Math.min(0.75, wish * 0.25);
    reasons.push(`📝 有 ${wish} 個想做清單的點`);
  }

  // 現成多日旅行比較順，延長的天數略扣
  if (draft.source === 'trip') {
    score += 0.3 - draft.extended * 0.1;
    reasons.push('🧭 整趟有人走過');
  }
  return { score, reasons };
}

/** 主程式：回傳分數最高的 3 個方案（盡量不同縣市） */
export function planTrips(data: PlannerData, input: PlannerInput): PlanOption[] {
  const n = Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(input.days)));
  const inp = { ...input, days: n };
  const dates = Array.from({ length: n }, (_, i) => addDays(input.startDate, i));
  const season = seasonOf(input.startDate);
  const placeById = new Map(data.places.map((p) => [p.id, p]));
  const revisit = new Set(
    data.guides.filter((g) => g.stops.length && revisitable(g, data.occasions, dates, placeById)).map((g) => g.id)
  );

  const infos = data.guides
    .filter((g) => g.stops.length && occasionOk(g, data.occasions, dates))
    .map((g) => guideInfo(g, placeById, input.transport))
    .filter((i) => i.centroid != null && (revisit.has(i.guide.id) || !i.places.every((p) => p.status === 'done')));
  const singles = infos.filter((i) => isSingleDay(i.guide) && !i.risky && seasonFit(i.guide, season) >= 0);

  const ctx: Context = {
    input: inp,
    dates,
    season,
    occasions: data.occasions,
    places: data.places,
    stays: data.places.filter((p): p is PlaceEntry & LatLng => isLocated(p) && p.category === 'stay'),
    indoorPool: infos.filter((i) => isSingleDay(i.guide) && !i.risky && i.indoorShare >= 0.5),
    visitedCounties: new Set(data.places.filter((p) => p.status === 'done' && p.area).map((p) => p.area!.slice(0, 3))),
    people: hasTaste(data.taste ?? null) ? peopleOn(data.taste!, input.startDate) : null,
    placeById,
    revisit,
  };

  const drafts = [...tripDrafts(infos, singles, n), ...clusterDrafts(singles, n)];
  const scored = drafts
    .map((d) => {
      const opt = assemble(d, ctx);
      return { ...opt, ...scoreOption(opt, d, ctx) };
    })
    .sort((a, b) => b.score - a.score);

  const picked: PlanOption[] = [];
  const counties = new Set<string>();
  for (const o of scored) {
    if (picked.length >= TOP_OPTIONS) break;
    if (counties.has(o.county)) continue;
    picked.push(o);
    counties.add(o.county);
  }
  for (const o of scored) {
    if (picked.length >= TOP_OPTIONS) break;
    if (!picked.includes(o)) picked.push(o);
  }
  return picked;
}

// ───────────────────────── 天氣 ─────────────────────────

/** 出發日在今天起 7 天內才查（Open-Meteo 越遠越不準） */
export function forecastable(startDate: string, today: string): boolean {
  const d = daysBetween(today, startDate);
  return d >= 0 && d < FORECAST_DAYS;
}

/**
 * 天氣重排（只用在自己拼的方案）：試所有排列（最多 5! = 120 種），
 * 讓「戶外比例 × 降雨機率」總和最小；比原本省超過 REORDER_GAIN 才換。回傳新順序（guide 的 index），不換回 null
 */
export function bestOrder(outdoor: number[], rain: (number | null)[][]): number[] | null {
  const n = outdoor.length;
  const cost = (perm: number[]) =>
    perm.reduce((s, g, day) => s + outdoor[g] * (rain[g]?.[day] ?? RAIN_CHANCE * 0.6), 0);
  const identity = Array.from({ length: n }, (_, i) => i);
  let best = identity;
  let bestCost = cost(identity);
  const base = bestCost;
  const permute = (prefix: number[], rest: number[]) => {
    if (!rest.length) {
      const c = cost(prefix);
      if (c < bestCost) {
        best = prefix;
        bestCost = c;
      }
      return;
    }
    rest.forEach((x, i) => permute([...prefix, x], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  permute([], identity);
  return base - bestCost > REORDER_GAIN ? best : null;
}

interface OpenMeteoDaily {
  time?: string[];
  temperature_2m_max?: (number | null)[];
  temperature_2m_min?: (number | null)[];
  precipitation_probability_max?: (number | null)[];
}

const weatherCache = new Map<string, { at: number; data: Promise<DayForecast[][]> }>();

/** 一次查多個座標（Open-Meteo 支援逗號分隔），每個座標回 dates 對應的預報；快取 1 小時，失敗清掉快取 */
export function fetchForecasts(points: LatLng[], dates: string[]): Promise<DayForecast[][]> {
  const key = `${points.map((p) => `${p.lat.toFixed(2)},${p.lng.toFixed(2)}`).join(';')}|${dates.join(',')}`;
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.at < WEATHER_TTL_MS) return hit.data;

  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(4)).join(','),
    longitude: points.map((p) => p.lng.toFixed(4)).join(','),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'Asia/Taipei',
    start_date: dates[0],
    end_date: dates[dates.length - 1],
  });
  const data = fetch(`https://api.open-meteo.com/v1/forecast?${params}`)
    .then((res) => {
      if (!res.ok) throw new Error(`open-meteo ${res.status}`);
      return res.json() as Promise<{ daily?: OpenMeteoDaily } | { daily?: OpenMeteoDaily }[]>;
    })
    .then((body) => {
      const list = Array.isArray(body) ? body : [body];
      return points.map((_, i) => {
        const daily = list[i]?.daily ?? {};
        const time = daily.time ?? [];
        return dates.map((date) => {
          const j = time.indexOf(date);
          const at = (arr: (number | null)[] | undefined) => (j >= 0 && arr ? arr[j] ?? null : null);
          return { date, max: at(daily.temperature_2m_max), min: at(daily.temperature_2m_min), rainChance: at(daily.precipitation_probability_max) };
        });
      });
    });
  weatherCache.set(key, { at: Date.now(), data });
  data.catch(() => weatherCache.delete(key));
  return data;
}

/**
 * 幫方案補上天氣；自己拼的方案依天氣重排天數（重排後住宿、備案跟著重算），並在 notes 註明。
 * 回傳新的方案陣列，查不到天氣就原樣回傳
 */
export async function withWeather(options: PlanOption[], data: PlannerData, input: PlannerInput, today: string): Promise<PlanOption[]> {
  if (!options.length || !forecastable(input.startDate, today)) return options;
  const lastForecast = addDays(today, FORECAST_DAYS - 1);
  const dates = options[0].days.map((d) => d.date).filter((d) => d <= lastForecast);
  if (!dates.length) return options;

  const points: LatLng[] = [];
  const index = new Map<string, number>();
  options.forEach((o) =>
    o.days.forEach((d) => {
      const c = d.info.centroid;
      if (!c) return;
      const k = `${o.key}|${d.info.guide.id}`;
      index.set(k, points.length);
      points.push(c);
    })
  );
  if (!points.length) return options;

  const forecasts = await fetchForecasts(points, dates);
  const forecastFor = (o: PlanOption, guideId: number, date: string): DayForecast | null => {
    const i = index.get(`${o.key}|${guideId}`);
    return i != null ? forecasts[i]?.find((f) => f.date === date) ?? null : null;
  };

  return options.map((o) => {
    let days = o.days;
    const notes = [...o.notes];
    if (o.source === 'cluster') {
      const outdoor = days.map((d) => 1 - d.info.indoorShare);
      const rain = days.map((d) => o.days.map((slot) => forecastFor(o, d.info.guide.id, slot.date)?.rainChance ?? null));
      const order = bestOrder(outdoor, rain);
      if (order) {
        const reordered = rebuildDays(order.map((i) => days[i].info), o, data);
        const moved = reordered.filter((d, i) => d.info !== days[i].info && d.info.indoorShare < 0.5);
        days = reordered;
        notes.unshift(
          `☔ 依天氣調了順序：${moved.map((d) => `「${d.info.guide.title}」改到 ${shortDate(d.date)}`).join('、') || '戶外的排到比較乾的日子'}`
        );
      }
    }
    return { ...o, notes, days: days.map((d) => ({ ...d, weather: forecastFor(o, d.info.guide.id, d.date) })) };
  });
}

/** 天氣重排後依新順序重算住宿與雨天備案（日期不變） */
function rebuildDays(infos: GuideInfo[], o: PlanOption, data: PlannerData): PlanDay[] {
  const usedGuides = new Set(infos.map((i) => i.guide.id));
  const placeById = new Map(data.places.map((p) => [p.id, p]));
  const stays = data.places.filter((p): p is PlaceEntry & LatLng => isLocated(p) && p.category === 'stay');
  const indoorPool = data.guides
    .filter((g) => isSingleDay(g) && g.stops.length)
    .map((g) => guideInfo(g, placeById, 'public'))
    .filter((i) => !i.risky && i.indoorShare >= 0.5);
  return infos.map((info, i) => ({
    date: o.days[i].date,
    info,
    stay: i < infos.length - 1 ? stayFor(info, stays) : null,
    rain: rainBackup(info, usedGuides, indoorPool, data.places),
    weather: null,
  }));
}

// ───────────────────────── 文字 ─────────────────────────

function rainText(r: RainBackup): string | null {
  if (r.kind === 'self') return '這天本來就以室內為主';
  if (r.kind === 'guide') return `改走「${r.guide.title}」`;
  if (r.kind === 'places') return `附近室內：${r.places.map((p) => p.name).join('、')}`;
  return null;
}

function weatherText(w: DayForecast | null): string {
  if (!w || w.rainChance == null) return '';
  const icon = w.rainChance >= RAIN_CHANCE ? '☔' : w.rainChance >= 30 ? '⛅' : '☀️';
  const temp = w.max != null && w.min != null ? ` ${Math.round(w.min)}–${Math.round(w.max)}°` : '';
  return `${icon} 降雨 ${w.rainChance}%${temp}`;
}

function dateRange(o: PlanOption): string {
  const first = o.days[0].date;
  const last = o.days[o.days.length - 1].date;
  return `${Number(first.slice(5, 7))}/${Number(first.slice(8, 10))}–${Number(last.slice(5, 7))}/${Number(last.slice(8, 10))}`;
}

/** 「📋 複製文字」：貼到 LINE 的純文字 */
export function planText(o: PlanOption): string {
  const lines = [`🧳 ${o.title}（${dateRange(o)}）`];
  o.days.forEach((d, i) => {
    const meta = [`${d.info.guide.stops.length} 站`, d.info.span].filter(Boolean).join('，');
    const w = weatherText(d.weather);
    lines.push(`Day ${i + 1} ${shortDate(d.date)}${w ? ` ${w}` : ''}：${d.info.guide.title}（${meta}）`);
    if (d.stay) lines.push(`　🛏️ 住 ${d.stay.area}${d.stay.hints.length ? `（附近：${d.stay.hints.map((p) => p.name).join('、')}）` : ''}`);
    const r = rainText(d.rain);
    if (r && d.rain.kind !== 'self') lines.push(`　☔ 下雨：${r}`);
  });
  lines.push(`🚌 交通：${o.transportText}`);
  const b = o.budget;
  lines.push(
    `💰 估算：交通 ${money(b.transport)}＋住宿 ${money(b.stay)}＋吃 ${money(b.food)}＋門票 ${money(b.tickets)}＝${money(b.total)}` +
      (b.budget != null ? `（預算 ${money(b.budget)}${b.ok ? ' ✅' : ' ⚠️'}）` : '')
  );
  o.notes.forEach((n) => lines.push(`・${n}`));
  return lines.join('\n');
}

export function tripInputFor(o: PlanOption): TripInput {
  const summary = o.days.map((d, i) => `D${i + 1} ${d.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/, '')}`).join('／');
  return {
    title: o.title.replace(/（懶人包拼的）$/, ''),
    date_text: dateRange(o),
    summary: summary.length > 140 ? `${summary.slice(0, 139)}…` : summary,
    emoji: '🧳',
    tags: ['🧳長假規劃器'],
    area_prefix: o.county,
  };
}

// ───────────────────────── Modal ─────────────────────────

export interface TripPlannerOptions extends PlannerData {
  /** 依序把每天的懶人包排進那天的行程（呼叫端負責密碼與寫入） */
  onSchedule: (days: { guide: Guide; date: string }[]) => Promise<void>;
  /** 存成「✈️ 旅行」卡片 */
  onSaveTrip: (input: TripInput) => Promise<void>;
  /** 點懶人包標題：關掉規劃器、捲到那條 */
  onOpenGuide: (guideId: number) => void;
}

function askModal(title: string, body: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <h3>${esc(title)}</h3>
      <div class="adv-tp-ask">${body}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${esc(okLabel)}</button>
      </div>
    `);
    root.querySelectorAll<HTMLButtonElement>('[data-tp-ask]').forEach((btn) =>
      btn.addEventListener('click', () => {
        close();
        resolve(btn.dataset.tpAsk === 'yes');
      })
    );
  });
}

function dayHTML(d: PlanDay, i: number): string {
  const meta = [`${d.info.guide.stops.length} 站`, d.info.span].filter(Boolean).join('・');
  const w = weatherText(d.weather);
  const wet = d.weather?.rainChance != null && d.weather.rainChance >= RAIN_CHANCE;
  const rain = rainText(d.rain);
  const rainLine =
    d.rain.kind === 'guide'
      ? `改走 <button type="button" class="adv-tp-link" data-tp-guide="${d.rain.guide.id}">${esc(d.rain.guide.title)}</button>`
      : esc(rain);
  return `<li class="adv-tp-day${wet ? ' is-wet' : ''}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${i + 1}</span><span class="adv-tp-day__date">${shortDate(d.date)}</span>${w ? `<span class="adv-tp-day__wx">${w}</span>` : ''}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${d.info.guide.id}">${esc(d.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${esc(meta)}${d.info.district ? `・📍 ${esc(d.info.district)}` : ''}</div>
      ${d.stay ? `<div class="adv-tp-day__line">🛏️ 住 ${esc(d.stay.area)}${d.stay.hints.length ? `<span class="adv-tp-muted">（附近存過：${d.stay.hints.map((p) => esc(p.name)).join('、')}）</span>` : ''}</div>` : ''}
      ${rain ? `<div class="adv-tp-day__line${wet ? ' adv-tp-day__line--wet' : ''}">☔ ${rainLine}</div>` : ''}
    </li>`;
}

function budgetHTML(b: Budget): string {
  const row = (label: string, n: number) => `<div class="adv-tp-budget__row"><span>${label}</span><span>${money(n)}</span></div>`;
  const verdict =
    b.ok == null
      ? ''
      : b.ok
        ? `<div class="adv-tp-verdict is-ok">✅ 在預算 ${money(b.budget!)} 內，還剩 ${money(b.budget! - b.total)}</div>`
        : `<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${money(b.total - b.budget!)}</div>`;
  return `<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${row('交通', b.transport)}${row('住宿', b.stay)}${row('吃', b.food)}${row('門票（懶人包有寫的）', b.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${money(b.total)}</span></div>
      ${verdict}
    </div>`;
}

function optionHTML(o: PlanOption, i: number): string {
  return `<article class="adv-tp-opt" data-tp-opt="${i}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${i + 1}</span>
        <h4>${esc(o.title)}</h4>
        <span class="adv-tp-muted">${esc(o.county)}・${dateRange(o)}</span>
      </header>
      ${o.reasons.length ? `<div class="adv-tp-reasons">${o.reasons.map((r) => `<span class="adv-tp-reason">${esc(r)}</span>`).join('')}</div>` : ''}
      <ol class="adv-tp-days">${o.days.map(dayHTML).join('')}</ol>
      <div class="adv-tp-transport">${esc(o.transportText)}</div>
      ${budgetHTML(o.budget)}
      ${o.notes.length ? `<ul class="adv-tp-notes">${o.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`;
}

const chip = (attr: string, value: string, label: string, active: boolean) =>
  `<button type="button" class="adv-guide-season${active ? ' is-active' : ''}" ${attr}="${value}" aria-pressed="${active}">${label}</button>`;

export function openTripPlanner(opts: TripPlannerOptions): void {
  const today = todayTaipei();
  const state: PlannerInput = { days: 3, budget: null, startDate: nextWeekend(today), transport: 'public', preferNew: false };
  let options: PlanOption[] = [];
  let run = 0;

  const { root, close } = openModal(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2, 3, 4, 5].map((n) => chip('data-tp-days', String(n), `${n} 天`, n === state.days)).join('')}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${state.startDate}" min="${today}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${chip('data-tp-transport', 'public', '🚆 大眾運輸', true)}${chip('data-tp-transport', 'drive', '🚗 開車', false)}</div>
    <div class="adv-gf-toggles">${chip('data-tp-new', '1', '🗺️ 優先沒去過的縣市', false)}</div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);
  root.querySelector('.adv-modal')?.classList.add('adv-modal--planner');
  const results = root.querySelector('#adv-tp-results') as HTMLElement;

  const setActive = (attr: string, value: string) =>
    root.querySelectorAll<HTMLButtonElement>(`[${attr}]`).forEach((b) => {
      const on = b.getAttribute(attr) === value;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });

  root.querySelectorAll<HTMLButtonElement>('[data-tp-days]').forEach((b) =>
    b.addEventListener('click', () => {
      state.days = Number(b.dataset.tpDays);
      setActive('data-tp-days', String(state.days));
    })
  );
  root.querySelectorAll<HTMLButtonElement>('[data-tp-transport]').forEach((b) =>
    b.addEventListener('click', () => {
      state.transport = b.dataset.tpTransport as TripTransportPref;
      setActive('data-tp-transport', state.transport);
    })
  );
  root.querySelector<HTMLButtonElement>('[data-tp-new]')?.addEventListener('click', (e) => {
    state.preferNew = !state.preferNew;
    const b = e.currentTarget as HTMLButtonElement;
    b.classList.toggle('is-active', state.preferNew);
    b.setAttribute('aria-pressed', String(state.preferNew));
  });
  root.querySelector('#adv-tp-close')?.addEventListener('click', close);

  const render = () => {
    results.innerHTML = options.length
      ? options.map(optionHTML).join('')
      : '<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>';
  };

  const plan = async () => {
    const budgetRaw = (root.querySelector('#adv-tp-budget') as HTMLInputElement).value.trim();
    const startRaw = (root.querySelector('#adv-tp-start') as HTMLInputElement).value;
    state.budget = budgetRaw ? Math.max(0, Number(budgetRaw)) || null : null;
    state.startDate = /^\d{4}-\d{2}-\d{2}$/.test(startRaw) && startRaw >= today ? startRaw : nextWeekend(today);
    const mine = ++run;
    options = planTrips(opts, { ...state });
    render();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!forecastable(state.startDate, today) || !options.length) return;
    results.insertAdjacentHTML('afterbegin', '<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>');
    try {
      const updated = await withWeather(options, opts, state, today);
      if (mine !== run) return;
      options = updated;
    } catch (err) {
      console.warn('長假規劃器天氣查不到', err);
      if (mine !== run) return;
    }
    render();
  };
  root.querySelector('#adv-tp-run')?.addEventListener('click', () => void plan());

  results.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const guideBtn = target.closest<HTMLElement>('[data-tp-guide]');
    if (guideBtn) {
      close();
      opts.onOpenGuide(Number(guideBtn.dataset.tpGuide));
      return;
    }
    const act = target.closest<HTMLElement>('[data-tp-act]');
    const card = target.closest<HTMLElement>('[data-tp-opt]');
    if (!act || !card) return;
    const o = options[Number(card.dataset.tpOpt)];
    if (!o) return;

    if (act.dataset.tpAct === 'copy') {
      try {
        await navigator.clipboard.writeText(planText(o));
        showToast('已複製，可以貼到 LINE 了');
      } catch {
        showToast('複製失敗');
      }
    } else if (act.dataset.tpAct === 'schedule') {
      const list = o.days.map((d) => `<li>${shortDate(d.date)}：${esc(d.info.guide.title)}</li>`).join('');
      const ok = await askModal('排進行程？', `<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${list}</ul>`, '排進去');
      if (ok) await opts.onSchedule(o.days.map((d) => ({ guide: d.info.guide, date: d.date })));
    } else if (act.dataset.tpAct === 'trip') {
      const input = tripInputFor(o);
      const ok = await askModal(
        '存成旅行卡片？',
        `<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${esc(input.title)}（${esc(input.date_text)}）</li><li>地圖範圍：${esc(input.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,
        '存起來'
      );
      if (ok) await opts.onSaveTrip(input);
    }
  });
}

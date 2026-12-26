/**
 * 🧳 長假規劃器的規劃邏輯：網頁（src/apps/adventure-map/tripplanner.ts）與 LINE「連假 N天」共用這一份。
 * 輸入放幾天、兩人總預算、出發日與交通方式，從全台懶人包組出 3 個多日方案。
 *
 * 不是隨機抽（LINE 的 suggestMulti 才是），而是把每個候選都算分：
 * (a) 現成的多日旅行（同 trip_key）裁成 N 天，不夠就接附近的一日懶人包；
 * (b) 依縣市聚落自己拼：同縣市（＋40 公里內）的一日懶人包，從離台北近的那條開始一路接最近的，不重複地點。
 * 分數看季節、節慶、預算、從士林出發的辛苦程度、沒去過的縣市、兩人口味。
 *
 * 純函式（天氣用全域 fetch，Deno 與瀏覽器都有），不可用 Deno 全域或 npm: 值 import，網頁才能直接打包。
 * 懶人包用 LINE 的 GuideRow（各站帶地點）；網頁用 pairtaste.ts toGuideRow 轉。
 */
import { guideStopHonest } from './honest.ts';
import { occasionActiveOn, SAVED_BOOST, savedStops, type GuideRow, type OccasionRow, type Place } from './ranking.ts';
import { guideHasNope } from './reactions.ts';
import { seasonalRevisit } from './revisit.ts';
import { guideFeatures, pairGuideTaste, type PersonTaste } from './taste.ts';
import { RAIN_CHANCE } from './weather-rules.ts';

// ───────────────────────── 交通與估算常數 ─────────────────────────

/**
 * 多日旅行的懶人包是第幾天：標題寫「Day 3」就照寫的，同一天可以有「Day 3 路線 A／B」兩條讓當天挑；
 * 標題沒寫就回 null，呼叫端照 sort_order 第幾條算
 */
export function guideDay(title: string): { day: number; route: string } | null {
  const m = /Day\s*(\d+)(?:\s*路線\s*([A-Z]))?/i.exec(title);
  return m ? { day: Number(m[1]), route: m[2]?.toUpperCase() || '' } : null;
}

// ───────────────────────── 🧳 長假規劃器（tripplanner.ts）─────────────────────────

/** 長假規劃器的交通方式：大眾運輸或自己開車 */
export type TripTransportPref = 'public' | 'drive';

/**
 * 長假規劃器的交通規則表：依這趟主要住的「縣市＋鄉鎮區」由上往下比對，第一條命中就用。
 * 金額全是**估算**（2026 年底的大略行情，不是實際票價），只拿來跟預算比大概夠不夠：
 * - `publicPerPerson`：從台北出發的大眾運輸來回，每人
 * - `localPerDay`：搭大眾運輸到了以後，當地租機車／租車或接駁的一天（兩人共用）
 * - `drivePerCar`：開車來回的油錢＋過路費（一台車）；`drive` 為 null 表示開車去不了（離島），改用大眾運輸
 * - `hours`：單程大約幾小時，用來算「長途跋涉」扣分
 * - `driveHours`：開車明顯比較久的地方才寫，只用來估第一天幾點到、最後一天幾點離開
 */
export interface TripTransportRule {
  key: string;
  label: string;
  /** 縣市或「縣市＋鄉鎮區」開頭，任一相符即命中 */
  match: string[];
  public: string;
  drive: string | null;
  publicPerPerson: number;
  localPerDay: number;
  drivePerCar: number;
  hours: number;
  driveHours?: number;
}

export const TRIP_TRANSPORT_RULES: TripTransportRule[] = [
  {
    key: 'liuqiu',
    label: '🚢 小琉球',
    match: ['屏東縣琉球鄉'],
    public: '高鐵到左營 → 客運到東港 → 搭船；島上租機車',
    drive: null,
    publicPerPerson: 2800,
    localPerDay: 400,
    drivePerCar: 0,
    hours: 3.5,
  },
  {
    key: 'green-orchid',
    label: '🚢 綠島・蘭嶼',
    match: ['台東縣綠島鄉', '台東縣蘭嶼鄉'],
    public: '台鐵到台東 → 富岡漁港搭船（或小飛機）；島上租機車',
    drive: null,
    publicPerPerson: 3200,
    localPerDay: 500,
    drivePerCar: 0,
    hours: 6,
  },
  {
    key: 'outer-islands',
    label: '✈️ 澎金馬',
    match: ['澎湖縣', '金門縣', '連江縣'],
    public: '松山機場飛過去；當地租機車或包車',
    drive: null,
    publicPerPerson: 4500,
    localPerDay: 600,
    drivePerCar: 0,
    hours: 2,
  },
  {
    key: 'hualien',
    label: '🚆 花蓮',
    match: ['花蓮縣'],
    public: '台鐵（太魯閣、普悠瑪）到花蓮 → 當地租機車或租車',
    drive: '蘇花改開過去，單程約 3 小時，記得看路況',
    publicPerPerson: 1000,
    localPerDay: 600,
    drivePerCar: 2000,
    hours: 2.5,
    driveHours: 3,
  },
  {
    key: 'taitung',
    label: '🚆 台東',
    match: ['台東縣'],
    public: '台鐵（普悠瑪）到台東或池上 → 當地租機車或租車',
    drive: '南迴或蘇花改都要 5–6 小時，建議至少 3 天',
    publicPerPerson: 1600,
    localPerDay: 600,
    drivePerCar: 3500,
    hours: 4.5,
    driveHours: 5.5,
  },
  {
    key: 'yilan',
    label: '🚌 宜蘭',
    match: ['宜蘭縣'],
    public: '國道客運到礁溪／羅東，或台鐵 → 當地租機車',
    drive: '國 5 雪隧，假日回程會塞',
    publicPerPerson: 400,
    localPerDay: 500,
    drivePerCar: 600,
    hours: 1.2,
  },
  {
    key: 'tzm',
    label: '🚆 桃竹苗',
    match: ['桃園市', '新竹縣', '新竹市', '苗栗縣'],
    public: '台鐵或高鐵到市區 → 客運或租車進山',
    drive: '開車最方便，山區景點分散',
    publicPerPerson: 600,
    localPerDay: 800,
    drivePerCar: 800,
    hours: 1.3,
  },
  {
    key: 'central',
    label: '🚄 中部',
    match: ['台中市', '彰化縣', '南投縣', '雲林縣'],
    public: '高鐵到台中 → 當地租車（南投山區一定要開車）',
    drive: '國 1／國 3 直下，南投山路要預留時間',
    publicPerPerson: 1500,
    localPerDay: 1200,
    drivePerCar: 2200,
    hours: 2.5,
  },
  {
    key: 'south',
    label: '🚄 西部遠程',
    match: ['嘉義縣', '嘉義市', '台南市', '高雄市', '屏東縣'],
    public: '高鐵直下 → 當地租機車或租車',
    drive: '單程 4–5 小時，兩人輪流開比較安全',
    publicPerPerson: 2800,
    localPerDay: 800,
    drivePerCar: 3800,
    hours: 3.5,
    driveHours: 4.5,
  },
  {
    key: 'near',
    label: '🚇 近程',
    match: ['台北市', '新北市', '基隆市'],
    public: '捷運＋公車或客運',
    drive: '開車，假日停車位要先查',
    publicPerPerson: 200,
    localPerDay: 0,
    drivePerCar: 400,
    hours: 0.8,
  },
];

/** 一間雙人房一晚（估算，平日與假日平均） */
export const TRIP_STAY_PER_NIGHT = 2800;
/** 兩人一天三餐＋點心（估算） */
export const TRIP_FOOD_PER_DAY = 1500;

/** 依「縣市＋鄉鎮區」找交通規則；比對不到（沒 area）用西部遠程當保守估計 */
export function tripTransportRule(area: string | null | undefined): TripTransportRule {
  const a = area || '';
  return TRIP_TRANSPORT_RULES.find((r) => r.match.some((m) => a.startsWith(m))) ?? TRIP_TRANSPORT_RULES.find((r) => r.key === 'south')!;
}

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
/** 🐢 慢步調一天最多幾站（2026-12-26 量測：818 條一日路線有 496 條符合） */
export const SLOW_MAX_STOPS = 4;
/** 慢步調、避開排隊：每一天都不符合時扣的分數，部分天不符合就依比例扣 */
const PACE_PENALTY = 1;
/** 幾點以前算前一天的深夜（「00:00 前到家」是指當晚） */
const LATE_NIGHT_HOUR = 5;
const DAY_MIN = 24 * 60;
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
  /** 🐢 優先排一天 SLOW_MAX_STOPS 站以內的路線 */
  slow?: boolean;
  /** 🚫 優先排沒有排隊提醒的路線 */
  avoidQueue?: boolean;
  /** 第一天幾點出門（HH:MM）；沒填或格式不對就不判斷來不及 */
  departAt?: string | null;
  /** 最後一天幾點前到家（HH:MM） */
  homeBy?: string | null;
}

/** 一條懶人包算好的屬性 */
export interface GuideInfo {
  guide: GuideRow;
  /** 各站連到的地點（依 id 去重） */
  places: Place[];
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
  /** 誠實提醒說要排隊的站名（honest.ts，跟懶人包每站顯示的同一套） */
  queueStops: string[];
}

/** 頭尾兩天來不及去的站 */
export interface MissedStop {
  seq: number;
  label: string;
  placeId: number | null;
}

export type RainBackup =
  | { kind: 'self' }
  | { kind: 'guide'; guide: GuideRow }
  | { kind: 'places'; places: Place[] }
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
  stay: { area: string; hints: Place[] } | null;
  rain: RainBackup;
  weather: DayForecast | null;
  /** 第一天還沒到、最後一天已經要離開的站 */
  missed: MissedStop[];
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
  /** 第一天約幾點到、最後一天約幾點要離開（估算）；沒填時間是 null */
  arriveAt: string | null;
  leaveAt: string | null;
}

export interface PlannerData {
  guides: GuideRow[];
  /** 全部地點（住宿提示、雨天備案的附近室內點、去過的縣市） */
  places: Place[];
  occasions: OccasionRow[];
  /** 兩人在出發日（季節、平假日）的喜好（網頁 pairtaste.ts peopleOn、LINE suggest.ts 同一套）；沒有線索就不列入分數 */
  people?: readonly PersonTaste[] | null;
  /** 對得上自己 Google 收藏的地點 id；讀不到是空的，不列入分數 */
  saved?: ReadonlySet<number> | null;
}

/** 兩人口味分數高於這個才標「💞 合你們口味」（網頁懶人包卡片同一個門檻） */
export const TASTE_BADGE_MIN = 0.15;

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

export function shortDate(date: string): string {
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

const isLocated = (p: Place | null | undefined): p is Place & LatLng => p != null && p.lat != null && p.lng != null;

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
export function guideSpan(guide: GuideRow): string | null {
  const times = guide.stops.flatMap((s) => [...(s.time_text || '').matchAll(/(\d{1,2}):(\d{2})/g)].map((m) => `${m[1].padStart(2, '0')}:${m[2]}`));
  if (!times.length) return null;
  const first = times[0];
  const last = times[times.length - 1];
  return first === last ? first : `${first}–${last}`;
}

function riskText(g: GuideRow): string {
  return [g.title, g.summary, ...g.stops.flatMap((s) => [s.label, s.tip, s.transit])].filter(Boolean).join(' ');
}

/** 各站連到的地點，依 id 去重（LINE 讀回來同一個地點是不同物件） */
function stopPlaces(guide: GuideRow): Place[] {
  const seen = new Set<number>();
  return guide.stops
    .map((s) => s.place)
    .filter((p): p is Place => p != null && !seen.has(p.id) && (seen.add(p.id), true));
}

export function guideInfo(guide: GuideRow, transport: TripTransportPref): GuideInfo {
  const linked = stopPlaces(guide);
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
    // 要申請入山之類的，或有人按 👎 的站：都不排進長假
    risky: NOT_CASUAL.test(riskText(guide)) || guideHasNope(guide),
    queueStops: guide.stops.filter((s) => guideStopHonest(s).some((n) => n.key === 'queue' || n.key === 'walk-in')).map((s) => s.label),
  };
}

/** 同一天的路線 A／B 只留一條；排序同 LINE buildMultiTrips：Day N → 路線 → sort_order → id */
function tripDays(list: GuideRow[]): GuideRow[] {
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
function occasionOk(g: GuideRow, occasions: OccasionRow[], dates: string[]): boolean {
  const keys = g.occasions ?? [];
  if (!keys.length) return true;
  return occasions.some((o) => keys.includes(o.key) && dates.some((d) => occasionActiveOn(o, d)));
}

function occasionHits(g: GuideRow, occasions: OccasionRow[], dates: string[]): OccasionRow[] {
  const keys = g.occasions ?? [];
  return occasions.filter((o) => keys.includes(o.key) && dates.some((d) => occasionActiveOn(o, d)));
}

/** 節慶路線的站全都去過，但最近一次都早於這次推薦期間開始 → 去年去過、今年可以再去（同 LINE toCandidates） */
function revisitable(g: GuideRow, occasions: OccasionRow[], dates: string[]): boolean {
  const starts = occasionHits(g, occasions, dates).map((o) => addDays(o.start_date, -o.lead_days));
  const places = g.stops.map((s) => s.place).filter((p): p is Place => p != null);
  return starts.length > 0 && seasonalRevisit(places, starts.sort()[0]);
}

function seasonFit(g: GuideRow, season: string): 1 | 0 | -1 {
  const seasons = g.seasons ?? [];
  if (!seasons.length) return 0;
  return seasons.includes(season) ? 1 : -1;
}

/** 同一個交通分區（data.ts TRIP_TRANSPORT_RULES）才能接在一起：直線 40 公里內也可能隔著中央山脈或海 */
function zoneOf(i: GuideInfo): string {
  return tripTransportRule(i.district).key;
}

/** 一日、半日、沒寫天數的單條懶人包才拿來拼（多日旅行的各天另外處理） */
function isSingleDay(g: GuideRow): boolean {
  return !g.trip_key && g.duration !== 'multi';
}

// ───────────────────────── 步調、排隊、頭尾時間 ─────────────────────────

const tooBusy = (i: GuideInfo): boolean => i.guide.stops.length > SLOW_MAX_STOPS;

/** 符不符合「慢步調」「避開排隊」；都沒開就全部符合 */
function fitsPace(i: GuideInfo, input: PlannerInput): boolean {
  return !(input.slow && tooBusy(i)) && !(input.avoidQueue && i.queueStops.length);
}

/** 輸入框的 HH:MM → 分鐘；沒填或格式不對回 null */
function clockMinutes(v: string | null | undefined): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function clockText(min: number): string {
  const day = min < 0 ? '前一天 ' : min >= DAY_MIN ? '隔天 ' : '';
  const m = ((min % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${day}${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** time_text 的第一個 HH:MM 當開始、第二個當結束（沒有就同開始）；跨午夜的結束算隔天 */
function stopMinutes(text: string | null): { start: number; end: number } | null {
  const [a, b] = [...(text ?? '').matchAll(/(\d{1,2}):(\d{2})/g)].map((m) => Number(m[1]) * 60 + Number(m[2]));
  if (a == null) return null;
  const end = b ?? a;
  return { start: a, end: end < a ? end + DAY_MIN : end };
}

/** 第一天約幾點到、最後一天約幾點要離開：出門／到家時間加減交通規則的單程時數 */
function travelWindow(rule: TripTransportRule, input: PlannerInput): { arrive: number | null; leave: number | null } {
  const byCar = input.transport === 'drive' && rule.drive != null;
  const ride = Math.round(((byCar && rule.driveHours) || rule.hours) * 60);
  const depart = clockMinutes(input.departAt);
  const home = clockMinutes(input.homeBy);
  return {
    arrive: depart == null ? null : depart + ride,
    leave: home == null ? null : home + (home < LATE_NIGHT_HOUR * 60 ? DAY_MIN : 0) - ride,
  };
}

/** 標出頭尾兩天來不及的站；沒寫時間的站不判斷。天氣重排換過天之後要再算一次 */
function withMissed(days: PlanDay[], rule: TripTransportRule, input: PlannerInput): PlanDay[] {
  const { arrive, leave } = travelWindow(rule, input);
  return days.map((d, i) => ({
    ...d,
    missed: d.info.guide.stops
      .filter((s) => {
        const t = stopMinutes(s.time_text);
        if (!t) return false;
        return (i === 0 && arrive != null && t.end < arrive) || (i === days.length - 1 && leave != null && t.start >= leave);
      })
      .map((s) => ({ seq: s.seq, label: s.label, placeId: s.place?.id ?? null })),
  }));
}

/** 排進行程時要跳過的地點：那天每一次出現都來不及才跳過 */
export function missedPlaceIds(d: PlanDay): number[] {
  const missed = new Set(d.missed.map((m) => m.seq));
  const ok = new Set(d.info.guide.stops.filter((s) => !missed.has(s.seq)).map((s) => s.place?.id));
  return [...new Set(d.missed.map((m) => m.placeId))].filter((id): id is number => id != null && !ok.has(id));
}

/** 寫明第幾天的提醒；天氣重排後要換成新的 */
function dayNotes(days: PlanDay[], input: PlannerInput): string[] {
  return days.flatMap((d, i) => {
    const notes: string[] = [];
    if (input.slow && tooBusy(d.info)) notes.push(`🐢 第 ${i + 1} 天有 ${d.info.guide.stops.length} 站，比慢步調多`);
    if (input.avoidQueue && d.info.queueStops.length) notes.push(`🚫 第 ${i + 1} 天可能要排隊：${d.info.queueStops.join('、')}`);
    if (d.missed.length && d.missed.length === d.info.guide.stops.length) notes.push(`⏰ 第 ${i + 1} 天幾乎都在交通，那天的站都來不及`);
    return notes;
  });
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

function tripTitle(first: GuideRow): string {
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
function clusterDraft(county: string, singles: GuideInfo[], n: number): Draft | null {
  const own = singles.filter((s) => s.county === county && s.centroid);
  const center = centroidOf(own.map((s) => s.centroid!));
  if (!center) return null;
  const zone = zoneOf(own[0]);
  const pool = singles.filter(
    (s) => s.centroid && (s.county === county || (zoneOf(s) === zone && distanceKm(center, s.centroid) <= CLUSTER_KM))
  );
  if (pool.length < n) return null;
  const start = [...own].sort((a, b) => distanceKm(ORIGIN, a.centroid!) - distanceKm(ORIGIN, b.centroid!))[0];
  const chain = [start, ...greedyChain(start, pool.filter((p) => p !== start), n - 1, new Set(start.placeIds), county)];
  if (chain.length < n) return null;
  // 標題列出實際經過的縣市（同交通分區可能跨縣市，例如新竹尖石接桃園復興）
  const passed = [...new Set(chain.map((c) => c.county).filter((c): c is string => !!c))].slice(0, 3).map(countyShort);
  return { key: `cluster:${county}`, title: `${passed.join('・')} ${n} 天（懶人包拼的）`, source: 'cluster', infos: chain, extended: 0 };
}

/** 每個縣市先只用符合步調的路線拼，湊不滿天數才用全部的 */
function clusterDrafts(singles: GuideInfo[], n: number, input: PlannerInput): Draft[] {
  const fit = singles.filter((s) => fitsPace(s, input));
  const counties = [...new Set(singles.map((s) => s.county).filter((c): c is string => !!c && !HOME_COUNTIES.has(c)))];
  return counties
    .map((county) => clusterDraft(county, fit, n) ?? clusterDraft(county, singles, n))
    .filter((d): d is Draft => d != null);
}

function rainBackup(day: GuideInfo, usedGuides: Set<number>, indoorPool: GuideInfo[], places: Place[]): RainBackup {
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
        .filter((p): p is Place & LatLng => isLocated(p) && p.is_indoor === true && p.category !== 'stay' && !day.placeIds.has(p.id))
      .map((p) => ({ p, km: distanceKm(c, p) }))
      .filter((x) => x.km <= NEAR_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, 2)
      .map((x) => x.p);
    if (near.length) return { kind: 'places', places: near };
  }
  return { kind: 'none' };
}

function stayFor(day: GuideInfo, stays: (Place & LatLng)[]): { area: string; hints: Place[] } | null {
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
  occasions: OccasionRow[];
  places: Place[];
  stays: (Place & LatLng)[];
  indoorPool: GuideInfo[];
  visitedCounties: Set<string>;
  /** 兩人在出發日（季節、平假日）的喜好；沒有線索是 null */
  people: readonly PersonTaste[] | null;
  saved: ReadonlySet<number> | null;
  /** 去年去過、今年節慶再去的懶人包 id：不當作去過 */
  revisit: Set<number>;
}

/** 依天的順序把 infos 排成方案：日期、住宿、雨天備案、預算（分數另算） */
function assemble(draft: Draft, ctx: Context): Omit<PlanOption, 'score' | 'reasons'> {
  const { input, dates } = ctx;
  const usedGuides = new Set(draft.infos.map((i) => i.guide.id));
  const baseDays: PlanDay[] = draft.infos.map((info, i) => ({
    date: dates[i],
    info,
    stay: i < draft.infos.length - 1 ? stayFor(info, ctx.stays) : null,
    rain: rainBackup(info, usedGuides, ctx.indoorPool, ctx.places),
    weather: null,
    missed: [],
  }));

  const mainArea = mode(draft.infos.flatMap((i) => i.places.map((p) => p.area).filter((a): a is string => !!a)));
  const county = mainArea?.slice(0, 3) || draft.infos[0].county || '';
  const rule = tripTransportRule(mainArea);
  const days = withMissed(baseDays, rule, input);
  const { arrive, leave } = travelWindow(rule, input);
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
  notes.push(...dayNotes(days, input));

  return {
    key: draft.key,
    title: draft.title,
    source: draft.source,
    county,
    days,
    rule,
    transportText,
    budget,
    notes,
    arriveAt: arrive == null ? null : clockText(arrive),
    leaveAt: leave == null ? null : clockText(leave),
  };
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

  // 慢步調、避開排隊：不符合的天依比例扣分
  score -= (draft.infos.filter((i) => !fitsPace(i, ctx.input)).length / n) * PACE_PENALTY;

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
    const people = ctx.people;
    const avg = draft.infos.reduce((s, i) => s + pairGuideTaste(guideFeatures(i.guide), people), 0) / draft.infos.length;
    score += PLANNER_TASTE_WEIGHT * avg;
    if (avg >= TASTE_BADGE_MIN) reasons.push('💞 合你們口味');
  }

  // 有一天的路線有收藏過的地點：跟去哪玩同一個加分，整趟只加一次
  if (draft.infos.some((i) => savedStops(i.guide, ctx.saved ?? undefined))) score += SAVED_BOOST;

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
  const revisit = new Set(data.guides.filter((g) => g.stops.length && revisitable(g, data.occasions, dates)).map((g) => g.id));

  const infos = data.guides
    .filter((g) => g.stops.length && occasionOk(g, data.occasions, dates))
    .map((g) => guideInfo(g, input.transport))
    .filter((i) => i.centroid != null && (revisit.has(i.guide.id) || !i.places.every((p) => p.status === 'done')));
  const singles = infos.filter((i) => isSingleDay(i.guide) && !i.risky && seasonFit(i.guide, season) >= 0);

  const ctx: Context = {
    input: inp,
    dates,
    season,
    occasions: data.occasions,
    places: data.places,
    stays: data.places.filter((p): p is Place & LatLng => isLocated(p) && p.category === 'stay'),
    indoorPool: infos.filter((i) => isSingleDay(i.guide) && !i.risky && i.indoorShare >= 0.5),
    visitedCounties: new Set(data.places.filter((p) => p.status === 'done' && p.area).map((p) => p.area!.slice(0, 3))),
    people: data.people?.some((p) => p.confidence > 0) ? data.people : null,
    saved: data.saved ?? null,
    revisit,
  };

  const drafts = [...tripDrafts(infos, singles, n), ...clusterDrafts(singles, n, inp)];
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
    let notes = [...o.notes];
    if (o.source === 'cluster') {
      const outdoor = days.map((d) => 1 - d.info.indoorShare);
      const rain = days.map((d) => o.days.map((slot) => forecastFor(o, d.info.guide.id, slot.date)?.rainChance ?? null));
      const order = bestOrder(outdoor, rain);
      if (order) {
        const reordered = withMissed(rebuildDays(order.map((i) => days[i].info), o, data), o.rule, input);
        const moved = reordered.filter((d, i) => d.info !== days[i].info && d.info.indoorShare < 0.5);
        // 提醒裡寫的第幾天跟著新順序重寫
        const stale = new Set(dayNotes(days, input));
        notes = [...notes.filter((x) => !stale.has(x)), ...dayNotes(reordered, input)];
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
  const stays = data.places.filter((p): p is Place & LatLng => isLocated(p) && p.category === 'stay');
  const indoorPool = data.guides
    .filter((g) => isSingleDay(g) && g.stops.length)
    .map((g) => guideInfo(g, 'public'))
    .filter((i) => !i.risky && i.indoorShare >= 0.5);
  return infos.map((info, i) => ({
    date: o.days[i].date,
    info,
    stay: i < infos.length - 1 ? stayFor(info, stays) : null,
    rain: rainBackup(info, usedGuides, indoorPool, data.places),
    weather: null,
    missed: [],
  }));
}

// ───────────────────────── 文字 ─────────────────────────

export function rainText(r: RainBackup): string | null {
  if (r.kind === 'self') return '這天本來就以室內為主';
  if (r.kind === 'guide') return `改走「${r.guide.title}」`;
  if (r.kind === 'places') return `附近室內：${r.places.map((p) => p.name).join('、')}`;
  return null;
}

export function weatherText(w: DayForecast | null): string {
  if (!w || w.rainChance == null) return '';
  const icon = w.rainChance >= RAIN_CHANCE ? '☔' : w.rainChance >= 30 ? '⛅' : '☀️';
  const temp = w.max != null && w.min != null ? ` ${Math.round(w.min)}–${Math.round(w.max)}°` : '';
  return `${icon} 降雨 ${w.rainChance}%${temp}`;
}

export function dateRange(o: PlanOption): string {
  const first = o.days[0].date;
  const last = o.days[o.days.length - 1].date;
  return `${Number(first.slice(5, 7))}/${Number(first.slice(8, 10))}–${Number(last.slice(5, 7))}/${Number(last.slice(8, 10))}`;
}

/** 「⏰ 第一天約 11:30 到・最後一天約 16:30 要離開（估算）」；都沒填回空字串 */
export function hoursText(o: PlanOption): string {
  const parts = [o.arriveAt && `第一天約 ${o.arriveAt} 到`, o.leaveAt && `最後一天約 ${o.leaveAt} 要離開`].filter(Boolean);
  return parts.length ? `⏰ ${parts.join('・')}（估算）` : '';
}

/** 「📋 複製文字」：貼到 LINE 的純文字 */
export function planText(o: PlanOption): string {
  const lines = [`🧳 ${o.title}（${dateRange(o)}）`];
  const hours = hoursText(o);
  if (hours) lines.push(hours);
  o.days.forEach((d, i) => {
    const meta = [`${d.info.guide.stops.length} 站`, d.info.span].filter(Boolean).join('，');
    const w = weatherText(d.weather);
    lines.push(`Day ${i + 1} ${shortDate(d.date)}${w ? ` ${w}` : ''}：${d.info.guide.title}（${meta}）`);
    if (d.stay) lines.push(`　🛏️ 住 ${d.stay.area}${d.stay.hints.length ? `（附近：${d.stay.hints.map((p) => p.name).join('、')}）` : ''}`);
    if (d.missed.length) lines.push(`　⏰ 來不及：${d.missed.map((m) => m.label).join('、')}`);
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

/** 「換一個」出遊推薦：從懶人包挑一條適合明天（或這週末）天氣、而且那天有開的，跟記帳無關。排版在 cards.ts */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { fetchGuideStories, type GuideStories } from './stories.ts';
import { HoursLookup } from './hours.ts';
import { MEAL_LOOKUPS, fetchMealStops } from './mealdb.ts';
import type { MealStop } from './mealstop.ts';
import { AQI_BAD, AQI_POOR, COLD_TEMP, HOT_TEMP, isCold, isHot, isWet, isWindy } from './weather-rules.ts';
import { fetchOfficial, mergeOfficial } from './official.ts';
import { seasonalRevisit } from './revisit.ts';
import { monthPickDate, monthPicks, type MonthPick } from './month-picks.ts';
import { monthRange } from './month-rules.ts';
import { guideDay } from './tripplan-core.ts';
import { guideHasNope, isNoped } from './reactions.ts';
import {
  contextWeights,
  dateContext,
  displayName,
  guideFeatures,
  normalizeContextRows,
  normalizeRows,
  pairGuideTaste,
  personGuideTaste,
  tasteHintLine,
  type ContextRow,
  type PersonTaste,
  type TastePersonRow,
} from './taste.ts';
import {
  WISH_BOOST,
  weekendDates,
  LIKED_BOOST,
  isWish,
  isDone,
  ORIGIN,
  DAY_TRIP_KM,
  RECENT_PENALTY,
  RECENT_DAYS,
  TASTE_BOOST,
  PERSON_TASTE_BOOST,
  PAIR_TASTE_BOOST,
  WEATHER_TASTE_BOOST,
  DETECTIVE_PERSON,
  THRIFTY_BOOST,
  THRIFTY_BADGE,
  MONTH_SEASON,
  distanceKm,
  isLocated,
  shiftDate,
  occasionActiveOn,
  ActiveOccasions,
  activeOccasionKeys,
  occasionBadges,
  occasionDateOk,
  toCandidate,
  hasPair,
  guideTaste,
  isCheapGuide,
  recentPenalty,
  tasteScore,
  candidateScore,
  weightedKey,
  candidateOrder,
  type Candidate,
  type GuideRow,
  type LocatedPlace,
  type OccasionRow,
  type Place,
  type RankingContext,
  type Stop,
  type SuggestKind,
} from './ranking.ts';
// 排序規則搬到 ranking.ts（網頁也 import 那支），這裡轉出，舊的 import 不用改
export {
  weekendDates,
  isWish,
  isDone,
  ORIGIN,
  DAY_TRIP_KM,
  RECENT_PENALTY,
  RECENT_DAYS,
  TASTE_BOOST,
  PERSON_TASTE_BOOST,
  PAIR_TASTE_BOOST,
  WEATHER_TASTE_BOOST,
  DETECTIVE_PERSON,
  THRIFTY_BOOST,
  THRIFTY_BADGE,
  MONTH_SEASON,
  distanceKm,
  isLocated,
  shiftDate,
  occasionActiveOn,
  ActiveOccasions,
  activeOccasionKeys,
  occasionBadges,
  occasionDateOk,
  toCandidate,
  hasPair,
  guideTaste,
  isCheapGuide,
  recentPenalty,
  tasteScore,
  candidateScore,
  weightedKey,
  candidateOrder,
  type Candidate,
  type GuideRow,
  type LocatedPlace,
  type OccasionRow,
  type Place,
  type RankingContext,
  type Stop,
  type SuggestKind,
} from './ranking.ts';

export type SuggestWhen = 'tmr' | 'wknd';

export const SUGGEST_LABEL: Record<SuggestKind, string> = {
  any: '🔄 換一個',
  in: '☔ 室內的',
  near: '🚇 近一點',
  far: '🧳 遠一點',
  act: '🏃 動態的',
  calm: '🛋 靜態的',
  multi: '✈️ 多日行程',
};

export interface SuggestOrigin {
  lat: number;
  lng: number;
  label: string;
}

export interface SuggestRequest {
  kind: SuggestKind;
  /** 目前這條離起點幾公里；近一點、遠一點以它為準，從推播或文字來的沒有 */
  km?: number;
  /** 看過的懶人包 id，不再推薦 */
  shown: number[];
  /** 預設看明天；傳 wknd 看這週末 */
  when?: SuggestWhen;
  /** 發話者近期定位；未給時以士林站 ORIGIN 計算距離 */
  origin?: SuggestOrigin;
  /** 發話者（LINE_USER_MAP 的名字）；有給才讀他最近幾天被推過哪些，降低重複 */
  person?: string;
}

export interface MultiTripDay {
  guide: GuideRow;
  /** 同一趟裡的第幾天標籤，例如「第 1／3 天」或「第 3／3 天・路線 A」；單筆多日則為 null */
  dayLabel: string | null;
  /** 離士林最遠距離（km）；無座標時為 null */
  km: number | null;
  /** 查天氣與找吃的代表座標（優先第一個戶外站） */
  spot: LocatedPlace | null;
  /** 該天參考天氣（查不到或超過預報天數時為 null） */
  weather: DayWeather | null;
  /** 該天對應的參考日期 YYYY-MM-DD */
  date: string;
}

export interface MultiTrip {
  /** 代表整趟的 id（第一筆 guide.id），記在 shown 避免重複推薦 */
  repId: number;
  tripKey: string | null;
  /** 整趟聯集的季節；空陣列代表四季皆宜 */
  seasons: string[];
  liked: boolean;
  /** 總天數（有 trip_key 時依去重天數計，單筆為 null） */
  totalDays: number | null;
  days: MultiTripDay[];
  notice: string | null;
}

/** 白天 8–18 點 */
export interface DayWeather {
  date: string;
  rainChance: number;
  rainMm: number;
  gust: number;
  feelsMin: number;
  feelsMax: number;
  /** 降雨機率來源：cwa＝中央氣象署鄉鎮預報，open-meteo＝原本的國外模式 */
  source?: 'cwa' | 'open-meteo';
  /** 那天白天有效的氣象署特報，例如「大雨特報」 */
  alerts?: string[];
  /** 環境部 AQI；aqiFrom 是預報還是最近測站現在的值 */
  aqi?: number;
  aqiFrom?: 'forecast' | 'now';
}

export interface Option {
  candidate: Candidate;
  date: string;
  weather: DayWeather | null;
}

export interface Pick extends Option {
  /** 要讓使用者知道的例外，例如這一類看完了、天氣查不到 */
  notice: string | null;
}

const SHILIN_LABEL = '士林';
const FALLBACK_NOTICE = '目前位置 50 公里內沒有懶人包，改從士林算';
const NEAR_KM = 8;
const MID_KM = 20;
/** 一次查幾個地點的天氣 */
const SAMPLE = 8;
const SHOWN_MAX = 30;
const BACKUP_KM = 2;
/** 有站沒開時最多換幾條；每條要查 3–8 次 Google */
const HOURS_TRIES = 3;
const BACKUP_TRIES = 3;
/** 分數差這麼多以內算一樣適合，從中隨機，才不會每次都同一條 */
const SCORE_TIE = 0.3;
/** 隨手一按不該推薦的：要事先申請的山，以及攀岩、拉繩、溯溪這類看經驗、雨後更危險的路線 */
const NOT_CASUAL =
  /入山證|入園證|入山申請|入園申請|申請入山|申請入園|山莊|抽籤|拉繩|繩索|攀繩|垂降|攀爬|攀岩|岩場|溯溪|野溪|登山經驗/;

/** 台北時間的明天（YYYY-MM-DD） */
export function tomorrowDate(now: Date): string {
  return new Date(now.getTime() + 8 * 3600_000 + 86400_000).toISOString().slice(0, 10);
}

export function targetDates(when: SuggestWhen, now: Date): string[] {
  return when === 'wknd' ? weekendDates(now) : [tomorrowDate(now)];
}

/** 解析多日旅行標題中的第幾天與路線：網頁長假規劃器和 LINE 共用同一份（tripplan-core.ts） */
export { guideDay };

function guideRiskText(guide: GuideRow): string {
  return [guide.title, guide.summary, ...guide.stops.flatMap((s) => [s.label, s.tip])].join(' ');
}

/**
 * activeKeys：目標日期內在推薦期間的節慶。有標節慶的路線只有對得上時才進候選，而且不看季節
 * （2 月的賞櫻依月份算是冬天）；讀不到節慶表就傳空集合，有標節慶的全部不推
 */
export function toCandidates(
  guides: GuideRow[],
  season: string,
  activeKeys: Set<string> = new Set(),
  origin: { lat: number; lng: number } = ORIGIN
): Candidate[] {
  return guides.flatMap((guide) => {
    if (guide.trip_key || guide.region === 'islands') return [];
    const tagged = guide.occasions ?? [];
    const hit = tagged.filter((k) => activeKeys.has(k));
    if (tagged.length && !hit.length) return [];
    if (!hit.length && guide.seasons?.length && !guide.seasons.includes(season)) return [];
    if (NOT_CASUAL.test(guideRiskText(guide))) return [];
    // 有人按 👎 的地點：整條路線不推（網頁 💞 適合我們排最後）
    if (guideHasNope(guide)) return [];
    const candidate = toCandidate(guide, origin);
    if (!candidate) return [];
    if (candidate.doneShare < 1) return [{ ...candidate, occasions: hit }];
    // 整條都去過：花季、節慶路線去年去過，今年的推薦期間再出現一次；平常的路線仍不推
    const starts = activeKeys instanceof ActiveOccasions ? hit.flatMap((k) => activeKeys.starts.get(k) ?? []) : [];
    const windowStart = starts.sort().at(0);
    const places = guide.stops.map((s) => s.place).filter((p): p is Place => p != null);
    return windowStart && seasonalRevisit(places, windowStart) ? [{ ...candidate, doneShare: 0, occasions: hit }] : [];
  });
}

interface RawMultiTrip {
  repId: number;
  tripKey: string | null;
  seasons: string[];
  liked: boolean;
  /** 想做清單裡的站名 */
  wish: string[];
  /** 每一站都去過了 */
  allDone: boolean;
  totalDays: number | null;
  guides: GuideRow[];
  dayNums: (number | null)[];
  routes: string[];
}

/** 將多日懶人包（同 trip_key 或 duration === 'multi'）組成一趟趟完整旅行 */
export function buildMultiTrips(guides: GuideRow[]): RawMultiTrip[] {
  const groups = new Map<string, GuideRow[]>();
  const order: string[] = [];
  for (const g of guides) {
    if (g.duration !== 'multi' && !g.trip_key) continue;
    if (!g.stops.length) continue;
    const key = g.trip_key ? `trip:${g.trip_key}` : `single:${g.id}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key)!.push(g);
  }

  const all: RawMultiTrip[] = [];
  for (const key of order) {
    const list = groups.get(key)!;
    const isTrip = Boolean(list[0].trip_key);
    const sorted = [...list].sort((a, b) => {
      const da = guideDay(a.title);
      const db = guideDay(b.title);
      if (da && db && da.day !== db.day) return da.day - db.day;
      if (da && db && da.route !== db.route) return da.route.localeCompare(db.route);
      const sa = a.sort_order ?? Number.MAX_SAFE_INTEGER;
      const sb = b.sort_order ?? Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return a.id - b.id;
    });
    const parsed = sorted.map((g, i) => {
      const d = guideDay(g.title);
      return { day: isTrip ? (d?.day ?? i + 1) : null, route: d?.route ?? '' };
    });
    const seasons = [...new Set(sorted.flatMap((g) => g.seasons ?? []))];
    const liked = sorted.some((g) => g.stops.some((s) => Boolean(s.place?.liked_by?.length)));
    const places = sorted.flatMap((g) => g.stops.map((s) => s.place).filter((p): p is Place => p != null));
    const wish = [...new Set(places.filter(isWish).map((p) => p.name))];
    const allDone = places.length > 0 && places.every(isDone);
    const totalDays = isTrip ? new Set(parsed.map((p) => p.day)).size : null;
    all.push({
      repId: sorted[0].id,
      tripKey: list[0].trip_key,
      seasons,
      liked,
      wish,
      allDone,
      totalDays,
      guides: sorted,
      dayNums: parsed.map((p) => p.day),
      routes: parsed.map((p) => p.route),
    });
  }

  const safe = all.filter((t) => !t.guides.some((g) => NOT_CASUAL.test(guideRiskText(g)) || guideHasNope(g)));
  const base = safe.length ? safe : all;
  // 整趟都去過的不再推；全部都去過才留著，至少有東西可看
  const fresh = base.filter((t) => !t.allDone);
  return fresh.length ? fresh : base;
}

export function pickMultiTrip(
  trips: RawMultiTrip[],
  season: string,
  shown: number[],
  random: () => number = Math.random
): { trip: RawMultiTrip; notice: string | null } {
  if (!trips.length) throw new Error('目前還沒有多日懶人包');
  const inSeason = trips.filter((t) => !t.seasons.length || t.seasons.includes(season));
  let base = inSeason;
  let notice: string | null = null;
  if (!base.length) {
    base = trips;
    notice = '目前季節沒有專屬多日行程，改推薦其他季節的';
  }
  const unseen = base.filter((t) => !shown.includes(t.repId));
  let pool = unseen;
  if (!pool.length) {
    const last = shown.at(-1);
    const replay = base.filter((t) => t.repId !== last);
    if (replay.length) {
      pool = replay;
      notice = notice ? `${notice}（已看過一輪）` : '多日行程都看過了，從頭再輪一次';
    } else {
      pool = base;
      notice = notice ?? '目前只有這趟多日行程';
    }
  }
  const scored = pool.map((trip) => ({
    trip,
    rank: weightedKey((trip.liked ? LIKED_BOOST : 0) + (trip.wish.length ? WISH_BOOST : 0), random),
  }));
  scored.sort((a, b) => b.rank - a.rank);
  return { trip: scored[0].trip, notice };
}

/** 依按鈕縮小範圍；近一點、遠一點是跟目前這條比 */
function inRange(c: Candidate, { kind, km }: SuggestRequest): boolean {
  if (kind === 'near') {
    const limit = km == null ? NEAR_KM : km > MID_KM ? MID_KM : km > NEAR_KM ? NEAR_KM : km;
    return c.km < limit;
  }
  if (kind === 'far') return c.km > (km == null ? MID_KM : Math.max(NEAR_KM, km));
  if (c.km >= DAY_TRIP_KM) return false;
  if (kind === 'act') return c.active;
  if (kind === 'calm') return c.calm;
  return kind !== 'in' || c.indoorShare >= 0.5;
}

/** 天氣情境的微調：這種天氣學到的「兩人都喜歡」比不分天氣時高多少；沒有天氣或沒有個人喜好是 0 */
export function weatherTasteNudge(c: Candidate, w: DayWeather | null, ctx?: RankingContext): number {
  if (!w || !hasPair(ctx) || !ctx.pairWeather) return 0;
  const f = guideFeatures(c.guide);
  const people = isWet(w) ? ctx.pairWeather.wet : ctx.pairWeather.dry;
  return WEATHER_TASTE_BOOST * (pairGuideTaste(f, people) - pairGuideTaste(f, ctx.pair));
}


/** 挑出要查天氣的幾條：隨機為主，另外保留幾條室內多的，下雨時才有得選 */
export function sampleCandidates(
  all: Candidate[],
  req: SuggestRequest,
  random: () => number = Math.random,
  ctx?: RankingContext
): { sample: Candidate[]; notice: string | null } {
  const unseen = (c: Candidate) => !req.shown.includes(c.guide.id);
  const last = req.shown.at(-1);
  let notice: string | null = null;
  let pool = all.filter((c) => inRange(c, req) && unseen(c));
  if (!pool.length && req.kind === 'near') {
    pool = all.filter((c) => c.km < NEAR_KM && unseen(c));
    if (pool.length) notice = '沒有更近的了，這條一樣在 8 公里內';
  }
  if (!pool.length) {
    const widened = req.kind === 'near' ? { ...req, km: undefined } : req;
    pool = all.filter((c) => inRange(c, widened) && c.guide.id !== last);
    if (pool.length) notice = '這一類都看過了，從頭再輪一次';
  }
  if (!pool.length) {
    pool = all.filter((c) => c.km < DAY_TRIP_KM && unseen(c));
    notice = '沒有更遠的了，換一條一日來回的';
  }
  if (req.kind === 'far') pool = [...pool].sort((a, b) => a.km - b.km).slice(0, SAMPLE * 2);

  // 加權隨機：想做清單、節慶等分數高的較常排前面，最近推過的往後放，但每次順序都不同
  const order = new Map(pool.map((c) => [c, candidateOrder(c, req.kind, random, ctx)]));
  const shuffled = [...pool].sort((a, b) => order.get(b)! - order.get(a)!);
  // 下雨備用的室內路線：室內為主的照同一個隨機順序挑，不再固定拿室內比例最高那幾條
  const indoorFirst = [...shuffled].sort((a, b) => Number(b.indoorShare >= 0.5) - Number(a.indoorShare >= 0.5));
  const sample = req.kind === 'in'
    ? indoorFirst.slice(0, SAMPLE).sort((a, b) => order.get(b)! - order.get(a)!)
    : [...new Set([...shuffled.slice(0, SAMPLE - 3), ...indoorFirst])].slice(0, SAMPLE);
  return { sample, notice };
}

/** 下雨、風大、空品、低溫、高溫門檻在 weather-rules.ts，網頁週末天氣與雨天備案用同一份 */
export { AQI_BAD, AQI_POOR, COLD_TEMP, HOT_TEMP, isCold, isHot, isWet, isWindy };

const WARM_GUIDE_RE = /溫泉|泡湯|湯屋|火鍋|鍋物|麻油雞|羊肉爐|薑母鴨|湯圓/;
const COOL_GUIDE_RE = /瀑布|森林|溪|冷泉|夜景|黃昏|夕陽|夜市|夜間|美術館|博物館/;

/** 氣溫微調：寒流加權溫泉／鍋物／室內，酷暑加權室內／森林瀑布／夜間並降權正午曝曬 */
export function tempNudge(c: Candidate, w: DayWeather): number {
  const text = `${c.guide.title ?? ''} ${c.guide.summary ?? ''}`;
  let delta = 0;
  if (isCold(w)) {
    if (c.occasions.includes('hotspring') || WARM_GUIDE_RE.test(text)) delta += 0.55;
    else if (c.indoorShare >= 0.5) delta += 0.25;
  }
  if (isHot(w)) {
    if (c.indoorShare >= 0.5 || COOL_GUIDE_RE.test(text)) delta += 0.3;
    else delta -= 0.3;
  }
  return delta;
}

/** 分數越高越適合；不適合回 null。門檻跟每週排程相同 */
export function score(c: Candidate, w: DayWeather, kind: SuggestKind): number | null {
  const mostlyOutdoor = c.indoorShare < 0.5;
  const air = w.aqi ?? 0;
  if (mostlyOutdoor && (isWet(w) || isWindy(w) || air > AQI_BAD)) return null;
  const base = isWet(w) ? 1 : w.rainChance >= 30 ? 2 : 3;
  const airPenalty = air > AQI_POOR ? 1 - c.indoorShare : 0;
  return base + (kind === 'in' ? c.indoorShare : 0) - w.rainChance / 200 - airPenalty + tempNudge(c, w);
}

/** 依適合程度排好的「哪條＋哪天」。forecasts[i] 是 sample[i] 各天的天氣；整個查不到傳 null，只給室內為主的。ctx 有天氣情境喜好時微調適合分數 */
export function rank(sample: Candidate[], forecasts: DayWeather[][] | null, kind: SuggestKind, dates: string[], ctx?: RankingContext): Option[] {
  if (!forecasts) {
    return sample
      .filter((c) => c.indoorShare >= 0.5)
      .flatMap((candidate) => dates.map((date) => ({ candidate, date, weather: null })));
  }
  const options = sample.flatMap((candidate, i) =>
    (forecasts[i] ?? []).flatMap((weather) => {
      const value = score(candidate, weather, kind);
      return value == null ? [] : [{ candidate, date: weather.date, weather, value: value + weatherTasteNudge(candidate, weather, ctx) }];
    })
  );
  const best = new Map<Candidate, number>();
  for (const o of options) best.set(o.candidate, Math.max(o.value, best.get(o.candidate) ?? -Infinity));
  const top = Math.max(...best.values());
  // 分數接近的照 sample 的隨機順序；同一條先試天氣好的那天，再試另一天
  const tier = (c: Candidate) => Math.floor((top - best.get(c)!) / SCORE_TIE);
  return options.sort((a, b) =>
    tier(a.candidate) - tier(b.candidate) ||
    sample.indexOf(a.candidate) - sample.indexOf(b.candidate) ||
    b.value - a.value
  );
}

const locatedStops = (c: Candidate) => c.guide.stops.map((s) => s.place).filter(isLocated);

/** 第一個每站都沒有歇業或公休的；前幾條都有站沒開，就給沒開的站最少的，訊息裡會標出來 */
async function firstOpen(options: Option[], hours: HoursLookup): Promise<Option | null> {
  const tried = new Set<Candidate>();
  let fallback: { option: Option; closed: number } | null = null;
  for (const option of options) {
    if (!tried.has(option.candidate)) {
      if (tried.size >= HOURS_TRIES) break;
      tried.add(option.candidate);
      await hours.load(locatedStops(option.candidate));
    }
    const closed = locatedStops(option.candidate).filter((p) => hours.on(p.id, option.date).state === 'closed').length;
    if (!closed) return option;
    if (!fallback || closed < fallback.closed) fallback = { option, closed };
  }
  return fallback?.option ?? null;
}

export interface HourlyForecast {
  hourly: {
    time: string[];
    apparent_temperature: (number | null)[];
    precipitation_probability: (number | null)[];
    precipitation: (number | null)[];
    wind_gusts_10m: (number | null)[];
  };
}

/** 預設看白天 8–18 點；雨天 B 計畫看 9–18 點（from、to 為整點，含 from 不含 to） */
export function summarizeWeather(forecast: HourlyForecast, dates: string[], from = 8, to = 18): DayWeather[] {
  const { hourly } = forecast;
  return dates.flatMap((date) => {
    const hours = hourly.time.flatMap((t, i) => {
      const hour = Number(t.slice(11, 13));
      return t.startsWith(date) && hour >= from && hour < to ? [i] : [];
    });
    const values = (list: (number | null)[]) => hours.map((i) => list[i]).filter((v): v is number => v != null);
    const chance = values(hourly.precipitation_probability);
    const feels = values(hourly.apparent_temperature);
    // 缺降雨機率或體感就當作查不到，不要用 0 充數
    if (!chance.length || !feels.length) return [];
    return [{
      date,
      rainChance: Math.max(...chance),
      rainMm: values(hourly.precipitation).reduce((sum, v) => sum + v, 0),
      gust: Math.max(0, ...values(hourly.wind_gusts_10m)),
      feelsMin: Math.round(Math.min(...feels)),
      feelsMax: Math.round(Math.max(...feels)),
    }];
  });
}

/** open-meteo 打底，再併入氣象署預報、特報與環境部空品（各自沒金鑰或失敗就略過） */
async function fetchWeatherCoords(
  spots: { lat: number; lng: number; area?: string | null }[],
  dates: string[]
): Promise<DayWeather[][] | null> {
  if (!spots.length || !dates.length) return null;
  const sortedDates = [...new Set(dates)].sort();
  const [meteo, official] = await Promise.all([fetchOpenMeteo(spots, sortedDates), fetchOfficial(spots, sortedDates)]);
  return mergeOfficial(meteo, official, spots, sortedDates, taipeiToday(new Date()));
}

async function fetchOpenMeteo(spots: { lat: number; lng: number }[], sortedDates: string[]): Promise<DayWeather[][] | null> {
  const params = new URLSearchParams({
    latitude: spots.map((s) => s.lat).join(','),
    longitude: spots.map((s) => s.lng).join(','),
    hourly: 'apparent_temperature,precipitation_probability,precipitation,wind_gusts_10m',
    timezone: 'Asia/Taipei',
    start_date: sortedDates[0],
    end_date: sortedDates[sortedDates.length - 1],
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as HourlyForecast | HourlyForecast[];
    const days = (Array.isArray(body) ? body : [body]).map((f) => summarizeWeather(f, sortedDates));
    return days.some((d) => d.length) ? days : null;
  } catch (err) {
    console.error('[line-webhook] 天氣查詢失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

async function fetchWeather(sample: Candidate[], dates: string[]): Promise<DayWeather[][] | null> {
  return fetchWeatherCoords(sample.map((c) => c.spot), dates);
}

const GUIDE_SELECT =
  'id,title,summary,duration,region,seasons,scenes,trip_key,sort_order,occasions,stops:dating_map_guide_stops(seq,label,time_text,transit,tip,must_try,cost,place:dating_map_places(id,name,category,lat,lng,is_indoor,liked_by,reactions,status,area,visit_date,updated_at))';

/** Postgres 的 statement timeout；匿名連線上限只有 3 秒 */
const STATEMENT_TIMEOUT = '57014';

/** ids 是只讀指定的幾條（照樣套 mode 的長度篩選）；量小，逾時時再試一次 */
export async function fetchGuides(
  db: SupabaseClient,
  opts: { id?: number; ids?: number[]; mode?: 'day' | 'multi' | 'all' } = {}
): Promise<GuideRow[]> {
  const mode = opts.id != null ? 'all' : (opts.mode ?? 'day');
  const read = () => {
    let query = db.from('dating_map_guides').select(GUIDE_SELECT);
    if (opts.id != null) {
      query = query.eq('id', opts.id);
    } else if (mode === 'day') {
      query = query.in('duration', ['half', 'day']);
    } else if (mode === 'multi') {
      query = query.or('duration.eq.multi,trip_key.not.is.null');
    }
    if (opts.ids) query = query.in('id', [...new Set(opts.ids)]);
    return query.order('sort_order', { ascending: true, nullsFirst: false }).order('id');
  };
  let { data, error } = await read();
  if (opts.ids && error?.code === STATEMENT_TIMEOUT) {
    console.error('[line-webhook] 讀懶人包逾時，再試一次');
    ({ data, error } = await read());
  }
  if (error) throw error;
  if (!data?.length && opts.id == null && !opts.ids && mode === 'day') throw new Error('讀不到懶人包，請確認 DATING_MAP_PASSPHRASE');
  return ((data ?? []) as unknown as GuideRow[]).map((g) => ({ ...g, stops: [...g.stops].sort((a, b) => a.seq - b.seq) }));
}

/** 戶外行程附近 2 公里內最近、那天沒有休息的室內地點；查不到就不寫，不影響推薦 */
async function fetchBackup(db: SupabaseClient, { candidate: c, date }: Option, hours: HoursLookup): Promise<Backup | null> {
  if (!c.outdoor.length) return null;
  const { lat, lng } = c.spot;
  const { data, error } = await db
    .from('dating_map_places')
    .select('id,name,category,lat,lng,is_indoor,liked_by,reactions,status')
    .eq('is_indoor', true)
    .neq('status', 'done')
    .in('category', ['food', 'cafe', 'museum', 'shop', 'diy'])
    .gte('lat', lat - 0.05).lte('lat', lat + 0.05)
    .gte('lng', lng - 0.05).lte('lng', lng + 0.05)
    .limit(500);
  if (error) {
    console.error('[line-webhook] 備案查詢失敗', error.message);
    return null;
  }
  const inGuide = new Set(c.guide.stops.map((s) => s.place?.id));
  const near = ((data ?? []) as Place[])
    .filter(isLocated)
    .filter((p) => !inGuide.has(p.id) && !isNoped(p))
    .map((place) => ({ place, km: distanceKm(c.spot, place) }))
    .filter((x) => x.km <= BACKUP_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, BACKUP_TRIES);
  for (const backup of near) {
    await hours.load([backup.place]);
    if (hours.on(backup.place.id, date).state !== 'closed') return backup;
  }
  return null;
}

export interface Backup {
  place: LocatedPlace;
  km: number;
}

/** 一張推薦卡需要的全部資料 */
export interface Plan {
  pick: Pick;
  backup: Backup | null;
  hours: HoursLookup;
  /** 距離計算起點名稱：「目前位置」或「士林」 */
  originLabel: string;
  /** 想做清單裡這次沒排到的（最多幾個），只在第一次推薦時給 */
  wishLeft?: string[];
  /** 卡片日期在推薦期間的節慶標籤，例如「🎄 聖誕限定」 */
  badges?: string[];
  /** 📖 景點故事；讀不到是 null，卡片就不放故事 */
  stories?: GuideStories | null;
  /** 偏好偵探線索夠時的一行，例如「🕵️ 寶寶最近偏好：⛰️ 山・☕ 咖啡甜點」 */
  tasteHint?: string;
  /** 🍴 路線沒排吃的時插的吃飯站（mealstop.ts） */
  meals?: MealStop[];
}

/** 與目標日期有交集的節慶列；讀不到回 null（有標節慶的路線就不推，其他照常） */
export async function fetchOccasions(db: SupabaseClient, dates: string[]): Promise<OccasionRow[] | null> {
  const sorted = [...dates].sort();
  const { data, error } = await db
    .from('dating_map_occasions')
    .select('key,label,emoji,kind,start_date,end_date,lead_days')
    .gte('end_date', sorted[0]);
  if (error) {
    console.error('[line-webhook] 節慶表查詢失敗', error.message);
    return null;
  }
  return ((data ?? []) as OccasionRow[]).filter((o) => sorted.some((d) => occasionActiveOn(o, d)));
}

const WISH_LEFT_MAX = 3;

/** 清單裡不在這條路線上的；沒有現成路線、或這次天氣季節不合 */
async function fetchWishLeft(db: SupabaseClient, picked: Candidate): Promise<string[]> {
  const { data, error } = await db
    .from('dating_map_places')
    .select('name')
    .in('status', ['proposed', 'confirmed'])
    .order('visit_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
    .limit(20);
  if (error) {
    console.error('[line-webhook] 想做清單查詢失敗', error.message);
    return [];
  }
  const inPick = new Set(picked.wish);
  return [...new Set((data ?? []).map((p: { name: string }) => p.name))].filter((n) => !inPick.has(n)).slice(0, WISH_LEFT_MAX);
}

const taipeiToday = (now: Date) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);

function isValidOrigin(origin: SuggestOrigin | undefined): origin is SuggestOrigin {
  return (
    origin != null &&
    Number.isFinite(origin.lat) &&
    Number.isFinite(origin.lng) &&
    Math.abs(origin.lat) <= 90 &&
    Math.abs(origin.lng) <= 180
  );
}

/** 依起點產生候選；若使用即時定位且 50 公里內沒有任何路線，退回士林重算並附說明 */
export function resolveCandidates(
  guides: GuideRow[],
  season: string,
  activeKeys: Set<string> = new Set(),
  origin?: SuggestOrigin
): { candidates: Candidate[]; originLabel: string; originNotice: string | null } {
  if (!isValidOrigin(origin)) {
    return {
      candidates: toCandidates(guides, season, activeKeys, ORIGIN),
      originLabel: SHILIN_LABEL,
      originNotice: null,
    };
  }
  const live = toCandidates(guides, season, activeKeys, origin);
  if (live.some((c) => c.km < DAY_TRIP_KM)) {
    return {
      candidates: live,
      originLabel: origin.label.trim() || '目前位置',
      originNotice: null,
    };
  }
  return {
    candidates: toCandidates(guides, season, activeKeys, ORIGIN),
    originLabel: SHILIN_LABEL,
    originNotice: FALLBACK_NOTICE,
  };
}

/** 讀取喜好分數 view；失敗時回空 Map，排序不受影響 */
export async function fetchTaste(db: SupabaseClient): Promise<Map<string, number>> {
  try {
    const { data, error } = await db.from('dating_map_taste').select('key,weight');
    if (error) {
      console.error('[line-webhook] 喜好分數查詢失敗', error.message);
      return new Map();
    }
    const map = new Map<string, number>();
    for (const row of (data ?? []) as { key: string; weight: number | string }[]) {
      const w = Number(row.weight);
      if (row.key && Number.isFinite(w)) map.set(row.key, w);
    }
    return map;
  } catch (err) {
    console.error('[line-webhook] 喜好分數查詢例外', err instanceof Error ? err.message : 'unknown');
    return new Map();
  }
}

/** 讀取對得上自己 Google 收藏的地點 id（view dating_map_saved_matches）；失敗或 view 還沒建時回空 Set，排序不受影響 */
export async function fetchSavedPlaces(db: SupabaseClient): Promise<Set<number>> {
  try {
    const { data, error } = await db.from('dating_map_saved_matches').select('ref').eq('kind', 'place');
    if (error) {
      console.error('[line-webhook] 收藏比對查詢失敗', error.message);
      return new Set();
    }
    return new Set(((data ?? []) as { ref: string }[]).map((r) => Number(r.ref)).filter(Number.isFinite));
  } catch (err) {
    console.error('[line-webhook] 收藏比對查詢例外', err instanceof Error ? err.message : 'unknown');
    return new Set();
  }
}

/** 讀取每個人的個人喜好（偏好偵探 view）：人 → 列；失敗或 view 還沒建時回空 Map，排序與卡片不受影響 */
export async function fetchAllPersonTaste(db: SupabaseClient): Promise<Map<string, TastePersonRow[]>> {
  const byPerson = new Map<string, TastePersonRow[]>();
  try {
    const { data, error } = await db
      .from('dating_map_taste_person')
      .select('person,key,kind,raw,weight,recent,evidence_n,evidence,person_events,person_sources,confidence');
    if (error) {
      console.error('[line-webhook] 個人喜好查詢失敗', error.message);
      return byPerson;
    }
    for (const r of (data ?? []) as Record<string, unknown>[]) {
      const person = String(r.person ?? '');
      if (!person) continue;
      byPerson.set(person, [...(byPerson.get(person) ?? []), ...normalizeRows([r])]);
    }
    return byPerson;
  } catch (err) {
    console.error('[line-webhook] 個人喜好查詢例外', err instanceof Error ? err.message : 'unknown');
    return byPerson;
  }
}

/** 讀取情境喜好（季節、平假日、天氣）；view 還沒建或失敗回空陣列，就只用整體喜好 */
export async function fetchTasteContext(db: SupabaseClient): Promise<ContextRow[]> {
  try {
    const { data, error } = await db.from('dating_map_taste_context').select('person,dim,ctx,key,weight');
    if (error) {
      console.error('[line-webhook] 情境喜好查詢失敗', error.message);
      return [];
    }
    return normalizeContextRows(data);
  } catch (err) {
    console.error('[line-webhook] 情境喜好查詢例外', err instanceof Error ? err.message : 'unknown');
    return [];
  }
}

/** 每人喜好依出遊日（季節、平假日）與天氣取情境，給 RankingContext 的 pair／pairWeather */
export function pairContext(
  byPerson: ReadonlyMap<string, TastePersonRow[]>,
  ctxRows: readonly ContextRow[],
  date: string
): { pair: PersonTaste[]; pairWeather: { wet: PersonTaste[]; dry: PersonTaste[] } } {
  const base = dateContext(date);
  const build = (extra: { dim: 'weather'; ctx: string }[]): PersonTaste[] =>
    [...byPerson].map(([person, rows]) => ({
      person,
      confidence: rows[0]?.confidence ?? 0,
      weights: contextWeights(new Map(rows.map((r) => [r.key, r.weight])), ctxRows, person, [...base, ...extra]),
    }));
  return {
    pair: build([]),
    pairWeather: { wet: build([{ dim: 'weather', ctx: 'wet' }]), dry: build([{ dim: 'weather', ctx: 'dry' }]) },
  };
}

/** 讀取本月是否進入省錢模式；失敗時當非省錢，推薦照常 */
async function fetchThrifty(db: SupabaseClient, today: string): Promise<boolean> {
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!pass) return false;
  try {
    const { data, error } = await db.rpc('dating_map_budget_status', {
      p_passphrase: pass,
      p_today: today,
    });
    if (error) {
      console.error('[line-webhook] 預算狀態查詢失敗', error.message);
      return false;
    }
    const row = Array.isArray(data)
      ? (data[0] as { thrifty?: boolean } | undefined)
      : (data as { thrifty?: boolean } | null);
    return row?.thrifty === true;
  } catch (err) {
    console.error('[line-webhook] 預算狀態查詢例外', err instanceof Error ? err.message : 'unknown');
    return false;
  }
}

/** 發話者最近 RECENT_DAYS 天被推過的懶人包（去哪玩、換一個與每週推播）：id → 距今幾天，取最近一次；讀不到回空 Map */
async function fetchRecent(db: SupabaseClient, person: string | undefined, now: Date): Promise<Map<number, number>> {
  const recent = new Map<number, number>();
  if (!person) return recent;
  try {
    const since = new Date(now.getTime() - RECENT_DAYS * 86400_000).toISOString();
    const { data, error } = await db
      .from('dating_map_outing_log')
      .select('guide_id,created_at')
      .eq('person', person)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      console.error('[line-webhook] 最近推薦查詢失敗', error.message);
      return recent;
    }
    return recentAges((data ?? []) as { guide_id: number | string; created_at: string }[], now);
  } catch (err) {
    console.error('[line-webhook] 最近推薦查詢例外', err instanceof Error ? err.message : 'unknown');
    return recent;
  }
}

/** 推薦紀錄列 → 懶人包 id 對距今天數（同一條取最近一次） */
export function recentAges(rows: { guide_id: number | string; created_at: string }[], now: Date): Map<number, number> {
  const ages = new Map<number, number>();
  for (const row of rows) {
    const id = Number(row.guide_id);
    const at = Date.parse(row.created_at);
    if (!Number.isInteger(id) || Number.isNaN(at)) continue;
    const age = Math.max(0, (now.getTime() - at) / 86400_000);
    ages.set(id, Math.min(age, ages.get(id) ?? Infinity));
  }
  return ages;
}

export async function suggest(db: SupabaseClient, req: SuggestRequest, now: Date = new Date()): Promise<Plan> {
  const when: SuggestWhen = req.when ?? 'tmr';
  const dates = targetDates(when, now);
  const today = taipeiToday(now);
  const [guides, occasions, taste, thrifty, recent, byPerson, ctxRows, saved] = await Promise.all([
    fetchGuides(db),
    fetchOccasions(db, dates),
    fetchTaste(db),
    fetchThrifty(db, today),
    fetchRecent(db, req.person, now),
    fetchAllPersonTaste(db),
    fetchTasteContext(db),
    fetchSavedPlaces(db),
  ]);
  const personRows = byPerson.get(DETECTIVE_PERSON) ?? [];
  const personTaste = new Map(personRows.map((r) => [r.key, r.weight]));
  const { candidates: all, originLabel, originNotice } = resolveCandidates(
    guides,
    MONTH_SEASON[Number(dates[0].slice(5, 7)) - 1],
    activeOccasionKeys(occasions ?? [], dates),
    req.origin
  );
  if (!all.length) throw new Error('沒有可用的懶人包');

  const rankCtx: RankingContext = { taste, thrifty, recent, personTaste, saved, ...pairContext(byPerson, ctxRows, dates[0]) };
  const { sample, notice } = sampleCandidates(all, req, Math.random, rankCtx);
  const forecasts = await fetchWeather(sample, dates);
  const hours = new HoursLookup(db, today);
  // 節慶路線只排在節慶期間的那天（例如週六還在花季、週日已過），加權與卡片標籤才會一致
  const inWindow = (options: Option[]) => options.filter((o) => occasionDateOk(o.candidate.guide, occasions, o.date));
  let picked = await firstOpen(inWindow(rank(sample, forecasts, req.kind, dates, rankCtx)), hours);
  let note = notice;
  if (!picked) {
    // 這個範圍都是戶外，又下雨、風大或查不到天氣：改給一日內到得了、室內最多的
    const indoor = sampleCandidates(all, { ...req, kind: 'in', km: undefined }, Math.random, rankCtx).sample;
    picked = await firstOpen(inWindow(rank(indoor, forecasts && (await fetchWeather(indoor, dates)), 'in', dates, rankCtx)), hours);
    note = forecasts ? `這個範圍${when === 'wknd' ? '這週末' : '明天'}的天氣不適合，改給你室內為主的` : null;
  }
  if (!picked) throw new Error('挑不到適合的懶人包');
  const wishLeft = req.shown.length ? [] : await fetchWishLeft(db, picked.candidate);
  const badges = [
    ...occasionBadges(picked.candidate.guide, occasions ?? [], picked.date),
    ...(thrifty && isCheapGuide(picked.candidate.guide) ? [THRIFTY_BADGE] : []),
  ];
  const finalNotice = [originNotice, note].filter(Boolean).join('；') || null;
  const tasteHint = tasteHintLine(personRows, displayName(DETECTIVE_PERSON), guideFeatures(picked.candidate.guide)) ?? undefined;
  const [backup, stories, meals] = await Promise.all([
    fetchBackup(db, picked, hours),
    fetchGuideStories(db, picked.candidate.guide),
    fetchMealStops(db, picked.candidate.guide, picked.date, { lookups: MEAL_LOOKUPS, now }),
  ]);
  return { pick: { ...picked, notice: finalNotice }, backup, hours, originLabel, wishLeft, badges, stories, meals, ...(tasteHint ? { tasteHint } : {}) };
}

/**
 * 🌟 本月首選：跟網頁懶人包「這個月先去」同一支 monthPicks（不查天氣、不查營業時間、不加權隨機）。
 * 節慶表讀跟這個月重疊的（實際日期，不看 lead_days）；省錢月只算本月
 */
export async function monthPicksFor(db: SupabaseClient, month: number, now: Date = new Date()): Promise<MonthPick[]> {
  const today = taipeiToday(now);
  const range = monthRange(month, today);
  const date = monthPickDate(month, today);
  const [guides, occasions, taste, thrifty, byPerson, ctxRows, saved] = await Promise.all([
    fetchGuides(db, { mode: 'all' }),
    db
      .from('dating_map_occasions')
      .select('key,label,emoji,kind,start_date,end_date,lead_days')
      .gte('end_date', range.startDate)
      .lte('start_date', range.endDate)
      .then(({ data, error }) => {
        if (error) console.error('[line-webhook] 節慶表查詢失敗', error.message);
        return (data ?? []) as OccasionRow[];
      }),
    fetchTaste(db),
    date === today ? fetchThrifty(db, today) : Promise.resolve(false),
    fetchAllPersonTaste(db),
    fetchTasteContext(db),
    fetchSavedPlaces(db),
  ]);
  const personRows = byPerson.get(DETECTIVE_PERSON) ?? [];
  const ctx: RankingContext = {
    taste,
    thrifty,
    personTaste: new Map(personRows.map((r) => [r.key, r.weight])),
    saved,
    pair: pairContext(byPerson, ctxRows, date).pair,
  };
  return monthPicks({ guides, occasions, month, today, ctx, max: Infinity });
}

/** 多日行程推薦：優先符合當季，涵蓋離島與遠距，同 trip_key 整趟回傳；附參考天氣但不消耗 Google Places 配額 */
export async function suggestMulti(
  db: SupabaseClient,
  req: { shown: number[]; when?: SuggestWhen },
  now: Date = new Date()
): Promise<MultiTrip | null> {
  const when: SuggestWhen = req.when ?? 'tmr';
  const startDate = targetDates(when, now)[0];
  const season = MONTH_SEASON[Number(startDate.slice(5, 7)) - 1];
  const trips = buildMultiTrips(await fetchGuides(db, { mode: 'multi' }));
  if (!trips.length) return null;
  const { trip, notice } = pickMultiTrip(trips, season, req.shown);

  const firstDay = trip.dayNums.find((d): d is number => d != null) ?? 1;
  const meta = trip.guides.map((guide, i) => {
    const places = guide.stops.map((s) => s.place).filter(isLocated);
    const spot = places.find((p) => p.is_indoor !== true) ?? places[0] ?? null;
    const km = places.length ? Math.max(...places.map((p) => distanceKm(ORIGIN, p))) : null;
    const dayNum = trip.dayNums[i];
    const offset = dayNum != null ? Math.max(0, dayNum - firstDay) : 0;
    const date = shiftDate(startDate, offset);
    const route = trip.routes[i];
    const dayLabel =
      dayNum != null && trip.totalDays != null
        ? `第 ${dayNum}／${trip.totalDays} 天${route ? `・路線 ${route}` : ''}`
        : null;
    return { guide, dayLabel, km, spot, date };
  });

  // 只查有座標且落在預報 7 天內的參考天氣（open-meteo＋氣象署＋空品）
  const weatherTargets = meta
    .map((m, i) => ({ index: i, spot: m.spot, date: m.date }))
    .filter((t): t is { index: number; spot: LocatedPlace; date: string } => t.spot != null);
  const forecastDates = [...new Set(weatherTargets.map((t) => t.date))].sort().slice(0, 7);
  const forecasts = weatherTargets.length
    ? await fetchWeatherCoords(
        weatherTargets.map((t) => t.spot),
        forecastDates
      )
    : null;
  const weatherByIdx = new Map<number, DayWeather | null>();
  weatherTargets.forEach((t, pos) => {
    const dayWeather = forecasts?.[pos]?.find((w) => w.date === t.date) ?? null;
    weatherByIdx.set(t.index, dayWeather);
  });

  return {
    repId: trip.repId,
    tripKey: trip.tripKey,
    seasons: trip.seasons,
    liked: trip.liked,
    totalDays: trip.totalDays,
    days: meta.map((m, i) => ({ ...m, weather: weatherByIdx.get(i) ?? null })),
    notice,
  };
}

/** 每週推播用：指定哪條、哪天，照樣查天氣與營業時間；找不到那條懶人包時丟錯 */
export async function planFor(db: SupabaseClient, wanted: { guide: number; date: string }[], now: Date = new Date()): Promise<Plan[]> {
  const guides = await fetchGuides(db, { mode: 'day', ids: wanted.map((w) => w.guide) });
  const candidates = wanted.map(({ guide }) => {
    const row = guides.find((g) => g.id === guide);
    const candidate = row && toCandidate(row);
    if (!candidate) throw new Error(`沒有懶人包 ${guide}`);
    return candidate;
  });
  const dates = wanted.map((w) => w.date).sort();
  const [forecasts, occasions] = await Promise.all([fetchWeather(candidates, [...new Set(dates)]), fetchOccasions(db, dates)]);
  // 規格：有標節慶的路線只在推薦期間推；排程指定錯日子就整則不做卡片，由呼叫端改成文字
  wanted.forEach(({ guide, date }, i) => {
    if (!occasionDateOk(candidates[i].guide, occasions, date)) {
      throw new Error(`懶人包 ${guide} 是節慶限定，${date} 不在推薦期間${occasions ? '' : '（節慶表讀不到）'}`);
    }
  });
  const hours = new HoursLookup(db, taipeiToday(now));
  await hours.load(candidates.flatMap(locatedStops));
  return await Promise.all(candidates.map(async (candidate, i) => {
    const { date } = wanted[i];
    const option = { candidate, date, weather: forecasts?.[i]?.find((w) => w.date === date) ?? null };
    const badges = occasionBadges(candidate.guide, occasions ?? [], date);
    const [backup, stories, meals] = await Promise.all([
      fetchBackup(db, option, hours),
      fetchGuideStories(db, candidate.guide),
      fetchMealStops(db, candidate.guide, date, { lookups: MEAL_LOOKUPS, now }),
    ]);
    return { pick: { ...option, notice: null }, backup, hours, originLabel: SHILIN_LABEL, badges, stories, meals };
  }));
}

/** 偏好偵探二選一的題庫：一日／半日、不是多日旅行或離島、也不是要申請或有危險的路線（不看季節，只問口味） */
export async function fetchGamePool(db: SupabaseClient): Promise<GuideRow[]> {
  const guides = await fetchGuides(db, { mode: 'day' });
  return guides.filter(
    (g) => !g.trip_key && g.region !== 'islands' && g.stops.length > 0 && !NOT_CASUAL.test(guideRiskText(g))
  );
}

export async function fetchGuide(db: SupabaseClient, id: number): Promise<GuideRow | null> {
  return (await fetchGuides(db, { id }))[0] ?? null;
}

/** 已看過的懶人包加上這條；postback 有長度上限，只留最近的 */
export const withShown = (shown: number[], id: number) => [...shown.filter((x) => x !== id), id].slice(-SHOWN_MAX);

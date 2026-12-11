/** 「換一個」出遊推薦：從懶人包挑一條適合這週末（或明天）天氣、而且那天有開的，跟記帳無關。排版在 cards.ts */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { HoursLookup } from './hours.ts';

export type SuggestKind = 'any' | 'in' | 'near' | 'far' | 'act' | 'calm';

export const SUGGEST_LABEL: Record<SuggestKind, string> = {
  any: '🔄 換一個',
  in: '☔ 室內的',
  near: '🚇 近一點',
  far: '🧳 遠一點',
  act: '🏃 動態的',
  calm: '🛋 靜態的',
};

/** 排哪幾天：weekend 這週末、tomorrow 明天（平日也行） */
export type When = 'weekend' | 'tomorrow';

export interface SuggestRequest {
  kind: SuggestKind;
  /** 沒給就是這週末 */
  when?: When;
  /** 目前這條離士林幾公里；近一點、遠一點以它為準，從推播或文字來的沒有 */
  km?: number;
  /** 看過的懶人包 id，不再推薦 */
  shown: number[];
}

export interface Place {
  id: number;
  name: string;
  category: string;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean | null;
  liked_by: string[] | null;
}

export interface Stop {
  seq: number;
  label: string;
  time_text: string | null;
  transit: string | null;
  tip: string | null;
  must_try: string | null;
  cost: string | null;
  place: Place | null;
}

export interface GuideRow {
  id: number;
  title: string;
  summary: string | null;
  duration: string;
  region: string | null;
  seasons: string[] | null;
  scenes: string[] | null;
  trip_key: string | null;
  stops: Stop[];
}

export type LocatedPlace = Place & { lat: number; lng: number };

export interface Candidate {
  guide: GuideRow;
  /** 最遠一站離士林站的直線距離 */
  km: number;
  indoorShare: number;
  /** 爬山、運動、動手做 */
  active: boolean;
  /** 看展、咖啡、散步；動態和靜態都不算的也有，例如海邊看風景 */
  calm: boolean;
  outdoor: string[];
  liked: boolean;
  /** 查天氣用的站：優先第一個戶外站 */
  spot: LocatedPlace;
}

/** 白天 8–18 點 */
export interface DayWeather {
  date: string;
  rainChance: number;
  rainMm: number;
  gust: number;
  feelsMin: number;
  feelsMax: number;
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

export const ORIGIN = { lat: 25.0936, lng: 121.5262 };
const NEAR_KM = 8;
const MID_KM = 20;
const DAY_TRIP_KM = 50;
/** 一次查幾個地點的天氣 */
const SAMPLE = 8;
const SHOWN_MAX = 30;
const BACKUP_KM = 2;
/** 有站沒開時最多換幾條；每條要查 3–8 次 Google */
const HOURS_TRIES = 3;
const BACKUP_TRIES = 3;
const LATEST_START_HOUR = 15;
/** 分數差這麼多以內算一樣適合，從中隨機，才不會每次都同一條 */
const SCORE_TIE = 0.3;
/** 隨手一按不該推薦的：要事先申請的山，以及攀岩、拉繩、溯溪這類看經驗、雨後更危險的路線 */
const NOT_CASUAL =
  /入山證|入園證|入山申請|入園申請|申請入山|申請入園|山莊|抽籤|拉繩|繩索|攀繩|垂降|攀爬|攀岩|岩場|溯溪|野溪|登山經驗/;
const ACTIVE_TITLE = /步道|古道|登山|健行|縱走|單車|自行車/;
/** diy 分類裡坐著就好的 */
const PASSIVE_DIY = /影城|電影|戲院|live house|拍貼|貓|湯|溫泉/i;
const CALM_CATEGORY = ['museum', 'cafe', 'food', 'shop', 'walk'];
const MONTH_SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const isLocated = (p: Place | null): p is LocatedPlace => p != null && p.lat != null && p.lng != null;

/** 還來得及出門的週末日期；今天過了下午三點就不算，週日傍晚之後看下週 */
export function weekendDates(now: Date): string[] {
  const taipei = new Date(now.getTime() + 8 * 3600_000);
  const dates: string[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(taipei.getTime() + i * 86400_000);
    const weekday = d.getUTCDay();
    if (weekday !== 0 && weekday !== 6) continue;
    if (i === 0 && taipei.getUTCHours() >= LATEST_START_HOUR) continue;
    dates.push(d.toISOString().slice(0, 10));
    if (weekday === 0) break;
  }
  return dates;
}

/** 台北的明天 */
export function tomorrowDate(now: Date): string {
  return new Date(now.getTime() + 8 * 3600_000 + 86400_000).toISOString().slice(0, 10);
}

export const planDates = (when: When | undefined, now: Date) => (when === 'tomorrow' ? [tomorrowDate(now)] : weekendDates(now));

export function toCandidates(guides: GuideRow[], season: string): Candidate[] {
  return guides.flatMap((guide) => {
    if (guide.trip_key || guide.region === 'islands') return [];
    if (guide.seasons?.length && !guide.seasons.includes(season)) return [];
    if (NOT_CASUAL.test([guide.title, guide.summary, ...guide.stops.flatMap((s) => [s.label, s.tip])].join(' '))) return [];
    return toCandidate(guide) ?? [];
  });
}

/** 一站座標都沒有的回 null */
function toCandidate(guide: GuideRow): Candidate | null {
  const places = guide.stops.map((s) => s.place).filter((p): p is Place => p != null);
  const located = places.filter(isLocated);
  if (!located.length) return null;
  // 山上、海邊沒有對到地點的站（岔路、登山口）都是戶外；城鎮的多半是捷運站，不計
  const wild = Boolean(guide.scenes?.some((x) => x === 'mountain' || x === 'sea'));
  const counted = guide.stops.filter((s) => s.place || wild);
  const outdoor = counted.filter((s) => s.place?.is_indoor !== true);
  const active =
    Boolean(guide.scenes?.includes('mountain')) ||
    ACTIVE_TITLE.test(guide.title) ||
    places.some((p) => p.category === 'diy' && !PASSIVE_DIY.test(p.name));
  return {
    guide,
    km: Math.max(...located.map((p) => distanceKm(ORIGIN, p))),
    indoorShare: 1 - outdoor.length / counted.length,
    active,
    calm: !active && places.filter((p) => CALM_CATEGORY.includes(p.category)).length / places.length >= 0.5,
    outdoor: outdoor.map((s) => s.label),
    liked: places.some((p) => Boolean(p.liked_by?.length)),
    spot: located.find((p) => p.is_indoor !== true) ?? located[0],
  };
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

/** 挑出要查天氣的幾條：隨機為主，另外保留幾條室內多的，下雨時才有得選 */
export function sampleCandidates(
  all: Candidate[],
  req: SuggestRequest,
  random: () => number = Math.random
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

  const order = new Map(pool.map((c) => [c, random() + (c.liked ? 0.15 : 0)]));
  const shuffled = [...pool].sort((a, b) => order.get(b)! - order.get(a)!);
  const indoorFirst = [...shuffled].sort((a, b) => b.indoorShare - a.indoorShare);
  const sample = req.kind === 'in'
    ? indoorFirst.slice(0, SAMPLE).sort((a, b) => order.get(b)! - order.get(a)!)
    : [...new Set([...shuffled.slice(0, SAMPLE - 3), ...indoorFirst])].slice(0, SAMPLE);
  return { sample, notice };
}

export const isWet = (w: DayWeather) => w.rainChance >= 60 || w.rainMm > 2;

/** 分數越高越適合；不適合回 null。門檻跟每週排程相同 */
export function score(c: Candidate, w: DayWeather, kind: SuggestKind): number | null {
  const mostlyOutdoor = c.indoorShare < 0.5;
  if (mostlyOutdoor && (isWet(w) || w.gust >= 50)) return null;
  const base = isWet(w) ? 1 : w.rainChance >= 30 ? 2 : 3;
  return base + (kind === 'in' ? c.indoorShare : 0) - w.rainChance / 200;
}

/** 依適合程度排好的「哪條＋哪天」。forecasts[i] 是 sample[i] 各天的天氣；整個查不到傳 null，只給室內為主的 */
export function rank(sample: Candidate[], forecasts: DayWeather[][] | null, kind: SuggestKind, dates: string[]): Option[] {
  if (!forecasts) {
    return sample
      .filter((c) => c.indoorShare >= 0.5)
      .flatMap((candidate) => dates.map((date) => ({ candidate, date, weather: null })));
  }
  const options = sample.flatMap((candidate, i) =>
    (forecasts[i] ?? []).flatMap((weather) => {
      const value = score(candidate, weather, kind);
      return value == null ? [] : [{ candidate, date: weather.date, weather, value }];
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

interface HourlyForecast {
  hourly: {
    time: string[];
    apparent_temperature: (number | null)[];
    precipitation_probability: (number | null)[];
    precipitation: (number | null)[];
    wind_gusts_10m: (number | null)[];
  };
}

export function summarizeWeather(forecast: HourlyForecast, dates: string[]): DayWeather[] {
  const { hourly } = forecast;
  return dates.flatMap((date) => {
    const hours = hourly.time.flatMap((t, i) => {
      const hour = Number(t.slice(11, 13));
      return t.startsWith(date) && hour >= 8 && hour < 18 ? [i] : [];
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

async function fetchWeather(sample: Candidate[], dates: string[]): Promise<DayWeather[][] | null> {
  const params = new URLSearchParams({
    latitude: sample.map((c) => c.spot.lat).join(','),
    longitude: sample.map((c) => c.spot.lng).join(','),
    hourly: 'apparent_temperature,precipitation_probability,precipitation,wind_gusts_10m',
    timezone: 'Asia/Taipei',
    start_date: dates[0],
    end_date: dates[dates.length - 1],
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as HourlyForecast | HourlyForecast[];
    const days = (Array.isArray(body) ? body : [body]).map((f) => summarizeWeather(f, dates));
    return days.some((d) => d.length) ? days : null;
  } catch (err) {
    console.error('[line-webhook] 天氣查詢失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

async function fetchGuides(db: SupabaseClient, id?: number): Promise<GuideRow[]> {
  const query = db
    .from('dating_map_guides')
    .select(
      'id,title,summary,duration,region,seasons,scenes,trip_key,stops:dating_map_guide_stops(seq,label,time_text,transit,tip,must_try,cost,place:dating_map_places(id,name,category,lat,lng,is_indoor,liked_by))'
    )
    .in('duration', ['half', 'day'])
    .order('id');
  const { data, error } = await (id == null ? query : query.eq('id', id));
  if (error) throw error;
  if (!data?.length && id == null) throw new Error('讀不到懶人包，請確認 DATING_MAP_PASSPHRASE');
  return ((data ?? []) as unknown as GuideRow[]).map((g) => ({ ...g, stops: [...g.stops].sort((a, b) => a.seq - b.seq) }));
}

/** 戶外行程附近 2 公里內最近、那天沒有休息的室內地點；查不到就不寫，不影響推薦 */
async function fetchBackup(db: SupabaseClient, { candidate: c, date }: Option, hours: HoursLookup): Promise<Backup | null> {
  if (!c.outdoor.length) return null;
  const { lat, lng } = c.spot;
  const { data, error } = await db
    .from('dating_map_places')
    .select('id,name,category,lat,lng,is_indoor,liked_by')
    .eq('is_indoor', true)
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
    .filter((p) => !inGuide.has(p.id))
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
  /** 這張卡是排週末還是明天，卡片上的切換按鈕看它 */
  when: When;
}

const taipeiToday = (now: Date) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);

export async function suggest(db: SupabaseClient, req: SuggestRequest, now: Date = new Date()): Promise<Plan> {
  const when = req.when ?? 'weekend';
  const dates = planDates(when, now);
  const all = toCandidates(await fetchGuides(db), MONTH_SEASON[Number(dates[0].slice(5, 7)) - 1]);
  if (!all.length) throw new Error('沒有可用的懶人包');

  const { sample, notice } = sampleCandidates(all, req);
  const forecasts = await fetchWeather(sample, dates);
  const hours = new HoursLookup(db, taipeiToday(now));
  let picked = await firstOpen(rank(sample, forecasts, req.kind, dates), hours);
  let note = notice;
  if (!picked) {
    // 這個範圍都是戶外，又下雨、風大或查不到天氣：改給一日內到得了、室內最多的
    const indoor = sampleCandidates(all, { ...req, kind: 'in', km: undefined }).sample;
    picked = await firstOpen(rank(indoor, forecasts && (await fetchWeather(indoor, dates)), 'in', dates), hours);
    note = forecasts ? `這個範圍${when === 'tomorrow' ? '明天' : '這週末'}的天氣不適合，改給你室內為主的` : null;
  }
  if (!picked) throw new Error('挑不到適合的懶人包');
  return { pick: { ...picked, notice: note }, backup: await fetchBackup(db, picked, hours), hours, when };
}

/** 每週推播用：指定哪條、哪天，照樣查天氣與營業時間；找不到那條懶人包時丟錯 */
export async function planFor(db: SupabaseClient, wanted: { guide: number; date: string }[], now: Date = new Date()): Promise<Plan[]> {
  const guides = await fetchGuides(db);
  const candidates = wanted.map(({ guide }) => {
    const row = guides.find((g) => g.id === guide);
    const candidate = row && toCandidate(row);
    if (!candidate) throw new Error(`沒有懶人包 ${guide}`);
    return candidate;
  });
  const dates = wanted.map((w) => w.date).sort();
  const forecasts = await fetchWeather(candidates, [...new Set(dates)]);
  const hours = new HoursLookup(db, taipeiToday(now));
  await hours.load(candidates.flatMap(locatedStops));
  return await Promise.all(candidates.map(async (candidate, i) => {
    const { date } = wanted[i];
    const option = { candidate, date, weather: forecasts?.[i]?.find((w) => w.date === date) ?? null };
    return { pick: { ...option, notice: null }, backup: await fetchBackup(db, option, hours), hours, when: 'weekend' as const };
  }));
}

export async function fetchGuide(db: SupabaseClient, id: number): Promise<GuideRow | null> {
  return (await fetchGuides(db, id))[0] ?? null;
}

/** 已看過的懶人包加上這條；postback 有長度上限，只留最近的 */
export const withShown = (shown: number[], id: number) => [...shown.filter((x) => x !== id), id].slice(-SHOWN_MAX);

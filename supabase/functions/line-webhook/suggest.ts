/** 「換一個」出遊推薦：從懶人包挑一條適合這週末天氣、而且那天有開的，跟記帳無關 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { HoursLookup, spansText, timeConflict } from './hours.ts';

/** any 換一個、in 要室內的、near 近一點、far 遠一點 */
export type SuggestKind = 'any' | 'in' | 'near' | 'far';

export const SUGGEST_LABEL: Record<SuggestKind, string> = {
  any: '🔄 換一個',
  in: '☔ 要室內的',
  near: '🚇 近一點',
  far: '🧳 遠一點',
};

export interface SuggestRequest {
  kind: SuggestKind;
  /** 目前這條離士林幾公里；近一點、遠一點以它為準，從推播或文字來的沒有 */
  km?: number;
  /** 看過的懶人包 id，不再推薦 */
  shown: number[];
}

export interface Place {
  id: number;
  name: string;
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

type LocatedPlace = Place & { lat: number; lng: number };

export interface Candidate {
  guide: GuideRow;
  /** 最遠一站離士林站的直線距離 */
  km: number;
  indoorShare: number;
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

const ORIGIN = { lat: 25.0936, lng: 121.5262 };
const NEAR_KM = 8;
const MID_KM = 20;
const DAY_TRIP_KM = 50;
/** 一次查幾個地點的天氣 */
const SAMPLE = 8;
const SHOWN_MAX = 30;
const TEXT_MAX = 4500;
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
const MONTH_SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const isLocated = (p: Place | null): p is LocatedPlace => p != null && p.lat != null && p.lng != null;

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

export function toCandidates(guides: GuideRow[], season: string): Candidate[] {
  return guides.flatMap((guide) => {
    if (guide.trip_key || guide.region === 'islands') return [];
    if (guide.seasons?.length && !guide.seasons.includes(season)) return [];
    const places = guide.stops.map((s) => s.place).filter((p): p is Place => p != null);
    const located = places.filter(isLocated);
    if (!located.length) return [];
    if (NOT_CASUAL.test([guide.title, guide.summary, ...guide.stops.flatMap((s) => [s.label, s.tip])].join(' '))) return [];
    // 山上、海邊沒有對到地點的站（岔路、登山口）都是戶外；城鎮的多半是捷運站，不計
    const wild = Boolean(guide.scenes?.some((x) => x === 'mountain' || x === 'sea'));
    const counted = guide.stops.filter((s) => s.place || wild);
    const outdoor = counted.filter((s) => s.place?.is_indoor !== true);
    return [{
      guide,
      km: Math.max(...located.map((p) => distanceKm(ORIGIN, p))),
      indoorShare: 1 - outdoor.length / counted.length,
      outdoor: outdoor.map((s) => s.label),
      liked: places.some((p) => Boolean(p.liked_by?.length)),
      spot: located.find((p) => p.is_indoor !== true) ?? located[0],
    }];
  });
}

/** 依按鈕縮小範圍；近一點、遠一點是跟目前這條比 */
function inRange(c: Candidate, { kind, km }: SuggestRequest): boolean {
  if (kind === 'near') {
    const limit = km == null ? NEAR_KM : km > MID_KM ? MID_KM : km > NEAR_KM ? NEAR_KM : km;
    return c.km < limit;
  }
  if (kind === 'far') return c.km > (km == null ? MID_KM : Math.max(NEAR_KM, km));
  return c.km < DAY_TRIP_KM && (kind !== 'in' || c.indoorShare >= 0.5);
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

const isWet = (w: DayWeather) => w.rainChance >= 60 || w.rainMm > 2;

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

async function fetchGuides(db: SupabaseClient): Promise<GuideRow[]> {
  const { data, error } = await db
    .from('dating_map_guides')
    .select(
      'id,title,summary,duration,region,seasons,scenes,trip_key,stops:dating_map_guide_stops(seq,label,time_text,transit,tip,must_try,cost,place:dating_map_places(id,name,lat,lng,is_indoor,liked_by))'
    )
    .in('duration', ['half', 'day'])
    .order('id');
  if (error) throw error;
  if (!data?.length) throw new Error('讀不到懶人包，請確認 DATING_MAP_PASSPHRASE');
  return (data as unknown as GuideRow[]).map((g) => ({ ...g, stops: [...g.stops].sort((a, b) => a.seq - b.seq) }));
}

/** 戶外行程附近 2 公里內最近、那天沒有休息的室內地點；查不到就不寫，不影響推薦 */
async function fetchBackup(db: SupabaseClient, { candidate: c, date }: Option, hours: HoursLookup): Promise<{ place: LocatedPlace; km: number } | null> {
  if (!c.outdoor.length) return null;
  const { lat, lng } = c.spot;
  const { data, error } = await db
    .from('dating_map_places')
    .select('id,name,lat,lng,is_indoor,liked_by')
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

const mapLink = (p: LocatedPlace) => `📍 https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
const dayText = (date: string) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}）`;

function weatherLines({ candidate, weather }: Pick): string[] {
  if (!weather) return ['🌡 這次查不到天氣，先給你室內為主的'];
  const icon = isWet(weather) ? '🌧' : weather.rainChance >= 30 ? '🌦' : '🌤';
  const wind = weather.gust >= 50 ? '，風很大' : weather.gust >= 35 ? '，有點風' : '';
  return [`${icon} ${candidate.spot.name}白天降雨 ${weather.rainChance}%，體感 ${weather.feelsMin}–${weather.feelsMax}°C${wind}`];
}

function packing(w: DayWeather | null, c: Candidate): string {
  const items: string[] = [];
  if (!w || w.rainChance >= 30) items.push(w && w.gust >= 50 ? '雨衣（風大傘會翻）' : '傘');
  if (w && w.feelsMin <= 18) items.push('外套');
  if (w && w.feelsMax >= 30 && c.outdoor.length) items.push('防曬、水');
  return items.length ? `🎒 ${items.join('、')}` : '';
}

function hoursLine(place: LocatedPlace, date: string, hours: HoursLookup, timeText: string | null = null): string[] {
  if (hours.failure) return [];
  const day = `週${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}`;
  const h = hours.on(place.id, date);
  if (h.state === 'closed') return [h.reason === '公休' ? `⛔ ${day}公休，這站要跳過` : `⛔ Google 標示${h.reason}，這站要跳過`];
  if (h.state === 'open') {
    const conflict = timeConflict(timeText, h.spans);
    return [`🕒 ${day} ${spansText(h.spans)}`, ...(conflict ? [`⚠️ ${conflict}`] : [])];
  }
  if (h.state === 'no-hours' && !place.is_indoor) return ['🕒 Google 沒有標示封閉'];
  return [place.is_indoor ? '🕒 營業時間沒查到，出發前再確認' : '🕒 Google 查不到這站，出發前看一下有沒有封閉'];
}

export function formatSuggestion(
  pick: Pick,
  backup: { place: LocatedPlace; km: number } | null,
  hours: HoursLookup,
  withTips = true
): string {
  const { candidate: c, date, weather, notice } = pick;
  const { guide } = c;
  const when = [dayText(date), guide.duration === 'half' ? '半日' : '一日'].join('・');
  const lines = [`⭐ ${guide.title}`, when];
  if (notice) lines.push(`（${notice}）`);
  if (guide.summary) lines.push('', guide.summary);
  lines.push('', ...weatherLines(pick), `📏 最遠一站離士林約 ${Math.max(1, Math.round(c.km))} 公里（直線）`, '');

  guide.stops.forEach((s, i) => {
    lines.push(`${i + 1}. ${[s.time_text, s.label].filter(Boolean).join(' ')}`);
    if (s.transit) lines.push(/^\p{Extended_Pictographic}/u.test(s.transit) ? s.transit : `🚌 ${s.transit}`);
    if (s.tip && withTips) lines.push(s.tip);
    if (s.must_try) lines.push(`👍 ${s.must_try}`);
    if (s.cost) lines.push(`💰 ${s.cost}`);
    if (isLocated(s.place)) lines.push(...hoursLine(s.place, date, hours, s.time_text), mapLink(s.place));
    lines.push('');
  });

  if ((!weather || weather.rainChance >= 30) && c.outdoor.length) {
    lines.push(`☔ 下雨就跳過戶外的：${c.outdoor.join('、')}`);
  }
  if (backup) {
    lines.push(`🏠 室內備案：${backup.place.name}（離${c.spot.name}約 ${Math.max(0.1, backup.km).toFixed(1)} 公里）`, ...hoursLine(backup.place, date, hours), mapLink(backup.place));
  }
  const pack = packing(weather, c);
  if (pack) lines.push(pack);
  lines.push('', hours.failure ? `⚠️ ${hours.failure}，這次沒有確認有沒有開，出發前再查一下` : '營業時間來自 Google 地圖');

  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  if (text.length <= TEXT_MAX) return text;
  return withTips ? formatSuggestion(pick, backup, hours, false) : `${text.slice(0, TEXT_MAX - 1)}…`;
}

export interface Suggestion {
  text: string;
  /** 給下一次按鈕用 */
  next: { km: number; shown: number[] };
}

export async function suggest(db: SupabaseClient, req: SuggestRequest, now: Date = new Date()): Promise<Suggestion> {
  const dates = weekendDates(now);
  const all = toCandidates(await fetchGuides(db), MONTH_SEASON[Number(dates[0].slice(5, 7)) - 1]);
  if (!all.length) throw new Error('沒有可用的懶人包');

  const { sample, notice } = sampleCandidates(all, req);
  const forecasts = await fetchWeather(sample, dates);
  const hours = new HoursLookup(db, new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10));
  let picked = await firstOpen(rank(sample, forecasts, req.kind, dates), hours);
  let note = notice;
  if (!picked) {
    // 這個範圍都是戶外，又下雨、風大或查不到天氣：改給一日內到得了、室內最多的
    const indoor = sampleCandidates(all, { ...req, kind: 'in', km: undefined }).sample;
    picked = await firstOpen(rank(indoor, forecasts && (await fetchWeather(indoor, dates)), 'in', dates), hours);
    note = forecasts ? '這個範圍這週末的天氣不適合，改給你室內為主的' : null;
  }
  if (!picked) throw new Error('挑不到適合的懶人包');

  const { guide, km } = picked.candidate;
  const text = formatSuggestion({ ...picked, notice: note }, await fetchBackup(db, picked, hours), hours);
  const shown = [...req.shown.filter((id) => id !== guide.id), guide.id].slice(-SHOWN_MAX);
  return { text, next: { km: Math.round(km * 10) / 10, shown } };
}

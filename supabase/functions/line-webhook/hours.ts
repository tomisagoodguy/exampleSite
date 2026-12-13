/** 用 Google 地圖查推薦地點那天有沒有開。只認名稱與位置都對得上的結果，對不上就當作沒查到 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export interface HoursTarget {
  id: number;
  name: string;
  lat: number;
  lng: number;
  is_indoor: boolean | null;
}

/** 當天 0 點起算的分鐘，跨午夜會超過 1440 */
export type Span = [start: number, end: number];

export type DayHours =
  | { state: 'open'; spans: Span[] }
  | { state: 'closed'; reason: string }
  /** Google 有這個地點、沒標歇業，但沒寫營業時間 */
  | { state: 'no-hours' }
  | { state: 'unknown' };

interface Point {
  day: number;
  hour: number;
  minute: number;
  date?: { year: number; month: number; day: number };
}

interface Period {
  open: Point;
  close?: Point;
}

export interface GooglePlace {
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  businessStatus?: string;
  regularOpeningHours?: { periods?: Period[] };
  currentOpeningHours?: { periods?: Period[] };
}

const DAY = 1440;
const WEEK = 7 * DAY;
/** 景點範圍大，Google 的點常在另一個入口 */
const INDOOR_KM = 0.3;
const OUTDOOR_KM = 1.5;
const SAME_SPOT_KM = 0.1;
const NAME_MATCH = 0.5;
const HOURS_FIELDS = ['displayName', 'location', 'businessStatus', 'regularOpeningHours.periods', 'currentOpeningHours.periods'];

export function km(a: { lat: number; lng: number }, lat: number, lng: number): number {
  const rad = Math.PI / 180;
  return 6371 * rad * Math.hypot(lat - a.lat, (lng - a.lng) * Math.cos(a.lat * rad));
}

const normalize = (name: string) =>
  name.normalize('NFKC').toLowerCase().replaceAll('臺', '台').replace(/[（(].*?[)）]/g, '').replace(/[^\p{L}\p{N}]/gu, '');

/** 較短的名稱有多少相鄰兩字出現在另一個名稱裡 */
export function nameMatch(a: string, b: string): number {
  const [short, long] = [normalize(a), normalize(b)].sort((x, y) => x.length - y.length);
  if (short.length < 2) return 0;
  const pairs = Array.from({ length: short.length - 1 }, (_, i) => short.slice(i, i + 2));
  return pairs.filter((p) => long.includes(p)).length / pairs.length;
}

/** 幾乎同一個點時放寬：簡稱（科教館）或同一家店掛分店名（肉桂樹 永康店） */
export function sameSpotMatch(a: string, b: string): boolean {
  const [short, long] = [normalize(a), normalize(b)].sort((x, y) => x.length - y.length);
  if (short.length < 3) return false;
  let i = 0;
  for (const ch of long) if (ch === short[i]) i++;
  return i === short.length || (!/^(國立|台北|新北|台灣)/.test(short) && short.slice(0, 3) === long.slice(0, 3));
}

export function pickMatch(target: HoursTarget, places: GooglePlace[]): GooglePlace | null {
  const limit = target.is_indoor ? INDOOR_KM : OUTDOOR_KM;
  const near = places.flatMap((place) => {
    if (!place.location || !place.displayName) return [];
    const away = km(target, place.location.latitude, place.location.longitude);
    return away <= limit ? [{ place, away, name: place.displayName.text }] : [];
  });
  return (
    near.find((p) => nameMatch(target.name, p.name) >= NAME_MATCH) ??
    near.find((p) => p.away <= SAME_SPOT_KM && sameSpotMatch(target.name, p.name))
  )?.place ?? null;
}

const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** 今天起 7 天內用含國定假日的實際時間，更遠的用平常時間 */
export function hoursOn(place: GooglePlace, date: string, today: string): DayHours {
  if (place.businessStatus === 'CLOSED_PERMANENTLY') return { state: 'closed', reason: '已歇業' };
  if (place.businessStatus === 'CLOSED_TEMPORARILY') return { state: 'closed', reason: '暫停營業' };

  const regular = place.regularOpeningHours?.periods;
  // 整週都休息時 Google 只回空的 currentOpeningHours
  const current = place.currentOpeningHours && (place.currentOpeningHours.periods ?? []);
  const exact = current != null && utc(date) - utc(today) < 7 * 86400_000;
  const periods = exact ? current : regular;
  if (!periods || (!periods.length && !regular?.length)) return { state: 'no-hours' };

  const weekday = new Date(utc(date)).getUTCDay();
  const minutes = (p: Point) =>
    (exact && p.date
      ? Math.round((Date.UTC(p.date.year, p.date.month - 1, p.date.day) - utc(date)) / 60_000)
      : (p.day - weekday) * DAY) + p.hour * 60 + p.minute;
  const spans = periods.flatMap((p): Span[] => {
    if (!p.close) return [[0, DAY]];
    const start = minutes(p.open);
    let end = minutes(p.close);
    if (end <= start) end += WEEK;
    if (start >= 0 && start < DAY) return [[start, end]];
    // 從前一天以前一路開過這一整天，例如 24 小時開放
    return start < 0 && end >= DAY - 1 ? [[0, DAY]] : [];
  });
  if (!spans.length) return { state: 'closed', reason: '公休' };
  return { state: 'open', spans: spans.sort((a, b) => a[0] - b[0]) };
}

const clock = (m: number) =>
  `${m > DAY ? '隔天 ' : ''}${Math.floor((m > DAY ? m - DAY : m) / 60)}:${String(m % 60).padStart(2, '0')}`;

export function spansText(spans: Span[]): string {
  if (spans.some(([start, end]) => start === 0 && end >= DAY - 1)) return '24 小時';
  // 0 點到清晨那段是前一晚的尾巴，列出來反而看不懂
  const main = spans.filter(([start, end]) => start > 0 || end > 6 * 60);
  return (main.length ? main : spans).map(([start, end]) => `${clock(start)}–${clock(end)}`).join('、');
}

/** 行程排的時間跟營業時間對不上時的提醒；行程沒寫幾點幾分就不判斷 */
export function timeConflict(timeText: string | null, spans: Span[]): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(timeText ?? '');
  if (!m) return null;
  const at = Number(m[1]) * 60 + Number(m[2]);
  if (spans.some(([start, end]) => at >= start && at < end)) return null;
  const next = spans.find(([start]) => start > at);
  return next ? `行程排 ${m[0]}，但 ${clock(next[0])} 才開` : `行程排 ${m[0]}，那時已經關了`;
}

/** 登記查詢次數並取得金鑰；不能查時 failure 是給使用者看的原因 */
export async function mapsAccess(db: SupabaseClient, calls: number): Promise<{ key: string } | { failure: string }> {
  const key = Deno.env.get('GOOGLE_MAPS_API_KEY');
  if (!key) {
    console.error('[line-webhook] GOOGLE_MAPS_API_KEY 未設定');
    return { failure: '營業時間查詢還沒設定好' };
  }
  const { data: allowed, error } = await db.rpc('dating_map_take_maps_quota', { p_calls: calls });
  if (error) {
    console.error('[line-webhook] 查詢次數登記失敗', error.message);
    return { failure: '營業時間查詢暫時失敗' };
  }
  return allowed === true ? { key } : { failure: '這個月的 Google 查詢次數用完了' };
}

/** Google 專案自己設的每日上限，跟 mapsAccess 的每月上限是兩回事 */
export class DailyLimitError extends Error {}

/** 給使用者看的失敗原因 */
export const failureText = (err: unknown) =>
  err instanceof DailyLimitError ? '今天的 Google 查詢次數用完了' : 'Google 地圖暫時查不到';

export async function searchText<T extends GooglePlace>(
  key: string,
  query: Record<string, unknown>,
  fields: string[] = [],
  regionCode: string | null = 'TW'
): Promise<T[]> {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': [...HOURS_FIELDS, ...fields].map((f) => `places.${f}`).join(','),
    },
    body: JSON.stringify({ languageCode: 'zh-TW', ...(regionCode ? { regionCode } : {}), ...query }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 429 && body.includes('PerDay')) throw new DailyLimitError('HTTP 429 每日上限');
    throw new Error(`HTTP ${res.status}`);
  }
  return ((await res.json()) as { places?: T[] }).places ?? [];
}

export async function search(key: string, t: HoursTarget): Promise<GooglePlace | null> {
  const places = await searchText(key, {
    textQuery: t.name,
    pageSize: 5,
    locationBias: { circle: { center: { latitude: t.lat, longitude: t.lng }, radius: 500 } },
  });
  return pickMatch(t, places);
}

/** 一次推薦共用一個：同一個地點只查一次。故障或額度用完就不再查，已經查到的照樣能用 */
export class HoursLookup {
  private stopped: string | null = null;
  private found = new Map<number, GooglePlace | null>();
  private db: SupabaseClient;
  private today: string;

  constructor(db: SupabaseClient, today: string) {
    this.db = db;
    this.today = today;
  }

  /** 一站都沒查到時的原因；只有部分沒查到的，那幾站自己會標 */
  get failure(): string | null {
    return this.found.size ? null : this.stopped;
  }

  async load(targets: HoursTarget[]): Promise<void> {
    const todo = [...new Map(targets.map((t) => [t.id, t])).values()].filter((t) => !this.found.has(t.id));
    if (!todo.length || this.stopped) return;
    const access = await mapsAccess(this.db, todo.length);
    if ('failure' in access) {
      this.stopped = access.failure;
      return;
    }
    const results = await Promise.allSettled(todo.map((t) => search(access.key, t)));
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') this.found.set(todo[i].id, r.value);
      else console.error('[line-webhook] 營業時間查詢失敗', r.reason instanceof Error ? r.reason.message : 'unknown');
    });
    const errors = results.flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : []));
    const limit = errors.find((e) => e instanceof DailyLimitError);
    if (limit || errors.length === results.length) this.stopped = failureText(limit ?? errors[0]);
  }

  on(id: number, date: string): DayHours {
    const place = this.found.get(id);
    return place ? hoursOn(place, date, this.today) : { state: 'unknown' };
  }
}

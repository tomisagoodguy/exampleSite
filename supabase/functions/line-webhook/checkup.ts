/**
 * 🩺 行程健檢：把行程裡某天定案的地點從頭走一遍，找出會讓那天卡住的地方。
 * 想法參考 JackyTsai70113/ai-travel-planner 的 itinerary validator：
 * 結果分「❌ 問題／⚠️ 要注意／💡 建議／❔ 沒驗證」，查不到的明確列成沒驗證，不當作沒問題。
 * 只讀不寫；營業時間用 hours.ts（Google，每次最多 HOURS_BUDGET 個），路程用 route.ts 的直線估算，天氣用 rain.ts。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { ACT_RULE, CATEGORY_ACT } from './dayplan-parse.ts';
import { HoursLookup, spansText, type DayHours, type Span } from './hours.ts';
import { fetchAreaForecast, type AreaForecast } from './rain.ts';
import { legMinutes, orderStops, roadKm, type LatLng, type RouteStop } from './route.ts';
import { isWet } from './suggest.ts';
import { shortDate, utcDay, weekdayText } from './checkup-date.ts';

export interface CheckPlace {
  id: number;
  name: string;
  category: string;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean | null;
  stale_reason?: string | null;
  sort_order?: number | null;
}

export type Severity = 'error' | 'warn' | 'tip' | 'unverified';

export interface Finding {
  severity: Severity;
  text: string;
}

export interface TimelineRow {
  place: CheckPlace;
  /** 當天 0 點起算的分鐘 */
  arrive: number;
  leave: number;
  /** 這站的營業時間檢查結果（一行字）；不用查的是 null */
  hoursNote: string | null;
  mark: '✅' | '❌' | '⚠️' | '❔' | '';
}

export interface Checkup {
  date: string;
  rows: TimelineRow[];
  findings: Finding[];
  travelMinutes: number;
  km: number;
}

/** 預設 10:00 出發 */
export const DAY_START = 10 * 60;
/** 一天最多查幾個地點的營業時間（Google 每天只有 100 次） */
export const HOURS_BUDGET = 8;
/** 站數超過這個就提醒太滿 */
const STOPS_FULL = 6;
/** 路上總時間超過幾分鐘就提醒 */
const TRAVEL_FULL = 150;
/** 單段車程超過幾分鐘就提醒 */
const LEG_LONG = 60;
/** 換順序至少省幾公里、幾成才建議 */
const SAVE_KM = 2;
const SAVE_RATIO = 0.2;
/** 等開門超過幾分鐘才提醒 */
const WAIT_LONG = 30;
/** 天氣只查得到兩週內 */
const FORECAST_DAYS = 14;

/** 有營業時間的分類才查；公園步道風景查了多半沒有，只會多一堆「沒驗證」 */
export const HOURS_CATEGORIES = new Set(['food', 'cafe', 'shop', 'museum', 'diy']);
export const STALE_TEXT: Record<string, string> = { closed: '網站標記可能已歇業', paused: '網站標記暫停營業', ended: '網站標記活動已結束' };

const located = (p: CheckPlace): p is CheckPlace & LatLng => p.lat != null && p.lng != null;
const isOutdoor = (p: CheckPlace) => p.is_indoor !== true;

export const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

/** 一站大概待多久：照一句話排一天的估法，住宿當成放行李 */
export function stayMinutes(p: CheckPlace): number {
  if (p.category === 'stay') return 15;
  const act = CATEGORY_ACT[p.category];
  return act ? ACT_RULE[act].minutes : 60;
}

// ───────────────────────── 純邏輯（可單獨測） ─────────────────────────

/** 依目前順序排時間；回傳每站預計幾點到、幾點走，與路上總分鐘、公里 */
export function schedule(places: CheckPlace[], start = DAY_START) {
  const rows: { place: CheckPlace; arrive: number; leave: number; legMin: number; legKm: number | null }[] = [];
  let t = start;
  let travel = 0;
  let km = 0;
  places.forEach((p, i) => {
    const prev = places[i - 1];
    let legMin = 0;
    let legKm: number | null = null;
    if (prev) {
      if (located(prev) && located(p)) {
        legKm = roadKm(prev, p);
        legMin = legMinutes(legKm);
        km += legKm;
      } else {
        legMin = 20;
      }
    }
    travel += legMin;
    const arrive = t + legMin;
    const leave = arrive + stayMinutes(p);
    rows.push({ place: p, arrive, leave, legMin, legKm });
    t = leave;
  });
  return { rows, travel, km };
}

/** 一站的營業時間對上預計抵達時間：到了還沒開就等，等到開門再算；回傳要往後延幾分鐘 */
export function judgeHours(
  name: string,
  arrive: number,
  stay: number,
  hours: DayHours
): { mark: TimelineRow['mark']; note: string; finding?: Finding; wait: number } {
  if (hours.state === 'closed') {
    return { mark: '❌', note: `那天${hours.reason}`, finding: { severity: 'error', text: `${name} 那天${hours.reason}，要換一天或換一家` }, wait: 0 };
  }
  if (hours.state === 'no-hours') {
    return { mark: '❔', note: 'Google 沒寫營業時間', finding: { severity: 'unverified', text: `${name}：Google 有這家但沒寫營業時間` }, wait: 0 };
  }
  if (hours.state === 'unknown') {
    return { mark: '❔', note: '查不到營業時間', finding: { severity: 'unverified', text: `${name}：查不到營業時間` }, wait: 0 };
  }
  const spans: Span[] = hours.spans;
  const text = spansText(spans);
  const inSpan = spans.find(([s, e]) => arrive >= s && arrive < e);
  if (inSpan) {
    if (inSpan[1] < arrive + stay) {
      return {
        mark: '⚠️',
        note: text,
        finding: { severity: 'warn', text: `${name} 預計 ${clock(arrive)} 到，${clock(inSpan[1])} 就關，待不到 ${stay} 分鐘` },
        wait: 0,
      };
    }
    return { mark: '✅', note: text, wait: 0 };
  }
  const next = spans.find(([s]) => s > arrive);
  if (!next) {
    return {
      mark: '❌',
      note: text,
      finding: { severity: 'error', text: `${name} 預計 ${clock(arrive)} 到，那時已經關了（${text}），要往前排` },
      wait: 0,
    };
  }
  const wait = next[0] - arrive;
  if (wait > WAIT_LONG) {
    return {
      mark: '⚠️',
      note: text,
      finding: { severity: 'warn', text: `${name} ${clock(next[0])} 才開，預計 ${clock(arrive)} 到要等 ${wait} 分，可以往後排` },
      wait,
    };
  }
  return { mark: '✅', note: `${text}（等 ${wait} 分開門）`, wait };
}

/** 換個順序能少走多少；至少 3 個有座標的站才算 */
export function betterOrder(places: CheckPlace[]): { names: string[]; saveKm: number } | null {
  const pts = places.filter(located);
  if (pts.length < 3 || pts.length !== places.length) return null;
  const stops: RouteStop<CheckPlace>[] = pts.map((p) => ({ item: p, at: { lat: p.lat, lng: p.lng } }));
  const now = schedule(places).km;
  const best = orderStops(stops, null);
  const save = now - best.km;
  if (save < SAVE_KM || save < now * SAVE_RATIO) return null;
  return { names: best.stops.map((s) => s.item.name), saveKm: Math.round(save * 10) / 10 };
}

/** 健檢主體：hoursOf 由呼叫端給，測試時可以塞假的 */
export function runCheckup(
  date: string,
  places: CheckPlace[],
  hoursOf: (p: CheckPlace) => DayHours | null,
  forecast: AreaForecast | null,
  forecastExpected: boolean
): Checkup {
  const findings: Finding[] = [];
  const base = schedule(places);
  const rows: TimelineRow[] = [];
  let shift = 0;

  base.rows.forEach((r, i) => {
    const p = r.place;
    const arrive = r.arrive + shift;
    const stay = stayMinutes(p);
    let mark: TimelineRow['mark'] = '';
    let note: string | null = null;
    if (p.stale_reason) {
      mark = '❌';
      note = STALE_TEXT[p.stale_reason] ?? '網站標記可能不能去';
      findings.push({ severity: 'error', text: `${p.name}：${note}，出發前再確認` });
    } else {
      const hours = hoursOf(p);
      if (hours) {
        const j = judgeHours(p.name, arrive, stay, hours);
        mark = j.mark;
        note = j.note;
        if (j.finding) findings.push(j.finding);
        shift += j.wait;
      }
    }
    rows.push({ place: p, arrive, leave: r.leave + shift, hoursNote: note, mark });
    if (r.legMin > LEG_LONG && i > 0) {
      findings.push({ severity: 'warn', text: `${base.rows[i - 1].place.name} 到 ${p.name} 車程約 ${r.legMin} 分，可以拆成兩天` });
    }
  });

  const noCoords = places.filter((p) => !located(p));
  if (noCoords.length) {
    findings.push({ severity: 'unverified', text: `${noCoords.map((p) => p.name).join('、')} 沒座標，路程用 20 分估` });
  }

  const end = rows.at(-1)?.leave ?? DAY_START;
  if (places.length > STOPS_FULL || base.travel > TRAVEL_FULL || end > 22 * 60) {
    const why = [
      places.length > STOPS_FULL ? `${places.length} 站` : '',
      base.travel > TRAVEL_FULL ? `路上約 ${Math.round(base.travel / 6) / 10} 小時` : '',
      end > 22 * 60 ? `估到 ${clock(end)} 才結束` : '',
    ].filter(Boolean);
    findings.push({ severity: 'warn', text: `這天有點滿（${why.join('、')}），可以挑一兩站移到下次` });
  }

  const better = betterOrder(places);
  if (better) {
    findings.push({ severity: 'tip', text: `照「${better.names.join(' → ')}」走少 ${better.saveKm} 公里（只看距離，沒算營業時間）` });
  }

  const outdoor = places.filter(isOutdoor);
  if (forecast) {
    const w = forecast.day;
    if (isWet(w) && outdoor.length * 2 >= places.length) {
      findings.push({
        severity: 'warn',
        text: `那天降雨 ${w.rainChance}%，${outdoor.length} 站在戶外（${outdoor.slice(0, 3).map((p) => p.name).join('、')}），出發前一天傳「B計畫」看室內備案`,
      });
    }
  } else if (forecastExpected && outdoor.length) {
    findings.push({ severity: 'unverified', text: '天氣暫時查不到' });
  }

  return { date, rows, findings, travelMinutes: base.travel, km: Math.round(base.km * 10) / 10 };
}

const HEAD: Record<Severity, string> = { error: '❌ 問題', warn: '⚠️ 要注意', tip: '💡 建議', unverified: '❔ 沒驗證' };

/** LINE 文字 */
export function checkupText(c: Checkup, extraUnverified: string | null = null): string {
  const errors = c.findings.filter((f) => f.severity === 'error').length;
  const warns = c.findings.filter((f) => f.severity === 'warn').length;
  const verdict = errors ? `❌ ${errors} 個問題` : warns ? `⚠️ ${warns} 個要注意` : '✅ 看起來可以';
  const lines = [
    `🩺 ${shortDate(c.date)}（${weekdayText(c.date)}）行程健檢：${verdict}`,
    `估 ${clock(DAY_START)} 出發，${c.rows.length} 站，路上約 ${c.travelMinutes} 分${c.km ? `（${c.km} 公里）` : ''}`,
    '',
    ...c.rows.map((r, i) => `${i + 1}. ${clock(r.arrive)} ${r.place.name}${r.mark ? ` ${r.mark}` : ''}${r.hoursNote ? ` ${r.hoursNote}` : ''}`),
  ];
  const findings = extraUnverified ? [...c.findings, { severity: 'unverified' as const, text: extraUnverified }] : c.findings;
  for (const sev of ['error', 'warn', 'tip', 'unverified'] as Severity[]) {
    const list = findings.filter((f) => f.severity === sev);
    if (!list.length) continue;
    lines.push('', HEAD[sev], ...list.map((f) => `・${f.text}`));
  }
  lines.push('', '時間是用站數和距離估的，不是導航時間');
  return lines.join('\n');
}

// ───────────────────────── 讀資料 ─────────────────────────

const COLUMNS = 'id,name,category,lat,lng,is_indoor,stale_reason,sort_order';

/** 沒指定日期時，找今天以後最近一個有排地點的日子 */
export async function nextPlannedDate(db: SupabaseClient, today: string): Promise<string | null> {
  const { data, error } = await db
    .from('dating_map_places')
    .select('visit_date')
    .eq('status', 'confirmed')
    .gte('visit_date', today)
    .order('visit_date', { ascending: true })
    .limit(1);
  if (error) throw error;
  return (data?.[0] as { visit_date?: string } | undefined)?.visit_date ?? null;
}

/** LINE「健檢」「健檢 12/20」：回一段文字 */
export async function checkupReply(db: SupabaseClient, dateArg: string | null, today: string): Promise<string> {
  const date = dateArg ?? (await nextPlannedDate(db, today));
  if (!date) return '行程裡還沒有排日期的地點。網頁把提案「定案」到某天，或懶人包按「📅 照這個排行程」，再傳「健檢」';

  const { data, error } = await db
    .from('dating_map_places')
    .select(COLUMNS)
    .eq('status', 'confirmed')
    .eq('visit_date', date)
    .order('sort_order', { ascending: true, nullsFirst: false });
  if (error) throw error;
  const places = (data ?? []) as CheckPlace[];
  if (!places.length) return `${shortDate(date)}（${weekdayText(date)}）行程裡沒有排地點，傳「健檢」會看最近一個有排的日子`;

  const targets = places
    .filter((p) => !p.stale_reason && HOURS_CATEGORIES.has(p.category) && located(p))
    .slice(0, HOURS_BUDGET)
    .map((p) => ({ id: p.id, name: p.name, lat: p.lat!, lng: p.lng!, is_indoor: p.is_indoor }));
  const lookup = new HoursLookup(db, today);
  const wanted = new Set(targets.map((t) => t.id));
  const pts = places.filter(located);
  const outdoor = pts.filter(isOutdoor);
  const anchorSet = outdoor.length ? outdoor : pts;
  const forecastExpected = utcDay(date) - utcDay(today) <= FORECAST_DAYS * 86400_000 && anchorSet.length > 0;
  const anchor = anchorSet.length
    ? { lat: anchorSet.reduce((s, p) => s + p.lat, 0) / anchorSet.length, lng: anchorSet.reduce((s, p) => s + p.lng, 0) / anchorSet.length }
    : null;

  const [, forecast] = await Promise.all([
    lookup.load(targets).catch((err) => console.error('[line-webhook] 健檢營業時間失敗', err instanceof Error ? err.message : 'unknown')),
    forecastExpected && anchor ? fetchAreaForecast(anchor, date).catch(() => null) : Promise.resolve(null),
  ]);

  const result = runCheckup(
    date,
    places,
    // 整批查不到或超過次數的不逐站列，最後合成一行「沒驗證」
    (p) => (wanted.has(p.id) && !lookup.failure ? lookup.on(p.id, date) : null),
    forecast,
    forecastExpected
  );
  const skipped = places.filter((p) => HOURS_CATEGORIES.has(p.category) && !p.stale_reason && located(p)).length - targets.length;
  const extra = [lookup.failure ? `營業時間：${lookup.failure}` : '', skipped > 0 ? `超過 ${HOURS_BUDGET} 站，後面 ${skipped} 站沒查營業時間` : '']
    .filter(Boolean)
    .join('；');
  return checkupText(result, extra || null);
}

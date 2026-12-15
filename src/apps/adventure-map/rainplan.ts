/**
 * 🧭 行程分頁的天氣小標與「☔ 雨天備案」：7 天內有排的日子各查一次那天行程附近的 open-meteo 逐時天氣（9–18 點，模組內快取 1 小時），
 * 會下雨（跟 LINE rain.ts 同一支 isWet，在 line-webhook/weather-rules.ts：降雨機率 ≥ 60、雨量 > 2 mm 或有大雨／豪雨／颱風特報）
 * 就列附近室內為主的懶人包與室內地點。特報由 opts.alerts 向 LINE bot 拿（氣象署要金鑰）。
 * 由 index.ts 動態載入；只用 import type，不從主程式拿任何東西
 */
import type { PlaceEntry } from '../../shared/types';
import type { Guide } from './supabase';
import { isWet } from '../../../supabase/functions/line-webhook/weather-rules';

const ORIGIN = { lat: 25.0936, lng: 121.5262 };
const DAY_FROM = 9;
const DAY_TO = 18;
const DAYS_AHEAD = 7;
const TTL_MS = 60 * 60 * 1000;
/** 與 LINE 雨天 B 計畫相同：懶人包最遠一站離行程中心 15 公里內、室內地點離戶外站 3 公里內 */
const GUIDE_KM = 15;
const PLACE_KM = 3;
const PICKS = 3;
const PLACE_CATEGORIES = ['museum', 'cafe', 'shop', 'diy', 'food'];

interface LatLng {
  lat: number;
  lng: number;
}

interface DayWeather {
  rainChance: number;
  rainMm: number;
  tempMin: number | null;
  tempMax: number | null;
  /** 那天白天有效的氣象署特報 */
  alerts?: string[];
}

type State =
  | { status: 'idle' }
  | { status: 'loading'; key: string }
  | { status: 'ok'; key: string; at: number; byDay: Map<string, DayWeather> }
  | { status: 'failed'; key: string; at: number };

let state: State = { status: 'idle' };
/** 使用者打開的備案，重畫後維持打開 */
const openDays = new Set<string>();

export interface RainPlanOptions {
  places: PlaceEntry[];
  guides: Guide[];
  /** 點懶人包：清篩選、捲到並展開（按鈕帶 data-goto-tab="guides"，主程式的分頁切換會一起處理） */
  onPickGuide: (id: number) => void;
  /** 各天的氣象署特報（順序同 spots）；沒登入或查不到回 null，就只看降雨機率與雨量 */
  alerts?: (spots: { date: string; area: string | null }[]) => Promise<string[][] | null>;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function todayTaipei(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(now);
}

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function km(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const located = (p: PlaceEntry | undefined): p is PlaceEntry & LatLng => p != null && p.lat != null && p.lng != null;

/** 7 天內有排行程的日子 → 那天的地點 */
function upcomingDays(places: PlaceEntry[], today: string): Map<string, PlaceEntry[]> {
  const last = shiftDate(today, DAYS_AHEAD - 1);
  const days = new Map<string, PlaceEntry[]>();
  for (const p of places) {
    if ((p.status !== 'confirmed' && p.status !== 'done') || !p.visit_date) continue;
    if (p.visit_date < today || p.visit_date > last) continue;
    days.set(p.visit_date, [...(days.get(p.visit_date) ?? []), p]);
  }
  return days;
}

/** 戶外站（沒座標就全部有座標的站）的中心，查天氣與找備案都以它為準 */
function dayShape(places: PlaceEntry[]): { anchor: LatLng; around: LatLng[] } {
  const withCoords = places.filter(located);
  const outdoor = withCoords.filter((p) => p.is_indoor !== true);
  const around = outdoor.length ? outdoor : withCoords;
  if (!around.length) return { anchor: ORIGIN, around: [ORIGIN] };
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  return { anchor: { lat: mean(around.map((p) => p.lat)), lng: mean(around.map((p) => p.lng)) }, around };
}

interface OpenMeteoHourly {
  hourly?: {
    time?: string[];
    precipitation_probability?: (number | null)[];
    precipitation?: (number | null)[];
    temperature_2m?: (number | null)[];
  };
}

function summarize(body: OpenMeteoHourly, date: string): DayWeather | null {
  const h = body.hourly;
  if (!h?.time) return null;
  const idx = h.time.flatMap((t, i) => {
    const hour = Number(t.slice(11, 13));
    return t.startsWith(date) && hour >= DAY_FROM && hour < DAY_TO ? [i] : [];
  });
  const pick = (list: (number | null)[] | undefined) =>
    idx.map((i) => list?.[i]).filter((v): v is number => v != null);
  const chance = pick(h.precipitation_probability);
  if (!chance.length) return null;
  const temp = pick(h.temperature_2m);
  return {
    rainChance: Math.max(...chance),
    rainMm: pick(h.precipitation).reduce((a, b) => a + b, 0),
    tempMin: temp.length ? Math.round(Math.min(...temp)) : null,
    tempMax: temp.length ? Math.round(Math.max(...temp)) : null,
  };
}

async function requestWeather(targets: { date: string; at: LatLng }[], today: string): Promise<Map<string, DayWeather>> {
  const params = new URLSearchParams({
    latitude: targets.map((t) => t.at.lat.toFixed(3)).join(','),
    longitude: targets.map((t) => t.at.lng.toFixed(3)).join(','),
    hourly: 'precipitation_probability,precipitation,temperature_2m',
    timezone: 'Asia/Taipei',
    start_date: today,
    end_date: shiftDate(today, DAYS_AHEAD - 1),
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error(`open-meteo ${res.status}`);
  const body = (await res.json()) as OpenMeteoHourly | OpenMeteoHourly[];
  const list = Array.isArray(body) ? body : [body];
  const byDay = new Map<string, DayWeather>();
  targets.forEach((t, i) => {
    const w = list[i] ? summarize(list[i], t.date) : null;
    if (w) byDay.set(t.date, w);
  });
  return byDay;
}

/** 快取 1 小時；行程換了地點（中心點變了）就重查。查完呼叫 onReady 重畫 */
/** 那天行程的縣市（第一個有填 area 的站），給特報用 */
function dayArea(places: PlaceEntry[]): string | null {
  return places.find((p) => p.area)?.area ?? null;
}

function weatherFor(
  days: Map<string, PlaceEntry[]>,
  today: string,
  onReady: () => void,
  alerts?: RainPlanOptions['alerts']
): State {
  const targets = [...days.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, places]) => ({ date, at: dayShape(places).anchor }));
  const key = `${today}|${targets.map((t) => `${t.date}@${t.at.lat.toFixed(2)},${t.at.lng.toFixed(2)}`).join(';')}`;
  if (state.status === 'loading' && state.key === key) return state;
  if ((state.status === 'ok' || state.status === 'failed') && state.key === key && Date.now() - state.at < TTL_MS) return state;

  state = { status: 'loading', key };
  const spots = [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, places]) => ({ date, area: dayArea(places) }));
  Promise.all([requestWeather(targets, today), alerts ? alerts(spots).catch(() => null) : Promise.resolve(null)])
    .then(([byDay, warn]) => {
      spots.forEach((spot, i) => {
        const w = byDay.get(spot.date);
        if (w && warn?.[i]?.length) w.alerts = warn[i];
      });
      if (state.status === 'loading' && state.key === key) state = { status: 'ok', key, at: Date.now(), byDay };
    })
    .catch((err: unknown) => {
      console.warn('行程天氣查不到', err);
      if (state.status === 'loading' && state.key === key) state = { status: 'failed', key, at: Date.now() };
    })
    .finally(onReady);
  return state;
}

function weatherIcon(w: DayWeather): string {
  if (isWet(w)) return '☔';
  return w.rainChance >= 30 ? '⛅' : '☀️';
}

function indoorMajority(guide: Guide, placeById: Map<number, PlaceEntry>): boolean {
  const linked = guide.stops.map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined)).filter((p): p is PlaceEntry => p != null);
  return linked.length > 0 && linked.filter((p) => p.is_indoor === true).length / linked.length >= 0.5;
}

/** 那天附近的室內為主懶人包（最遠一站 15 公里內、不是整條去過、不是已排進那天的）與 3 公里內的室內地點 */
function backups(dayPlaces: PlaceEntry[], opts: RainPlanOptions) {
  const placeById = new Map(opts.places.map((p) => [p.id, p]));
  const dayIds = new Set(dayPlaces.map((p) => p.id));
  const { anchor, around } = dayShape(dayPlaces);

  const guides = opts.guides
    .filter((g) => !g.trip_key && (g.duration === 'half' || g.duration === 'day') && indoorMajority(g, placeById))
    .flatMap((g) => {
      const stops = g.stops.map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined)).filter(located);
      if (!stops.length) return [];
      if (stops.every((p) => p.status === 'done' || dayIds.has(p.id))) return [];
      const far = Math.max(...stops.map((p) => km(anchor, p)));
      return far <= GUIDE_KM ? [{ guide: g, km: far }] : [];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, PICKS);

  const near = opts.places
    .filter(located)
    .filter((p) => p.is_indoor === true && p.status !== 'done' && !dayIds.has(p.id) && PLACE_CATEGORIES.includes(p.category))
    .map((p) => ({ place: p, km: Math.min(...around.map((o) => km(o, p))) }))
    .filter((x) => x.km <= PLACE_KM)
    .sort((a, b) => a.km - b.km);
  // 分類盡量不重複
  const seen = new Set<string>();
  const varied = [...near.filter((x) => !seen.has(x.place.category) && seen.add(x.place.category)), ...near];
  const places = [...new Map(varied.map((x) => [x.place.id, x])).values()].slice(0, PICKS);
  return { guides, places };
}

function panelHTML(dayPlaces: PlaceEntry[], opts: RainPlanOptions): string {
  const { guides, places } = backups(dayPlaces, opts);
  if (!guides.length && !places.length) {
    return '<p class="adv-day-rain__empty">附近還沒有室內為主的懶人包或室內地點，可以到懶人包分頁開「☔ 雨天也能走」</p>';
  }
  const guideChips = guides
    .map(({ guide, km: d }) => `<button type="button" class="adv-occ-guide" data-rain-guide="${guide.id}" data-goto-tab="guides">🏠 ${escapeHtml(guide.title)}<span class="adv-day-rain__km">${d.toFixed(1)} km</span></button>`)
    .join('');
  const placeLinks = places
    .map(({ place, km: d }) => `<a class="adv-occ-guide" href="https://www.google.com/maps?q=${place.lat},${place.lng}" target="_blank" rel="noopener">📍 ${escapeHtml(place.name)}<span class="adv-day-rain__km">${d.toFixed(1)} km</span></a>`)
    .join('');
  return `${guideChips ? `<div class="adv-day-rain__label">室內為主的懶人包</div><div class="adv-occ-guides">${guideChips}</div>` : ''}
    ${placeLinks ? `<div class="adv-day-rain__label">戶外站附近的室內地點</div><div class="adv-occ-guides">${placeLinks}</div>` : ''}`;
}

/** 行程每個 7 天內的日子在標題下方加一列天氣；會下雨的多一顆「☔ 雨天備案」。每次 renderSections 後呼叫 */
export function renderDayWeather(opts: RainPlanOptions): void {
  const mount = document.getElementById('adv-section-itinerary');
  if (!mount) return;
  const today = todayTaipei();
  const days = upcomingDays(opts.places, today);
  mount.querySelectorAll('.adv-day-wx, .adv-day-rain').forEach((el) => el.remove());
  if (!days.size) return;
  const current = weatherFor(days, today, () => renderDayWeather(opts), opts.alerts);

  mount.querySelectorAll<HTMLElement>('.adv-day-cards[data-day]').forEach((cards) => {
    const date = cards.dataset.day ?? '';
    const dayPlaces = days.get(date);
    if (!dayPlaces) return;
    const row = document.createElement('div');
    row.className = 'adv-day-wx';
    if (current.status !== 'ok') {
      row.classList.add('adv-day-wx--off');
      row.textContent = current.status === 'failed' ? '🌦️ 天氣查不到' : '🌦️ 查天氣中…';
      cards.before(row);
      return;
    }
    const w = current.byDay.get(date);
    if (!w) return;
    const temp = w.tempMin != null && w.tempMax != null ? `・${w.tempMin}–${w.tempMax}°` : '';
    const wet = isWet(w);
    row.classList.toggle('is-rainy', wet);
    const alertText = w.alerts?.length ? `・⚠️ ${w.alerts.join('、')}` : '';
    row.innerHTML = `<span class="adv-day-wx__chip">${weatherIcon(w)} 9–18 點降雨 ${w.rainChance}%${temp}${escapeHtml(alertText)}</span>${
      wet ? `<button type="button" class="adv-day-poster" data-rain-toggle="${date}" aria-expanded="${openDays.has(date)}">☔ 雨天備案</button>` : ''
    }`;
    cards.before(row);
    if (!wet) return;

    const panel = document.createElement('div');
    panel.className = 'adv-day-rain';
    panel.hidden = !openDays.has(date);
    panel.innerHTML = panelHTML(dayPlaces, opts);
    row.after(panel);
    row.querySelector('[data-rain-toggle]')?.addEventListener('click', (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      panel.hidden = !panel.hidden;
      if (panel.hidden) openDays.delete(date);
      else openDays.add(date);
      btn.setAttribute('aria-expanded', String(!panel.hidden));
    });
    panel.querySelectorAll<HTMLButtonElement>('[data-rain-guide]').forEach((btn) => {
      btn.addEventListener('click', () => opts.onPickGuide(Number(btn.dataset.rainGuide)));
    });
  });
}

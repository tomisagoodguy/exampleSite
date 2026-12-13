/** 懶人包分頁頂部的「節慶＋天氣」卡：推薦期間內的節慶倒數與路線、這週末台北天氣、下雨也能去的室內路線 */
import type { PlaceEntry } from '../../shared/types';
import type { Guide, Occasion } from './supabase';

/** 士林站，與 LINE 去哪玩的 ORIGIN 相同 */
const ORIGIN = { lat: 25.0936, lng: 121.5262 };
/** 降雨機率達這個值就算會下雨（與 LINE suggest.ts 的 isWet 一致） */
export const RAIN_CHANCE = 60;
const WEATHER_TTL_MS = 60 * 60 * 1000;
const PER_OCCASION = 3;
const RAIN_PICKS = 3;
const WEEKDAY = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

export type OccasionPhase =
  | { phase: 'upcoming'; countdown: number }
  | { phase: 'ongoing' };

export interface DayForecast {
  date: string;
  max: number | null;
  min: number | null;
  rainChance: number | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function todayTaipei(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(now);
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function shortDate(date: string): string {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
}

/** 推薦期間：start_date − lead_days ≤ date ≤ end_date；不在期間內回 null */
export function occasionPhase(o: Occasion, date: string): OccasionPhase | null {
  if (date > o.end_date) return null;
  const countdown = daysBetween(date, o.start_date);
  if (countdown > o.lead_days) return null;
  return countdown > 0 ? { phase: 'upcoming', countdown } : { phase: 'ongoing' };
}

/** 節日寫「限定」、花季寫「季」，例如「🎄 聖誕限定」「🌸 櫻花季」 */
export function occasionBadge(o: Pick<Occasion, 'emoji' | 'label' | 'kind'>): string {
  return `${o.emoji} ${o.label}${o.kind === 'festival' ? '限定' : '季'}`;
}

/** 今天在推薦期間的節慶，依開始日排序；同一個 key 只留最早的一列 */
export function activeOccasions(all: Occasion[], date: string): Occasion[] {
  const seen = new Set<string>();
  return all
    .filter((o) => occasionPhase(o, date) != null)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .filter((o) => (seen.has(o.key) ? false : (seen.add(o.key), true)));
}

/** 每個 key 一筆標籤資料（篩選列、表單用） */
export function occasionKinds(all: Occasion[]): Pick<Occasion, 'key' | 'label' | 'emoji' | 'kind'>[] {
  const byKey = new Map<string, Pick<Occasion, 'key' | 'label' | 'emoji' | 'kind'>>();
  all.forEach((o) => {
    if (!byKey.has(o.key)) byKey.set(o.key, { key: o.key, label: o.label, emoji: o.emoji, kind: o.kind });
  });
  return [...byKey.values()];
}

/** 這週末：週六（含）以前看週六、週日；今天週日只看今天 */
export function weekendDays(today: string): string[] {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  if (dow === 0) return [today];
  const sat = shiftDate(today, 6 - dow);
  return [sat, shiftDate(sat, 1)];
}

/** 有連到地點的站裡，室內的至少一半 */
export function isIndoorMajority(guide: Guide, placeById: Map<number, PlaceEntry>): boolean {
  const linked = guide.stops
    .map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined))
    .filter((p): p is PlaceEntry => p != null);
  if (!linked.length) return false;
  return linked.filter((p) => p.is_indoor === true).length / linked.length >= 0.5;
}

export const isRainy = (d: DayForecast) => d.rainChance != null && d.rainChance >= RAIN_CHANCE;

type WeatherState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; at: number; key: string; days: DayForecast[] }
  | { status: 'failed'; at: number; key: string };

let weather: WeatherState = { status: 'idle' };

interface OpenMeteoDaily {
  daily?: {
    time?: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    precipitation_probability_max?: (number | null)[];
  };
}

async function requestWeekendWeather(days: string[]): Promise<DayForecast[]> {
  const params = new URLSearchParams({
    latitude: String(ORIGIN.lat),
    longitude: String(ORIGIN.lng),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'Asia/Taipei',
    start_date: days[0],
    end_date: days[days.length - 1],
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error(`open-meteo ${res.status}`);
  const body = (await res.json()) as OpenMeteoDaily;
  const time = body.daily?.time ?? [];
  return days.map((date) => {
    const i = time.indexOf(date);
    const at = <T>(arr: (T | null)[] | undefined): T | null => (i >= 0 && arr ? arr[i] ?? null : null);
    return {
      date,
      max: at(body.daily?.temperature_2m_max),
      min: at(body.daily?.temperature_2m_min),
      rainChance: at(body.daily?.precipitation_probability_max),
    };
  });
}

/** 週末天氣：快取 1 小時；還沒查過就開始查，查完呼叫 onReady 重畫 */
function weekendWeather(today: string, onReady: () => void): WeatherState {
  const key = weekendDays(today).join(',');
  const fresh = (weather.status === 'ok' || weather.status === 'failed') && weather.key === key && Date.now() - weather.at < WEATHER_TTL_MS;
  if (fresh || weather.status === 'loading') return weather;

  weather = { status: 'loading' };
  requestWeekendWeather(weekendDays(today))
    .then((days) => {
      weather = { status: 'ok', at: Date.now(), key, days };
    })
    .catch((err: unknown) => {
      console.warn('週末天氣查不到', err);
      weather = { status: 'failed', at: Date.now(), key };
    })
    .finally(onReady);
  return weather;
}

function weatherIcon(d: DayForecast): string {
  if (d.rainChance == null) return '🌤️';
  if (d.rainChance >= RAIN_CHANCE) return '☔';
  return d.rainChance >= 30 ? '⛅' : '☀️';
}

function weatherHTML(state: WeatherState): string {
  if (state.status === 'failed') return '<div class="adv-occ-weather adv-occ-weather--off">🌦️ 這週末天氣查不到</div>';
  if (state.status !== 'ok') return '<div class="adv-occ-weather adv-occ-weather--off">🌦️ 查詢這週末天氣中…</div>';
  const days = state.days
    .map((d) => {
      const dow = WEEKDAY[new Date(`${d.date}T00:00:00Z`).getUTCDay()];
      const temp = d.max != null && d.min != null ? `${Math.round(d.min)}–${Math.round(d.max)}°` : '';
      const rain = d.rainChance != null ? `降雨 ${d.rainChance}%` : '';
      return `<span class="adv-occ-day${isRainy(d) ? ' is-rainy' : ''}">${weatherIcon(d)} ${dow} ${shortDate(d.date)} ${temp} ${rain}</span>`;
    })
    .join('');
  return `<div class="adv-occ-weather"><span class="adv-occ-weather__label">這週末台北</span>${days}</div>`;
}

function guideChip(g: Guide, indoor: boolean): string {
  return `<button type="button" class="adv-occ-guide" data-occ-guide="${g.id}">${indoor ? '🏠 ' : ''}${escapeHtml(g.title)}</button>`;
}

export interface OccasionCardOptions {
  occasions: Occasion[];
  /** 搜尋後的懶人包（不套篩選列） */
  guides: Guide[];
  places: PlaceEntry[];
  today?: string;
  onPick: (guideId: number) => void;
  onFilter: (occasionKey: string) => void;
  rerender: () => void;
}

/** 畫在 #adv-occasion-mount；沒有節慶、天氣也查不到時整張不畫 */
export function renderOccasionCard(opts: OccasionCardOptions): void {
  const mount = document.getElementById('adv-occasion-mount');
  if (!mount) return;
  const today = opts.today ?? todayTaipei();
  const active = activeOccasions(opts.occasions, today);
  const state = weekendWeather(today, opts.rerender);
  const rainy = state.status === 'ok' && state.days.some(isRainy);

  if (!active.length && state.status !== 'ok') {
    mount.hidden = true;
    mount.innerHTML = '';
    return;
  }

  const placeById = new Map(opts.places.map((p) => [p.id, p]));
  const indoor = new Map(opts.guides.map((g) => [g.id, isIndoorMajority(g, placeById)]));
  const listed = new Set<number>();

  const occasionBlocks = active
    .map((o) => {
      const phase = occasionPhase(o, today);
      const when = phase?.phase === 'upcoming' ? `還有 ${phase.countdown} 天` : `進行中，到 ${shortDate(o.end_date)}`;
      const tagged = opts.guides.filter((g) => g.occasions.includes(o.key));
      const ordered = rainy ? [...tagged].sort((a, b) => Number(indoor.get(b.id)) - Number(indoor.get(a.id))) : tagged;
      const shown = ordered.slice(0, PER_OCCASION);
      shown.forEach((g) => listed.add(g.id));
      const body = shown.length
        ? `<div class="adv-occ-guides">${shown.map((g) => guideChip(g, Boolean(indoor.get(g.id)))).join('')}${
            tagged.length > PER_OCCASION ? `<button type="button" class="adv-occ-more" data-occ-filter="${escapeHtml(o.key)}">看全部 ${tagged.length} 條</button>` : ''
          }</div>`
        : '<p class="adv-occ-empty">還沒有這個節慶的路線，每週四的排程會幫忙找</p>';
      return `<div class="adv-occ-item">
          <div class="adv-occ-item__head"><span class="adv-occ-badge">${escapeHtml(occasionBadge(o))}</span><span class="adv-occ-sep" aria-hidden="true">・</span><span class="adv-occ-when">${when}</span></div>
          ${body}
        </div>`;
    })
    .join('');

  let rainBlock = '';
  if (rainy) {
    const pool = opts.guides.filter(
      (g) => !listed.has(g.id) && !g.trip_key && (g.duration === 'half' || g.duration === 'day') && indoor.get(g.id)
    );
    // 依日期輪替，每週看到的不一樣
    const seed = Number(today.replace(/-/g, '')) % Math.max(pool.length, 1);
    const picks = [...pool.slice(seed), ...pool.slice(0, seed)].slice(0, RAIN_PICKS);
    if (picks.length) {
      rainBlock = `<div class="adv-occ-item adv-occ-item--rain">
          <div class="adv-occ-item__head"><span class="adv-occ-badge adv-occ-badge--rain">☔ 下雨也能去</span></div>
          <div class="adv-occ-guides">${picks.map((g) => guideChip(g, true)).join('')}</div>
        </div>`;
    }
  }

  mount.hidden = false;
  mount.innerHTML = `<section class="adv-occ" aria-label="節慶與週末天氣">
      ${weatherHTML(state)}
      ${occasionBlocks}
      ${rainBlock}
    </section>`;

  mount.querySelectorAll<HTMLButtonElement>('[data-occ-guide]').forEach((btn) => {
    btn.addEventListener('click', () => opts.onPick(Number(btn.dataset.occGuide)));
  });
  mount.querySelectorAll<HTMLButtonElement>('[data-occ-filter]').forEach((btn) => {
    btn.addEventListener('click', () => opts.onFilter(btn.dataset.occFilter || ''));
  });
}

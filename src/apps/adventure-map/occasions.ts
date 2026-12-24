/** 懶人包分頁頂部的「節慶＋天氣」卡：推薦期間內的節慶倒數與路線、這週末台北天氣、下雨也能去的室內路線 */
import type { PlaceEntry } from '../../shared/types';
import type { Guide, Occasion } from './supabase';
import { occasionActiveOn, occasionBadgeText, shiftDate } from '../../../supabase/functions/line-webhook/ranking';
import { isCold, RAIN_CHANCE } from '../../../supabase/functions/line-webhook/weather-rules';
import { feastDates, type SavedFeastDate } from '../../../supabase/functions/line-webhook/feast-rules';

/** 士林站，與 LINE 去哪玩的 ORIGIN 相同 */
const ORIGIN = { lat: 25.0936, lng: 121.5262 };
/** 降雨機率門檻只有一份，在 line-webhook/weather-rules.ts（LINE 去哪玩、雨天 B 計畫共用） */
export { RAIN_CHANCE };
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

function shortDate(date: string): string {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
}

/** 推薦期間：判斷用 LINE ranking.ts 的 occasionActiveOn（start_date − lead_days ≤ date ≤ end_date）；不在期間內回 null */
export function occasionPhase(o: Occasion, date: string): OccasionPhase | null {
  if (!occasionActiveOn(o, date)) return null;
  const countdown = daysBetween(date, o.start_date);
  return countdown > 0 ? { phase: 'upcoming', countdown } : { phase: 'ongoing' };
}

/** 節慶標籤字樣與 LINE 卡片相同（ranking.ts occasionBadgeText） */
export const occasionBadge = occasionBadgeText;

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

/** 進行中或未來 windowDays 天內會開始的節慶 key（給篩選列折疊用，近期優先露在第一排） */
export function upcomingOccasionKeys(all: Occasion[], date: string, windowDays = 45): Set<string> {
  const limit = shiftDate(date, windowDays);
  const keys = new Set<string>();
  all.forEach((o) => {
    if (o.end_date >= date && (occasionActiveOn(o, date) || o.start_date <= limit)) keys.add(o.key);
  });
  return keys;
}

const CELEBRATION_TAG_RE = /慶祝約會|約會|情人節|夜景|餐酒館|微醺|浪漫|甜點|下午茶|吃鍋|火鍋/;
const CELEBRATION_TITLE_RE = /約會|浪漫|夜景|紀念日|慶祝|餐酒|微醺|夕陽|情人/;

/** 適合生日、紀念日或儀式感約會的路線（篩選列「🥂 慶祝約會」與紀念日卡片共用） */
export function isCelebrationGuide(guide: Guide): boolean {
  if (guide.occasions.includes('valentine') || guide.occasions.includes('qixi') || guide.occasions.includes('xmas')) return true;
  if (guide.tags.some((t) => CELEBRATION_TAG_RE.test(t))) return true;
  return CELEBRATION_TITLE_RE.test(guide.title);
}

const WARM_GUIDE_RE = /溫泉|泡湯|湯屋|火鍋|鍋物|麻油雞|羊肉爐|薑母鴨|吃鍋/;
const isWarmGuide = (g: Guide) => g.occasions.includes('hotspring') || WARM_GUIDE_RE.test(`${g.title} ${g.summary ?? ''} ${g.tags.join(' ')}`);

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
  /** 兩人存的生日與紀念日（dating_map_settings.feast_dates） */
  feastSaved?: SavedFeastDate[];
  today?: string;
  onPick: (guideId: number) => void;
  onShowOccasion: (occasion: Occasion) => void;
  onFilterCelebration?: () => void;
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
  const cold = state.status === 'ok' && state.days.some((d) => isCold(d));
  // 節慶傳空陣列，所以回來的只有存的生日／紀念日
  const savedUpcoming = (opts.feastSaved?.length ? feastDates([], opts.feastSaved, today) : []).filter(
    (d) => d.daysLeft >= 0 && d.daysLeft <= 14
  );

  if (!active.length && !savedUpcoming.length && state.status !== 'ok') {
    mount.hidden = true;
    mount.innerHTML = '';
    return;
  }

  const placeById = new Map(opts.places.map((p) => [p.id, p]));
  const indoor = new Map(opts.guides.map((g) => [g.id, isIndoorMajority(g, placeById)]));
  const listed = new Set<number>();

  // 生日／紀念日（14 天內）：主動端出「慶祝約會」懶人包
  let celebrationBlock = '';
  if (savedUpcoming.length) {
    const celebPool = opts.guides.filter((g) => !g.trip_key && isCelebrationGuide(g));
    const ordered = rainy ? [...celebPool].sort((a, b) => Number(indoor.get(b.id)) - Number(indoor.get(a.id))) : celebPool;
    const shown = ordered.slice(0, PER_OCCASION);
    shown.forEach((g) => listed.add(g.id));
    if (shown.length) {
      const next = savedUpcoming[0];
      const when = next.daysLeft === 0 ? '就是今天' : `還有 ${next.daysLeft} 天（${shortDate(next.date)}）`;
      celebrationBlock = `<div class="adv-occ-item">
          <div class="adv-occ-item__head"><span class="adv-occ-badge">🎂 ${escapeHtml(next.label)}</span><span class="adv-occ-sep" aria-hidden="true">・</span><span class="adv-occ-when">${when}</span></div>
          <div class="adv-occ-guides">${shown.map((g) => guideChip(g, Boolean(indoor.get(g.id)))).join('')}${
            celebPool.length > PER_OCCASION && opts.onFilterCelebration
              ? `<button type="button" class="adv-occ-more" data-occ-celebration>看全部 ${celebPool.length} 條慶祝約會</button>`
              : ''
          }</div>
        </div>`;
    }
  }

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

  let coldBlock = '';
  if (cold && !rainy) {
    const pool = opts.guides.filter(
      (g) => !listed.has(g.id) && !g.trip_key && (g.duration === 'half' || g.duration === 'day') && isWarmGuide(g)
    );
    const picks = pool.slice(0, RAIN_PICKS);
    if (picks.length) {
      coldBlock = `<div class="adv-occ-item">
          <div class="adv-occ-item__head"><span class="adv-occ-badge">🧣 天冷暖身去</span><span class="adv-occ-sep" aria-hidden="true">・</span><span class="adv-occ-when">這週末低溫 ≤ 15°C</span></div>
          <div class="adv-occ-guides">${picks.map((g) => guideChip(g, Boolean(indoor.get(g.id)))).join('')}</div>
        </div>`;
    }
  }

  mount.hidden = false;
  mount.innerHTML = `<section class="adv-occ" aria-label="節慶與週末天氣">
      ${weatherHTML(state)}
      ${celebrationBlock}
      ${occasionBlocks}
      ${rainBlock}
      ${coldBlock}
    </section>`;

  mount.querySelectorAll<HTMLButtonElement>('[data-occ-guide]').forEach((btn) => {
    btn.addEventListener('click', () => opts.onPick(Number(btn.dataset.occGuide)));
  });
  mount.querySelectorAll<HTMLButtonElement>('[data-occ-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const occasion = active.find((item) => item.key === btn.dataset.occFilter);
      if (occasion) opts.onShowOccasion(occasion);
    });
  });
  mount.querySelector<HTMLButtonElement>('[data-occ-celebration]')?.addEventListener('click', () => opts.onFilterCelebration?.());
}

/**
 * LINE「點亮」：🏮 點亮台灣的進度、還沒去過的縣市、下一塊拼圖（只讀資料，排版在 cards.ts lightUpMessage）。
 * 規則與常數跟網頁 src/apps/adventure-map/lightup.ts 同一套（Deno 不能 import 前端檔），改一邊要一起改：
 * 縣市亮不亮看五種證據——去過的地點、出發日已到的旅行、連到地點或旅行的記帳（旅行出發前的不算）、已解鎖成就的連結地點、手動章
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

type TripNeed = 1 | 2 | 3;

interface CountyInfo {
  stamp: string;
  lat: number;
  lng: number;
  need: TripNeed;
  transport: string;
  windy?: boolean;
  short?: string;
}

/** 宣告順序＝列出縣市的順序（北到南、東部、離島） */
const COUNTY_INFO: Record<string, CountyInfo> = {
  台北市: { stamp: '🏙️', lat: 25.04, lng: 121.56, need: 1, transport: '🚇 捷運就到' },
  新北市: { stamp: '🏮', lat: 25.01, lng: 121.46, need: 1, transport: '🚇 捷運＋台鐵當天來回' },
  基隆市: { stamp: '⚓', lat: 25.13, lng: 121.74, need: 1, transport: '🚆 台鐵或客運當天來回' },
  桃園市: { stamp: '✈️', lat: 24.99, lng: 121.3, need: 1, transport: '🚇 機場捷運／台鐵當天來回' },
  新竹市: { stamp: '💨', lat: 24.8, lng: 120.97, need: 1, transport: '🚄 高鐵／台鐵當天來回' },
  新竹縣: { stamp: '🚂', lat: 24.83, lng: 121.01, need: 1, transport: '🚄 高鐵＋開車當天來回' },
  苗栗縣: { stamp: '🍓', lat: 24.56, lng: 120.82, need: 1, transport: '🚆 台鐵／開車當天來回' },
  台中市: { stamp: '🧋', lat: 24.15, lng: 120.67, need: 1, transport: '🚄 高鐵 1 小時，當天來回' },
  彰化縣: { stamp: '🛕', lat: 24.08, lng: 120.54, need: 2, transport: '🚄 高鐵＋台鐵，兩天一夜' },
  南投縣: { stamp: '🏞️', lat: 23.9, lng: 120.8, need: 2, transport: '🚄 高鐵台中＋客運，兩天一夜' },
  雲林縣: { stamp: '🎎', lat: 23.71, lng: 120.54, need: 2, transport: '🚄 高鐵雲林＋租車，兩天一夜' },
  嘉義市: { stamp: '🐔', lat: 23.48, lng: 120.45, need: 2, transport: '🚄 高鐵嘉義＋公車，兩天一夜' },
  嘉義縣: { stamp: '🚞', lat: 23.45, lng: 120.45, need: 2, transport: '🚄 高鐵＋阿里山公路，兩天一夜' },
  台南市: { stamp: '🏯', lat: 22.99, lng: 120.21, need: 2, transport: '🚄 高鐵＋機車，兩天一夜' },
  高雄市: { stamp: '🚢', lat: 22.63, lng: 120.3, need: 2, transport: '🚄 高鐵左營＋捷運，兩天一夜' },
  屏東縣: { stamp: '🏖️', lat: 22.67, lng: 120.49, need: 3, transport: '🚄 高鐵＋租車，三天比較從容' },
  宜蘭縣: { stamp: '♨️', lat: 24.75, lng: 121.75, need: 1, transport: '🚌 客運走雪隧，當天來回' },
  花蓮縣: { stamp: '⛰️', lat: 23.99, lng: 121.6, need: 2, transport: '🚆 台鐵東部幹線，兩天一夜' },
  台東縣: { stamp: '🎈', lat: 22.76, lng: 121.14, need: 3, transport: '🚆 台鐵或飛機，三天比較從容' },
  澎湖縣: { stamp: '🎆', lat: 23.57, lng: 119.58, need: 3, transport: '✈️ 松山飛馬公，留一天彈性', windy: true },
  金門縣: { stamp: '🦁', lat: 24.43, lng: 118.32, need: 2, transport: '✈️ 松山飛金門，兩天一夜' },
  連江縣: { stamp: '🌌', lat: 26.16, lng: 119.95, need: 3, transport: '✈️ 飛南竿或搭台馬輪，留一天彈性', windy: true, short: '馬祖' },
};
const COUNTY_KEYS = Object.keys(COUNTY_INFO);
const COUNTY_SET = new Set(COUNTY_KEYS);

const ISLAND_BADGES = [
  { key: '小琉球', area: '屏東縣琉球鄉', parent: '屏東縣', stamp: '🐢' },
  { key: '綠島', area: '台東縣綠島鄉', parent: '台東縣', stamp: '🤿' },
  { key: '蘭嶼', area: '台東縣蘭嶼鄉', parent: '台東縣', stamp: '🛶' },
];

const HOME_COUNTY = '台北市';

const NEIGHBOR_EDGES: [string, string][] = [
  ['台北市', '新北市'], ['新北市', '基隆市'], ['新北市', '桃園市'], ['新北市', '宜蘭縣'],
  ['桃園市', '新竹縣'], ['桃園市', '宜蘭縣'], ['新竹市', '新竹縣'], ['新竹市', '苗栗縣'],
  ['新竹縣', '苗栗縣'], ['新竹縣', '台中市'], ['新竹縣', '宜蘭縣'], ['苗栗縣', '台中市'],
  ['台中市', '宜蘭縣'], ['台中市', '花蓮縣'], ['台中市', '南投縣'], ['台中市', '彰化縣'],
  ['彰化縣', '南投縣'], ['彰化縣', '雲林縣'], ['南投縣', '雲林縣'], ['南投縣', '嘉義縣'],
  ['南投縣', '高雄市'], ['南投縣', '花蓮縣'], ['雲林縣', '嘉義縣'], ['嘉義市', '嘉義縣'],
  ['嘉義縣', '台南市'], ['嘉義縣', '高雄市'], ['台南市', '高雄市'], ['高雄市', '屏東縣'],
  ['高雄市', '台東縣'], ['高雄市', '花蓮縣'], ['屏東縣', '台東縣'], ['宜蘭縣', '花蓮縣'],
  ['花蓮縣', '台東縣'],
];
const isNeighbor = (a: string, b: string) => NEIGHBOR_EDGES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/**
 * 國定連假（3 天以上，含週末與補假）：與網頁 data.ts TAIWAN_LONG_WEEKENDS 同一份。
 * 來源：人事行政總處 2026/5/21 公告的 116 年政府行政機關辦公日曆表（官網檔案拒絕自動讀取，取自引述公告的新聞並核對星期）；
 * 用完後配下一個週末
 */
const LONG_WEEKENDS: { start: string; end: string; days: number; label: string }[] = [
  { start: '2027-01-01', end: '2027-01-03', days: 3, label: '元旦連假' },
  { start: '2027-02-04', end: '2027-02-10', days: 7, label: '春節連假' },
  { start: '2027-02-27', end: '2027-03-01', days: 3, label: '228 連假' },
  { start: '2027-04-03', end: '2027-04-06', days: 4, label: '兒童節清明連假' },
  { start: '2027-04-30', end: '2027-05-02', days: 3, label: '勞動節連假' },
  { start: '2027-10-09', end: '2027-10-11', days: 3, label: '國慶連假' },
  { start: '2027-10-23', end: '2027-10-25', days: 3, label: '光復節連假' },
  { start: '2027-12-24', end: '2027-12-26', days: 3, label: '行憲紀念日連假' },
  { start: '2027-12-31', end: '2028-01-02', days: 3, label: '跨年元旦連假' },
];

const ORIGIN = { lat: 25.0936, lng: 121.5262 };
const MONTH_SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const SEASON_TEXT: Record<string, string> = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' };
const WINDY_MONTHS = [10, 11, 12, 1, 2, 3];
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];
const PAGE = 1000;

const normArea = (s: string | null | undefined) => (s || '').replace(/臺/g, '台').replace(/\s+/g, '');

function keysOf(area: string | null | undefined): string[] {
  const a = normArea(area);
  if (!a) return [];
  const county = a.slice(0, 3);
  const badge = ISLAND_BADGES.find((b) => a.startsWith(b.area));
  return [...(COUNTY_SET.has(county) ? [county] : []), ...(badge ? [badge.key] : [])];
}

function tripStartDate(dateText: string | null | undefined): string | null {
  const m = /(\d{4})\s*[/\-.年]\s*(\d{1,2})\s*[/\-.月]\s*(\d{1,2})/.exec(dateText || '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

interface TravelWindow { start: string; end: string; days: number; label: string; official: boolean }

function nextWindow(today: string, need: TripNeed): TravelWindow {
  const start = addDays(today, (6 - weekdayOf(today) + 7) % 7);
  const weekend = { start, end: addDays(start, 1), days: 2, label: '週末', official: false };
  const hit = LONG_WEEKENDS.find((w) => w.start >= today && w.days >= need) ?? LONG_WEEKENDS.find((w) => w.start >= today);
  if (!hit || (need <= 2 && hit.start > weekend.start)) return weekend;
  return { ...hit, official: true };
}

const windowText = (w: TravelWindow) =>
  `${w.official ? `🎌 ${w.label}` : '📅 週末'} ${md(w.start)}（${WEEKDAY[weekdayOf(w.start)]}）–${md(w.end)}（${WEEKDAY[weekdayOf(w.end)]}）`;

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

// ───────────────────────── 讀資料（只讀） ─────────────────────────

type AreaRef = { area: string | null } | null;
interface PlaceRow { area: string | null }
interface TripRow { slug: string; date_text: string | null; area_prefix: string | null }
interface LedgerRow { spent_on: string; trip_slug: string | null; place: AreaRef }
interface AchievementRow { done_date: string | null; links: { place: { area: string | null; status: string } | null }[] | null }
interface StampRow { county: string }
interface GuideRow {
  id: number;
  title: string;
  trip_key: string | null;
  seasons: string[] | null;
  sort_order: number | null;
  stops: { seq: number; place: AreaRef }[] | null;
}

async function pages<T>(run: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await run(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const list = (data ?? []) as T[];
    rows.push(...list);
    if (list.length < PAGE) return rows;
  }
}

// ───────────────────────── 計算 ─────────────────────────

export interface LightUpView {
  lit: string[];
  unlit: string[];
  badges: { key: string; stamp: string; lit: boolean }[];
  homeUnlit: boolean;
  next: {
    county: string;
    name: string;
    stamp: string;
    when: string;
    official: boolean;
    why: string[];
    guides: { id: number; title: string }[];
  } | null;
}

export const displayName = (key: string) => COUNTY_INFO[key]?.short ?? key;

export async function lightUpView(db: SupabaseClient, today: string): Promise<LightUpView> {
  const [places, trips, ledger, achievements, stamps, guides] = await Promise.all([
    pages<PlaceRow>((from, to) => db.from('dating_map_places').select('area').eq('status', 'done').order('id').range(from, to)),
    db.from('dating_map_docs').select('slug,date_text,area_prefix').then(({ data, error }) => {
      if (error) throw new Error(error.message);
      return (data ?? []) as TripRow[];
    }),
    pages<LedgerRow>((from, to) =>
      db.from('dating_map_ledger')
        .select('spent_on,trip_slug,place:dating_map_places(area)')
        .eq('kind', 'expense')
        .or('place_id.not.is.null,trip_slug.not.is.null')
        .order('id')
        .range(from, to)
    ),
    db.from('dating_map_achievements')
      .select('done_date,links:dating_map_achievement_places(place:dating_map_places(area,status))')
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (data ?? []) as unknown as AchievementRow[];
      }),
    // 手動章的表可能還沒建：讀不到就當沒有
    db.from('dating_map_county_stamps').select('county').then(({ data, error }) => {
      if (error) console.warn('[line-webhook] 讀不到手動章，先當作沒有', error.message);
      return ((error ? [] : data) ?? []) as StampRow[];
    }),
    db.from('dating_map_guides')
      .select('id,title,trip_key,seasons,sort_order,stops:dating_map_guide_stops(seq,place:dating_map_places(area))')
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('id')
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (data ?? []) as unknown as GuideRow[];
      }),
  ]);

  const lit = new Set<string>();
  const light = (area: string | null | undefined) => keysOf(area).forEach((k) => lit.add(k));
  places.forEach((p) => light(p.area));
  const tripStart = new Map<string, string | null>();
  const tripArea = new Map<string, string | null>();
  trips.forEach((t) => {
    const start = tripStartDate(t.date_text);
    tripStart.set(t.slug, start);
    tripArea.set(t.slug, t.area_prefix);
    if (t.area_prefix && start && start <= today) light(t.area_prefix);
  });
  ledger.forEach((e) => {
    light(e.place?.area);
    if (!e.trip_slug) return;
    const start = tripStart.get(e.trip_slug);
    if (!start || e.spent_on >= start) light(tripArea.get(e.trip_slug));
  });
  // 成就解鎖＝手動解鎖，或任一連結地點已去過（同網頁 achievementUnlock）
  achievements.forEach((a) => {
    const links = (a.links ?? []).map((l) => l.place).filter((p): p is { area: string | null; status: string } => !!p);
    if (a.done_date || links.some((p) => p.status === 'done')) links.forEach((p) => light(p.area));
  });
  stamps.forEach((s) => lit.add(normArea(s.county)));
  ISLAND_BADGES.forEach((b) => {
    if (lit.has(b.key)) lit.add(b.parent);
  });

  // 每個縣市的懶人包（多日旅行同 trip_key 算一個）
  const byCounty = new Map<string, GuideRow[]>();
  guides.forEach((g) => {
    const keys = new Set<string>();
    (g.stops ?? []).forEach((s) => keysOf(s.place?.area).forEach((k) => keys.add(k)));
    keys.forEach((k) => {
      if (!byCounty.has(k)) byCounty.set(k, []);
      byCounty.get(k)?.push(g);
    });
  });

  const litCounties = COUNTY_KEYS.filter((k) => lit.has(k));
  const ranked = COUNTY_KEYS
    .filter((k) => k !== HOME_COUNTY && !lit.has(k))
    .map((key) => {
      const info = COUNTY_INFO[key];
      const list = byCounty.get(key) ?? [];
      const units = new Set(list.map((g) => g.trip_key || `#${g.id}`)).size;
      const window = nextWindow(today, info.need);
      const month = Number(window.start.slice(5, 7));
      const season = MONTH_SEASON[month - 1];
      const fits = (g: GuideRow) => !g.seasons?.length || g.seasons.includes(season);
      const fit = list.length ? list.filter(fits).length / list.length : 0.5;
      const near = litCounties.filter((k) => isNeighbor(key, k));
      const km = distanceKm(ORIGIN, info);
      const windy = !!info.windy && WINDY_MONTHS.includes(month);
      const enoughDays = window.days >= info.need;
      const score = 2 * Math.log2(1 + units) + 1.2 * fit + (near.length ? 1 : 0) + (enoughDays ? 0.8 : -1.5) - (windy ? 1.5 : 0) - km / 250;
      const why = [
        units ? `📚 ${units} 個懶人包` : '📚 還沒有懶人包',
        `${info.transport}（離士林約 ${Math.round(km / 10) * 10} 公里）`,
        ...(near.length ? [`🧩 跟已點亮的${near.slice(0, 2).join('、')}相鄰`] : []),
        ...(list.length && fit >= 0.6 ? [`🌿 ${SEASON_TEXT[season]}去剛好`] : []),
        ...(windy ? ['🌬️ 東北季風季，船班航班容易停'] : []),
        ...(!enoughDays ? [`🗓️ 建議排 ${info.need} 天，要再請假`] : []),
      ];
      // 按鈕挑 2 條：當季的優先，多日旅行只放第一天
      const seen = new Set<string>();
      const picks = [...list]
        .sort((a, b) => Number(fits(b)) - Number(fits(a)))
        .filter((g) => {
          const unit = g.trip_key || `#${g.id}`;
          if (seen.has(unit)) return false;
          seen.add(unit);
          return true;
        })
        .slice(0, 2)
        .map((g) => {
          const first = g.trip_key ? list.find((x) => x.trip_key === g.trip_key) ?? g : g;
          return { id: first.id, title: first.title };
        });
      return { key, score, km, window, why, picks };
    })
    .sort((a, b) => b.score - a.score || a.km - b.km);

  const top = ranked[0];
  return {
    lit: litCounties,
    unlit: COUNTY_KEYS.filter((k) => !lit.has(k)),
    badges: [
      ...['澎湖縣', '金門縣', '連江縣'].map((k) => ({ key: displayName(k).replace(/縣$/, ''), stamp: COUNTY_INFO[k].stamp, lit: lit.has(k) })),
      ...ISLAND_BADGES.map((b) => ({ key: b.key, stamp: b.stamp, lit: lit.has(b.key) })),
    ],
    homeUnlit: !lit.has(HOME_COUNTY),
    next: top
      ? {
          county: top.key,
          name: displayName(top.key),
          stamp: COUNTY_INFO[top.key].stamp,
          when: windowText(top.window),
          official: top.window.official,
          why: top.why,
          guides: top.picks,
        }
      : null,
  };
}

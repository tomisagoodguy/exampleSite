/**
 * 🏮 點亮台灣的規則（純函式、沒有 Deno 或瀏覽器 API）：縣市資料、離島徽章、相鄰、國定連假、出遊時段、「下一塊拼圖」排序。
 * LINE lightup.ts 與網頁 src/apps/adventure-map/lightup.ts 都 import 這支，兩邊同一套
 */

// ───────────────────────── 縣市 ─────────────────────────

/** 住的地方：不列進「下一塊拼圖」，沒點亮時提示直接蓋章 */
export const HOME_COUNTY = '台北市';

export type TripNeed = 1 | 2 | 3;

export interface CountyInfo {
  /** 集章的圖案 */
  stamp: string;
  /** 章上的小字（在地代表） */
  motif: string;
  /** 縣治或主要景點附近的座標，用來算離士林多遠 */
  lat: number;
  lng: number;
  /** 至少要排幾天：1 當天來回、2 兩天一夜、3 三天以上 */
  need: TripNeed;
  transport: string;
  /** 東北季風季（10–3 月）船班航班常停 */
  windy?: boolean;
  /** 顯示名稱（連江縣顯示「馬祖」） */
  short?: string;
}

/** 宣告順序＝集章冊的排序（北到南、東部、離島） */
export const COUNTY_INFO: Record<string, CountyInfo> = {
  台北市: { stamp: '🏙️', motif: '101', lat: 25.04, lng: 121.56, need: 1, transport: '🚇 捷運就到' },
  新北市: { stamp: '🏮', motif: '平溪天燈', lat: 25.01, lng: 121.46, need: 1, transport: '🚇 捷運＋台鐵當天來回' },
  基隆市: { stamp: '⚓', motif: '廟口', lat: 25.13, lng: 121.74, need: 1, transport: '🚆 台鐵或客運當天來回' },
  桃園市: { stamp: '✈️', motif: '大溪老街', lat: 24.99, lng: 121.3, need: 1, transport: '🚇 機場捷運／台鐵當天來回' },
  新竹市: { stamp: '💨', motif: '風城', lat: 24.8, lng: 120.97, need: 1, transport: '🚄 高鐵／台鐵當天來回' },
  新竹縣: { stamp: '🚂', motif: '內灣', lat: 24.83, lng: 121.01, need: 1, transport: '🚄 高鐵＋開車當天來回' },
  苗栗縣: { stamp: '🍓', motif: '大湖草莓', lat: 24.56, lng: 120.82, need: 1, transport: '🚆 台鐵／開車當天來回' },
  台中市: { stamp: '🧋', motif: '珍奶', lat: 24.15, lng: 120.67, need: 1, transport: '🚄 高鐵 1 小時，當天來回' },
  彰化縣: { stamp: '🛕', motif: '八卦山', lat: 24.08, lng: 120.54, need: 2, transport: '🚄 高鐵＋台鐵，兩天一夜' },
  南投縣: { stamp: '🏞️', motif: '日月潭', lat: 23.9, lng: 120.8, need: 2, transport: '🚄 高鐵台中＋客運，兩天一夜' },
  雲林縣: { stamp: '🎎', motif: '布袋戲', lat: 23.71, lng: 120.54, need: 2, transport: '🚄 高鐵雲林＋租車，兩天一夜' },
  嘉義市: { stamp: '🐔', motif: '雞肉飯', lat: 23.48, lng: 120.45, need: 2, transport: '🚄 高鐵嘉義＋公車，兩天一夜' },
  嘉義縣: { stamp: '🚞', motif: '阿里山', lat: 23.45, lng: 120.45, need: 2, transport: '🚄 高鐵＋阿里山公路，兩天一夜' },
  台南市: { stamp: '🏯', motif: '古都', lat: 22.99, lng: 120.21, need: 2, transport: '🚄 高鐵＋機車，兩天一夜' },
  高雄市: { stamp: '🚢', motif: '駁二', lat: 22.63, lng: 120.3, need: 2, transport: '🚄 高鐵左營＋捷運，兩天一夜' },
  屏東縣: { stamp: '🏖️', motif: '墾丁', lat: 22.67, lng: 120.49, need: 3, transport: '🚄 高鐵＋租車，三天比較從容' },
  宜蘭縣: { stamp: '♨️', motif: '礁溪溫泉', lat: 24.75, lng: 121.75, need: 1, transport: '🚌 客運走雪隧，當天來回' },
  花蓮縣: { stamp: '⛰️', motif: '太魯閣', lat: 23.99, lng: 121.6, need: 2, transport: '🚆 台鐵東部幹線，兩天一夜' },
  台東縣: { stamp: '🎈', motif: '熱氣球', lat: 22.76, lng: 121.14, need: 3, transport: '🚆 台鐵或飛機，三天比較從容' },
  澎湖縣: { stamp: '🎆', motif: '花火節', lat: 23.57, lng: 119.58, need: 3, transport: '✈️ 松山飛馬公，留一天彈性', windy: true },
  金門縣: { stamp: '🦁', motif: '風獅爺', lat: 24.43, lng: 118.32, need: 2, transport: '✈️ 松山飛金門，兩天一夜' },
  連江縣: { stamp: '🌌', motif: '藍眼淚', lat: 26.16, lng: 119.95, need: 3, transport: '✈️ 飛南竿或搭台馬輪，留一天彈性', windy: true, short: '馬祖' },
};

export const COUNTY_KEYS = Object.keys(COUNTY_INFO);
export const COUNTY_SET = new Set(COUNTY_KEYS);

export interface BadgeInfo {
  key: string;
  /** 地點 area 以此開頭就算這個島 */
  area: string;
  parent: string;
  stamp: string;
  motif: string;
  lat: number;
  lng: number;
  need: TripNeed;
  transport: string;
  windy?: boolean;
}

/** 額外的離島徽章：不算在 22 縣市，但蓋了章或去過，所屬縣市也跟著亮 */
export const ISLAND_BADGES: BadgeInfo[] = [
  { key: '小琉球', area: '屏東縣琉球鄉', parent: '屏東縣', stamp: '🐢', motif: '海龜', lat: 22.34, lng: 120.37, need: 2, transport: '⛴️ 東港搭船 25 分鐘' },
  { key: '綠島', area: '台東縣綠島鄉', parent: '台東縣', stamp: '🤿', motif: '朝日溫泉', lat: 22.66, lng: 121.48, need: 3, transport: '⛴️ 台東富岡搭船或飛機', windy: true },
  { key: '蘭嶼', area: '台東縣蘭嶼鄉', parent: '台東縣', stamp: '🛶', motif: '拼板舟', lat: 22.05, lng: 121.55, need: 3, transport: '⛴️ 台東或後壁湖搭船、或飛機', windy: true },
];

/** 本島相鄰的縣市（離島不相鄰任何縣市） */
export const NEIGHBOR_EDGES: [string, string][] = [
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

export const NEIGHBORS = new Map<string, Set<string>>();
NEIGHBOR_EDGES.forEach(([a, b]) => {
  if (!NEIGHBORS.has(a)) NEIGHBORS.set(a, new Set());
  if (!NEIGHBORS.has(b)) NEIGHBORS.set(b, new Set());
  NEIGHBORS.get(a)?.add(b);
  NEIGHBORS.get(b)?.add(a);
});

/** 士林站，與 LINE 去哪玩的 ORIGIN 相同 */
export const ORIGIN = { lat: 25.0936, lng: 121.5262 };
export const MONTH_SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const SEASON_TEXT: Record<string, string> = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' };
export const WINDY_MONTHS = [10, 11, 12, 1, 2, 3];
export const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

/** 連續假期（含週末）：start／end 是 YYYY-MM-DD，days 是連放幾天 */
export interface LongWeekend {
  start: string;
  end: string;
  days: number;
  label: string;
}

/**
 * 🏮 點亮台灣「下一塊拼圖」配對的國定連假（3 天以上，含週末與補假），依日期先後。
 * 來源：行政院人事行政總處 2026/5/21 公告的「116 年政府行政機關辦公日曆表」（政府資料開放平臺 dataset 14718）；
 * 官網檔案拒絕自動讀取，日期取自經濟日報、ETtoday 引述公告的報導（9 個連假、無補班），並逐日核對星期。
 * 2027 年用完後配「下一個週六、週日」；新年度的日曆表公告後依同樣方式補進來（網頁 data.ts 的 TAIWAN_LONG_WEEKENDS 就是這一份）
 */
export const LONG_WEEKENDS: LongWeekend[] = [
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

// ───────────────────────── 地區 ─────────────────────────

/** 臺→台，去掉空白 */
export const normArea = (s: string | null | undefined) => (s || '').replace(/臺/g, '台').replace(/\s+/g, '');

/** area 所在的縣市；不在 22 縣市名單裡回 null */
export function countyKeyOf(area: string | null | undefined): string | null {
  const key = normArea(area).slice(0, 3);
  return COUNTY_SET.has(key) ? key : null;
}

export function badgeOf(area: string | null | undefined): BadgeInfo | null {
  const a = normArea(area);
  return a ? ISLAND_BADGES.find((b) => a.startsWith(b.area)) ?? null : null;
}

/** 一個 area 會點亮的鍵：縣市，加上離島徽章 */
export function keysOf(area: string | null | undefined): string[] {
  const county = countyKeyOf(area);
  const badge = badgeOf(area);
  return [...(county ? [county] : []), ...(badge ? [badge.key] : [])];
}

/** 「2026/11/7（六）– 11/9（一）」取開始日；沒寫年份就看不出來，回 null */
export function tripStartDate(dateText: string | null | undefined): string | null {
  const m = /(\d{4})\s*[/\-.年]\s*(\d{1,2})\s*[/\-.月]\s*(\d{1,2})/.exec(dateText || '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// ───────────────────────── 出遊時段 ─────────────────────────

export interface TravelWindow {
  start: string;
  end: string;
  days: number;
  label: string;
  /** true＝人事行政總處公告的國定連假；false＝一般週末 */
  official: boolean;
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
export const windowText = (w: TravelWindow) =>
  `${w.official ? `🎌 ${w.label}` : '📅 週末'} ${md(w.start)}（${WEEKDAY[weekdayOf(w.start)]}）–${md(w.end)}（${WEEKDAY[weekdayOf(w.end)]}）`;

/** 下一個週六到週日；今天是週六就是這個週末 */
export function nextWeekend(today: string): TravelWindow {
  const start = addDays(today, (6 - weekdayOf(today) + 7) % 7);
  return { start, end: addDays(start, 1), days: 2, label: '週末', official: false };
}

/** 天數夠的下一個國定連假；表是空的或都太短就配下一個週末 */
export function nextWindow(today: string, need: TripNeed, table: readonly LongWeekend[] = LONG_WEEKENDS): TravelWindow {
  const hit = table.find((w) => w.end >= today && w.start >= today && w.days >= need)
    ?? table.find((w) => w.end >= today && w.start >= today);
  const weekend = nextWeekend(today);
  if (!hit || (need <= 2 && hit.start > weekend.start)) return weekend;
  return { ...hit, official: true };
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

// ───────────────────────── 下一塊拼圖 ─────────────────────────

/** 排「下一塊拼圖」用的懶人包：只需要 id、多日旅行 key、季節、各站地點的 area */
export interface RuleGuide {
  id: number;
  trip_key: string | null;
  seasons: readonly string[] | null;
  areas: readonly (string | null | undefined)[];
}

/** 每個縣市（含離島徽章）有哪些懶人包：至少一站在那裡就算 */
export function guidesByKey<G extends RuleGuide>(guides: readonly G[]): Map<string, G[]> {
  const out = new Map<string, G[]>();
  guides.forEach((g) => {
    const keys = new Set<string>();
    g.areas.forEach((a) => keysOf(a).forEach((k) => keys.add(k)));
    keys.forEach((k) => {
      if (!out.has(k)) out.set(k, []);
      out.get(k)?.push(g);
    });
  });
  return out;
}

export interface CountyRank<G extends RuleGuide> {
  key: string;
  /** 懶人包數（同一趟多日旅行算一個） */
  units: number;
  /** 至少有一站在這個縣市的懶人包，依原順序 */
  list: G[];
  /** 這個懶人包適不適合出發那個季節 */
  fits: (g: G) => boolean;
  km: number;
  window: TravelWindow;
  score: number;
  why: string[];
}

/**
 * 排還沒點亮的縣市（家除外）：懶人包多、這季節適合、靠近已點亮的縣市、天數配得上下一個連假、離士林近的優先。
 * 權重：懶人包 2×log2(1+n)、季節 1.2×比例、相鄰 +1、天數夠 +0.8／不夠 −1.5、季風季離島 −1.5、每 250 公里 −1
 */
export function rankNextCounties<G extends RuleGuide>(guides: readonly G[], lit: ReadonlySet<string>, today: string): CountyRank<G>[] {
  const byKey = guidesByKey(guides);
  const litKeys = COUNTY_KEYS.filter((k) => lit.has(k));
  return COUNTY_KEYS
    .filter((k) => k !== HOME_COUNTY && !lit.has(k))
    .map((key) => {
      const info = COUNTY_INFO[key];
      const list = byKey.get(key) ?? [];
      const units = new Set(list.map((g) => g.trip_key || `#${g.id}`)).size;
      const window = nextWindow(today, info.need);
      const month = Number(window.start.slice(5, 7));
      const season = MONTH_SEASON[month - 1];
      const fits = (g: G) => !g.seasons?.length || g.seasons.includes(season);
      const fit = list.length ? list.filter(fits).length / list.length : 0.5;
      const near = litKeys.filter((k) => NEIGHBORS.get(key)?.has(k));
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
      return { key, units, list, fits, km, window, score, why };
    })
    .sort((a, b) => b.score - a.score || a.km - b.km);
}

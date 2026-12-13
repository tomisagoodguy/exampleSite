/**
 * 🏮 點亮台灣：22 縣市＋離島徽章的集章冊（成就分頁的第三本冊子，用到才載入）。
 * 縣市亮不亮由多種證據即時計算，不存結果：去過的地點、已出發的旅行、連到地點或旅行的記帳、已解鎖成就的連結地點、手動蓋的章。
 * LINE「點亮」指令（supabase/functions/line-webhook/lightup.ts）有同一套規則與常數，改這裡要一起改
 */
import type { PlaceEntry } from '../../shared/types';
import type { CountyStamp, Guide, LedgerEntry, Trip } from './supabase';
import { TAIWAN_LONG_WEEKENDS, type LongWeekend } from './data';
import { TAIWAN_COUNTIES, TAIWAN_INSETS, TAIWAN_VIEWBOX } from './taiwan-shape';
import { esc, openConfirmModal, openModal } from './ui';

// ───────────────────────── 常數 ─────────────────────────

/** 住的地方：不列進「下一塊拼圖」，沒點亮時提示直接蓋章 */
export const HOME_COUNTY = '台北市';

export type TripNeed = 1 | 2 | 3;

interface CountyInfo {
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
const COUNTY_SET = new Set(COUNTY_KEYS);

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

const NEIGHBORS = new Map<string, Set<string>>();
NEIGHBOR_EDGES.forEach(([a, b]) => {
  if (!NEIGHBORS.has(a)) NEIGHBORS.set(a, new Set());
  if (!NEIGHBORS.has(b)) NEIGHBORS.set(b, new Set());
  NEIGHBORS.get(a)?.add(b);
  NEIGHBORS.get(b)?.add(a);
});

/** 士林站，與 LINE 去哪玩的 ORIGIN 相同 */
const ORIGIN = { lat: 25.0936, lng: 121.5262 };
const MONTH_SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const SEASON_TEXT: Record<string, string> = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' };
const WINDY_MONTHS = [10, 11, 12, 1, 2, 3];
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

// ───────────────────────── 證據計算 ─────────────────────────

export type LightVia = 'place' | 'trip' | 'ledger' | 'achievement' | 'stamp' | 'badge';

export interface LightEvidence {
  via: LightVia;
  /** 這項證據最早的日期；不知道就是 null */
  date: string | null;
  text: string;
}

export interface CountyLight {
  key: string;
  evidence: LightEvidence[];
  /** 最早點亮的日期；有證據但都沒日期時是 null */
  first: string | null;
  stamp: CountyStamp | null;
}

export interface UnlockedAchievement {
  title: string;
  emoji: string | null;
  date: string | null;
  place_ids: number[];
}

export interface LightInput {
  places: PlaceEntry[];
  trips: Trip[];
  ledger: LedgerEntry[];
  /** 只傳已解鎖的成就（解鎖判斷沿用成就分頁的 achievementUnlock） */
  achievements: UnlockedAchievement[];
  stamps: CountyStamp[];
  guides: Guide[];
  /** YYYY-MM-DD */
  today: string;
}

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
function keysOf(area: string | null | undefined): string[] {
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

const minDate = (dates: (string | null | undefined)[]) =>
  dates.filter((d): d is string => !!d).sort()[0] ?? null;

const names = (list: string[], unit: string) => {
  const uniq = [...new Set(list)];
  return uniq.length > 3 ? `${uniq.slice(0, 3).join('、')} 等 ${uniq.length} ${unit}` : uniq.join('、');
};

export function computeLights(input: LightInput): Map<string, CountyLight> {
  const raw = new Map<string, { via: LightVia; date: string | null; name: string }[]>();
  const add = (key: string, via: LightVia, date: string | null | undefined, name: string) => {
    if (!raw.has(key)) raw.set(key, []);
    raw.get(key)?.push({ via, date: date || null, name });
  };
  const placeById = new Map(input.places.map((p) => [p.id, p]));

  input.places
    .filter((p) => p.status === 'done')
    .forEach((p) => keysOf(p.area).forEach((k) => add(k, 'place', p.visit_date, p.name)));

  // 旅行：出發日到了才算；area_prefix 可能是「台南市」或更細的「台東縣綠島鄉」
  const tripStart = new Map<string, string | null>();
  input.trips.forEach((t) => {
    const start = tripStartDate(t.date_text);
    tripStart.set(t.slug, start);
    if (!t.area_prefix || !start || start > input.today) return;
    keysOf(t.area_prefix).forEach((k) => add(k, 'trip', start, `${t.emoji || '✈️'} ${t.title}`));
  });
  const tripBySlug = new Map(input.trips.map((t) => [t.slug, t]));

  // 記帳：連到地點的看地點；連到旅行的看旅行地區，出發前先訂的車票住宿不算
  input.ledger
    .filter((e) => e.kind === 'expense')
    .forEach((e) => {
      const keys = new Set<string>();
      if (e.place_id != null) keysOf(placeById.get(e.place_id)?.area).forEach((k) => keys.add(k));
      const trip = e.trip_slug ? tripBySlug.get(e.trip_slug) : undefined;
      const start = trip ? tripStart.get(trip.slug) : null;
      if (trip?.area_prefix && (!start || e.spent_on >= start)) keysOf(trip.area_prefix).forEach((k) => keys.add(k));
      keys.forEach((k) => add(k, 'ledger', e.spent_on, e.note || '記帳'));
    });

  input.achievements.forEach((a) => {
    const keys = new Set<string>();
    a.place_ids.forEach((id) => keysOf(placeById.get(id)?.area).forEach((k) => keys.add(k)));
    keys.forEach((k) => add(k, 'achievement', a.date, `${a.emoji || '🏆'} ${a.title}`));
  });

  const stampByKey = new Map<string, CountyStamp>();
  input.stamps.forEach((s) => {
    const key = normArea(s.county);
    stampByKey.set(key, s);
    add(key, 'stamp', s.stamped_on, s.stamped_by || '');
  });

  // 離島徽章亮了，所屬縣市也亮（去小琉球等於去過屏東）
  ISLAND_BADGES.forEach((b) => {
    const items = raw.get(b.key);
    if (items?.length) add(b.parent, 'badge', minDate(items.map((i) => i.date)), `${b.stamp} ${b.key}`);
  });

  const out = new Map<string, CountyLight>();
  [...COUNTY_KEYS, ...ISLAND_BADGES.map((b) => b.key)].forEach((key) => {
    const items = raw.get(key) ?? [];
    const stamp = stampByKey.get(key) ?? null;
    const of = (via: LightVia) => items.filter((i) => i.via === via);
    const evidence: LightEvidence[] = [];
    const places = of('place');
    if (places.length) evidence.push({ via: 'place', date: minDate(places.map((i) => i.date)), text: `🏁 去過 ${names(places.map((i) => i.name), '個地點')}` });
    of('trip').forEach((i) => evidence.push({ via: 'trip', date: i.date, text: `${i.name}（旅行出發）` }));
    const ledger = of('ledger');
    if (ledger.length) evidence.push({ via: 'ledger', date: minDate(ledger.map((i) => i.date)), text: `💰 在這裡記過 ${ledger.length} 筆帳` });
    of('achievement').forEach((i) => evidence.push({ via: 'achievement', date: i.date, text: `${i.name}（成就解鎖）` }));
    of('badge').forEach((i) => evidence.push({ via: 'badge', date: i.date, text: `${i.name} 的章` }));
    if (stamp) {
      evidence.push({
        via: 'stamp',
        date: stamp.stamped_on,
        text: `🏮 手動蓋章${stamp.stamped_by ? ` · ${stamp.stamped_by}` : ''}${stamp.note ? `：${stamp.note}` : ''}`,
      });
    }
    evidence.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    out.set(key, { key, evidence, first: minDate(evidence.map((e) => e.date)), stamp });
  });
  return out;
}

export const isLit = (l: CountyLight | undefined) => !!l && l.evidence.length > 0;

export function litCount(lights: Map<string, CountyLight>): number {
  return COUNTY_KEYS.filter((k) => isLit(lights.get(k))).length;
}

// ───────────────────────── 下一塊拼圖 ─────────────────────────

export interface TravelWindow {
  start: string;
  end: string;
  days: number;
  label: string;
  /** true＝人事行政總處公告的國定連假；false＝一般週末 */
  official: boolean;
}

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
export const windowText = (w: TravelWindow) =>
  `${w.official ? `🎌 ${w.label}` : '📅 週末'} ${md(w.start)}（${WEEKDAY[weekdayOf(w.start)]}）–${md(w.end)}（${WEEKDAY[weekdayOf(w.end)]}）`;

/** 下一個週六到週日；今天是週六就是這個週末 */
export function nextWeekend(today: string): TravelWindow {
  const start = addDays(today, (6 - weekdayOf(today) + 7) % 7);
  return { start, end: addDays(start, 1), days: 2, label: '週末', official: false };
}

/** 天數夠的下一個國定連假；表是空的或都太短就配下一個週末 */
export function nextWindow(today: string, need: TripNeed, table: LongWeekend[] = TAIWAN_LONG_WEEKENDS): TravelWindow {
  const hit = table.find((w) => w.end >= today && w.start >= today && w.days >= need)
    ?? table.find((w) => w.end >= today && w.start >= today);
  const weekend = nextWeekend(today);
  if (!hit || (need <= 2 && hit.start > weekend.start)) return weekend;
  return { ...hit, official: true };
}

export interface PuzzleSuggestion {
  key: string;
  /** 懶人包數（同一趟多日旅行算一個） */
  guides: number;
  /** 至少有一站在這個縣市的懶人包 id，依排序 */
  guideIds: number[];
  km: number;
  window: TravelWindow;
  score: number;
  why: string[];
}

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** 每個縣市有哪些懶人包（各站地點 area 的縣市；多日旅行同 trip_key 只算一個） */
export function guidesByCounty(guides: Guide[], places: PlaceEntry[]): Map<string, Guide[]> {
  const placeById = new Map(places.map((p) => [p.id, p]));
  const out = new Map<string, Guide[]>();
  guides.forEach((g) => {
    const keys = new Set<string>();
    g.stops.forEach((s) => {
      if (s.place_id != null) keysOf(placeById.get(s.place_id)?.area).forEach((k) => keys.add(k));
    });
    keys.forEach((k) => {
      if (!out.has(k)) out.set(k, []);
      out.get(k)?.push(g);
    });
  });
  return out;
}

const unitCount = (list: Guide[]) => new Set(list.map((g) => g.trip_key || `#${g.id}`)).size;

/**
 * 排還沒點亮的縣市（家除外）：懶人包多、這季節適合、靠近已點亮的縣市、天數配得上下一個連假、離士林近的優先。
 * 權重：懶人包 2×log2(1+n)、季節 1.2×比例、相鄰 +1、天數夠 +0.8／不夠 −1.5、季風季離島 −1.5、每 250 公里 −1
 */
export function suggestNext(input: LightInput, lights: Map<string, CountyLight>, limit = 3): PuzzleSuggestion[] {
  const byCounty = guidesByCounty(input.guides, input.places);
  const month = Number(input.today.slice(5, 7));
  const litKeys = COUNTY_KEYS.filter((k) => isLit(lights.get(k)));

  return COUNTY_KEYS
    .filter((k) => k !== HOME_COUNTY && !isLit(lights.get(k)))
    .map((key) => {
      const info = COUNTY_INFO[key];
      const list = byCounty.get(key) ?? [];
      const guides = unitCount(list);
      const window = nextWindow(input.today, info.need);
      const season = MONTH_SEASON[Number(window.start.slice(5, 7)) - 1];
      const fit = list.length ? list.filter((g) => !g.seasons.length || g.seasons.includes(season as Guide['seasons'][number])).length / list.length : 0.5;
      const near = litKeys.filter((k) => NEIGHBORS.get(key)?.has(k));
      const km = distanceKm(ORIGIN, info);
      const windy = !!info.windy && WINDY_MONTHS.includes(Number(window.start.slice(5, 7)) || month);
      const enoughDays = window.days >= info.need;
      const score = 2 * Math.log2(1 + guides) + 1.2 * fit + (near.length ? 1 : 0) + (enoughDays ? 0.8 : -1.5) - (windy ? 1.5 : 0) - km / 250;

      const why = [
        guides ? `📚 ${guides} 個懶人包` : '📚 還沒有懶人包',
        `${info.transport}（離士林約 ${Math.round(km / 10) * 10} 公里）`,
        ...(near.length ? [`🧩 跟已點亮的${near.slice(0, 2).join('、')}相鄰`] : []),
        ...(list.length && fit >= 0.6 ? [`🌿 ${SEASON_TEXT[season]}去剛好`] : []),
        ...(windy ? ['🌬️ 東北季風季，船班航班容易停'] : []),
        ...(!enoughDays ? [`🗓️ 建議排 ${info.need} 天，要再請假`] : []),
      ];
      return { key, guides, guideIds: list.map((g) => g.id), km, window, score, why };
    })
    .sort((a, b) => b.score - a.score || a.km - b.km)
    .slice(0, limit);
}

// ───────────────────────── 畫面 ─────────────────────────

export interface LightHandlers {
  /** 回傳 true＝成功（呼叫端會重讀資料並重畫） */
  onStamp: (key: string, date: string, note: string) => Promise<boolean>;
  onUnstamp: (key: string) => Promise<boolean>;
  /** 懶人包分頁用縣市篩選 */
  onShowGuides: (county: string) => void;
}

const displayName = (key: string) => COUNTY_INFO[key]?.short ?? key;
const stampEmoji = (key: string) => COUNTY_INFO[key]?.stamp ?? ISLAND_BADGES.find((b) => b.key === key)?.stamp ?? '🏮';
const motifOf = (key: string) => COUNTY_INFO[key]?.motif ?? ISLAND_BADGES.find((b) => b.key === key)?.motif ?? '';

function mapSVG(lights: Map<string, CountyLight>): string {
  const insets = TAIWAN_INSETS.map((r) => `<g class="adv-cmap-inset adv-light-inset" data-light-key="${r.name}">
      <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="8" />
      <text x="${r.x + 6}" y="${r.y + r.h - 6}">${r.name === '連江縣' ? '馬祖' : '金門'}</text>
    </g>`).join('');
  const shapes = TAIWAN_COUNTIES.map((c) => {
    const lit = isLit(lights.get(c.name));
    return `<path class="adv-light-county ${lit ? 'is-lit' : ''}" d="${c.d}" data-light-key="${c.name}" role="button" tabindex="0"
      aria-label="${displayName(c.name)}${lit ? ' 已點亮' : ' 還沒點亮'}"><title>${displayName(c.name)}${lit ? ' 🏮' : ''}</title></path>`;
  }).join('');
  // 燈籠另外疊一層，才不會被後畫的鄰近縣市蓋住；同名的插圖框只畫一次
  const seen = new Set<string>();
  const lanterns = TAIWAN_COUNTIES.filter((c) => isLit(lights.get(c.name)) && !seen.has(c.name) && seen.add(c.name))
    .map((c) => `<text class="adv-light-lantern" x="${c.x}" y="${c.y}" aria-hidden="true">🏮</text>`)
    .join('');
  return `<svg class="adv-cmap-svg adv-light-svg" viewBox="${TAIWAN_VIEWBOX}" role="group" aria-label="點亮台灣地圖">${insets}${shapes}${lanterns}</svg>`;
}

function stampTile(key: string, light: CountyLight | undefined, extra = ''): string {
  const lit = isLit(light);
  return `<button type="button" class="adv-light-tile ${lit ? 'is-lit' : ''} ${extra}" data-light-key="${esc(key)}" aria-label="${esc(displayName(key))}${lit ? ' 已點亮' : ' 還沒點亮'}">
    <span class="adv-light-stamp" aria-hidden="true">${lit ? stampEmoji(key) : '・'}</span>
    <span class="adv-light-tile-name">${esc(displayName(key))}</span>
    <span class="adv-light-tile-date">${lit ? esc(light?.first ? light.first.slice(0, 7).replace('-', '/') : '🏮') : '未點亮'}</span>
  </button>`;
}

function suggestionHTML(s: PuzzleSuggestion, rank: number): string {
  return `<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${rank}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${stampEmoji(s.key)}</span>
      <b>${esc(displayName(s.key))}</b>
      <span class="adv-light-next-when">${esc(windowText(s.window))}</span>
    </div>
    <ul class="adv-light-why">${s.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    <div class="adv-card-actions">
      ${s.guides ? `<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${esc(s.key)}">📚 看這裡的懶人包</button>` : ''}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${esc(s.key)}">🏮 看集章卡</button>
    </div>
  </div>`;
}

export function renderLightUp(mount: HTMLElement, input: LightInput, handlers: LightHandlers): void {
  const lights = computeLights(input);
  const count = litCount(lights);
  const suggestions = suggestNext(input, lights);
  const home = lights.get(HOME_COUNTY);
  const islandCounties = ['澎湖縣', '金門縣', '連江縣'];

  mount.innerHTML = `
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${count}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${ISLAND_BADGES.filter((b) => isLit(lights.get(b.key))).length}／${ISLAND_BADGES.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${(count / 22) * 100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${mapSVG(lights)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${!isLit(home) ? `<p class="adv-cmap-hint">🏠 ${HOME_COUNTY}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${HOME_COUNTY}">直接蓋章</button></p>` : ''}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${islandCounties.map((k) => stampTile(k, lights.get(k), 'is-island')).join('')}
        ${ISLAND_BADGES.map((b) => stampTile(b.key, lights.get(b.key), 'is-island is-extra')).join('')}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${suggestions.length
        ? `<div class="adv-light-nexts">${suggestions.map((s, i) => suggestionHTML(s, i + 1)).join('')}</div>
           ${suggestions.some((s) => !s.window.official) ? '<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>' : ''}`
        : '<p class="adv-empty">22 縣市全部點亮了 🎉</p>'}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${count}</span></div>
      <div class="adv-light-grid">${COUNTY_KEYS.map((k) => stampTile(k, lights.get(k))).join('')}</div>
    </div>`;

  const open = (key: string) => openStampCard(key, lights.get(key), input.today, handlers);
  mount.querySelectorAll<HTMLElement | SVGElement>('[data-light-key]').forEach((el) => {
    const key = el.dataset.lightKey as string;
    el.addEventListener('click', () => open(key));
    el.addEventListener('keydown', (e) => {
      const k = (e as KeyboardEvent).key;
      if (el.tagName.toLowerCase() === 'button' || (k !== 'Enter' && k !== ' ')) return;
      e.preventDefault();
      open(key);
    });
  });
  mount.querySelectorAll<HTMLElement>('[data-light-guides]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onShowGuides(btn.dataset.lightGuides as string));
  });
}

const VIA_LABEL: Record<LightVia, string> = {
  place: '去過的地點',
  trip: '旅行',
  ledger: '記帳',
  achievement: '成就',
  stamp: '手動蓋章',
  badge: '離島徽章',
};

/** 集章卡：圖案、第一次點亮的日期、怎麼點亮的，以及手動「蓋章／撤銷」 */
function openStampCard(key: string, light: CountyLight | undefined, today: string, handlers: LightHandlers): void {
  const lit = isLit(light);
  const badge = ISLAND_BADGES.find((b) => b.key === key);
  const info = COUNTY_INFO[key];
  const evidence = light?.evidence ?? [];
  const { root, close } = openModal(`
    <div class="adv-light-card ${lit ? 'is-lit' : ''}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${stampEmoji(key)}</span>
        <span class="adv-light-card-motif">${esc(motifOf(key))}</span>
      </div>
      <h3>${esc(displayName(key))}${info?.short ? `<small>（${esc(key)}）</small>` : ''}${badge ? `<small>（${esc(badge.parent)}）</small>` : ''}</h3>
      <p class="adv-light-card-first">${lit ? `🏮 ${light?.first ? `${esc(light.first)} 第一次點亮` : '已點亮（日期不詳）'}` : '還沒點亮'}</p>
      ${evidence.length
        ? `<ul class="adv-light-evidence">${evidence.map((e) => `<li><span class="adv-light-via">${VIA_LABEL[e.via]}</span>${esc(e.text)}${e.date ? `<small> · ${esc(e.date)}</small>` : ''}</li>`).join('')}</ul>`
        : `<p class="adv-light-card-hint">${esc(info?.transport ?? badge?.transport ?? '')}</p>`}
      <div class="adv-light-stamp-form" hidden>
        <label for="adv-light-date">哪天去的</label>
        <input type="date" id="adv-light-date" value="${esc(light?.stamp?.stamped_on ?? today)}" max="${esc(today)}" />
        <label for="adv-light-note">一句話記錄（可不填）</label>
        <textarea id="adv-light-note" maxlength="200" placeholder="例如：第一次一起吃到的那家">${esc(light?.stamp?.note ?? '')}</textarea>
      </div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="close">關閉</button>
        ${light?.stamp ? '<button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="unstamp">撤銷手動章</button>' : ''}
        <button class="adv-modal-btn adv-modal-btn--primary" data-light-act="stamp">${light?.stamp ? '✏️ 改章' : '🏮 蓋章'}</button>
      </div>
    </div>`);

  const form = root.querySelector<HTMLElement>('.adv-light-stamp-form');
  const stampBtn = root.querySelector<HTMLButtonElement>('[data-light-act="stamp"]');
  root.querySelector('[data-light-act="close"]')?.addEventListener('click', close);
  stampBtn?.addEventListener('click', async () => {
    if (form?.hidden) {
      // 第一下只展開日期與備註，第二下才真的蓋（確認步驟）
      form.hidden = false;
      stampBtn.textContent = '✅ 確定蓋章';
      return;
    }
    const date = root.querySelector<HTMLInputElement>('#adv-light-date')?.value || today;
    const note = root.querySelector<HTMLTextAreaElement>('#adv-light-note')?.value.trim() || '';
    if (date > today) return;
    stampBtn.disabled = true;
    const ok = await handlers.onStamp(key, date, note);
    if (ok) close();
    else stampBtn.disabled = false;
  });
  root.querySelector('[data-light-act="unstamp"]')?.addEventListener('click', async () => {
    const others = evidence.filter((e) => e.via !== 'stamp').length;
    const sure = await openConfirmModal(
      `撤銷「${esc(displayName(key))}」的手動章？${others ? '其他證據點亮的部分不受影響。' : '沒有其他證據，撤銷後會變回未點亮。'}`
    );
    if (!sure) return;
    if (await handlers.onUnstamp(key)) close();
  });
}

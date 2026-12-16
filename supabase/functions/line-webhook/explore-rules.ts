/**
 * 📊 探索雷達與等級卡的規則（純函式、沒有 Deno 或瀏覽器 API）。
 * LINE explore.ts 與網頁 src/apps/adventure-map/explore.ts 都 import 這支，兩邊同一套分類、滿分、點數與稱號。
 *
 * 10 類：7 種地點分類（去過的地點，status = 'done'）＋縣市足跡、離島（🏮 點亮台灣算出來的）＋成就挑戰（兩本冊子解鎖的）
 * 每類的探索度＝√(數量 ÷ 滿分)，最多 100%：開根號讓前幾次就看得到形狀，越後面越難填滿
 */
import { COUNTY_KEYS } from './lightup-rules.ts';

export type ExploreAxisKey =
  | 'food' | 'cafe' | 'shop' | 'walk' | 'museum' | 'diy' | 'scenery'
  | 'county' | 'island' | 'achievement';

export interface ExploreAxisInfo {
  key: ExploreAxisKey;
  emoji: string;
  label: string;
  /** 滿分：做到這個數量，這一類就是 100% */
  target: number | 'all';
  /** 這一類拿第一時的風格稱號 */
  style: string;
  /** 最快補強這一類的一句話 */
  tip: string;
}

/** 宣告順序＝雷達圖從正上方開始順時針的順序 */
export const EXPLORE_AXES: readonly ExploreAxisInfo[] = [
  { key: 'food', emoji: '🍜', label: '美食', target: 30, style: '🍜 吃貨型', tip: '打卡一家想吃很久的店' },
  { key: 'cafe', emoji: '☕', label: '咖啡甜點', target: 15, style: '☕ 甜點控', tip: '去一家咖啡廳或甜點店' },
  { key: 'shop', emoji: '🛍️', label: '逛街', target: 15, style: '🛍️ 逛街型', tip: '逛一條老街或市集' },
  { key: 'walk', emoji: '🚶', label: '城市散步', target: 15, style: '🚶 散步派', tip: '走一段城市散步路線' },
  { key: 'museum', emoji: '🏛️', label: '展覽文化', target: 15, style: '🏛️ 文青型', tip: '看一場展覽或逛一間博物館' },
  { key: 'diy', emoji: '🎨', label: '體驗玩樂', target: 15, style: '🎨 玩樂派', tip: '玩一個手作或體驗' },
  { key: 'scenery', emoji: '⛰️', label: '山海風景', target: 20, style: '⛰️ 山海派', tip: '走一條步道或去看海' },
  { key: 'county', emoji: '🗺️', label: '縣市足跡', target: COUNTY_KEYS.length, style: '🗺️ 跑遍型', tip: '點亮一個新縣市' },
  { key: 'island', emoji: '🏝️', label: '離島', target: 6, style: '🏝️ 跳島型', tip: '排一趟離島' },
  { key: 'achievement', emoji: '🏆', label: '成就挑戰', target: 'all', style: '🏆 挑戰型', tip: '解鎖一個成就' },
];

/** 離島：澎湖、金門、馬祖三個縣，加上點亮台灣的小琉球、綠島、蘭嶼徽章（鍵與 lightup-rules.ts 相同） */
export const EXPLORE_ISLAND_KEYS = ['澎湖縣', '金門縣', '連江縣', '小琉球', '綠島', '蘭嶼'] as const;

/** 點數：去過一個地點 1、點亮一個縣市 3、一個離島 5、解鎖一個成就 2 */
export const EXPLORE_POINTS = { place: 1, county: 3, island: 5, achievement: 2 } as const;

/** 等級門檻（點數），由低到高 */
export const EXPLORE_LEVELS: readonly { min: number; title: string }[] = [
  { min: 0, title: '🌱 剛出發的兩個人' },
  { min: 10, title: '🎒 週末小旅人' },
  { min: 30, title: '🚃 城市探險隊' },
  { min: 60, title: '🗺️ 台灣探索家' },
  { min: 100, title: '🏮 寶島達人' },
  { min: 160, title: '👑 環島傳說' },
  { min: 250, title: '🏯 台灣旅行神' },
];

/** 至少這麼多類到一半以上，風格就是全能型 */
const ALLROUND_AXES = 7;
const ALLROUND_VALUE = 0.5;

export interface ExploreInput {
  /** 去過的地點（status = 'done'）的分類，一個地點一筆 */
  doneCategories: readonly (string | null | undefined)[];
  /** 🏮 點亮台灣點亮的鍵（縣市與離島徽章） */
  lit: Iterable<string>;
  achievementsUnlocked: number;
  achievementsTotal: number;
}

export interface ExploreAxis extends ExploreAxisInfo {
  count: number;
  /** 實際的滿分（成就是全部成就數） */
  full: number;
  /** 0–1，雷達圖用（√(count ÷ full)） */
  value: number;
}

export interface ExploreResult {
  axes: ExploreAxis[];
  points: number;
  /** 1 起算 */
  level: number;
  title: string;
  /** 下一級的稱號與還差幾點；已經最高級是 null */
  next: { level: number; title: string; need: number } | null;
  /** 這一級走了多少（0–1），進度條用 */
  levelProgress: number;
  /** 風格稱號；還沒有任何足跡是 null */
  style: string | null;
  /** 最快補強：最弱的那一類 */
  weakest: ExploreAxis;
  /** 去過幾個地點（含住宿、沒有歸在 7 類的） */
  places: number;
}

export const exploreValue = (count: number, full: number) => (full > 0 ? Math.min(1, Math.sqrt(Math.max(0, count) / full)) : 0);

export function levelOf(points: number): { level: number; title: string; min: number } {
  let i = 0;
  EXPLORE_LEVELS.forEach((l, idx) => {
    if (points >= l.min) i = idx;
  });
  return { level: i + 1, title: EXPLORE_LEVELS[i].title, min: EXPLORE_LEVELS[i].min };
}

export function exploreScore(input: ExploreInput): ExploreResult {
  const lit = new Set(input.lit);
  const catCount = new Map<string, number>();
  const categories = input.doneCategories.filter((c): c is string => !!c);
  categories.forEach((c) => catCount.set(c, (catCount.get(c) ?? 0) + 1));
  const places = input.doneCategories.length;
  const counties = COUNTY_KEYS.filter((k) => lit.has(k)).length;
  const islands = EXPLORE_ISLAND_KEYS.filter((k) => lit.has(k)).length;
  const unlocked = Math.max(0, Math.min(input.achievementsUnlocked, input.achievementsTotal));

  const countOf = (key: ExploreAxisKey) =>
    key === 'county' ? counties : key === 'island' ? islands : key === 'achievement' ? unlocked : catCount.get(key) ?? 0;
  const axes: ExploreAxis[] = EXPLORE_AXES.map((a) => {
    const count = countOf(a.key);
    const full = a.target === 'all' ? input.achievementsTotal : a.target;
    return { ...a, count, full, value: exploreValue(count, full) };
  });

  // 離島不算在縣市分數裡（澎湖、金門、馬祖已經算一次縣市，離島另外加 5）
  const points = places * EXPLORE_POINTS.place + counties * EXPLORE_POINTS.county +
    islands * EXPLORE_POINTS.island + unlocked * EXPLORE_POINTS.achievement;
  const cur = levelOf(points);
  const nextInfo = EXPLORE_LEVELS[cur.level];
  const next = nextInfo ? { level: cur.level + 1, title: nextInfo.title, need: nextInfo.min - points } : null;
  const levelProgress = nextInfo ? (points - cur.min) / (nextInfo.min - cur.min) : 1;

  const ranked = [...axes].sort((a, b) => b.value - a.value);
  const style = !ranked[0].value
    ? null
    : axes.filter((a) => a.value >= ALLROUND_VALUE).length >= ALLROUND_AXES
      ? '🌈 全能型'
      : ranked[0].style;
  // 最弱的一類：離島要排長假，只有其他九類都滿了才建議
  const candidates = axes.filter((a) => a.key !== 'island' && a.value < 1);
  const weakest = (candidates.length ? candidates : axes).reduce((w, a) => (a.value < w.value ? a : w));

  return { axes, points, level: cur.level, title: cur.title, next, levelProgress, style, weakest, places };
}

/** 一類的探索度文字：「3／30」 */
export const axisCountText = (a: ExploreAxis) => `${a.count}／${a.full}`;

/** 百分比（四捨五入）：雷達圖與 LINE 長條共用 */
export const axisPercent = (a: ExploreAxis) => Math.round(a.value * 100);

/** 怎麼升級的一句話：網頁與 LINE 共用 */
export function nextStepText(r: ExploreResult): string {
  const how = `${r.weakest.emoji} ${r.weakest.tip}`;
  return r.next ? `再 ${r.next.need} 點升 Lv${r.next.level}「${r.next.title}」。最快補強：${how}` : `已經是最高等級了。還能補強：${how}`;
}

/** 點數怎麼算的說明 */
export const POINTS_RULE_TEXT = `去過一個地點 +${EXPLORE_POINTS.place}、點亮一個縣市 +${EXPLORE_POINTS.county}、一個離島 +${EXPLORE_POINTS.island}、解鎖一個成就 +${EXPLORE_POINTS.achievement}`;

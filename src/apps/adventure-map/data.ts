import { BankInstitution, BankTxKind, PersonalSpendCategory, PlaceEntry, Region } from '../../shared/types';

export interface CategoryConfig {
  color: string;
  fade: string;
  label: string;
  placeholder: string;
}

/**
 * 宣告順序即篩選列 chips 的顯示順序；分類只回答「去那裡做什麼」，室內／地區等屬性不放這裡
 * 色相刻意拉開（紅、棕、黃、藍、紫、粉、綠、深藍、青），篩選列的小色點才分得出來
 */
export const CATEGORY_CONFIG: Record<string, CategoryConfig> = {
  food:    { color: '#E07A5F', fade: 'rgba(224, 122, 95, 0.3)', label: '吃', placeholder: '/images/placeholders/food.webp' },
  cafe:    { color: '#9C7456', fade: 'rgba(156, 116, 86, 0.3)', label: '咖啡甜點', placeholder: '/images/placeholders/cafe.webp' },
  shop:    { color: '#D9A62E', fade: 'rgba(217, 166, 46, 0.3)', label: '逛街', placeholder: '/images/placeholders/shop.webp' },
  walk:    { color: '#5B8FC9', fade: 'rgba(91, 143, 201, 0.3)', label: '城市散步', placeholder: '/images/placeholders/walk.webp' },
  museum:  { color: '#8E6C88', fade: 'rgba(142, 108, 136, 0.3)', label: '展覽文化', placeholder: '/images/placeholders/oldshop.webp' },
  diy:     { color: '#E28AAE', fade: 'rgba(226, 138, 174, 0.3)', label: '體驗玩樂', placeholder: '/images/placeholders/quest.webp' },
  scenery: { color: '#6FA36B', fade: 'rgba(111, 163, 107, 0.3)', label: '自然風景', placeholder: '/images/placeholders/scenery.webp' },
  stay:    { color: '#3D5A80', fade: 'rgba(61, 90, 128, 0.3)', label: '住宿', placeholder: '/images/placeholders/stay.webp' },
  quest:   { color: '#3E9C9E', fade: 'rgba(62, 156, 158, 0.3)', label: '破關任務', placeholder: '/images/placeholders/quest.webp' },
};

export function colorToFade(color: string, alpha = 0.3): string {
  const hex = color.replace('#', '');
  const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const STATUS_LABEL: Record<string, string> = {
  idea: '💭 願望清單',
  proposed: '🗳️ 提案中',
  confirmed: '✅ 已定案',
  done: '🏁 已去過',
};

/** 宣告順序即地區篩選列的顯示順序（大致由北往南、再到東部） */
export const REGION_LABEL: Record<Region, string> = {
  north: '北北基',
  tzm: '桃竹苗',
  taichung: '台中',
  central_south: '中南部',
  east: '宜花東',
  islands: '離島',
};

export interface RegionInfo {
  emoji: string;
  tagline: string;
  foods: string[];
  /** 怎麼去、在當地怎麼移動；離島寫船班／航班 */
  transport: string;
}

/** 選了地區篩選時頂部顯示的介紹卡；離島的船班航班隨季節變動，文字只寫大方向 */
/** 離島出發前要查的官方來源；船班航班每日變動，這裡只放入口連結，不寫死班次 */
export const ISLAND_TRANSPORT_LINKS: { label: string; url: string }[] = [
  { label: '🌤️ 中央氣象署', url: 'https://www.cwa.gov.tw/' },
  { label: '⚓ 台灣港務公司', url: 'https://www.twport.com.tw/' },
  { label: '✈️ 民航局', url: 'https://www.caa.gov.tw/' },
  { label: '🔎 今日船班停航', url: 'https://www.google.com/search?q=%E9%9B%A2%E5%B3%B6+%E4%BB%8A%E6%97%A5+%E8%88%B9%E7%8F%AD+%E5%81%9C%E8%88%AA' },
];

export const REGION_INFO: Record<Region, RegionInfo> = {
  north: {
    emoji: '🏙️',
    tagline: '捷運到得了大部分地方，下雨也有地方躲',
    foods: ['牛肉麵', '夜市小吃', '基隆廟口'],
    transport: '捷運＋YouBike 最方便；陽明山、瑞芳、九份搭觀光公車或開車',
  },
  tzm: {
    emoji: '🍊',
    tagline: '老街、客家庄跟山區露營，離台北一小時內',
    foods: ['客家菜', '新竹米粉貢丸', '大溪豆干'],
    transport: '台鐵／高鐵到市區，山區景點開車或騎車比較實際',
  },
  taichung: {
    emoji: '🧋',
    tagline: '天氣穩定少雨，吃喝跟文創園區很集中',
    foods: ['珍珠奶茶', '太陽餅', '第二市場'],
    transport: '捷運綠線＋YouBike／公車；高鐵台中站有捷運接市區',
  },
  central_south: {
    emoji: '🏯',
    tagline: '古蹟、老屋跟小吃，一天吃五餐是基本',
    foods: ['台南小吃', '嘉義雞肉飯', '彰化肉圓'],
    transport: '高鐵到站後租機車或開車；台南、嘉義市區步行也行',
  },
  east: {
    emoji: '🌊',
    tagline: '山跟海貼在一起，行程要排鬆一點',
    foods: ['三星蔥', '花蓮扁食', '池上便當'],
    transport: '台鐵東部幹線車票難買要提早訂；當地租車或機車才好移動',
  },
  islands: {
    emoji: '🚢',
    tagline: '要搭船或飛機，天候不好會停航，留一天彈性',
    foods: ['澎湖海鮮', '金門高粱', '小琉球麻花捲'],
    transport: '小琉球：東港搭船；綠島、蘭嶼：台東富岡搭船或飛機；澎湖、金門、馬祖：主要靠飛機，夏季另有船班。出發前查當天船班航班',
  },
};

export type IdeaTier = 'mrt' | 'weekend' | 'trip' | 'activity';

/** 願望清單依「出門成本」分組（以台北為起點）；宣告順序即分組按鈕順序，也是預設分組的優先順序 */
export const IDEA_TIER: Record<IdeaTier, { label: string; hint: string }> = {
  mrt:      { label: '🚇 下班就能去', hint: '有填捷運站，或在台北市與新北捷運沿線區（步道、山景除外）' },
  weekend:  { label: '🚗 週末一日', hint: '北北基山海景點、捷運到不了的地方、桃竹苗' },
  trip:     { label: '🧳 排趟旅行', hint: '台中、中南部、宜花東、離島' },
  activity: { label: '💡 活動點子', hint: '還沒指定店家的活動，例如捏陶、密室逃脫' },
};

/** 新北捷運沿線、從台北下班過去不用轉車太久的區；台北市整個都算 */
const NEW_TAIPEI_MRT_AREAS = new Set(
  ['板橋區', '永和區', '中和區', '三重區', '新莊區', '蘆洲區', '新店區', '土城區', '淡水區'].map(d => `新北市${d}`)
);

function inMrtArea(area?: string | null): boolean {
  return !!area && (area.startsWith('台北市') || NEW_TAIPEI_MRT_AREAS.has(area));
}

export function ideaTier(p: PlaceEntry): IdeaTier {
  // 沒座標就沒有 region：多半是「保齡球館」「看球賽」這類還沒指定店家的活動，mrt_station 只是隨手備註
  if (p.region == null) return 'activity';
  if (p.region === 'north') {
    // 台中、高雄也有捷運，只看北北基；陽明山、貓空這類步道雖在台北市，仍要半天以上
    if (p.mrt_station?.trim()) return 'mrt';
    return inMrtArea(p.area) && p.category !== 'scenery' ? 'mrt' : 'weekend';
  }
  return p.region === 'tzm' ? 'weekend' : 'trip';
}

/** 散步路線判定門檻：單段步行 ≤ 1.5 km、整條總步距 ≤ 5 km */
export const WALK_GUIDE_MAX_LEG_KM = 1.5;
export const WALK_GUIDE_MAX_TOTAL_KM = 5;

const NON_WALK_TITLE_RE = /縱走|攀繩|百岳|浮潛|潛水|泛舟|漂漂河|溯溪|露營|夜宿|進香|登山口|瀑布|抹茶山|農場/;
const WALK_TITLE_RE = /散步|散策|漫步|慢走/;

export interface WalkGuideLike {
  title: string;
  duration: string | null;
  scenes: string[];
  trip_key: string | null;
  stops: { place_id: number | null }[];
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function guideCoordPlaces(guide: WalkGuideLike, placeById: Map<number, PlaceEntry>): PlaceEntry[] {
  return guide.stops
    .map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined))
    .filter((p): p is PlaceEntry => p != null && p.lat != null && p.lng != null);
}

/**
 * 🚶 散步路線：非多日旅行、非登山縱走／水域活動，至少 2 站有座標，
 * 且相鄰兩站距離皆 ≤ 1.5 km、總步距 ≤ 5 km。
 */
export function isWalkGuide(guide: WalkGuideLike, placeById: Map<number, PlaceEntry>): boolean {
  if (guide.trip_key || guide.duration === 'multi') return false;
  if (NON_WALK_TITLE_RE.test(guide.title)) return false;
  if (guide.scenes.length === 1 && guide.scenes[0] === 'mountain' && !WALK_TITLE_RE.test(guide.title)) {
    return false;
  }
  const pts = guideCoordPlaces(guide, placeById);
  if (pts.length < 2) return false;
  let totalKm = 0;
  for (let i = 1; i < pts.length; i++) {
    const leg = haversineKm(pts[i - 1].lat!, pts[i - 1].lng!, pts[i].lat!, pts[i].lng!);
    if (leg > WALK_GUIDE_MAX_LEG_KM) return false;
    totalKm += leg;
  }
  return totalKm <= WALK_GUIDE_MAX_TOTAL_KM;
}

/**
 * 🌆 下班散步：半日散步路線，且所有有座標的站都在北北基捷運可達範圍（沿用願望清單「下班就能去」規則）。
 */
export function isAfterWorkWalkGuide(guide: WalkGuideLike, placeById: Map<number, PlaceEntry>): boolean {
  if (guide.duration !== 'half') return false;
  if (!isWalkGuide(guide, placeById)) return false;
  const pts = guideCoordPlaces(guide, placeById);
  return pts.length >= 2 && pts.every((p) => ideaTier(p) === 'mrt');
}

/** 懶人包卡片配色模式：依地區／依主題／關閉 */
export type GuideColorMode = 'region' | 'theme' | 'off';

/** 懶人包卡片色票代號（對應 CSS data-guide-tone） */
export type GuideTone =
  | Region
  | 'occasion'
  | 'sea'
  | 'mountain'
  | 'walk'
  | 'food'
  | 'city';

export interface ToneGuideLike extends WalkGuideLike {
  region: string | null;
  tags: string[];
  occasions: string[];
}

const REGION_TEXT_RULES: [Region, RegExp][] = [
  ['islands', /澎湖|金門|馬祖|連江|綠島|蘭嶼|小琉球|琉球|離島/],
  ['east', /宜蘭|花蓮|台東|臺東|礁溪|羅東|頭城|蘇澳|太魯閣|池上|鹿野|花東/],
  ['taichung', /台中|臺中|霧峰|大甲|清水|高美|逢甲|勤美/],
  ['central_south', /彰化|南投|雲林|嘉義|台南|臺南|高雄|屏東|墾丁|恆春|鹿港|日月潭|清境|阿里山|安平|旗津|駁二/],
  ['tzm', /桃園|新竹|苗栗|大溪|中壢|內灣|北埔|南庄|三義|大湖|竹北/],
  ['north', /台北|臺北|新北|基隆|淡水|九份|瑞芳|北投|陽明山|金山|萬里|平溪|十分|烏來|三峽|鶯歌|板橋|大稻埕|西門|信義|松山|萬華|士林|公館|雙北/],
];

const FOOD_THEME_RE = /美食|小吃|夜市|吃貨|咖啡|甜點|早午餐|老街|市場/;

/** 依各站所屬 Region 多數決推算懶人包地區色，無座標時退回比對 guide.region / 標題 */
export function guideRegionTone(guide: ToneGuideLike, placeById: Map<number, PlaceEntry>): Region | null {
  const counts = new Map<Region, number>();
  for (const s of guide.stops) {
    const r = s.place_id != null ? placeById.get(s.place_id)?.region : null;
    if (r) counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  if (counts.size > 0) {
    let best: Region | null = null;
    let bestCount = 0;
    for (const [r, c] of counts) {
      if (c > bestCount) {
        best = r;
        bestCount = c;
      }
    }
    return best;
  }
  const text = `${guide.region ?? ''} ${guide.title}`;
  for (const [r, re] of REGION_TEXT_RULES) {
    if (re.test(text)) return r;
  }
  return null;
}

/** 依節慶、場景、散步與美食標籤推算懶人包主題色 */
export function guideThemeTone(guide: ToneGuideLike, placeById: Map<number, PlaceEntry>): Exclude<GuideTone, Region> | null {
  if (guide.occasions.length > 0) return 'occasion';
  if (guide.scenes.includes('sea')) return 'sea';
  if (guide.scenes.includes('mountain')) return 'mountain';
  if (isWalkGuide(guide, placeById) || WALK_TITLE_RE.test(guide.title)) return 'walk';
  const tagText = `${guide.title} ${guide.tags.join(' ')}`;
  if (FOOD_THEME_RE.test(tagText)) return 'food';
  if (guide.scenes.includes('city')) return 'city';
  return 'city';
}

/** 依目前配色模式回傳卡片應套用的色票代號 */
export function guideCardTone(
  guide: ToneGuideLike,
  placeById: Map<number, PlaceEntry>,
  mode: GuideColorMode
): GuideTone | null {
  if (mode === 'off') return null;
  return mode === 'region' ? guideRegionTone(guide, placeById) : guideThemeTone(guide, placeById);
}

export type AchievementCategory =
  | 'nature' | 'photo' | 'festival' | 'island'
  | 'outing' | 'eat' | 'words' | 'music' | 'play' | 'talk' | 'quirky';

/** 成就分頁的兩本冊子：旅行成就／一起做的 100 件事，各自有稱號、進度與成就牆 */
export type AchievementBook = 'travel' | 'together';

export interface AchievementCategoryConfig {
  book: AchievementBook;
  label: string;
  emoji: string;
  color: string;
  /** 解鎖幾項拿到這類的徽章 */
  badge: { name: string; threshold: number };
}

/** 宣告順序即成就分頁的分類順序；旅行成就的徽章門檻沿用參考專案（ivanusto/taiwan-travel-achievement-list） */
export const ACHIEVEMENT_CATEGORY: Record<AchievementCategory, AchievementCategoryConfig> = {
  nature:   { book: 'travel', label: '自然', emoji: '🏔️', color: '#81B29A', badge: { name: '山海自然控', threshold: 6 } },
  photo:    { book: 'travel', label: '攝影', emoji: '📷', color: '#7B8CDE', badge: { name: '極景攝影師', threshold: 5 } },
  festival: { book: 'travel', label: '祭典', emoji: '🥁', color: '#C47B5A', badge: { name: '民俗祭典通', threshold: 4 } },
  island:   { book: 'travel', label: '離島', emoji: '🚢', color: '#3D5A80', badge: { name: '跳島旅行家', threshold: 4 } },
  outing:   { book: 'together', label: '出走', emoji: '🛵', color: '#81B29A', badge: { name: '說走就走', threshold: 8 } },
  eat:      { book: 'together', label: '吃吃喝喝', emoji: '🍝', color: '#E07A5F', badge: { name: '吃貨搭檔', threshold: 8 } },
  words:    { book: 'together', label: '書與文字', emoji: '📚', color: '#C47B5A', badge: { name: '書蟲二人組', threshold: 8 } },
  music:    { book: 'together', label: '音樂', emoji: '🎸', color: '#7B8CDE', badge: { name: '合拍的人', threshold: 8 } },
  play:     { book: 'together', label: '玩樂體驗', emoji: '🎳', color: '#F2CC8F', badge: { name: '玩伴認證', threshold: 8 } },
  talk:     { book: 'together', label: '心裡話', emoji: '💬', color: '#3D5A80', badge: { name: '靈魂知己', threshold: 8 } },
  quirky:   { book: 'together', label: '小怪點子', emoji: '🎁', color: '#B5838D', badge: { name: '古怪同盟', threshold: 5 } },
};

/** 依解鎖總數決定稱號，由低到高 */
export const ACHIEVEMENT_BOOKS: Record<AchievementBook, { label: string; emoji: string; titles: { min: number; title: string }[] }> = {
  travel: {
    label: '旅行成就',
    emoji: '🧭',
    titles: [
      { min: 0, title: '🌱 台灣新手' },
      { min: 5, title: '🎒 週末旅人' },
      { min: 12, title: '✈️ 台灣探索家' },
      { min: 22, title: '🗺️ 破關老手' },
      { min: 32, title: '🏯 台灣旅行神' },
    ],
  },
  together: {
    label: '一起的 100 件事',
    emoji: '💑',
    titles: [
      { min: 0, title: '🌱 剛開始的我們' },
      { min: 10, title: '☕ 有默契了' },
      { min: 30, title: '🫶 最佳拍檔' },
      { min: 60, title: '🏡 生活在一起' },
      { min: 100, title: '💯 百件達成' },
    ],
  },
};

/** 公帳分類代號：內建的是英文字，網頁新增的由資料庫產生 */
export type LedgerCategory = string;

export interface LedgerCategoryConfig {
  emoji: string;
  label: string;
  color: string;
  /** 記帳按鈕不出現，舊帳照常顯示 */
  hidden?: boolean;
  /** 每月預算，沒設就不顯示進度條 */
  budget?: number | null;
}

/**
 * 公帳支出分類，以資料表 dating_map_ledger_categories 為準（網頁「⚙️ 分類」可新增、改名、隱藏、排序），
 * 讀到後由 applyLedgerCategories 整組換掉；鍵的順序＝記帳按鈕順序。
 * 這裡的值只是讀取失敗時的備援，跟資料表初始資料相同
 */
export const LEDGER_CATEGORY: Record<LedgerCategory, LedgerCategoryConfig> = {
  food:      { emoji: '🍜', label: '吃飯',     color: '#E07A5F' },
  cafe:      { emoji: '☕', label: '咖啡甜點', color: '#9C7456' },
  fun:       { emoji: '🎡', label: '玩樂',     color: '#E28AAE' },
  transport: { emoji: '🚇', label: '交通',     color: '#5B8FC9' },
  stay:      { emoji: '🏨', label: '住宿',     color: '#3D5A80' },
  daily:     { emoji: '🛒', label: '生活用品', color: '#6FA36B' },
  gift:      { emoji: '🎁', label: '一起送人', color: '#D9A62E', hidden: true },
  other:     { emoji: '📦', label: '其他',     color: '#8E8A86' },
};

/** rows 已依 sort_order 排好；空陣列（表還沒建或讀不到）就保留備援值 */
export function applyLedgerCategories(rows: ({ key: string; monthly_budget?: number | null } & LedgerCategoryConfig)[]) {
  if (!rows.length) return;
  for (const key of Object.keys(LEDGER_CATEGORY)) delete LEDGER_CATEGORY[key];
  for (const { key, emoji, label, color, hidden, monthly_budget } of rows) {
    LEDGER_CATEGORY[key] = { emoji, label, color, hidden, budget: monthly_budget ?? null };
  }
}

/** 已經刪掉或還沒讀到的分類代號也要能顯示 */
export function ledgerCategory(key: string | null): LedgerCategoryConfig {
  return (key && LEDGER_CATEGORY[key]) || { emoji: '📦', label: key || '其他', color: '#8E8A86' };
}

/**
 * 記帳選了地點、還沒選分類時，依地點分類帶預設的公帳分類。
 * shop 不帶：逛街可能買生活用品也可能是玩樂；分類被隱藏或刪掉也不帶
 */
const PLACE_TO_LEDGER_CATEGORY: Record<string, LedgerCategory> = {
  food: 'food',
  cafe: 'cafe',
  stay: 'stay',
  museum: 'fun',
  diy: 'fun',
  scenery: 'fun',
  walk: 'fun',
};

export function ledgerCategoryForPlace(placeCategory: string): LedgerCategory | null {
  const key = PLACE_TO_LEDGER_CATEGORY[placeCategory];
  return key && LEDGER_CATEGORY[key] && !LEDGER_CATEGORY[key].hidden ? key : null;
}

/** ✨ 特別的日子（紀念日等）：資料庫欄位 is_special 已建好，true 才在記帳表單與回顧出現 */
export const LEDGER_SHOW_SPECIAL = false;

export const LEDGER_METHOD: Record<'card' | 'account' | 'own', string> = {
  card: '💳 公帳卡',
  account: '🏦 公帳帳戶',
  own: '👛 自己付',
};

/** 記帳表單的外幣選項（順序＝按鈕順序）；符號用在流水顯示原幣金額 */
export const LEDGER_CURRENCY: Record<string, { label: string; symbol: string }> = {
  JPY: { label: '日圓', symbol: '¥' },
  KRW: { label: '韓元', symbol: '₩' },
  USD: { label: '美元', symbol: 'US$' },
  EUR: { label: '歐元', symbol: '€' },
  THB: { label: '泰銖', symbol: '฿' },
  HKD: { label: '港幣', symbol: 'HK$' },
  CNY: { label: '人民幣', symbol: 'CN¥' },
  SGD: { label: '新幣', symbol: 'S$' },
  GBP: { label: '英鎊', symbol: '£' },
};

/** 單筆支出達這個金額算「大額」：流水標 🔺、回顧另外統計，月中預估時不拿來推算每天的花費速度 */
export const LEDGER_BIG_EXPENSE = 3000;

/**
 * 每月總預算（讀取失敗時的備援常數 LEDGER_MONTHLY_BUDGET）：所有分類的支出合計（含自己付、退款扣回）；null＝不設。
 * 正式值存於 dating_map_settings.ledger_monthly_budget；讀法和 LINE「本月」同一支 ledger-rules.ts monthlyBudgetFrom
 */
export { LEDGER_MONTHLY_BUDGET, LEDGER_DRINK_WEEKLY_LIMIT } from '../../../supabase/functions/line-webhook/ledger-rules';
import { LEDGER_MONTHLY_BUDGET as BUDGET_FALLBACK, monthlyBudgetFrom } from '../../../supabase/functions/line-webhook/ledger-rules';

let activeLedgerMonthlyBudget: number | null = BUDGET_FALLBACK;

/** 讀回的設定套用後以這裡為準；讀不到時回傳備援常數 LEDGER_MONTHLY_BUDGET */
export function getLedgerMonthlyBudget(): number | null {
  return activeLedgerMonthlyBudget;
}

/** 套用 dating_map_settings；沒讀到 ledger_monthly_budget 就保留目前的值 */
export function applyLedgerSettings(rows: { key: string; value: unknown }[]) {
  activeLedgerMonthlyBudget = monthlyBudgetFrom(rows, activeLedgerMonthlyBudget);
}

/** 公帳卡每月結帳日（1–31，大於當月天數就算月底）：「✅ 核對」依這天把刷卡分成一期一期，對著每期帳單勾 */
export const LEDGER_CARD_CLOSING_DAY = 6;

/** 🧋 寶寶一週喝幾次飲料以內（週一到週日）：LEDGER_DRINK_WEEKLY_LIMIT 在 ledger-rules.ts，LINE 也用同一個，上面轉出 */

/** 阿康個人卡消費分類（dating_map_personal_spend.category 的 CHECK 約束同一組代號）；宣告順序＝同額時的排序 */
export const PERSONAL_SPEND_CATEGORY: Record<PersonalSpendCategory, { emoji: string; label: string; color: string }> = {
  food:         { emoji: '🍜', label: '吃',       color: '#E07A5F' },
  transport:    { emoji: '🚇', label: '交通',     color: '#5B8FC9' },
  daily:        { emoji: '🛒', label: '日用採買', color: '#6FA36B' },
  clothes:      { emoji: '👕', label: '衣服',     color: '#E28AAE' },
  sport:        { emoji: '🏸', label: '運動休閒', color: '#D9A62E' },
  bills:        { emoji: '🧾', label: '繳費',     color: '#8C6BC8' },
  subscription: { emoji: '📺', label: '娛樂訂閱', color: '#3FA7B5' },
  other:        { emoji: '📦', label: '其他',     color: '#8E8A86' },
};

/** 銀行對帳單的機構名稱（🏦 阿康的錢） */
export const BANK_INSTITUTION: Record<BankInstitution, string> = {
  mega: '兆豐',
  fubon: '台北富邦',
  rakuten: '樂天',
  nextbank: '將來',
  esun: '玉山',
  ctbc: '中信存款',
  fubon_sec: '富邦證券',
};

/** 銀行交易細分；只有 income／expense 的 kind 會出現在收支明細 */
export const BANK_TX_KIND: Record<BankTxKind, { emoji: string; label: string }> = {
  salary:        { emoji: '💼', label: '薪資' },
  interest:      { emoji: '🌱', label: '利息' },
  cashback:      { emoji: '🎁', label: '回饋' },
  other_income:  { emoji: '➕', label: '其他收入' },
  bills:         { emoji: '🧾', label: '繳費' },
  fee:           { emoji: '🏧', label: '手續費' },
  other_expense: { emoji: '➖', label: '其他支出' },
  own:           { emoji: '🔁', label: '自己帳戶互轉' },
  card_payment:  { emoji: '💳', label: '繳卡費' },
  loan:          { emoji: '🏦', label: '貸款' },
  unknown:       { emoji: '❓', label: '待確認' },
};

/** 對帳單抓不到、淨值沒算進去的帳戶（🏦 卡片註記用） */
export const BANK_NOT_INCLUDED = ['LINE Bank', '國泰', '連加錢包', '中信公帳'];

/** 不一定有對帳單、可能由庫存×收盤價／帳務通知／還款表推算的餘額（🏦 卡片註記用） */
export const BANK_ESTIMATED = ['玉山證券', '玉山存款', '中信信貸'];

export function filterPlaces(
  places: PlaceEntry[],
  category: string,
  search: string = '',
  region: Region | 'all' = 'all',
  rainOnly: boolean = false
): PlaceEntry[] {
  const q = search.trim().toLowerCase();
  return places.filter(p => {
    const matchCat = category === 'all' || p.category === category;
    const matchRegion = region === 'all' || p.region === region;
    const matchRain = !rainOnly || p.is_indoor === true;
    const matchSearch = !q || [p.name, p.address, p.mrt_station, p.note].some(
      v => v && v.toLowerCase().includes(q)
    );
    return matchCat && matchRegion && matchRain && matchSearch;
  });
}

/** 懶人包搜尋用最小介面（不依賴 supabase.ts 避免循環引用） */
export interface SearchableGuideStop {
  place_id: number | null;
  label: string;
  tip?: string | null;
  must_try?: string | null;
  transit?: string | null;
}

export interface SearchableGuide {
  title: string;
  summary?: string | null;
  region?: string | null;
  source?: string | null;
  tags: string[];
  stops: SearchableGuideStop[];
}

function normalizeSearchText(text: string): string {
  return text.toLowerCase().replace(/臺/g, '台');
}

/**
 * 懶人包全欄位多關鍵字搜尋：
 * - 支援空白（含全形空白）分隔多關鍵字，全部命中才算符合（例如「板橋 咖啡」「台南 散步」）
 * - 台／臺通用
 * - 比對標題、摘要、地區、來源、標籤、每站名稱／必吃／提醒／交通，以及對應地點的名稱／縣市行政區／地址／捷運站
 */
export function matchGuideSearch(
  guide: SearchableGuide,
  query: string,
  placeById: Map<number, PlaceEntry>
): boolean {
  const tokens = normalizeSearchText(query).split(/[\s\u3000]+/).filter(Boolean);
  if (!tokens.length) return true;

  const parts: string[] = [
    guide.title,
    guide.summary || '',
    guide.region || '',
    guide.source || '',
    ...guide.tags,
  ];
  for (const s of guide.stops) {
    parts.push(s.label, s.tip || '', s.must_try || '', s.transit || '');
    if (s.place_id != null) {
      const p = placeById.get(s.place_id);
      if (p) {
        parts.push(p.name, p.area || '', p.address || '', p.mrt_station || '');
      }
    }
  }
  const haystack = normalizeSearchText(parts.filter(Boolean).join('\n'));
  return tokens.every((tok) => haystack.includes(tok));
}

/**
 * 多日旅行第幾天（guideDay）與 🧳 長假規劃器的交通規則、估算常數：唯一一份在
 * line-webhook/tripplan-core.ts（LINE「連假 N天」也用），這裡轉出給網頁
 */
export {
  guideDay,
  tripTransportRule,
  TRIP_FOOD_PER_DAY,
  TRIP_STAY_PER_NIGHT,
  TRIP_TRANSPORT_RULES,
  type TripTransportPref,
  type TripTransportRule,
} from '../../../supabase/functions/line-webhook/tripplan-core';

/** 國定連假表：唯一一份在 line-webhook/lightup-rules.ts（LINE「點亮」也用），這裡轉出給網頁 */
export { LONG_WEEKENDS as TAIWAN_LONG_WEEKENDS, type LongWeekend } from '../../../supabase/functions/line-webhook/lightup-rules';

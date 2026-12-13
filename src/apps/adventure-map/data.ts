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
  food:    { color: '#E07A5F', fade: 'rgba(224, 122, 95, 0.3)', label: '吃', placeholder: '/images/placeholders/food.png' },
  cafe:    { color: '#9C7456', fade: 'rgba(156, 116, 86, 0.3)', label: '咖啡甜點', placeholder: '/images/placeholders/cafe.png' },
  shop:    { color: '#D9A62E', fade: 'rgba(217, 166, 46, 0.3)', label: '逛街', placeholder: '/images/placeholders/shop.png' },
  walk:    { color: '#5B8FC9', fade: 'rgba(91, 143, 201, 0.3)', label: '城市散步', placeholder: '/images/placeholders/walk.png' },
  museum:  { color: '#8E6C88', fade: 'rgba(142, 108, 136, 0.3)', label: '展覽文化', placeholder: '/images/placeholders/oldshop.png' },
  diy:     { color: '#E28AAE', fade: 'rgba(226, 138, 174, 0.3)', label: '體驗玩樂', placeholder: '/images/placeholders/quest.png' },
  scenery: { color: '#6FA36B', fade: 'rgba(111, 163, 107, 0.3)', label: '自然風景', placeholder: '/images/placeholders/scenery.png' },
  stay:    { color: '#3D5A80', fade: 'rgba(61, 90, 128, 0.3)', label: '住宿', placeholder: '/images/placeholders/stay.png' },
  quest:   { color: '#3E9C9E', fade: 'rgba(62, 156, 158, 0.3)', label: '破關任務', placeholder: '/images/placeholders/quest.png' },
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

/** 每月總預算（讀取失敗時的備援常數）：所有分類的支出合計（含自己付、退款扣回）；null＝不設。正式值存於 dating_map_settings.ledger_monthly_budget */
export const LEDGER_MONTHLY_BUDGET: number | null = 20000;

let activeLedgerMonthlyBudget: number | null = LEDGER_MONTHLY_BUDGET;

/** 讀回的設定套用後以這裡為準；讀不到時回傳備援常數 LEDGER_MONTHLY_BUDGET */
export function getLedgerMonthlyBudget(): number | null {
  return activeLedgerMonthlyBudget;
}

/** 套用 dating_map_settings；沒讀到 ledger_monthly_budget 就保留備援值 */
export function applyLedgerSettings(rows: { key: string; value: unknown }[]) {
  const row = rows.find((r) => r.key === 'ledger_monthly_budget');
  if (!row) return;
  if (row.value === null) {
    activeLedgerMonthlyBudget = null;
  } else if (typeof row.value === 'number' && Number.isFinite(row.value) && row.value > 0) {
    activeLedgerMonthlyBudget = row.value;
  }
}

/** 公帳卡每月結帳日（1–31，大於當月天數就算月底）：「✅ 核對」依這天把刷卡分成一期一期，對著每期帳單勾 */
export const LEDGER_CARD_CLOSING_DAY = 6;

/** 🧋 寶寶一週喝幾次飲料以內（週一到週日） */
export const LEDGER_DRINK_WEEKLY_LIMIT = 2;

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

/**
 * 多日旅行的懶人包是第幾天：標題寫「Day 3」就照寫的，同一天可以有「Day 3 路線 A／B」兩條讓當天挑；
 * 標題沒寫就回 null，呼叫端照 sort_order 第幾條算
 */
export function guideDay(title: string): { day: number; route: string } | null {
  const m = /Day\s*(\d+)(?:\s*路線\s*([A-Z]))?/.exec(title);
  return m ? { day: Number(m[1]), route: m[2] || '' } : null;
}

// ───────────────────────── 🧳 長假規劃器（tripplanner.ts）─────────────────────────

/** 長假規劃器的交通方式：大眾運輸或自己開車 */
export type TripTransportPref = 'public' | 'drive';

/**
 * 長假規劃器的交通規則表：依這趟主要住的「縣市＋鄉鎮區」由上往下比對，第一條命中就用。
 * 金額全是**估算**（2026 年底的大略行情，不是實際票價），只拿來跟預算比大概夠不夠：
 * - `publicPerPerson`：從台北出發的大眾運輸來回，每人
 * - `localPerDay`：搭大眾運輸到了以後，當地租機車／租車或接駁的一天（兩人共用）
 * - `drivePerCar`：開車來回的油錢＋過路費（一台車）；`drive` 為 null 表示開車去不了（離島），改用大眾運輸
 * - `hours`：單程大約幾小時，用來算「長途跋涉」扣分
 */
export interface TripTransportRule {
  key: string;
  label: string;
  /** 縣市或「縣市＋鄉鎮區」開頭，任一相符即命中 */
  match: string[];
  public: string;
  drive: string | null;
  publicPerPerson: number;
  localPerDay: number;
  drivePerCar: number;
  hours: number;
}

export const TRIP_TRANSPORT_RULES: TripTransportRule[] = [
  {
    key: 'liuqiu',
    label: '🚢 小琉球',
    match: ['屏東縣琉球鄉'],
    public: '高鐵到左營 → 客運到東港 → 搭船；島上租機車',
    drive: null,
    publicPerPerson: 2800,
    localPerDay: 400,
    drivePerCar: 0,
    hours: 3.5,
  },
  {
    key: 'green-orchid',
    label: '🚢 綠島・蘭嶼',
    match: ['台東縣綠島鄉', '台東縣蘭嶼鄉'],
    public: '台鐵到台東 → 富岡漁港搭船（或小飛機）；島上租機車',
    drive: null,
    publicPerPerson: 3200,
    localPerDay: 500,
    drivePerCar: 0,
    hours: 6,
  },
  {
    key: 'outer-islands',
    label: '✈️ 澎金馬',
    match: ['澎湖縣', '金門縣', '連江縣'],
    public: '松山機場飛過去；當地租機車或包車',
    drive: null,
    publicPerPerson: 4500,
    localPerDay: 600,
    drivePerCar: 0,
    hours: 2,
  },
  {
    key: 'hualien',
    label: '🚆 花蓮',
    match: ['花蓮縣'],
    public: '台鐵（太魯閣、普悠瑪）到花蓮 → 當地租機車或租車',
    drive: '蘇花改開過去，單程約 3 小時，記得看路況',
    publicPerPerson: 1000,
    localPerDay: 600,
    drivePerCar: 2000,
    hours: 2.5,
  },
  {
    key: 'taitung',
    label: '🚆 台東',
    match: ['台東縣'],
    public: '台鐵（普悠瑪）到台東或池上 → 當地租機車或租車',
    drive: '南迴或蘇花改都要 5–6 小時，建議至少 3 天',
    publicPerPerson: 1600,
    localPerDay: 600,
    drivePerCar: 3500,
    hours: 4.5,
  },
  {
    key: 'yilan',
    label: '🚌 宜蘭',
    match: ['宜蘭縣'],
    public: '國道客運到礁溪／羅東，或台鐵 → 當地租機車',
    drive: '國 5 雪隧，假日回程會塞',
    publicPerPerson: 400,
    localPerDay: 500,
    drivePerCar: 600,
    hours: 1.2,
  },
  {
    key: 'tzm',
    label: '🚆 桃竹苗',
    match: ['桃園市', '新竹縣', '新竹市', '苗栗縣'],
    public: '台鐵或高鐵到市區 → 客運或租車進山',
    drive: '開車最方便，山區景點分散',
    publicPerPerson: 600,
    localPerDay: 800,
    drivePerCar: 800,
    hours: 1.3,
  },
  {
    key: 'central',
    label: '🚄 中部',
    match: ['台中市', '彰化縣', '南投縣', '雲林縣'],
    public: '高鐵到台中 → 當地租車（南投山區一定要開車）',
    drive: '國 1／國 3 直下，南投山路要預留時間',
    publicPerPerson: 1500,
    localPerDay: 1200,
    drivePerCar: 2200,
    hours: 2.5,
  },
  {
    key: 'south',
    label: '🚄 西部遠程',
    match: ['嘉義縣', '嘉義市', '台南市', '高雄市', '屏東縣'],
    public: '高鐵直下 → 當地租機車或租車',
    drive: '單程 4–5 小時，兩人輪流開比較安全',
    publicPerPerson: 2800,
    localPerDay: 800,
    drivePerCar: 3800,
    hours: 3.5,
  },
  {
    key: 'near',
    label: '🚇 近程',
    match: ['台北市', '新北市', '基隆市'],
    public: '捷運＋公車或客運',
    drive: '開車，假日停車位要先查',
    publicPerPerson: 200,
    localPerDay: 0,
    drivePerCar: 400,
    hours: 0.8,
  },
];

/** 一間雙人房一晚（估算，平日與假日平均） */
export const TRIP_STAY_PER_NIGHT = 2800;
/** 兩人一天三餐＋點心（估算） */
export const TRIP_FOOD_PER_DAY = 1500;

/** 依「縣市＋鄉鎮區」找交通規則；比對不到（沒 area）用西部遠程當保守估計 */
export function tripTransportRule(area: string | null | undefined): TripTransportRule {
  const a = area || '';
  return TRIP_TRANSPORT_RULES.find((r) => r.match.some((m) => a.startsWith(m))) ?? TRIP_TRANSPORT_RULES.find((r) => r.key === 'south')!;
}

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
 * 2027 年用完後配「下一個週六、週日」；新年度的日曆表公告後依同樣方式補進來，LINE 的 lightup.ts 有同一份要一起改
 */
export const TAIWAN_LONG_WEEKENDS: LongWeekend[] = [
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

/**
 * 📋 全部功能：bot 每個功能的按鈕清單，只有這一份。LINE 的選單卡片（menu-cards.ts）與網頁小幫手（helper.ts）都讀它。
 * 純模組：不碰 Deno、不 import npm:，網頁才能直接 import。
 * 在 parse.ts 加新指令時這裡也要加一項，menu_test.ts 會擋漏掉的。
 */

/** 要使用者補內容的指令 */
export interface MenuFill {
  /** LINE 按鈕 postback 用的代號，不可重複 */
  key: string;
  /** 先放進輸入框的開頭 */
  prefix: string;
  /** 完整範例，只給人看 */
  example: string;
  /** 不想打字可以直接按的完整句子 */
  ready?: string[];
  /** 網頁用：點一下就接到輸入框後面的詞 */
  words?: string[];
}

export interface MenuItem {
  label: string;
  hint: string;
  /** 按了直接送出這句 */
  text?: string;
  fill?: MenuFill;
  /** 開記帳表單（LIFF），值是接在網址後面的參數 */
  liff?: string;
  url?: string;
  /** 只有提醒的主人在私訊看得到 */
  owner?: true;
  /** 網頁小幫手也放這顆（走 /web-ask，指令類型要在 WEB_ASK_TYPES 裡） */
  web?: true;
  /** 網頁小幫手走 /web-text 的代號 */
  webText?: 'travel_news' | 'accuracy' | 'year_ago' | 'checkup' | 'food_lists';
}

export interface MenuGroup {
  title: string;
  items: MenuItem[];
}

export const MENU_TEXT = '全部功能';
const SITE = 'https://tomisagoodguy.github.io/adventure-map/';

export const MENU_GROUPS: MenuGroup[] = [
  {
    title: '🗺️ 去哪玩',
    items: [
      { label: '🗺️ 去哪玩', hint: '選類型，看天氣和營業時間推路線', text: '去哪玩', web: true },
      { label: '🗓️ 這週末去哪玩', hint: '直接推一條週末路線', text: '週末去哪玩', web: true },
      { label: '🌟 這個月先去', hint: '這個月值得先去的懶人包，照順序看', text: '這個月去哪' },
      { label: '📍 附近有什麼', hint: '身邊的想去清單、名店和路線', text: '附近有什麼' },
      {
        label: '📅 排一天',
        hint: '選日期和想做的事，排出一天行程',
        web: true,
        fill: {
          key: 'day',
          prefix: '排一天 ',
          example: '排一天 週六 下午 咖啡 展覽 預算1500',
          ready: ['排一天 明天 下午 咖啡 展覽', '排一天 週六 散步 甜點 晚餐', '排一天 週日 展覽 咖啡 預算1500'],
          words: ['明天', '週六', '週日', '上午', '下午', '晚上', '咖啡', '展覽', '散步', '甜點', '晚餐', '預算1000', '預算2000'],
        },
      },
      { label: '🧳 連假旅行', hint: '選 2 到 5 天，湊出整趟行程', text: '連假' },
      {
        label: '🧭 順路排路線',
        hint: '給幾個地點，排出最順的順序',
        web: true,
        fill: { key: 'route', prefix: '排路線 ', example: '排路線 士林夜市 北美館 圓山', ready: ['排路線'] },
      },
      { label: '🗳️ 兩人投票', hint: '這週末意見不同時用', text: '投票' },
    ],
  },
  {
    title: '🍴 吃什麼',
    items: [
      { label: '🍴 找吃的', hint: '選餐別和種類，只推有開的', text: '找吃的' },
      { label: '🎲 隨便吃', hint: '附近直接抽一家', text: '隨便吃' },
      { label: '🤝 約中間', hint: '找兩人中間點附近的店', text: '約中間', web: true },
      { label: '🏅 專家說好吃的', hint: '米其林、必比登、500碗現在有開的', text: '專家推薦' },
      { label: '📜 附近名店', hint: '名單裡離你最近的店', text: '附近名店', webText: 'food_lists' },
      { label: '🥂 吃大餐', hint: '約會、慶生、過節的餐廳', text: '吃大餐' },
      {
        label: '🎰 幫我選',
        hint: '給幾個選項，幫你們抽一個',
        web: true,
        fill: {
          key: 'pick',
          prefix: '抽 ',
          example: '抽 拉麵 咖哩 壽司',
          ready: ['抽 火鍋 燒肉 拉麵', '抽 中式 日式 西式', '抽 出門 在家'],
          words: ['火鍋', '燒肉', '拉麵', '咖哩', '壽司', '義大利麵', '牛肉麵', '早午餐'],
        },
      },
    ],
  },
  {
    title: '🎪 活動',
    items: [
      { label: '🎪 最近活動', hint: '雙北近期活動，照你們口味排', text: '最近活動' },
      { label: '📆 週末活動', hint: '只看這個週末', text: '週末活動' },
      { label: '🖼️ 展覽快閃', hint: '展覽和快閃店', text: '展覽' },
      { label: '🛍️ 市集', hint: '文創市集', text: '市集' },
      { label: '🌸 花季', hint: '花季、燈會等季節限定', text: '花季' },
      { label: '🎵 演出講座', hint: '音樂、演出、講座', text: '演出' },
      { label: '☔ 室內活動', hint: '下雨也能去', text: '室內活動' },
      { label: '🆓 免費活動', hint: '不用門票', text: '免費活動' },
      { label: '🧵 Threads 推薦', hint: 'Threads 上有人推的活動', text: 'Threads推薦' },
    ],
  },
  {
    title: '🎒 出門前和路上',
    items: [
      { label: '🎒 今天行程', hint: '走到哪、下一站、到了打卡', text: '今天行程' },
      { label: '🌙 出發前檢查', hint: '明天每站有沒有開、要不要先訂', text: '出發前檢查' },
      { label: '☔ 雨天備案', hint: '明天會不會下雨，會的話換去哪', text: '雨天備案' },
      { label: '🩺 行程健檢', hint: '順不順路、時間夠不夠', text: '健檢', webText: 'checkup' },
      { label: '📴 離線行程', hint: '存成文字，沒訊號也能看', text: '離線行程' },
      { label: '🚌 附近交通', hint: '附近的 YouBike 和公車', text: '附近交通', web: true },
      { label: '📰 旅遊快訊', hint: '國旅優惠、新景點、交通消息', text: '旅遊快訊', webText: 'travel_news' },
    ],
  },
  {
    title: '📝 想去和收藏',
    items: [
      { label: '📝 想做清單', hint: '兩人想去的地方，可以按去過', text: '想做清單' },
      { label: '📌 我的收藏', hint: '收藏過的路線', text: '我的收藏' },
      { label: '➕ 加想去的地方', hint: '補上地點名稱', fill: { key: 'want', prefix: '想去 ', example: '想去 淡水老街', ready: ['想做清單'] } },
      { label: '🏁 打卡去過', hint: '補上地點名稱', fill: { key: 'done', prefix: '去過 ', example: '去過 淡水老街', ready: ['今天行程', '想做清單'] } },
      { label: '➖ 從清單拿掉', hint: '補上地點名稱', fill: { key: 'drop', prefix: '不想去 ', example: '不想去 淡水老街', ready: ['想做清單'] } },
      { label: '🔥 超想去', hint: '投表情，推薦會加分', fill: { key: 'fire', prefix: '超想去 ', example: '超想去 淡水老街' } },
      { label: '💸 覺得太貴', hint: '投表情，推薦會扣分', fill: { key: 'pricey', prefix: '太貴 ', example: '太貴 某某餐廳' } },
      { label: '👎 不要再推', hint: '投表情，之後不會推這裡', fill: { key: 'nope', prefix: '不要 ', example: '不要 某某餐廳' } },
      { label: '🔗 用連結收藏', hint: 'Google 地圖、IG、部落格都可以', text: '收藏連結' },
      { label: '📋 貼文拆成地點', hint: '貼上整篇行程，挑要收藏的', fill: { key: 'paste', prefix: '拆行程\n', example: '拆行程\n九份老街\n金瓜石' } },
    ],
  },
  {
    title: '💰 公帳',
    items: [
      { label: '📝 記一筆', hint: '打開記帳表單', liff: '' },
      { label: '📒 帳本', hint: '看這個月的流水', liff: '?view=book' },
      { label: '💰 餘額', hint: '公帳還剩多少', text: '餘額' },
      { label: '📊 這個月', hint: '花在哪、花了多少', text: '這個月' },
      { label: '↩️ 復原', hint: '刪掉剛剛記的那筆', text: '復原' },
      { label: '⌨️ 打字記帳', hint: '項目加金額就會記', fill: { key: 'spend', prefix: '午餐 ', example: '午餐 120' } },
    ],
  },
  {
    title: '🏆 回憶和喜好',
    items: [
      { label: '🏮 點亮台灣', hint: '去過哪些縣市、下一個去哪', text: '點亮台灣' },
      { label: '📈 探索等級', hint: '你們現在幾級', text: '探索等級' },
      { label: '🔎 回憶那天', hint: '選去過的地方，看那天做了什麼', fill: { key: 'recall', prefix: '回憶 ', example: '回憶 淡水老街', ready: ['一年前的今天'] } },
      { label: '📔 一年前的今天', hint: '去年這幾天去了哪', text: '一年前的今天', webText: 'year_ago' },
      { label: '😍 出遊回饋', hint: '上次去的好不好玩', text: '出遊回饋' },
      { label: '🕵️ 二選一', hint: '五題小遊戲，讓推薦更準', text: '二選一', web: true },
      { label: '💕 寶寶喜歡什麼', hint: '從紀錄看寶寶的喜好', text: '寶寶喜歡什麼', web: true },
      { label: '🙋 我喜歡什麼', hint: '從紀錄看自己的喜好', text: '我喜歡什麼', web: true },
      { label: '🎯 推薦準不準', hint: '最近幾週推的有沒有去', text: '推薦準不準', webText: 'accuracy' },
    ],
  },
  {
    title: '⚙️ 設定和提醒',
    items: [
      { label: '🌐 開破關地圖', hint: '打開網頁版', url: SITE },
      { label: '👫 綁定群組', hint: '在兩人的群組裡按', text: '綁定群組' },
      { label: 'ℹ️ 群組狀態', hint: '看現在綁哪個群組', text: '群組狀態' },
      { label: '🔓 解除群組', hint: '通知改回私訊', text: '解除群組' },
      { label: '📌 我的提醒', hint: '看提醒、按完成', text: '提醒', owner: true },
      { label: '➕ 加提醒', hint: '日期加要做的事', owner: true, fill: { key: 'remind', prefix: '記 ', example: '記 明天 還書' } },
      { label: '💬 每日句子', hint: '還剩幾句可以用', text: '句子', owner: true },
      { label: '✍️ 加句子', hint: '存進句庫', owner: true, fill: { key: 'phrase', prefix: '句子 ', example: '句子 今天也加油' } },
    ],
  },
];

export const MENU_ITEMS: MenuItem[] = MENU_GROUPS.flatMap((g) => g.items);

export const fillByKey = (key: string): MenuItem | null => MENU_ITEMS.find((i) => i.fill?.key === key) ?? null;

/** LINE 按鈕：{ s: 'fill', k } */
export interface FillStep {
  s: 'fill';
  k: string;
}

export const isFillStep = (v: unknown): v is FillStep => {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  return d.s === 'fill' && typeof d.k === 'string';
};

/** 按了補字按鈕的回覆；電腦版 LINE 不會自動打開輸入框，所以一定要附範例 */
export function fillText(item: MenuItem): string {
  const ready = item.fill?.ready?.length ? '\n不想打字就按下面的按鈕' : '';
  return `${item.label}：${item.hint}\n照這樣傳給我：\n${item.fill?.example ?? ''}${ready}`;
}

export const UNKNOWN_TEXT = '這句我看不懂 🙈\n按下面的按鈕選，或打開「📋 全部功能」看我會做什麼';

/**
 * 網頁「🤖 小幫手」能用的 LINE 指令：去哪玩、明天排一天、順路排路線、附近交通、約中間、幫我選（抽籤）、二選一偵探。
 * 記帳、群組、想做清單這類會改資料或只適合在 LINE 用的不收
 */
export const WEB_ASK_TYPES = new Set<string>([
  'outing', 'outing_menu', 'day_plan', 'route', 'transit',
  'mid_ask', 'mid_kind', 'mid_blind', 'pick', 'pick_help', 'duel', 'taste_report',
]);

/**
 * 貼文字變行程（純邏輯，不查資料、不用 Deno／npm）：部落格、IG 文案、ChatGPT 排的行程貼進來，拆出地點名稱。
 * LINE（index.ts）與網頁（linetools.ts 走 /link）共用；只拆名稱，對網站上的地點、查 Google 在 paste.ts。
 */

/** 一次最多拆幾個（LINE quick reply 最多 13 顆，扣掉「全部收藏」） */
export const PASTE_MAX = 12;
const NAME_MIN = 2;
const NAME_MAX = 20;

const URL_RE = /https?:\/\/\S+/gi;
/** 行首的項目符號、編號、圖示 */
const LEAD_RE =
  /^(?:[\s•・·‧\-–—*＊_▪▫◆◇■□●○★☆✔✓✅☑👉➤►▶︎▸>＞#]+|\d{1,2}\s*[.)）、](?!\d)\s*|\d{1,2}\s*[:：](?!\d)\s*|[①-⑳❶-❿⓵-⓾]\s*|[（(]\d{1,2}[)）]\s*)+/u;
/** 行首的天數、時段、餐別標籤：「Day 1」「D2」「第一天」「早餐：」「10:00」「下午」 */
const LABEL_RE =
  /^(?:(?:day|d)\s*\d+|第\s*[一二三四五六七八九十\d]+\s*(?:天|日|站|站點)|[一二三四五六七八九十]+\s*、|\d{1,2}[:：]\d{2}(?:\s*[-~～–到至]\s*\d{1,2}[:：]\d{2})?|\d{1,2}\s*點(?:半)?|(?:早上|上午|中午|下午|傍晚|晚上|午後|清晨|深夜|凌晨)|(?:早餐|早午餐|午餐|午飯|晚餐|晚飯|宵夜|下午茶|點心|甜點|住宿|住|景點|行程|第一站|最後一站|站))[\s:：\-–—|｜、]*/iu;
/** 資訊欄位：這種行不是地點 */
const INFO_RE =
  /^(?:地址|住址|電話|tel|營業時間|營業|時間|價格|價位|費用|門票|票價|預算|交通|停車|官網|網站|ig|fb|instagram|facebook|備註|tips?|小提醒|提醒|注意|hours?|open|address|price|menu|菜單|推薦菜|必點|評價|評分|心得|總結|結論|行程總覽|參考)\s*[:：]/iu;
/** 行程裡常見、但不是地點的詞 */
const GENERIC = new Set([
  '出發', '回家', '返程', '回程', '休息', '集合', '自由活動', '自由時間', '吃飯', '用餐', '早餐', '午餐', '晚餐', '宵夜', '下午茶',
  '搭車', '坐車', '開車', '轉車', '捷運', '高鐵', '火車', '台鐵', '公車', '客運', '計程車', '步行', '散步', '逛街', '購物',
  '飯店', '旅館', '民宿', '住宿', '入住', 'checkin', 'checkout', '退房', '景點', '行程', '路線', '推薦', '交通', '抵達', '結束',
  '早上', '上午', '中午', '下午', '傍晚', '晚上', '第一天', '第二天', '第三天', '今天', '明天', '週末', '假日', '一日遊', '兩天一夜',
]);
/** 標題、心得這類（「台北週末小旅行」「九份攻略」）不是地點 */
const TITLE_RE = /(旅行|旅遊|一日遊|小旅行|行程|攻略|懶人包|週末|周末|推薦|必吃|必去|清單|特輯|總整理|分享)/u;
/** 行尾的動作：「台北車站出發」「象山看夜景」 */
const TAIL_ACT_RE = /\s*(?:出發|抵達|集合|解散|散步|逛逛|走走|逛街|拍照|看夜景|看日落|看夕陽|看日出|看海|看星星|看風景|看展|喝咖啡|吃午餐|吃晚餐|吃早餐|吃飯|用餐|晚餐|午餐|早餐|泡湯|休息)$/u;
const CITY_RE = /^(?:台北|新北|基隆|桃園|新竹|苗栗|台中|彰化|南投|雲林|嘉義|台南|高雄|屏東|宜蘭|花蓮|台東|澎湖|金門|馬祖|連江)(?:市|縣)?$/u;
/** 哈希標籤裡的通用詞，不當地點 */
const GENERIC_TAG_RE = /(旅遊|旅行|美食|景點|推薦|打卡|日記|週末|周末|假日|約會|一日遊|travel|food|taiwan|trip|vlog|ootd|台灣|臺灣|探店|必吃|必去|攻略|懶人包)/iu;
/** 一行裡拆成多個地點的分隔：箭頭、加號、頓號、斜線 */
const SPLIT_RE = /\s*(?:→|➡️?|⇒|⟶|->|=>|－>|—>|＞|>|\+|＋|、|／|\s\/\s)\s*/u;
/** 括號引起來的名稱 */
const QUOTED_RE = /[「『【〖]([^」』】〗]{2,20})[」』】〗]/gu;
const HASHTAG_RE = /#([\p{L}\p{N}_]{2,20})/gu;
/** emoji 與符號（地點名稱裡不會有） */
const EMOJI_RE = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replaceAll('臺', '台').replace(/[^\p{L}\p{N}]/gu, '');

/** 一段候選文字清成地點名稱；不像的回 null */
export function cleanName(raw: string): string | null {
  let s = raw.normalize('NFKC').replace(EMOJI_RE, ' ').replace(/[*_`#]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) s = s.replace(LEAD_RE, '').replace(LABEL_RE, '').trim();
  // 「九份老街 - 吃芋圓」「九份老街｜必吃」「九份老街：芋圓」：只留前面
  s = s.split(/\s+[-–—|｜]\s+|[｜|]|[:：]|\s{2,}/u)[0].trim();
  // 括號內的說明拿掉：「九份老街（新北瑞芳）」
  s = s.replace(/[（(][^）)]*[）)]/g, '').replace(/[「」『』【】〖〗"'“”]/g, '').trim();
  // 尾巴的時間、價錢、停留時間
  s = s.replace(/\s*(?:約?\s*\d+\s*(?:分鐘|小時|hr|h|min|元|塊|nt|\$)|\$\s*\d+|\d{1,2}[:：]\d{2}).*$/iu, '').trim();
  s = s.replace(/[，,。.!！?？~～…、;；]+$/u, '').trim();
  s = s.replace(TAIL_ACT_RE, '').trim();
  const len = Array.from(s).length;
  if (len < NAME_MIN || len > NAME_MAX) return null;
  if (!/[\p{L}]/u.test(s) || /^\d/.test(s)) return null;
  // 「麥當勞 150」是記帳不是地點
  if (/\s[\d,.]+$/.test(s)) return null;
  // 句子不是名稱：有標點、或是聊天語氣
  if (/[，,。！!？?]/u.test(s)) return null;
  if (/(?:我|你|妳|我們|他們|大家|覺得|可以|一定|真的|超級|非常|好吃|好玩|推薦你|記得|如果|因為|所以)/u.test(s) && len > 6) return null;
  if (/(?:了|吧|嗎|喔|哦|啦|呢|耶)$/u.test(s)) return null;
  if (/(?:明天見|下次見|晚點見|晚安|謝謝|掰掰|加油|辛苦)$/u.test(s)) return null;
  if (GENERIC.has(norm(s)) || GENERIC.has(s) || TITLE_RE.test(s)) return null;
  // 只有縣市名（「第一天：台中」）不是一個地點
  if (CITY_RE.test(s.replaceAll('臺', '台'))) return null;
  return s;
}

/** 從貼上的文字拆出地點名稱（照出現順序、去重複，最多 PASTE_MAX 個） */
export function extractPlaceNames(text: string, max = PASTE_MAX): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (name: string | null) => {
    if (!name || out.length >= max) return;
    const key = norm(name);
    // 「九份」跟「九份老街」算同一個，留先出現的
    if ([...seen].some((k) => k === key || (k.length >= 2 && key.length >= 2 && (k.includes(key) || key.includes(k))))) return;
    seen.add(key);
    out.push(name);
  };
  const tags: string[] = [];
  const lines = text.replace(URL_RE, ' ').split(/\r?\n/);
  // 用 📍／📌 標地點的貼文：只拆有標的那幾行，標題、心得不會混進來
  const MARK_RE = /^\s*(?:📍|📌|🚩|🗺️?)/u;
  const marked = lines.filter((l) => MARK_RE.test(l));
  for (const line0 of marked.length >= 2 ? marked : lines) {
    for (const m of line0.matchAll(HASHTAG_RE)) if (!GENERIC_TAG_RE.test(m[1])) tags.push(m[1]);
    const line = line0.replace(HASHTAG_RE, ' ').trim();
    if (!line) continue;
    const stripped = line.replace(EMOJI_RE, ' ').replace(LEAD_RE, '').trim();
    if (INFO_RE.test(stripped)) continue;
    // 「📍九份老街」「📌 象山」這種標記過的最可靠
    const quoted = [...line.matchAll(QUOTED_RE)].map((m) => m[1]);
    if (quoted.length) {
      quoted.forEach((q) => add(cleanName(q)));
      continue;
    }
    // 長的散文段落：沒有括號引起來的名稱就跳過
    if (Array.from(stripped).length > 40 && /[，,。！!？?]/u.test(stripped)) continue;
    const body = stripped.replace(LABEL_RE, '').trim();
    const parts = body.split(SPLIT_RE);
    if (parts.length > 1) parts.forEach((p) => add(cleanName(p)));
    else add(cleanName(line));
  }
  // 哈希標籤只在正文拆不太出來時補
  if (out.length < 2) tags.forEach((t) => add(cleanName(t)));
  return out;
}

/** 像不像一篇貼上的行程／貼文：至少 3 行而且拆得出 2 個以上，或拆得出 3 個以上 */
export function looksLikePastedPost(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).length;
  const n = extractPlaceNames(text).length;
  return (lines >= 3 && n >= 2) || n >= 3;
}

/** 明講要拆的前綴：「拆行程」「貼文收藏」「拆地點」，後面接整段文字 */
const PREFIX_RE = /^(?:拆行程|拆地點|貼文收藏|貼文字收藏|行程收藏)[\s:：]*/u;

export function pastePrefix(text: string): string | null {
  const t = text.trim();
  const m = PREFIX_RE.exec(t);
  return m ? t.slice(m[0].length) : null;
}

/** LINE 按鈕：{ s: 'ps', n: 要收藏的名稱, r: 還沒收藏、下一輪再給按鈕的名稱 } */
export interface PasteStep {
  s: 'ps';
  n: string[];
  r?: string[];
}

export const isPasteStep = (v: unknown): v is PasteStep => {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  const names = (x: unknown) => Array.isArray(x) && x.every((n) => typeof n === 'string' && Array.from(n).length <= NAME_MAX * 2);
  return d.s === 'ps' && names(d.n) && (d.n as string[]).length > 0 && (d.n as string[]).length <= PASTE_MAX && (d.r === undefined || names(d.r));
};

/** LINE postback data 最多 300 字：放不下「剩下的」就不帶，放不下名稱就少帶幾個 */
export function pasteData(names: string[], rest: string[] = []): PasteStep {
  const step: PasteStep = { s: 'ps', n: names.slice(0, PASTE_MAX), ...(rest.length ? { r: rest.slice(0, PASTE_MAX) } : {}) };
  if (JSON.stringify(step).length <= 300) return step;
  const noRest: PasteStep = { s: 'ps', n: step.n };
  while (JSON.stringify(noRest).length > 300 && noRest.n.length > 1) noRest.n = noRest.n.slice(0, -1);
  return noRest;
}

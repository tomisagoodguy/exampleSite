/**
 * 📰 旅遊快訊：LINE 打「旅遊快訊」「國旅優惠」當場抓近 7 天的國內旅遊新聞與優惠標題。
 * 想法參考 thxmama0601/travel-radar（Google 新聞 RSS 查詢、跨來源去重、只收近 7 天、來源失敗照常回其他的）。
 * 只顯示標題、原媒體與連結，不抓全文；發布時間不代表優惠期限，要點進原文看條件。
 * 不寫資料庫、沒有排程：想每週自動推再另外加。
 */

export type NewsTopic = 'deal' | 'new' | 'rail' | 'platform';

export interface NewsFeed {
  topic: NewsTopic;
  label: string;
  query: string;
}

export interface NewsItem {
  topic: NewsTopic;
  title: string;
  url: string;
  publisher: string | null;
  publishedAt: string | null;
}

export const NEWS_FEEDS: NewsFeed[] = [
  { topic: 'deal', label: '🎟️ 國旅優惠', query: '(國旅 OR 國內旅遊 OR 旅宿) (優惠 OR 補助 OR 折扣 OR 早鳥 OR 買一送一) when:7d' },
  { topic: 'new', label: '🆕 新開幕／新景點', query: '(新開幕 OR 試營運 OR 新景點 OR 全新開放) (景點 OR 園區 OR 步道 OR 樂園 OR 展覽 OR 觀景台) when:7d' },
  { topic: 'rail', label: '🚆 交通', query: '(台鐵 OR 高鐵 OR 觀光列車 OR 台灣好行 OR 郵輪式列車) (優惠 OR 新路線 OR 限定 OR 開賣) when:7d' },
  { topic: 'platform', label: '🛒 訂票平台', query: '(KKday OR Klook OR 易遊網 OR 雄獅 OR 可樂旅遊) (國旅 OR 台灣 OR 國內) (優惠 OR 折扣碼 OR 促銷) when:7d' },
];

const WEEK_MS = 7 * 86400_000;
const FETCH_TIMEOUT_MS = 8000;
const PER_TOPIC = 3;
const TITLE_MAX = 60;
/** 出國的新聞不收：這裡是找兩個人國內出去玩的點子 */
const ABROAD_RE = /日本|韓國|泰國|越南|沖繩|東京|大阪|首爾|歐洲|美國|出國|出境|海外/;

export const feedUrl = (f: NewsFeed) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(f.query)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .trim();
}

const field = (row: string, tag: string) => {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(row);
  return m ? decode(m[1]) : null;
};

/** Google 新聞標題結尾是「 - 媒體名」，拿掉後比對與顯示 */
export function splitTitle(raw: string, publisher: string | null): string {
  if (publisher && raw.endsWith(` - ${publisher}`)) return raw.slice(0, -(publisher.length + 3)).trim();
  return raw.replace(/\s+-\s+[^-]{1,20}$/, '').trim();
}

/** 去重鍵：只留中英數字，去掉空白標點，同一則被不同媒體轉載也能合併 */
export const dedupKey = (title: string) => title.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase().slice(0, 40);

export function parseRss(xml: string, feed: NewsFeed, now = Date.now()): NewsItem[] {
  if (!/<rss[\s>]/i.test(xml)) throw new Error('不是 RSS');
  const items: NewsItem[] = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const row = m[1];
    const raw = field(row, 'title');
    const url = field(row, 'link');
    if (!raw || !url || !/^https:\/\//.test(url)) continue;
    const publisher = field(row, 'source');
    const title = splitTitle(raw, publisher);
    if (ABROAD_RE.test(title)) continue;
    const pub = field(row, 'pubDate');
    const t = pub ? Date.parse(pub) : NaN;
    // 沒有日期的不收，超過 7 天或未來時間也不收
    if (!Number.isFinite(t) || t < now - WEEK_MS || t > now + 300_000) continue;
    items.push({ topic: feed.topic, title, url, publisher, publishedAt: new Date(t).toISOString() });
  }
  return items;
}

/** 依時間新到舊、跨主題去重，每個主題最多 PER_TOPIC 則 */
export function pickNews(lists: NewsItem[][]): NewsItem[] {
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  const all = lists.flat().sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  const perTopic = new Map<NewsTopic, number>();
  for (const it of all) {
    const key = dedupKey(it.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const n = perTopic.get(it.topic) ?? 0;
    if (n >= PER_TOPIC) continue;
    perTopic.set(it.topic, n + 1);
    out.push(it);
  }
  return out;
}

const clip = (s: string) => (Array.from(s).length > TITLE_MAX ? `${Array.from(s).slice(0, TITLE_MAX - 1).join('')}…` : s);
const md = (iso: string) => {
  const d = new Date(Date.parse(iso) + 8 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

export function newsText(items: NewsItem[], failed: string[]): string {
  if (!items.length) {
    return failed.length === NEWS_FEEDS.length ? '新聞來源暫時連不上，等一下再傳「旅遊快訊」' : '這 7 天沒有找到國內旅遊的新消息';
  }
  const lines = ['📰 這 7 天的國內旅遊快訊'];
  for (const feed of NEWS_FEEDS) {
    const list = items.filter((i) => i.topic === feed.topic);
    if (!list.length) continue;
    lines.push('', feed.label);
    for (const it of list) {
      lines.push(`・${clip(it.title)}（${it.publisher ?? '來源未提供'}・${it.publishedAt ? md(it.publishedAt) : ''}）`, it.url);
    }
  }
  if (failed.length) lines.push('', `${failed.join('、')} 這次沒抓到`);
  lines.push('', '標題來自 Google 新聞搜尋，優惠條件和期限請看原文');
  return lines.join('\n');
}

/** LINE 指令主體；fetcher 可換成假的測試 */
export async function travelNews(fetcher: typeof fetch = fetch, now = Date.now()): Promise<string> {
  const failed: string[] = [];
  const lists = await Promise.all(
    NEWS_FEEDS.map(async (feed) => {
      try {
        const res = await fetcher(feedUrl(feed), {
          headers: { Accept: 'application/rss+xml, application/xml, text/xml', 'User-Agent': 'AdventureMapBot/1.0 (personal RSS reader)' },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return parseRss(await res.text(), feed, now);
      } catch (err) {
        console.error('[line-webhook] 旅遊快訊來源失敗', feed.topic, err instanceof Error ? err.message : 'unknown');
        failed.push(feed.label.replace(/^\S+\s/, ''));
        return [];
      }
    })
  );
  return newsText(pickNews(lists), failed);
}

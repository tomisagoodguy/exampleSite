/**
 * 🔗 轉傳就收藏的純邏輯：從訊息抽網址、看是哪種連結、從 Google 地圖網址讀店名與座標、從文章標題猜店名、
 * Google 地點類型換成網站分類、決定要直接存還是先問。不連網、不 import 任何執行期的值，
 * LINE（linkshare.ts）與網頁（src/apps/adventure-map/linetools.ts）共用同一份。
 */

export type LinkKind = 'maps' | 'maps_short' | 'instagram' | 'web';

export interface SharedLink {
  url: string;
  kind: LinkKind;
}

/** 從 Google 地圖網址讀到的東西：店名、座標都可能只有一個 */
export interface MapsInfo {
  name: string | null;
  lat: number | null;
  lng: number | null;
}

/** 一個候選地點（Google 查到的或地圖網址本身）；listed 是美食名單上的同一家（徽章） */
export interface LinkCandidate {
  name: string;
  lat: number;
  lng: number;
  address: string | null;
  category: string;
  /** 美食名單徽章，例如「🏅 必比登」；不是名單店就空陣列 */
  badges: string[];
}

const URL_RE = /https?:\/\/[^\s<>"'，。！？、）)]+/gi;

/** 這些網站分享的通常不是一個地點，聊天時順手貼的影片、音樂不要變成收藏 */
const SKIP_HOSTS = [
  'youtube.com', 'youtu.be', 'spotify.com', 'open.spotify.com', 'music.apple.com', 'apps.apple.com', 'play.google.com',
  'line.me', 'liff.line.me', 'lin.ee', 'tomisagoodguy.github.io', 'docs.google.com', 'drive.google.com', 'meet.google.com',
  'zoom.us', 'github.com', 'shopee.tw', 'momoshop.com.tw', 'pchome.com.tw', 'netflix.com', 'x.com', 'twitter.com',
];

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};

const hostIs = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

export function classifyLink(url: string): LinkKind | null {
  const host = hostOf(url);
  if (!host) return null;
  if (host === 'maps.app.goo.gl' || (host === 'goo.gl' && /\/maps\//.test(url)) || host === 'g.co') return 'maps_short';
  if ((hostIs(host, 'google.com') || hostIs(host, 'google.com.tw')) && /\/maps/.test(new URL(url).pathname)) return 'maps';
  if (host === 'maps.google.com' || host === 'maps.google.com.tw') return 'maps';
  if (hostIs(host, 'instagram.com')) return /\/(p|reel|reels|tv)\//.test(url) ? 'instagram' : null;
  if (SKIP_HOSTS.some((d) => hostIs(host, d))) return null;
  if (hostIs(host, 'google.com') || hostIs(host, 'google.com.tw')) return null;
  return 'web';
}

/** 訊息裡的網址（最多 3 個、去重），只留看起來會是地點的 */
export function extractLinks(text: string, max = 3): SharedLink[] {
  const seen = new Set<string>();
  const out: SharedLink[] = [];
  for (const raw of text.match(URL_RE) ?? []) {
    const url = raw.replace(/[.,;:!?]+$/, '');
    if (seen.has(url)) continue;
    seen.add(url);
    const kind = classifyLink(url);
    if (kind) out.push({ url, kind });
    if (out.length >= max) break;
  }
  return out;
}

/** 整則訊息只有網址（或網址加幾個字），才算「轉傳」；聊天句子裡夾一個網址也算，但交給呼叫端決定 */
export const hasLink = (text: string) => /https?:\/\//i.test(text);

const decode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
};

const validCoord = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

const COORD_TEXT = /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/;

/**
 * Google 地圖網址：/maps/place/店名/@lat,lng,17z/data=…!3dLAT!4dLNG…、?q=店名或座標、/maps/search/?query=…
 * 座標優先用 !3d!4d（店家的釘）；沒有才用 @ 後面的畫面中心
 */
export function parseMapsUrl(url: string): MapsInfo {
  const info: MapsInfo = { name: null, lat: null, lng: null };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return info;
  }
  const path = u.pathname;
  const place = /\/maps\/place\/([^/@]+)/.exec(path);
  if (place) info.name = decode(place[1]).trim() || null;
  const search = /\/maps\/search\/([^/@]+)/.exec(path);
  if (!info.name && search) info.name = decode(search[1]).trim() || null;

  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url);
  const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(path);
  const hit = pin ?? at;
  if (hit && validCoord(Number(hit[1]), Number(hit[2]))) {
    info.lat = Number(hit[1]);
    info.lng = Number(hit[2]);
  }

  for (const key of ['q', 'query', 'destination']) {
    const v = u.searchParams.get(key);
    if (!v) continue;
    const c = COORD_TEXT.exec(v);
    if (c && validCoord(Number(c[1]), Number(c[2]))) {
      if (info.lat == null) {
        info.lat = Number(c[1]);
        info.lng = Number(c[2]);
      }
    } else if (!info.name) {
      info.name = v.trim();
    }
  }
  // 名稱本身就是座標（分享一個釘）時不當店名
  if (info.name && COORD_TEXT.test(info.name)) info.name = null;
  // 「店名, 台北市大安區…」只留店名
  if (info.name) info.name = info.name.split(/[,，]/)[0].trim().slice(0, 60) || null;
  return info;
}

/** g.co/kgs 轉到 google.com/search?q=店名：讀 q */
export function searchQueryOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/google\./.test(u.hostname) || !u.pathname.startsWith('/search')) return null;
    return u.searchParams.get('q')?.trim() || null;
  } catch {
    return null;
  }
}

const decodeEntities = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');

function metaContent(html: string, prop: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, 'i');
  const tag = re.exec(html)?.[0];
  if (!tag) return null;
  const c = /content=["']([^"']*)["']/i.exec(tag);
  return c ? decodeEntities(c[1]).trim() || null : null;
}

/** 文章頁的標題與描述：og 優先，沒有才用 <title> */
export function pageMeta(html: string): { title: string | null; description: string | null } {
  const plain = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1];
  const title = metaContent(html, 'og:title') ?? (plain ? decodeEntities(plain).trim() : null);
  return { title: title || null, description: metaContent(html, 'og:description') ?? metaContent(html, 'description') };
}

/** IG 的 og:title 是「某某 on Instagram: "內文…"」或「某某 | Instagram」：拿掉帳號與 Instagram 字樣 */
function stripInstagram(title: string): string {
  const quoted = /[:：]\s*["“「](.+?)["”」]?\s*$/.exec(title);
  if (quoted) return quoted[1];
  return title.replace(/\s*[|•·]\s*Instagram.*$/i, '').replace(/^.*?on Instagram\s*/i, '');
}

const NOISE = /(食記|遊記|懶人包|推薦|必吃|必點|菜單|價位|營業時間|攻略|分享|心得|開箱|最新|完整|整理|in\s?台灣|20\d\d|\d+\s*(家|間|個|選))/g;

/**
 * 從文章或貼文標題猜店名，給 Google 地點搜尋用：去掉【分類】、站名後綴、emoji 與食記常見字，最多 40 字。
 * 猜不出來回 null（只剩一兩個字）
 */
export function titleToQuery(title: string, kind: LinkKind = 'web'): string | null {
  let t = kind === 'instagram' ? stripInstagram(title) : title;
  t = t.split(/\n/)[0];
  // 「【分類】店名｜副標 - 部落格名」：店名在最前面，網站名在最後；第一段去掉【】後太短才看下一段
  const parts = t.split(/\s[|｜\-–—]\s|｜|\|/).map((s) => s.trim()).filter(Boolean);
  const bare = (s: string) => s.replace(/[【\[「『《][^】\]」』》]{0,20}[】\]」』》]/g, '').trim();
  if (parts.length > 1) t = parts.find((p) => Array.from(bare(p)).length >= 2) ?? parts[0];
  t = t
    .replace(/[【\[「『《][^】\]」』》]{0,20}[】\]」』》]/g, ' ')
    .replace(/#\S+/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(NOISE, ' ')
    .replace(/[!！?？~～。、,，:：]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = Array.from(t);
  if (chars.length < 2) return null;
  return chars.slice(0, 40).join('');
}

/** Google 地點類型換成網站分類；看不出來回 null，由呼叫端用店名猜 */
export function categoryFromTypes(types: string[] | undefined | null): string | null {
  const t = new Set(types ?? []);
  const has = (...keys: string[]) => keys.some((k) => t.has(k));
  if (has('cafe', 'coffee_shop', 'bakery', 'dessert_shop', 'ice_cream_shop', 'tea_house', 'confectionery', 'dessert_restaurant', 'juice_shop')) return 'cafe';
  if (has('lodging', 'hotel', 'campground', 'resort_hotel', 'bed_and_breakfast', 'guest_house', 'hostel', 'motel')) return 'stay';
  if (has('museum', 'art_gallery', 'library', 'place_of_worship', 'hindu_temple', 'church', 'cultural_center', 'historical_landmark', 'monument', 'performing_arts_theater', 'book_store')) return 'museum';
  if (has('hiking_area', 'national_park', 'beach', 'natural_feature', 'state_park', 'garden', 'botanical_garden', 'farm', 'scenic_spot')) return 'scenery';
  if (has('park', 'dog_park', 'plaza')) return 'walk';
  if (has('amusement_park', 'bowling_alley', 'aquarium', 'zoo', 'escape_room', 'karaoke', 'movie_theater', 'water_park', 'amusement_center', 'spa', 'gym')) return 'diy';
  if (has('shopping_mall', 'market', 'store', 'clothing_store', 'department_store', 'gift_shop', 'night_market')) return t.has('night_market') ? 'food' : 'shop';
  if ([...t].some((x) => x === 'restaurant' || x.endsWith('_restaurant') || x === 'food' || x === 'meal_takeaway' || x === 'bar' || x === 'pub')) return 'food';
  return null;
}

const norm = (s: string) =>
  s.normalize('NFKC').toLowerCase().replaceAll('臺', '台').replace(/[（(].*?[)）]/g, '').replace(/[^\p{L}\p{N}]/gu, '');

/** 較短的名稱有多少相鄰兩字出現在另一個名稱裡（同 hours.ts nameMatch） */
export function overlap(a: string, b: string): number {
  const [short, long] = [norm(a), norm(b)].sort((x, y) => x.length - y.length);
  if (short.length < 2) return 0;
  const pairs = Array.from({ length: short.length - 1 }, (_, i) => short.slice(i, i + 2));
  return pairs.filter((p) => long.includes(p)).length / pairs.length;
}

export interface Decision {
  /** 有把握就直接存這個 */
  sure: LinkCandidate | null;
  /** 沒把握時給人挑（最多 3 個） */
  options: LinkCandidate[];
}

/**
 * 存還是問：地圖網址本身有店名＋座標就直接存；Google 搜尋結果只有在店名出現在標題裡、
 * 而且只有一家這麼像時才直接存，其餘列前 3 個讓人挑
 */
export function decide(source: 'maps' | 'search', candidates: LinkCandidate[], title: string | null): Decision {
  if (!candidates.length) return { sure: null, options: [] };
  if (source === 'maps') return { sure: candidates[0], options: [] };
  if (title) {
    const strong = candidates.filter((c) => overlap(c.name, title) >= 0.8);
    if (strong.length === 1) return { sure: strong[0], options: [] };
  }
  return { sure: null, options: candidates.slice(0, 3) };
}

/** 存進網站時的備註：從哪裡轉傳、原網址（最多 300 字） */
export function linkNote(url: string, via: 'LINE' | '網頁', badges: string[]): string {
  const head = `🔗 ${via === 'LINE' ? '從 LINE 轉傳' : '貼連結收藏'}${badges.length ? `・${badges.slice(0, 3).join('・')}` : ''}`;
  return `${head}\n${url}`.slice(0, 300);
}

/** 地址開頭的「縣市＋鄉鎮區」（臺一律寫台）；抓不到回 null */
export function areaFromAddress(address: string | null | undefined): string | null {
  const a = (address ?? '').replaceAll('臺', '台').replace(/^\d{3,6}\s*/, '').replace(/^(?:中華民國\s*)?台灣\s*/, '').replace(/^\d{3,6}\s*/, '');
  const m = /^([\u4e00-\u9fff]{2}[縣市])([\u4e00-\u9fff]{1,4}?[區鄉鎮市])/.exec(a);
  return m ? `${m[1]}${m[2]}` : null;
}

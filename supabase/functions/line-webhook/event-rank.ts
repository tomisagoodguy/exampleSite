/**
 * 活動排序與喜好規則（純函式、沒有 Deno 或瀏覽器 API）：LINE events.ts 與網頁 src/apps/adventure-map/events.ts 都 import 這支，
 * 「近期活動」的排序、換換口味、卡片上的「誰想去／合你們口味」文字兩邊同一套
 */
import { distanceKm, ORIGIN } from './ranking.ts';

export type EventCategory = 'all' | 'exhibition' | 'market' | 'season' | 'music';
export type RealEventCategory = Exclude<EventCategory, 'all'>;

export const EVENT_CATEGORY_META: Record<EventCategory, { label: string; short: string; emoji: string }> = {
  all: { label: '🎪 全部活動', short: '全部活動', emoji: '🎪' },
  exhibition: { label: '🖼️ 展覽快閃', short: '展覽快閃', emoji: '🖼️' },
  market: { label: '🛍️ 市集', short: '市集', emoji: '🛍️' },
  season: { label: '🌸 花季限定', short: '花季限定', emoji: '🌸' },
  music: { label: '🎵 演出講座', short: '演出講座', emoji: '🎵' },
};

// ─── 主題標籤：喜好學習的特徵。key 只用小寫英數（資料庫也會擋），說明文字給卡片用 ───

export const TAG_RULES: { tag: string; label: string; re: RegExp }[] = [
  { tag: 'art', label: '藝術', re: /藝術|畫展|美術|插畫|雕塑|當代|版畫|水墨|油畫/ },
  { tag: 'photo', label: '攝影', re: /攝影|影像展/ },
  { tag: 'design', label: '設計', re: /設計|建築|工藝|陶藝|文創/ },
  { tag: 'handmade', label: '手作', re: /手作|DIY|體驗課|工作坊|workshop/i },
  { tag: 'food', label: '吃喝', re: /美食|啤酒|咖啡|甜點|品酒|小吃|料理|飲食/ },
  { tag: 'film', label: '電影', re: /電影|影展|放映|紀錄片/ },
  { tag: 'theatre', label: '戲劇', re: /戲劇|劇場|音樂劇|舞台劇|相聲|偶戲|歌仔戲|京劇/ },
  { tag: 'dance', label: '舞蹈', re: /舞蹈|舞團|芭蕾/ },
  { tag: 'concert', label: '音樂', re: /演唱會|音樂會|樂團|爵士|交響|獨立音樂|live|音樂祭|合唱|演奏/i },
  { tag: 'lecture', label: '講座', re: /講座|論壇|分享會|座談|導覽/ },
  { tag: 'kids', label: '親子', re: /親子|兒童|小朋友|孩童|兒少/ },
  { tag: 'popculture', label: '動漫聯名', re: /動漫|動畫|卡通|漫畫|角色|聯名|pop-?up|快閃|公仔|電玩/i },
  { tag: 'history', label: '歷史', re: /歷史|古蹟|文物|老街|文化資產|百年|考古/ },
  { tag: 'nature', label: '自然', re: /花|植物|生態|森林|步道|賞鳥|螢火蟲|自然/ },
  { tag: 'lights', label: '燈光夜景', re: /燈會|燈節|光雕|夜景|煙火|跨年|聖誕|耶誕|點燈/ },
  { tag: 'market', label: '市集', re: /市集|擺攤|蚤物|跳蚤/ },
  { tag: 'pet', label: '毛孩', re: /寵物|毛孩|貓|狗|萌寵/ },
  { tag: 'sports', label: '運動', re: /路跑|馬拉松|單車|運動|健行|瑜伽/ },
  { tag: 'tech', label: '科技', re: /科技|科學|VR|AR|互動|沉浸|數位/i },
  { tag: 'books', label: '閱讀', re: /書展|閱讀|文學|詩|繪本|作家/ },
];

export const TAG_LABEL: Record<string, string> = Object.fromEntries(TAG_RULES.map((r) => [r.tag, r.label]));

/** Threads 帳號推薦、到官網核對過的活動（每日收集排程寫入，external_id 開頭固定是 threads-） */
export const THREADS_LABEL = '🧵 Threads 推薦';
export const THREADS_ID_PREFIX = 'threads-';
export function isThreadsPick(ev: { source: string; external_id: string }): boolean {
  return ev.source === 'curated' && ev.external_id.startsWith(THREADS_ID_PREFIX);
}

/** 排序用得到的活動欄位（LINE 的 EventRow、網頁的 EventEntry 都有） */
export interface EventRankRow {
  id: number;
  source: string;
  external_id: string;
  category: RealEventCategory;
  start_date: string;
  end_date: string;
  area: string | null;
  venue: string | null;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean;
  is_free: boolean;
  featured: boolean;
  tags?: string[] | null;
}

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  return Math.round((tb - ta) / 86_400_000);
}

// ─── 兩人喜好（dating_map_event_taste＋dating_map_event_signals） ───

/** 喜好分數換成排序分：最喜歡的特徵大約抵得上「快結束」加「這週末」 */
export const TASTE_POINTS = 80;
/** 有人按過「想去」的活動再往前排 */
export const WANT_POINTS = 40;
/** 特徵在喜好分數裡的份量：分類最重、標籤其次，場地、地區、票價、室內外是輔助 */
const FEATURE_COEF = { category: 1, tag: 0.8, venue: 0.5, area: 0.3, price: 0.2, setting: 0.2 } as const;
/** 權重絕對值小於這個算「還沒學過」，換換口味的名額就從這種活動挑 */
const UNEXPLORED_EPS = 0.05;

export interface EventTaste {
  /** `${kind}:${key}` → weight（-1～1） */
  weights: Map<string, number>;
  /** 活動 id → 按過「想去」的人 */
  want: Map<number, string[]>;
  /** 有人按過「沒興趣」的活動 id，不再推 */
  skip: Set<number>;
  /** 有沒有任何活動反應；沒有時不做換換口味 */
  hasSignals: boolean;
}

export const EMPTY_TASTE: EventTaste = { weights: new Map(), want: new Map(), skip: new Set(), hasSignals: false };

/** dating_map_event_taste（kind,key,weight）＋dating_map_event_signals（event_id,person,signal）轉成排序用的喜好；LINE 與網頁讀完資料都丟進這裡 */
export function buildEventTaste(tasteData: unknown, sigData: unknown): EventTaste {
  const weights = new Map<string, number>();
  for (const r of (tasteData ?? []) as { kind: string; key: string; weight: number | string }[]) {
    const w = Number(r.weight);
    if (Number.isFinite(w)) weights.set(`${r.kind}:${r.key}`, w);
  }
  const want = new Map<number, string[]>();
  const skip = new Set<number>();
  const sigs = (sigData ?? []) as { event_id: number; person: string; signal: 'want' | 'skip' }[];
  for (const r of sigs) {
    if (r.signal === 'skip') skip.add(r.event_id);
    else want.set(r.event_id, [...(want.get(r.event_id) ?? []), r.person]);
  }
  return { weights, want, skip, hasSignals: sigs.length > 0 };
}

function featureList(ev: EventRankRow): { kind: keyof typeof FEATURE_COEF; keys: string[] }[] {
  const tags = ev.tags ?? [];
  return [
    { kind: 'category', keys: [ev.category] },
    ...(tags.length ? [{ kind: 'tag' as const, keys: tags }] : []),
    ...(ev.venue ? [{ kind: 'venue' as const, keys: [ev.venue] }] : []),
    ...(ev.area ? [{ kind: 'area' as const, keys: [ev.area] }] : []),
    { kind: 'price', keys: [ev.is_free ? 'free' : 'paid'] },
    { kind: 'setting', keys: [ev.is_indoor ? 'indoor' : 'outdoor'] },
  ];
}

/** 這個活動合兩人口味的程度（-1～1）：各特徵權重的加權平均，多個標籤取平均 */
export function tasteOf(ev: EventRankRow, taste: EventTaste): number {
  if (!taste.weights.size) return 0;
  let sum = 0;
  let coef = 0;
  for (const f of featureList(ev)) {
    const ws = f.keys.map((k) => taste.weights.get(`${f.kind}:${k}`) ?? 0);
    sum += FEATURE_COEF[f.kind] * (ws.reduce((a, b) => a + b, 0) / ws.length);
    coef += FEATURE_COEF[f.kind];
  }
  return coef ? sum / coef : 0;
}

/** 分類與標籤都還沒學過（權重接近 0）的活動，拿來換換口味，避免越推越窄 */
export function isUnexplored(ev: EventRankRow, taste: EventTaste): boolean {
  const keys = [`category:${ev.category}`, ...(ev.tags ?? []).map((t) => `tag:${t}`)];
  return keys.every((k) => Math.abs(taste.weights.get(k) ?? 0) < UNEXPLORED_EPS);
}

/** 卡片上說明「為什麼推這個」：挑權重最高的正向標籤或分類 */
export function tasteReason(ev: EventRankRow, taste: EventTaste): string | null {
  const cands: { label: string; w: number }[] = [
    { label: EVENT_CATEGORY_META[ev.category].short, w: taste.weights.get(`category:${ev.category}`) ?? 0 },
    ...(ev.tags ?? []).map((t) => ({ label: TAG_LABEL[t] ?? t, w: taste.weights.get(`tag:${t}`) ?? 0 })),
  ].filter((c) => c.w >= 0.2);
  if (!cands.length) return null;
  cands.sort((a, b) => b.w - a.w);
  return cands[0].label;
}

export function scoreEvent(ev: EventRankRow, today: string, wknd: string[], taste: EventTaste = EMPTY_TASTE): number {
  let score = Math.round(TASTE_POINTS * tasteOf(ev, taste));
  if (taste.want.has(ev.id)) score += WANT_POINTS;
  if (ev.featured) score += 120;
  if (ev.source === 'curated') score += 90;
  if (ev.source === 'manual') score += 100;

  const daysLeft = daysBetween(today, ev.end_date);
  const daysToStart = daysBetween(today, ev.start_date);
  const ongoing = daysToStart <= 0 && daysLeft >= 0;

  // 快結束的活動最具時效性
  if (daysLeft >= 0 && daysLeft <= 7) score += 55;
  else if (daysLeft <= 14) score += 25;

  // 正在進行中或本週末開跑的優先
  if (ongoing) score += 30;
  else if (wknd.some((d) => ev.start_date <= d && ev.end_date >= d)) score += 35;

  // 剛開展 7 天內
  if (daysToStart <= 0 && daysToStart >= -7) score += 15;

  // 展覽、市集、花季權重略高於一般講座音樂會（在「全部」檢視時更符合約會逛街期待）
  if (ev.category === 'market' || ev.category === 'season') score += 20;
  if (ev.category === 'exhibition') score += 15;

  if (ev.is_free) score += 10;
  if (ev.lat != null && ev.lng != null) score += 8;

  // 超過 120 天的常設型展覽略降權，讓短期特展先出現
  const span = daysBetween(ev.start_date, ev.end_date);
  if (span > 120) score -= 25;

  return score;
}

/** 依分數排（原地排序）；同分先結束的先，再比離士林近 */
export function sortEvents<T extends EventRankRow>(rows: T[], today: string, wknd: string[], taste: EventTaste = EMPTY_TASTE): T[] {
  const scores = new Map(rows.map((ev) => [ev.id, scoreEvent(ev, today, wknd, taste)]));
  rows.sort((a, b) => {
    const diff = scores.get(b.id)! - scores.get(a.id)!;
    if (diff !== 0) return diff;
    const endCmp = a.end_date.localeCompare(b.end_date);
    if (endCmp !== 0) return endCmp;
    const da = a.lat != null && a.lng != null ? distanceKm(ORIGIN, { lat: a.lat, lng: a.lng }) : 999;
    const dbKm = b.lat != null && b.lng != null ? distanceKm(ORIGIN, { lat: b.lat, lng: b.lng }) : 999;
    return da - dbKm;
  });

  return rows;
}

/** 推薦第一頁最多放幾場 Threads 推薦的：它們都算精選、分數高，不限制會把其他來源擠出第一頁 */
export const THREADS_FIRST_PAGE_MAX = 3;

/** 第一頁超過上限的 Threads 推薦往後挪到第二頁開頭，其他順序不變；別的活動不夠補滿時照樣放（原地調整） */
export function capThreads<T extends EventRankRow>(rows: T[], page: number): void {
  const head: T[] = [];
  const held: T[] = [];
  let threads = 0;
  let i = 0;
  for (; i < rows.length && head.length < page; i++) {
    if (isThreadsPick(rows[i]) && threads >= THREADS_FIRST_PAGE_MAX) held.push(rows[i]);
    else {
      if (isThreadsPick(rows[i])) threads++;
      head.push(rows[i]);
    }
  }
  rows.splice(0, i, ...head, ...held);
}

/**
 * 換換口味：前 page−1 個都是學過的類型時，把後面第一個還沒學過的移到第 page 格，回傳它的 id（原地調整）。
 * 沒有任何活動反應、或活動不夠一頁時不動。前面的 Threads 推薦已到上限時，不再挑 Threads 的
 */
export function placeExplore<T extends EventRankRow>(rows: T[], taste: EventTaste, page: number): number | null {
  if (!taste.hasSignals || rows.length <= page) return null;
  const head = rows.slice(0, page - 1);
  if (head.some((ev) => isUnexplored(ev, taste))) return null;
  const threadsFull = head.filter(isThreadsPick).length >= THREADS_FIRST_PAGE_MAX;
  const idx = rows.findIndex((ev, i) => i >= page - 1 && isUnexplored(ev, taste) && !(threadsFull && isThreadsPick(ev)));
  if (idx < 0) return null;
  const [pick] = rows.splice(idx, 1);
  rows.splice(page - 1, 0, pick);
  return pick.id;
}

/** 喜好相關的小標：誰想去、合你們口味、換換口味 */
export function eventTasteLine(ev: EventRankRow, taste: EventTaste, exploreId: number | null): string | null {
  const wanted = taste.want.get(ev.id);
  if (wanted?.length) return `💖 ${[...new Set(wanted)].join('、')}想去`;
  if (ev.id === exploreId) return '🧭 換換口味，沒推過這類';
  const reason = tasteReason(ev, taste);
  return reason ? `✨ 你們最近常選「${reason}」` : null;
}


/**
 * 🕵️ 偏好偵探的純邏輯：懶人包特徵、二選一題目軸、每人喜好的摘要文字；不查資料（查資料在 detective.ts）
 * 這裡只 import 型別，suggest.ts 也會 import 這支，避免互相依賴執行期的值
 */
import type { GuideRow } from './ranking.ts';

/** 士林站，與 suggest.ts ORIGIN 相同；近／遠的門檻與 SQL view dating_map_taste_person 一致 */
const HOME = { lat: 25.0936, lng: 121.5262 };
export const NEAR_KM = 15;
export const FAR_KM = 30;
/** 二選一出題盡量在這個距離內 */
const LOCAL_KM = 60;
const QUIET_CATS = new Set(['museum', 'cafe', 'scenery', 'walk', 'stay']);
const LIVELY_CATS = new Set(['food', 'shop', 'diy']);
const EAT_CATS = new Set(['food', 'cafe']);
const STROLL_CATS = new Set(['shop', 'walk', 'museum']);

/** 16 個 key：9 地點分類、3 場景、4 個正負軸（正值用 pos，負值用 neg） */
export const TRAIT_LABEL: Record<string, { pos: string; neg?: string }> = {
  food: { pos: '🍜 吃美食' },
  cafe: { pos: '☕ 咖啡甜點' },
  shop: { pos: '🛍️ 逛街' },
  walk: { pos: '🚶 城市散步' },
  museum: { pos: '🖼️ 看展文化' },
  diy: { pos: '🎨 體驗玩樂' },
  scenery: { pos: '🌄 自然風景' },
  stay: { pos: '🛏️ 住宿' },
  quest: { pos: '🎯 破關任務' },
  mountain: { pos: '⛰️ 山' },
  sea: { pos: '🌊 海邊' },
  city: { pos: '🏙️ 城市' },
  indoor: { pos: '🏠 室內', neg: '🌿 戶外' },
  cheap: { pos: '🆓 免費行程', neg: '💳 花錢也行' },
  near: { pos: '🚇 近近的', neg: '🚗 跑遠一點' },
  quiet: { pos: '🤫 安靜', neg: '🎉 熱鬧' },
};

export type DuelAxis = 'mountain_city' | 'indoor_outdoor' | 'quiet_lively' | 'eat_stroll' | 'near_far' | 'free_paid';

export interface AxisDef {
  axis: DuelAxis;
  /** postback 裡用的一個字母 */
  code: string;
  /** 這題主要分辨的 key（SQL axis_keys 一致） */
  keys: string[];
  question: string;
  a: { label: string; test: (f: GuideFeatures) => boolean };
  b: { label: string; test: (f: GuideFeatures) => boolean };
}

export interface GuideFeatures {
  /** key → 值：分類、場景有就是 1；indoor／cheap／near ±1；quiet −1 到 1 */
  values: Map<string, number>;
  eatShare: number;
  strollShare: number;
  eatCount: number;
  /** 最遠一站離士林幾公里；沒有座標為 null */
  maxKm: number | null;
}

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** 懶人包特徵；門檻與 SQL view 的 guide_features 相同，改一邊要兩邊一起改 */
export function guideFeatures(guide: GuideRow): GuideFeatures {
  const values = new Map<string, number>();
  const places = guide.stops.map((s) => s.place).filter((p): p is NonNullable<typeof p> => p != null);
  const cats = places.map((p) => p.category).filter(Boolean);
  for (const c of new Set(cats)) values.set(c, 1);
  for (const sc of guide.scenes ?? []) if (sc === 'mountain' || sc === 'sea' || sc === 'city') values.set(sc, 1);

  const known = places.filter((p) => p.is_indoor != null);
  if (known.length) values.set('indoor', known.filter((p) => p.is_indoor).length * 2 >= known.length ? 1 : -1);

  if (guide.stops.length) {
    const paid = guide.stops.some((s) => {
      const cat = s.place?.category;
      if (cat === 'stay' || cat === 'diy') return true;
      return s.cost != null && s.cost.trim() !== '' && !s.cost.includes('免費');
    });
    values.set('cheap', paid ? -1 : 1);
  }

  const located = places.filter((p): p is typeof p & { lat: number; lng: number } => p.lat != null && p.lng != null);
  const maxKm = located.length ? Math.max(...located.map((p) => km(HOME, p))) : null;
  if (maxKm != null && maxKm < NEAR_KM) values.set('near', 1);
  if (maxKm != null && maxKm > FAR_KM) values.set('near', -1);

  const quiet = cats.filter((c) => QUIET_CATS.has(c)).length;
  const lively = cats.filter((c) => LIVELY_CATS.has(c)).length;
  if (cats.length && quiet !== lively) values.set('quiet', Math.round(((quiet - lively) / cats.length) * 100) / 100);

  const eatCount = cats.filter((c) => EAT_CATS.has(c)).length;
  return {
    values,
    eatShare: cats.length ? eatCount / cats.length : 0,
    strollShare: cats.length ? cats.filter((c) => STROLL_CATS.has(c)).length / cats.length : 0,
    eatCount,
    maxKm,
  };
}

const has = (f: GuideFeatures, k: string) => (f.values.get(k) ?? 0) > 0;

/** 二選一的六種題目；兩邊的門檻是看過實際懶人包分布挑的（每邊至少十幾條） */
export const AXES: AxisDef[] = [
  {
    axis: 'mountain_city',
    code: 'm',
    keys: ['mountain', 'city'],
    question: '往山裡跑，還是在城裡晃？',
    a: { label: '⛰️ 山', test: (f) => has(f, 'mountain') && !has(f, 'city') },
    b: { label: '🏙️ 城市', test: (f) => has(f, 'city') && !has(f, 'mountain') },
  },
  {
    axis: 'indoor_outdoor',
    code: 'i',
    keys: ['indoor'],
    question: '待在室內舒舒服服，還是出去曬太陽？',
    a: { label: '🏠 室內', test: (f) => f.values.get('indoor') === 1 },
    b: { label: '🌿 戶外', test: (f) => f.values.get('indoor') === -1 },
  },
  {
    axis: 'quiet_lively',
    code: 'q',
    keys: ['quiet'],
    question: '想要安安靜靜，還是熱熱鬧鬧？',
    a: { label: '🤫 安靜', test: (f) => (f.values.get('quiet') ?? 0) >= 0.6 },
    b: { label: '🎉 熱鬧', test: (f) => (f.values.get('quiet') ?? 0) < 0 },
  },
  {
    axis: 'eat_stroll',
    code: 'e',
    keys: ['food', 'cafe', 'shop', 'walk', 'museum'],
    question: '這天的重點是吃，還是逛？',
    a: { label: '🍜 吃', test: (f) => f.eatShare >= 0.25 },
    b: { label: '🛍️ 逛', test: (f) => f.strollShare >= 0.5 && f.eatCount === 0 },
  },
  {
    axis: 'near_far',
    code: 'n',
    keys: ['near'],
    question: '捷運就到，還是跑遠一點？',
    a: { label: '🚇 近', test: (f) => f.values.get('near') === 1 },
    b: { label: '🚗 遠', test: (f) => f.values.get('near') === -1 && f.maxKm != null && f.maxKm <= 80 },
  },
  {
    axis: 'free_paid',
    code: 'f',
    keys: ['cheap'],
    question: '免費走走，還是花點錢玩個痛快？',
    a: { label: '🆓 免費', test: (f) => f.values.get('cheap') === 1 },
    b: { label: '💳 花錢', test: (f) => f.values.get('cheap') === -1 },
  },
];

export const AXIS_BY_CODE = new Map(AXES.map((a) => [a.code, a]));
export const AXIS_CODES = AXES.map((a) => a.code).join('');

/** 每人喜好 view 的一列（dating_map_taste_person） */
export interface TastePersonRow {
  key: string;
  kind: string;
  raw: number;
  weight: number;
  recent: number;
  evidence_n: number;
  /** 來源 → [正向筆數, 負向筆數]；來源是 vote／like／proposal／feedback／pick／went／swap */
  evidence: Record<string, [number, number]>;
  person_events: number;
  person_sources: Record<string, number>;
  confidence: number;
}

/** PostgREST 回的 numeric 是字串，這裡統一轉數字 */
export function normalizeRows(data: unknown): TastePersonRow[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((r) => {
    const row = r as Record<string, unknown>;
    const key = String(row.key ?? '');
    if (!Object.hasOwn(TRAIT_LABEL, key)) return [];
    return [{
      key,
      kind: String(row.kind ?? ''),
      raw: Number(row.raw) || 0,
      weight: Number(row.weight) || 0,
      recent: Number(row.recent) || 0,
      evidence_n: Number(row.evidence_n) || 0,
      evidence: (row.evidence && typeof row.evidence === 'object' ? row.evidence : {}) as Record<string, [number, number]>,
      person_events: Number(row.person_events) || 0,
      person_sources: (row.person_sources && typeof row.person_sources === 'object' ? row.person_sources : {}) as Record<string, number>,
      confidence: Number(row.confidence) || 0,
    }];
  });
}

/** 正負軸依方向取標籤；分類與場景只有正向 */
export function traitLabel(key: string, weight: number): string {
  const l = TRAIT_LABEL[key];
  if (!l) return key;
  return weight < 0 && l.neg ? l.neg : l.pos;
}

const SOURCE_WORD: Record<string, (n: number) => string> = {
  vote: (n) => `二選一選了 ${n} 次`,
  like: (n) => `按讚 ${n} 個地點`,
  proposal: (n) => `自己提案 ${n} 個`,
  feedback: (n) => `回饋 ${n} 次`,
  swap: (n) => `換掉 ${n} 次`,
  pick: (n) => `按「就去這條」${n} 次`,
  went: (n) => `真的出門 ${n} 次`,
  react: (n) => `按喜歡或收藏 ${n} 次`,
  emoji: (n) => `投表情 ${n} 次`,
};

/** 線索來源的簡稱（偵探報告、網頁偵探卡共用） */
export const SOURCE_SHORT: Record<string, string> = {
  vote: '二選一',
  like: '按讚',
  proposal: '提案',
  feedback: '回饋',
  swap: '換掉',
  pick: '就去這條',
  react: '喜歡收藏',
  went: '出門',
  emoji: '表情',
};

/** 白話線索：只算跟這個方向同邊的，例如「二選一選了 3 次、按讚 1 個地點」 */
export function evidenceText(row: TastePersonRow): string {
  const idx = row.raw >= 0 ? 0 : 1;
  const parts = ['vote', 'like', 'proposal', 'feedback', 'pick', 'react', 'emoji', 'went', 'swap'].flatMap((src) => {
    const n = Number(row.evidence?.[src]?.[idx] ?? 0);
    // 換一個是負向線索：只有在講「不愛」那邊時才算數
    if (src === 'swap' && idx === 0) return [];
    return n > 0 ? [SOURCE_WORD[src](n)] : [];
  });
  return parts.join('、');
}

export const CONFIDENT_EVENTS = 4;
const STRONG_EVENTS = 12;
const TRAIT_MIN = 0.08;

export interface TasteSummary {
  events: number;
  sources: Record<string, number>;
  /** ★☆☆／★★☆／★★★ */
  stars: string;
  /** 線索夠多才下結論 */
  confident: boolean;
  traits: TastePersonRow[];
  trending: TastePersonRow | null;
  dislike: TastePersonRow | null;
  /** 完全沒線索的題目軸，建議玩一局二選一 */
  blind: AxisDef | null;
}

/** 依 weight 排出前幾名特徵：分類與場景只看正向，正負軸兩邊都算 */
export function summarize(rows: TastePersonRow[], top = 3): TasteSummary {
  const events = rows[0]?.person_events ?? 0;
  const sources = rows[0]?.person_sources ?? {};
  const traits = rows
    .filter((r) => r.evidence_n > 0 && (r.kind === 'axis' ? Math.abs(r.weight) : r.weight) >= TRAIT_MIN)
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .slice(0, top);
  const shown = new Set(traits.map((t) => t.key));
  // 最近升溫：30 天內加了至少 1 分（正負軸看絕對值），而且一半以上是最近才出現的
  const trending = rows
    .filter((r) => Math.abs(r.recent) >= 1 && Math.abs(r.recent) * 2 >= Math.abs(r.raw) && (r.kind === 'axis' || r.recent > 0))
    .sort((a, b) => Math.abs(b.recent) - Math.abs(a.recent))[0] ?? null;
  const dislike = rows
    .filter((r) => r.kind !== 'axis' && r.weight <= -0.2 && !shown.has(r.key))
    .sort((a, b) => a.weight - b.weight)[0] ?? null;
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const blind = AXES.find((a) => a.keys.every((k) => (byKey.get(k)?.evidence_n ?? 0) === 0)) ?? null;
  return {
    events,
    sources,
    stars: events >= STRONG_EVENTS ? '★★★' : events >= CONFIDENT_EVENTS ? '★★☆' : '★☆☆',
    confident: events >= CONFIDENT_EVENTS && traits.length > 0,
    traits,
    trending,
    dislike,
    blind,
  };
}

/** 題目順序：線索最少的軸先問（主動補盲點），同分隨機 */
export function axisOrder(rows: TastePersonRow[], random: () => number = Math.random): string {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return AXES.map((a) => ({ a, n: a.keys.reduce((s, k) => s + (byKey.get(k)?.evidence_n ?? 0), 0), r: random() }))
    .sort((x, y) => x.n - y.n || x.r - y.r)
    .map((x) => x.a.code)
    .join('');
}

/** 從 A、B 兩邊各抽一條沒出現過的；有一邊沒得選回 null */
export function pickPair<T extends { guide: GuideRow; features: GuideFeatures }>(
  pool: T[],
  axis: AxisDef,
  used: ReadonlySet<number>,
  random: () => number = Math.random
): { a: T; b: T } | null {
  const fresh = pool.filter((x) => !used.has(x.guide.id));
  const sides = (items: T[]) => ({
    a: items.filter((x) => axis.a.test(x.features)),
    b: items.filter((x) => axis.b.test(x.features) && !axis.a.test(x.features)),
  });
  // 除了問近或遠，盡量出一日來回得了的（60 公里內），才不會拿嘉義跟台北比
  const local = sides(fresh.filter((x) => x.features.maxKm != null && x.features.maxKm <= LOCAL_KM));
  const { a: aSide, b: bSide } = axis.axis !== 'near_far' && local.a.length && local.b.length ? local : sides(fresh);
  if (!aSide.length || !bSide.length) return null;
  const a = aSide[Math.floor(random() * aSide.length)];
  const bPool = bSide.filter((x) => x.guide.id !== a.guide.id);
  if (!bPool.length) return null;
  return { a, b: bPool[Math.floor(random() * bPool.length)] };
}

/** 依這人的喜好算一條懶人包合不合：有值的 key 取 特徵值 × weight 平均，介於 −1 到 1 */
export function personGuideTaste(f: GuideFeatures, weights: ReadonlyMap<string, number>): number {
  if (!weights.size) return 0;
  let sum = 0;
  let n = 0;
  for (const [k, v] of f.values) {
    if (!v) continue;
    sum += v * (weights.get(k) ?? 0);
    n++;
  }
  return n ? Math.max(-1, Math.min(1, sum / n)) : 0;
}

/** 卡片上的一行：「🕵️ 寶寶最近偏好：⛰️ 山・☕ 咖啡甜點」；線索不夠回 null */
export function tasteHintLine(rows: TastePersonRow[], name: string, f?: GuideFeatures): string | null {
  const s = summarize(rows, 2);
  if (!s.confident) return null;
  const labels = s.traits.map((t) => traitLabel(t.key, t.weight));
  const hit = f
    ? s.traits.filter((t) => {
        const v = f.values.get(t.key) ?? 0;
        return v !== 0 && Math.sign(v) === Math.sign(t.weight);
      }).map((t) => traitLabel(t.key, t.weight))
    : [];
  return `🕵️ ${name}最近偏好：${labels.join('・')}${hit.length ? `（這條有${hit.join('、')}）` : ''}`;
}

/** 依兩邊選擇組一個偵探結論的「人設」，例如「山系 × 安靜派」 */
export function persona(sides: string[]): string {
  const words = sides.slice(0, 2).map((s, i) => `${s.replace(/^\S+\s/, '')}${i === 0 ? '系' : '派'}`);
  return words.join(' × ');
}

export const displayName = (person: string) => (person === '小黃' ? '寶寶' : person);

/** 一個人的喜好：key → weight，confidence 是 dating_map_taste_person 的可信度（0–1） */
export interface PersonTaste {
  person: string;
  weights: ReadonlyMap<string, number>;
  confidence: number;
}

/**
 * 兩人都喜歡：trust × 最低分 + (1 − trust) × 依 confidence 加權平均，trust＝線索較少那人 ÷ 較多那人的 confidence。
 * 一人線索很少時主要看另一人；兩人線索都夠時看比較不喜歡的那位。跟 SQL view dating_map_taste 的 weight 同一套
 */
export function pairScore(scores: { score: number; confidence: number }[]): number {
  const known = scores.filter((s) => s.confidence > 0 && Number.isFinite(s.score));
  if (!known.length) return 0;
  const sumC = known.reduce((t, s) => t + s.confidence, 0);
  const mean = known.reduce((t, s) => t + s.score * s.confidence, 0) / sumC;
  if (known.length === 1) return mean;
  const lo = Math.min(...known.map((s) => s.score));
  const cs = known.map((s) => s.confidence);
  const trust = Math.min(...cs) / Math.max(...cs);
  return trust * lo + (1 - trust) * mean;
}

/** 一條懶人包對兩人合起來的喜好分數，介於 −1 到 1；沒有人有線索回 0 */
export function pairGuideTaste(f: GuideFeatures, people: readonly PersonTaste[]): number {
  return pairScore(people.map((p) => ({ score: personGuideTaste(f, p.weights), confidence: p.confidence })));
}

/** dating_map_taste_context 的一列：weight 已經依線索件數跟整體混過 */
export interface ContextRow {
  person: string;
  dim: string;
  ctx: string;
  key: string;
  weight: number;
}

export type ContextPick = { dim: 'season' | 'daytype' | 'weather'; ctx: string };

/**
 * 某個情境下的 key → weight：每個要看的情境有列就用那列，沒有就用整體 weight，再把幾個情境平均。
 * 例如冬天＋假日：冬天出遊學到的、假日出遊學到的各算一次取平均；兩邊都沒資料就是整體
 */
export function contextWeights(
  overall: ReadonlyMap<string, number>,
  rows: readonly ContextRow[],
  person: string,
  picks: readonly ContextPick[]
): Map<string, number> {
  if (!picks.length) return new Map(overall);
  const byCtx = new Map<string, number>();
  for (const r of rows) {
    if (r.person === person) byCtx.set(`${r.dim}|${r.ctx}|${r.key}`, r.weight);
  }
  const keys = new Set([...overall.keys(), ...rows.filter((r) => r.person === person).map((r) => r.key)]);
  const out = new Map<string, number>();
  for (const k of keys) {
    let sum = 0;
    for (const p of picks) sum += byCtx.get(`${p.dim}|${p.ctx}|${k}`) ?? overall.get(k) ?? 0;
    out.set(k, sum / picks.length);
  }
  return out;
}

/** 台北日期 → 季節（同 suggest.ts MONTH_SEASON 與 SQL）與平日／假日 */
const SEASON_OF_MONTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
export function dateContext(date: string): ContextPick[] {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return [];
  const dow = d.getUTCDay();
  return [
    { dim: 'season', ctx: SEASON_OF_MONTH[d.getUTCMonth()] },
    { dim: 'daytype', ctx: dow === 0 || dow === 6 ? 'weekend' : 'weekday' },
  ];
}

/** PostgREST 回的情境列轉成數字；不認得的 key 丟掉 */
export function normalizeContextRows(data: unknown): ContextRow[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((r) => {
    const row = r as Record<string, unknown>;
    const key = String(row.key ?? '');
    const weight = Number(row.weight);
    if (!Object.hasOwn(TRAIT_LABEL, key) || !Number.isFinite(weight)) return [];
    return [{ person: String(row.person ?? ''), dim: String(row.dim ?? ''), ctx: String(row.ctx ?? ''), key, weight }];
  });
}

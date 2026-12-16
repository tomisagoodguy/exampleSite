/**
 * 😀 表情投票的純邏輯：地點除了原本的 ❤️（liked_by）以外，每個人可以再按一個表情：
 * 🔥 超想去、💸 太貴、👎 不要。存在 dating_map_places.reactions（jsonb，{ 名字: 'fire' | 'pricey' | 'nope' }），
 * 寫入走 RPC dating_map_set_reaction（同一個表情再按一次就取消）。
 *
 * 規則只有這一份，LINE（suggest、dayplan、food、nearby、rain、tripplan）與網頁（pairtaste、tripplanner、ui）都 import：
 * - 任何一個人按 👎 的地點，之後不推：去哪玩／每日推播／排一天／長假規劃器不挑有它的路線，找吃的、盲抽、附近有什麼、雨天備案不列它
 * - 🔥 讓有它的路線加分（FIRE_BOOST），💸 稍微扣分，省錢月份扣多一點
 * - 兩個人都 ❤️ 或 🔥 同一個地點＝「💞 你們都想去」（只在回覆裡說，不另外推播）
 * 不連網、不用 Deno 全域，網頁直接 import。
 */

export type Reaction = 'fire' | 'pricey' | 'nope';
export type Reactions = Record<string, Reaction>;

export const REACTION_KEYS: readonly Reaction[] = ['fire', 'pricey', 'nope'];

export const REACTION_INFO: Record<Reaction, { emoji: string; label: string }> = {
  fire: { emoji: '🔥', label: '超想去' },
  pricey: { emoji: '💸', label: '太貴' },
  nope: { emoji: '👎', label: '不要' },
};

/** 有 🔥 的路線加分（比想做清單的 1 小，約 1.8 倍機率） */
export const FIRE_BOOST = 0.6;
/** 有 💸 的路線扣分；省錢月份另外再扣 PRICEY_THRIFTY_PENALTY */
export const PRICEY_PENALTY = 0.3;
export const PRICEY_THRIFTY_PENALTY = 0.5;

export interface Reactable {
  reactions?: unknown;
  liked_by?: string[] | null;
}

export const isReaction = (v: unknown): v is Reaction => typeof v === 'string' && (REACTION_KEYS as readonly string[]).includes(v);

/** 資料庫來的 jsonb 整理成乾淨的 { 名字: 表情 }；名字 1–40 字，不認得的值丟掉 */
export function reactionsOf(p: Reactable | null | undefined): Reactions {
  const raw = p?.reactions;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Reactions = {};
  for (const [who, r] of Object.entries(raw as Record<string, unknown>)) {
    const name = who.trim();
    if (name && Array.from(name).length <= 40 && isReaction(r)) out[name] = r;
  }
  return out;
}

/** 按了這個表情的人 */
export const whoReacted = (p: Reactable | null | undefined, r: Reaction): string[] =>
  Object.entries(reactionsOf(p))
    .filter(([, v]) => v === r)
    .map(([who]) => who);

/** 有人按 👎：之後不推 */
export const isNoped = (p: Reactable | null | undefined): boolean => whoReacted(p, 'nope').length > 0;
export const isFired = (p: Reactable | null | undefined): boolean => whoReacted(p, 'fire').length > 0;
export const isPricey = (p: Reactable | null | undefined): boolean => whoReacted(p, 'pricey').length > 0;

/** 同一個表情再按一次＝取消；按別的＝換成那個（每人一個表情） */
export function toggleReaction(current: Reactions, person: string, r: Reaction): Reactions {
  const next = { ...current };
  if (next[person] === r) delete next[person];
  else next[person] = r;
  return next;
}

/** 想去的人：❤️ 或 🔥，按了 👎 的不算 */
export function wanters(p: Reactable | null | undefined): string[] {
  const rx = reactionsOf(p);
  const set = new Set<string>([...(p?.liked_by ?? []).map((x) => x.trim()).filter(Boolean), ...whoReacted(p, 'fire')]);
  for (const [who, r] of Object.entries(rx)) if (r === 'nope') set.delete(who);
  return [...set];
}

/** 兩個人（people 裡的每一位）都 ❤️ 或 🔥 */
export function bothWant(p: Reactable | null | undefined, people: readonly string[]): boolean {
  if (people.length < 2) return false;
  const w = new Set(wanters(p));
  return people.every((x) => w.has(x));
}

/** 一行摘要，例如「🔥 阿康・👎 小黃」；沒人按回空字串 */
export function reactionSummary(p: Reactable | null | undefined): string {
  const rx = reactionsOf(p);
  return REACTION_KEYS.flatMap((r) => {
    const who = Object.entries(rx).filter(([, v]) => v === r).map(([w]) => w);
    return who.length ? [`${REACTION_INFO[r].emoji} ${who.join('、')}`] : [];
  }).join('・');
}

interface StopLike {
  place: (Reactable & { name?: string }) | null;
}

/** 路線裡有被 👎 的站 */
export const guideHasNope = (g: { stops: StopLike[] }): boolean => g.stops.some((s) => isNoped(s.place));
export const nopedStops = (g: { stops: StopLike[] }): string[] =>
  g.stops.flatMap((s) => (s.place && isNoped(s.place) ? [s.place.name ?? ''] : [])).filter(Boolean);

/** 表情對路線排序分數的影響：有 🔥 加分、有 💸 扣分（省錢月份多扣）；👎 的路線由呼叫端直接排除 */
export function reactionScore(g: { stops: StopLike[] }, thrifty = false): number {
  const places = g.stops.map((s) => s.place);
  const fire = places.some((p) => isFired(p) && !isNoped(p));
  const pricey = places.some((p) => isPricey(p));
  return (fire ? FIRE_BOOST : 0) - (pricey ? PRICEY_PENALTY + (thrifty ? PRICEY_THRIFTY_PENALTY : 0) : 0);
}

/** 地點清單去掉被 👎 的 */
export const withoutNoped = <T extends Reactable>(list: T[]): T[] => list.filter((p) => !isNoped(p));

// ─── LINE 指令 ───

/** 「超想去 XX」「太貴 XX」「不要 XX」與 🔥／💸／👎 開頭；名稱 1–40 字 */
const COMMANDS: [RegExp, Reaction][] = [
  [/^(?:🔥|超想去|超級想去|好想去)\s*(.+)$/u, 'fire'],
  [/^(?:💸|太貴了?)\s*(.+)$/u, 'pricey'],
  // 「不要」後面要空一格（「不要 九份」）；「不要吃辣」這種聊天句不算
  [/^(?:👎\s*|不要去\s*|不要[\s:：]+)(.+)$/u, 'nope'],
];

export function parseReactionCommand(text: string): { r: Reaction; q: string } | null {
  const t = text.trim();
  if (t.includes('\n')) return null;
  for (const [re, r] of COMMANDS) {
    const m = re.exec(t);
    if (!m) continue;
    const q = m[1].trim().replace(/^[:：]\s*/, '');
    // 「不要了」「太貴了吧」這種聊天句不算；名稱至少兩個字、最多 40 字，不能是金額（「太貴 300」是記帳）
    if (Array.from(q).length < 2 || Array.from(q).length > 40) return null;
    if (/^[\d\s.,元塊$]+$/.test(q) || /\s[\d,+]+$/.test(q)) return null;
    if (/^(?:了|啦|吧|啊|喔|哦|耶|欸)/.test(q)) return null;
    return { r, q };
  }
  return null;
}

/** LINE 按鈕：{ s: 'rx', r, id }（id 是地點） */
export interface ReactionStep {
  s: 'rx';
  r: Reaction;
  id: number;
}

export const isReactionStep = (v: unknown): v is ReactionStep => {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  return d.s === 'rx' && isReaction(d.r) && Number.isInteger(d.id) && (d.id as number) > 0;
};

/** 按完表情的回覆文字（LINE 與網頁 toast 共用） */
export function reactionReplyText(
  name: string,
  person: string,
  r: Reaction,
  after: Reactable,
  people: readonly string[],
): string {
  const mine = reactionsOf(after)[person];
  const info = REACTION_INFO[r];
  if (mine !== r) return `已取消 ${info.emoji} ${name}`;
  const lines = [`${info.emoji} ${info.label}：${name}`];
  if (r === 'nope') lines.push('之後去哪玩、排行程、找吃的都不會再推它，改主意再按一次 👎 就取消');
  if (r === 'pricey') lines.push('有它的路線會排後面一點，省錢的月份更少推');
  if (r === 'fire') lines.push('有它的路線會更常推');
  if (r === 'fire' && bothWant(after, people)) lines.push('💞 你們都想去！排個日子吧');
  const other = reactionSummary(after);
  if (other) lines.push(`目前：${other}`);
  return lines.join('\n');
}

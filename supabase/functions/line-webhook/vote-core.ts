/**
 * 🗳️ 意見不同時投票的純邏輯：資料格式（= SQL dating_map_vote_json）、postback、文字。
 * LINE（vote.ts、cards.ts）與網頁（src/apps/adventure-map/vote.ts）都 import 這支，所以只能 import type。
 * 規則在 SQL（dating_map_vote_start／dating_map_vote_cast）：兩人各拿最想去的一條（📌 優先、再看最近按的），
 * 兩個人都投了才決定；選一樣就去那條，不一樣聽「輪到的人」，決定後換對方
 */

export type Choice = 'a' | 'b';

export interface VoteState {
  ok: true;
  id: number;
  target_date: string;
  status: 'open' | 'decided' | 'cancelled';
  option_a: number;
  option_b: number;
  a_title: string;
  b_title: string;
  a_by: string | null;
  b_by: string | null;
  votes: Record<string, Choice>;
  winner: number | null;
  winner_title: string | null;
  decided_how: 'agree' | 'turn' | null;
  turn_person: string | null;
  next_turn: string;
  people: string[];
  created_by: string | null;
  created_at: string;
  decided_at: string | null;
  existing?: boolean;
  already?: boolean;
}

export type VoteStart =
  | VoteState
  | { ok: false; reason: 'both_want'; guide_id: number; title: string }
  | { ok: false; reason: 'need_both'; missing: string[] };

/** 名字怎麼叫（LINE 把小黃叫寶寶）；網頁傳 x => x */
export type NameOf = (name: string) => string;

export const VOTE_PREFIX = 'vt:';

export const encodeVote = (id: number, choice: Choice) => `${VOTE_PREFIX}${id}:${choice}`;

export function decodeVote(raw: string): { id: number; choice: Choice } | null {
  const m = /^vt:(\d{1,12}):([ab])$/.exec(raw);
  return m ? { id: Number(m[1]), choice: m[2] as Choice } : null;
}

export const optionTitle = (v: VoteState, c: Choice) => (c === 'a' ? v.a_title : v.b_title);
export const optionBy = (v: VoteState, c: Choice) => (c === 'a' ? v.a_by : v.b_by);

const dayText = (date: string) => {
  const w = ['日', '一', '二', '三', '四', '五', '六'][new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${w}）`;
};

/** 規則一句話：不一樣時聽誰的 */
export function ruleText(v: VoteState, nameOf: NameOf): string {
  return `兩個人都按了才開票；選一樣就去那條，不一樣這次聽${nameOf(v.next_turn)}的，下次換另一個人`;
}

/** 誰投了誰還沒投 */
export function waitingText(v: VoteState, nameOf: NameOf): string {
  const left = v.people.filter((p) => !v.votes[p]);
  if (!left.length) return '兩個人都投了';
  const done = v.people.filter((p) => v.votes[p]);
  return `${done.length ? `${done.map(nameOf).join('、')}投好了，` : ''}等${left.map(nameOf).join('、')}投`;
}

/** 決定後的結果 */
export function resultText(v: VoteState, nameOf: NameOf): string {
  if (v.status === 'cancelled') return `🗳️ ${dayText(v.target_date)} 這輪投票取消了`;
  if (v.status !== 'decided' || !v.winner_title) return `🗳️ ${dayText(v.target_date)} 去哪：${waitingText(v, nameOf)}`;
  const how = v.decided_how === 'agree'
    ? '兩個人選一樣 🎉'
    : `選得不一樣，這次聽${nameOf(v.turn_person ?? '')}的，下次換${nameOf(v.people.find((p) => p !== v.turn_person) ?? '')}`;
  return `🗳️ ${dayText(v.target_date)} 就去「${v.winner_title}」\n${how}`;
}

/** 開不了票的原因 */
export function startFailText(s: Exclude<VoteStart, VoteState>, nameOf: NameOf): string {
  if (s.reason === 'both_want') return `💞 不用投了，你們都想去「${s.title}」`;
  return `🗳️ 還開不了票：${s.missing.map(nameOf).join('、')}最近 30 天還沒按過 ❤️ 或 📌 的路線，先到「去哪玩」挑一條想去的`;
}

/**
 * 🕵️ 寶寶的偏好偵探：「二選一」小遊戲（冷啟動蒐集線索）與「寶寶喜歡什麼」報告。
 * 純邏輯在 taste.ts，卡片排版在 cards.ts；這裡負責查資料、寫票、串流程
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { duelMessage, type DuelOption, type Message } from './cards.ts';
import { DETECTIVE_PERSON, fetchGamePool, type GuideRow } from './suggest.ts';
import {
  AXIS_BY_CODE,
  axisOrder,
  displayName,
  evidenceText,
  guideFeatures,
  normalizeRows,
  persona,
  pickPair,
  summarize,
  traitLabel,
  type AxisDef,
  type GuideFeatures,
  type TastePersonRow,
} from './taste.ts';

export const ROUNDS = 5;
const POSTBACK_MAX = 300;
/** postback 裡記得的已出現懶人包；5 題最多 10 條 */
const USED_MAX = 12;
const PREFIX = 'td:';
/** td:<局號>:<第幾題>:<這題的軸＋之後要問的軸>:<贏>:<輸>:<出現過的懶人包> ；贏輸都是 0 代表跳過 */
const DUEL_DATA = /^td:([a-z0-9]{6}):([1-9]):([mieqnf]{1,6}):(\d{1,9}):(\d{1,9}):([\d,]{0,160})$/;

const SOURCE_SHORT: Record<string, string> = { vote: '二選一', like: '按讚', proposal: '提案', feedback: '回饋', swap: '換掉' };

export interface DetectiveReply {
  message: Message;
  /** Quick Reply 的文字按鈕（text 要跟 parse.ts 的 COMMANDS 一致） */
  say: { label: string; text: string }[];
}

interface PoolItem {
  guide: GuideRow;
  features: GuideFeatures;
}

interface DuelState {
  game: string;
  round: number;
  queue: string;
  winner: number;
  loser: number;
  used: number[];
}

const PLAY_AGAIN = { label: '🕵️ 再玩一局', text: '二選一' };
const PLAY = { label: '🕵️ 玩二選一', text: '二選一' };
const GO = { label: '🗺️ 去哪玩', text: '去哪玩' };

export const isDuelData = (raw: string) => raw.startsWith(PREFIX);

function parseDuel(raw: string): DuelState | null {
  const m = DUEL_DATA.exec(raw);
  if (!m) return null;
  const used = m[6] ? m[6].split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  return { game: m[1], round: Number(m[2]), queue: m[3], winner: Number(m[4]), loser: Number(m[5]), used };
}

function newGameId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

const text = (value: string): Message => ({ type: 'text', text: value });

/** 讀某人的喜好列；失敗回 null（呼叫端決定要不要說讀不到） */
export async function fetchPersonRows(db: SupabaseClient, person: string): Promise<TastePersonRow[] | null> {
  try {
    const { data, error } = await db
      .from('dating_map_taste_person')
      .select('key,kind,raw,weight,recent,evidence_n,evidence,person_events,person_sources,confidence')
      .eq('person', person);
    if (error) {
      console.error('[line-webhook] 偏好偵探查詢失敗', error.message);
      return null;
    }
    return normalizeRows(data);
  } catch (err) {
    console.error('[line-webhook] 偏好偵探查詢例外', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

async function loadPool(db: SupabaseClient): Promise<PoolItem[]> {
  return (await fetchGamePool(db)).map((guide) => ({ guide, features: guideFeatures(guide) }));
}

function detailOf(g: GuideRow): string {
  const stops = g.stops.map((s) => s.label).filter(Boolean).slice(0, 3).join(' → ');
  return stops || g.summary || '';
}

function encode(state: Omit<DuelState, 'used'> & { used: number[] }): string {
  let used = state.used.slice(-USED_MAX);
  let data = '';
  // 一定要在 LINE 的 300 字元內；超過就少記幾條出現過的
  while (true) {
    data = `${PREFIX}${state.game}:${state.round}:${state.queue}:${state.winner}:${state.loser}:${used.join(',')}`;
    if (data.length <= POSTBACK_MAX || !used.length) return data;
    used = used.slice(1);
  }
}

/** 依佇列找下一個有題目可出的軸；都出不了回 null */
function nextCard(pool: PoolItem[], who: string, game: string, round: number, queue: string, used: number[]): Message | null {
  const usedSet = new Set(used);
  for (let i = 0; i < queue.length; i++) {
    const axis = AXIS_BY_CODE.get(queue[i]);
    if (!axis) continue;
    const pair = pickPair(pool, axis, usedSet);
    if (!pair) continue;
    const q = queue[i] + queue.slice(i + 1);
    const nextUsed = [...used, pair.a.guide.id, pair.b.guide.id];
    const base = { game, round, queue: q, used: nextUsed };
    const side = (p: PoolItem, label: string, other: PoolItem): DuelOption => ({
      side: label,
      title: p.guide.title,
      detail: detailOf(p.guide),
      data: encode({ ...base, winner: p.guide.id, loser: other.guide.id }),
    });
    return duelMessage({
      round,
      total: ROUNDS,
      who,
      question: axis.question,
      a: side(pair.a, axis.a.label, pair.b),
      b: side(pair.b, axis.b.label, pair.a),
      skip: encode({ ...base, winner: 0, loser: 0 }),
    });
  }
  return null;
}

/** 「二選一」：線索最少的軸先問，開一局新的 */
export async function startDuel(db: SupabaseClient, actor: string): Promise<DetectiveReply> {
  const [rows, pool] = await Promise.all([fetchPersonRows(db, actor), loadPool(db)]);
  const card = nextCard(pool, displayName(actor), newGameId(), 1, axisOrder(rows ?? []), []);
  if (!card) return { message: text('懶人包不夠出題，偵探先休息一下 😴'), say: [GO] };
  return { message: card, say: [] };
}

/** 按下「選這個」或「都不太想」：記票（同局同題重按會覆寫），再出下一題或下結論 */
export async function answerDuel(db: SupabaseClient, pass: string, actor: string, raw: string): Promise<DetectiveReply | null> {
  const st = parseDuel(raw);
  if (!st) return null;
  const axis = AXIS_BY_CODE.get(st.queue[0]);
  if (!axis) return null;

  if (st.winner > 0 && st.loser > 0) {
    const { error } = await db.rpc('dating_map_taste_vote', {
      p_passphrase: pass,
      p_person: actor,
      p_game_id: st.game,
      p_round: st.round,
      p_axis: axis.axis,
      p_winner: st.winner,
      p_loser: st.loser,
      p_source: 'line',
    });
    if (error) {
      console.error('[line-webhook] 二選一記票失敗', error.message);
      return { message: text('沒記到，等一下再按一次'), say: [] };
    }
  }

  const pool = await loadPool(db);
  const rest = st.queue.slice(1);
  if (st.round < ROUNDS && rest) {
    const card = nextCard(pool, displayName(actor), st.game, st.round + 1, rest, st.used);
    if (card) return { message: card, say: [] };
  }
  return await conclude(db, actor, st.game, pool);
}

/** 這一局選了哪一邊：贏的那條符合 A 就是 A，不然是 B */
function sideOf(axis: AxisDef, f: GuideFeatures | undefined): string | null {
  if (!f) return null;
  if (axis.a.test(f)) return axis.a.label;
  if (axis.b.test(f)) return axis.b.label;
  return null;
}

async function conclude(db: SupabaseClient, actor: string, game: string, pool: PoolItem[]): Promise<DetectiveReply> {
  const name = displayName(actor);
  const reportText = actor === DETECTIVE_PERSON ? '寶寶喜歡什麼' : '我喜歡什麼';
  const say = [PLAY_AGAIN, GO, { label: '🔎 看偵探報告', text: reportText }];

  const { data, error } = await db
    .from('dating_map_taste_votes')
    .select('round,axis,winner_guide_id')
    .eq('person', actor)
    .eq('game_id', game)
    .order('round');
  if (error) console.error('[line-webhook] 讀這局選擇失敗', error.message);

  const features = new Map(pool.map((p) => [p.guide.id, p.features]));
  const sides = ((data ?? []) as { axis: string; winner_guide_id: number }[]).flatMap((v) => {
    const axis = [...AXIS_BY_CODE.values()].find((a) => a.axis === v.axis);
    const side = axis && sideOf(axis, features.get(v.winner_guide_id));
    return side ? [side] : [];
  });

  if (!sides.length) {
    return { message: text('🕵️ 這局都跳過了，偵探什麼都沒問到 😶\n改天想玩再傳「二選一」'), say };
  }

  const rows = (await fetchPersonRows(db, actor)) ?? [];
  const s = summarize(rows, 2);
  const lines = [
    '🕵️ 偵探結論',
    `${name}這局選了：${sides.join('、')}`,
    ...(sides.length >= 2 ? [`→ 根據線索，${name}是「${persona(sides)}」`] : []),
    ...(s.traits.length ? [`整體看起來最明顯：${s.traits.map((t) => traitLabel(t.key, t.weight)).join('・')}（線索 ${s.events} 條）`] : []),
    '記下來了，之後「去哪玩」會參考 ✨',
  ];
  return { message: text(lines.join('\n')), say };
}

/** 「寶寶喜歡什麼」／「偏好偵探」／「我喜歡什麼」：偵探風格的短報告 */
export async function tasteReport(db: SupabaseClient, target: string, actor: string): Promise<DetectiveReply> {
  const name = displayName(target);
  const rows = await fetchPersonRows(db, target);
  if (rows == null) {
    return { message: text('🕵️ 偵探的檔案櫃暫時打不開，等一下再問我'), say: [GO] };
  }
  const s = summarize(rows);
  const askSelf = target !== actor ? `\n（請${name}自己傳「二選一」給我，選的才算${name}的）` : '';
  const head = `🕵️ 偏好偵探報告：${name}`;

  if (!s.confident) {
    const hint = s.traits.length
      ? `\n目前隱約看到：${traitLabel(s.traits[0].key, s.traits[0].weight)}${evidenceText(s.traits[0]) ? `（${evidenceText(s.traits[0])}）` : ''}`
      : '';
    return {
      message: text(
        `${head}\n線索只有 ${s.events} 條，偵探還不敢下結論 🧐${hint}\n\n玩一局「二選一」（5 題、大概 1 分鐘）就能多 5 條線索${askSelf}`
      ),
      say: [PLAY, GO],
    };
  }

  const srcText = Object.entries(s.sources)
    .filter(([, n]) => n > 0)
    .map(([src, n]) => `${SOURCE_SHORT[src] ?? src} ${n}`)
    .join('・');
  const marks = ['①', '②', '③'];
  const lines = [
    head,
    `線索 ${s.events} 條（${srcText}）　可信度 ${s.stars}`,
    '',
    ...s.traits.map((t, i) => {
      const ev = evidenceText(t);
      return `${marks[i]} ${traitLabel(t.key, t.weight)}${ev ? ` — ${ev}` : ''}`;
    }),
  ];
  if (s.trending) lines.push(`📈 最近升溫：${traitLabel(s.trending.key, s.trending.recent)}`);
  if (s.dislike) lines.push(`🙅 比較不愛：${traitLabel(s.dislike.key, 1)}`);
  if (s.blind) lines.push(`🙈 盲點：還不知道「${s.blind.a.label} vs ${s.blind.b.label}」，玩一局二選一就知道${askSelf}`);
  return { message: text(lines.join('\n')), say: [PLAY, GO] };
}

/**
 * 一起想做清單：就是網站的「提案中」（status proposed）＋排進行程的（confirmed）。
 * LINE 傳「想去 XX」把地點移進提案中並按 👍；「去過 XX」標成去過（done），網站的成就會跟著解鎖。
 * 寫入一律走網頁同一組 RPC（dating_map_update／dating_map_toggle_like／dating_map_propose／dating_map_reset_to_idea），不另開資料表。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { REACTION_INFO, REACTION_KEYS, reactionReplyText, reactionSummary, type Reaction, type ReactionStep } from './reactions.ts';

export type WishAction = 'add' | 'done' | 'drop';

/** 指令或按鈕：a 動作、q 使用者打的名稱、id 從候選按鈕選定的地點、nw 1＝不比對、直接新增 q */
export interface WishStep {
  s: 'wish';
  a: WishAction;
  q?: string;
  id?: number;
  nw?: 1;
}

export interface WishPlace {
  id: number;
  name: string;
  category: string;
  status: 'idea' | 'proposed' | 'confirmed' | 'done';
  liked_by: string[] | null;
  proposed_by: string | null;
  area: string | null;
  visit_date: string | null;
  note: string | null;
  /** 😀 表情投票 { 名字: fire | pricey | nope }（reactions.ts） */
  reactions?: unknown;
}

export interface WishButton {
  label: string;
  data: WishStep | ReactionStep;
}

export interface WishReply {
  text: string;
  buttons: WishButton[];
}

export const NAME_MAX = 40;
const CANDIDATES_MAX = 8;
const LIST_MAX = 15;
const SEARCH_LIMIT = 30;
const SELECT = 'id,name,category,status,liked_by,proposed_by,area,visit_date,note,reactions';
const WISH_STATUS = ['proposed', 'confirmed'];
const LINE_MARK = '📱 從 LINE 加的';

/** 新點子沒有地址，只能從名稱猜分類；猜不到當成體驗玩樂，網站上可以改 */
const CATEGORY_GUESS: [RegExp, string][] = [
  [/咖啡|甜點|蛋糕|冰|茶|cafe|coffee/i, 'cafe'],
  [/住|飯店|民宿|旅館|露營|酒店|villa/i, 'stay'],
  [/展|博物館|美術館|藝術|廟|宮|寺|教堂|書店|圖書館|故居/, 'museum'],
  [/步道|古道|登山|爬山|山|海|湖|瀑布|溪|沙灘|海灘|看夕陽|看日出|賞花|花海|農場|森林/, 'scenery'],
  [/夜市|吃|餐|麵|飯|火鍋|燒肉|拉麵|小吃|早午餐|酒吧|居酒屋/, 'food'],
  [/老街|商圈|市集|逛|百貨|outlet/i, 'shop'],
  [/公園|散步|河濱|騎腳踏車/, 'walk'],
];

export function guessCategory(name: string): string {
  return CATEGORY_GUESS.find(([re]) => re.test(name))?.[1] ?? 'diy';
}

export const isWishStep = (v: unknown): v is WishStep => {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  if (d.s !== 'wish' || !['add', 'done', 'drop'].includes(String(d.a))) return false;
  if (d.id !== undefined && !(Number.isInteger(d.id) && (d.id as number) > 0)) return false;
  if (d.q !== undefined && !(typeof d.q === 'string' && d.q.length > 0 && Array.from(d.q).length <= NAME_MAX)) return false;
  if (d.nw !== undefined && d.nw !== 1) return false;
  return d.id !== undefined || d.q !== undefined;
};

/** 名稱比對：去掉空白、全形半形與「台／臺」差異再比 */
export const normalize = (s: string) =>
  s.normalize('NFKC').replace(/\s+/g, '').replaceAll('臺', '台').toLowerCase();

/** 完全相同排最前，再來是開頭相同、名稱短的；已在清單的排前面 */
export function rankMatches(query: string, places: WishPlace[]): WishPlace[] {
  const q = normalize(query);
  const score = (p: WishPlace) => {
    const n = normalize(p.name);
    return (n === q ? 0 : n.startsWith(q) ? 1 : 2) * 1000 + (WISH_STATUS.includes(p.status) ? 0 : 100) + n.length;
  };
  return places.filter((p) => normalize(p.name).includes(q) || q.includes(normalize(p.name))).sort((a, b) => score(a) - score(b));
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const areaText = (p: WishPlace) => (p.area ? p.area.slice(0, 3) : '');
const label = (p: WishPlace) => [p.name, areaText(p)].filter(Boolean).join('・');
const people = (p: WishPlace) => {
  const who = p.liked_by?.length ? `👍 ${p.liked_by.join('、')}` : p.proposed_by ? `🙋 ${p.proposed_by}` : '';
  return [who, reactionSummary(p)].filter(Boolean).join('　');
};

export async function search(db: SupabaseClient, query: string): Promise<WishPlace[]> {
  const q = query.trim();
  const { data, error } = await db
    .from('dating_map_places')
    .select(SELECT)
    .ilike('name', `%${escapeLike(q)}%`)
    .limit(SEARCH_LIMIT);
  if (error) throw error;
  const found = (data ?? []) as WishPlace[];
  // 打得比地點名長（「想去 九份老街走走」）時 ilike 對不到，改用前兩個字撈一批，再留名稱被包含在裡面的
  if (found.length || Array.from(q).length < 4) return rankMatches(q, found);
  const head = Array.from(q).slice(0, 2).join('');
  const { data: more, error: err2 } = await db
    .from('dating_map_places')
    .select(SELECT)
    .ilike('name', `%${escapeLike(head)}%`)
    .limit(SEARCH_LIMIT * 3);
  if (err2) throw err2;
  return rankMatches(q, (more ?? []) as WishPlace[]);
}

async function byId(db: SupabaseClient, id: number): Promise<WishPlace | null> {
  const { data, error } = await db.from('dating_map_places').select(SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as WishPlace | null) ?? null;
}

/** 已經按過就不再按，toggle 會把讚拿掉 */
export async function ensureLike(db: SupabaseClient, pass: string, place: WishPlace, actor: string): Promise<void> {
  if (place.liked_by?.includes(actor)) return;
  const { error } = await db.rpc('dating_map_toggle_like', { p_passphrase: pass, p_id: place.id, p_identity: actor });
  if (error) throw error;
}

function pickButtons(a: WishAction, query: string, matches: WishPlace[], allowNew: boolean): WishButton[] {
  const buttons: WishButton[] = matches.slice(0, CANDIDATES_MAX).map((p) => ({ label: label(p), data: { s: 'wish', a, id: p.id } }));
  if (allowNew) buttons.push({ label: `➕ 新增「${query}」`, data: { s: 'wish', a, q: query, nw: 1 } });
  return buttons;
}

/** 對到唯一一筆（或名稱完全相同）才直接做，不然列出候選讓人按 */
export function decide(query: string, matches: WishPlace[]): WishPlace | 'ask' | null {
  if (!matches.length) return null;
  const q = normalize(query);
  const exact = matches.filter((p) => normalize(p.name) === q);
  if (exact.length === 1) return exact[0];
  return matches.length === 1 ? matches[0] : 'ask';
}

async function addWish(db: SupabaseClient, pass: string, actor: string, step: WishStep): Promise<WishReply> {
  let place: WishPlace | null = null;
  if (step.id) {
    place = await byId(db, step.id);
    if (!place) return { text: '這個地點已經從網站刪掉了', buttons: [] };
  } else if (!step.nw) {
    const matches = await search(db, step.q!);
    const picked = decide(step.q!, matches);
    if (picked === 'ask') {
      return {
        text: `📝 找到好幾個「${step.q}」，是哪一個？\n都不是就按最後一個新增`,
        buttons: pickButtons('add', step.q!, matches, true),
      };
    }
    place = picked;
    // 網站上沒有：先問一聲再新增，聊天時順口說的「想去吃飯」才不會變成一筆
    if (!place) {
      return {
        text: `📝 網站上還沒有「${step.q}」，要加進想做清單嗎？`,
        buttons: [{ label: `➕ 加進清單：${step.q}`, data: { s: 'wish', a: 'add', q: step.q, nw: 1 } }],
      };
    }
  }

  if (!place) {
    const name = step.q!.trim();
    const { data, error } = await db.rpc('dating_map_propose', {
      p_passphrase: pass,
      p_name: name,
      p_category: guessCategory(name),
      p_note: LINE_MARK,
      p_proposed_by: actor,
      p_status: 'proposed',
    });
    if (error) throw error;
    await ensureLike(db, pass, data as WishPlace, actor);
    return {
      text: `📝 加進想做清單：${name}\n網站上還沒有這個地點，先記成新點子；到網站「提案中」補地址就會出現在地圖上`,
      buttons: [],
    };
  }

  if (place.status === 'done') {
    const when = place.visit_date ? `${shortDate(place.visit_date)} 就` : '';
    return { text: `🏁 ${place.name} 你們${when}去過了！想再去一次可以到網站把它改回提案中`, buttons: [] };
  }
  await ensureLike(db, pass, place, actor);
  if (place.status === 'idea') {
    const { error } = await db.rpc('dating_map_update', {
      p_passphrase: pass,
      p_id: place.id,
      p_status: 'proposed',
      p_proposed_by: place.proposed_by || actor,
    });
    if (error) throw error;
  }
  const likers = [...new Set([...(place.liked_by ?? []), actor])];
  const both = likers.length >= 2 ? `\n${likers.join('、')}都想去 💕` : '';
  const already = place.status === 'idea' ? '📝 加進想做清單' : place.status === 'confirmed' ? '📅 已經排進行程了' : '📝 本來就在清單裡';
  return { text: `${already}：${place.name}${both}\n去哪玩會先挑有它的路線`, buttons: reactionButtons(place.id) };
}

/** 一個地點的三顆表情按鈕（再按一次同一個就取消） */
export function reactionButtons(id: number): WishButton[] {
  return REACTION_KEYS.map((r) => ({ label: `${REACTION_INFO[r].emoji} ${REACTION_INFO[r].label}`, data: { s: 'rx', r, id } }));
}

/** 寫入表情：RPC dating_map_set_reaction（同一個表情再按一次＝取消），回更新後的那一列 */
export async function setReaction(db: SupabaseClient, pass: string, actor: string, id: number, r: Reaction): Promise<WishPlace> {
  const { data, error } = await db.rpc('dating_map_set_reaction', { p_passphrase: pass, p_id: id, p_identity: actor, p_reaction: r });
  if (error) throw error;
  return data as WishPlace;
}

/** 「超想去 XX」「太貴 XX」「不要 XX」或按鈕：對到一筆就按，多筆列候選，網站上沒有就請對方先加進來 */
export async function runReaction(
  db: SupabaseClient,
  pass: string,
  actor: string,
  step: { r: Reaction; q?: string; id?: number },
  people: readonly string[],
): Promise<WishReply> {
  const info = REACTION_INFO[step.r];
  let place: WishPlace | null = null;
  if (step.id) {
    place = await byId(db, step.id);
    if (!place) return { text: '這個地點已經從網站刪掉了', buttons: [] };
  } else {
    const matches = await search(db, step.q!);
    const picked = decide(step.q!, matches);
    if (!picked) return { text: `🤔 網站上找不到「${step.q}」，先傳「想去 ${step.q}」加進來，再按 ${info.emoji}`, buttons: [] };
    if (picked === 'ask') {
      return {
        text: `${info.emoji} 是哪一個「${step.q}」？`,
        buttons: matches.slice(0, CANDIDATES_MAX).map((p) => ({ label: `${info.emoji} ${label(p)}`, data: { s: 'rx', r: step.r, id: p.id } })),
      };
    }
    place = picked;
  }
  const after = await setReaction(db, pass, actor, place.id, step.r);
  return { text: reactionReplyText(place.name, actor, step.r, after, people), buttons: reactionButtons(place.id).filter((b) => (b.data as ReactionStep).r !== step.r) };
}

interface AchievementRow {
  id: number;
  title: string;
  emoji: string | null;
  done_date: string | null;
  places: { place: { id: number; status: string } | null }[];
}

/** 這次打卡才解鎖的成就：之前沒手動解鎖、其他連結地點也都還沒去過（跟網站 achievementUnlock 同規則） */
async function newlyUnlocked(db: SupabaseClient, placeId: number): Promise<string[]> {
  const { data: links, error } = await db.from('dating_map_achievement_places').select('achievement_id').eq('place_id', placeId);
  if (error || !links?.length) return [];
  const ids = links.map((l: { achievement_id: number }) => l.achievement_id);
  const { data, error: err2 } = await db
    .from('dating_map_achievements')
    .select('id,title,emoji,done_date,places:dating_map_achievement_places(place:dating_map_places(id,status))')
    .in('id', ids);
  if (err2 || !data) return [];
  return (data as unknown as AchievementRow[])
    .filter((a) => !a.done_date && !a.places.some((x) => x.place && x.place.id !== placeId && x.place.status === 'done'))
    .map((a) => `${a.emoji ?? '🏆'} ${a.title}`);
}

async function markDone(db: SupabaseClient, pass: string, actor: string, step: WishStep, today: string): Promise<WishReply> {
  let place: WishPlace | null = null;
  if (step.id) {
    place = await byId(db, step.id);
    if (!place) return { text: '這個地點已經從網站刪掉了', buttons: [] };
  } else {
    const matches = await search(db, step.q!);
    const picked = decide(step.q!, matches);
    if (!picked) return { text: `🤔 網站上找不到「${step.q}」，名稱換短一點再試，或先傳「想去 ${step.q}」加進來`, buttons: [] };
    if (picked === 'ask') return { text: `🏁 去過哪一個「${step.q}」？`, buttons: pickButtons('done', step.q!, matches, false) };
    place = picked;
  }
  if (place.status === 'done') {
    return { text: `🏁 ${place.name} 已經打過卡了${place.visit_date ? `（${shortDate(place.visit_date)}）` : ''}`, buttons: [] };
  }

  // 成就要在改狀態前判斷，不然分不出是不是這次才解鎖
  const unlocked = await newlyUnlocked(db, place.id);
  const mark = `🏁 ${today}：${actor} 從 LINE 打卡`;
  const { error } = await db.rpc('dating_map_update', {
    p_passphrase: pass,
    p_id: place.id,
    p_status: 'done',
    // 排好的日期還沒到就提早去了，記今天
    p_visit_date: place.status === 'confirmed' && place.visit_date && place.visit_date <= today ? place.visit_date : today,
    p_note: place.note ? `${place.note}\n\n${mark}` : mark,
  });
  if (error) throw error;
  const lines = [`🏁 恭喜破關：${place.name}！`];
  if (unlocked.length) lines.push(`🏆 成就解鎖：${unlocked.join('、')}`);
  lines.push('照片和心得可以到網站「行程」補上', '之後去哪玩就不會再推它了');
  return { text: lines.join('\n'), buttons: [] };
}

async function dropWish(db: SupabaseClient, pass: string, step: WishStep): Promise<WishReply> {
  let place: WishPlace | null = null;
  if (step.id) {
    place = await byId(db, step.id);
  } else {
    const inList = (await search(db, step.q!)).filter((p) => WISH_STATUS.includes(p.status));
    const picked = decide(step.q!, inList);
    if (picked === 'ask') return { text: `要拿掉哪一個「${step.q}」？`, buttons: pickButtons('drop', step.q!, inList, false) };
    place = picked;
  }
  if (!place || !WISH_STATUS.includes(place.status)) {
    return { text: `清單裡沒有「${step.q ?? place?.name ?? ''}」`, buttons: [] };
  }
  const { error } = await db.rpc('dating_map_reset_to_idea', { p_passphrase: pass, p_ids: [place.id] });
  if (error) throw error;
  return { text: `↩️ ${place.name} 拿出想做清單了，放回網站的願望清單`, buttons: [] };
}

export function runWish(db: SupabaseClient, pass: string, actor: string, step: WishStep, today: string): Promise<WishReply> {
  if (step.a === 'done') return markDone(db, pass, actor, step, today);
  if (step.a === 'drop') return dropWish(db, pass, step);
  return addWish(db, pass, actor, step);
}

/** 「想做清單」：已排日期的在前，其他照加入順序；按鈕只放前幾個的打卡 */
export async function wishList(db: SupabaseClient): Promise<WishReply> {
  const { data, error } = await db
    .from('dating_map_places')
    .select(`${SELECT},created_at`)
    .in('status', WISH_STATUS)
    .order('visit_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });
  if (error) throw error;
  const places = (data ?? []) as WishPlace[];
  if (!places.length) {
    return {
      text: '📝 想做清單還是空的\n傳「想去 XX」或「想做 XX」就會加進來，去哪玩會先挑清單裡的',
      buttons: [],
    };
  }
  const lines = places.slice(0, LIST_MAX).map((p, i) => {
    const when = p.status === 'confirmed' && p.visit_date ? `📅 ${shortDate(p.visit_date)} ` : '';
    const who = people(p);
    return `${i + 1}. ${when}${label(p)}${who ? `　${who}` : ''}`;
  });
  const more = places.length > LIST_MAX ? [`…還有 ${places.length - LIST_MAX} 個，到網站「提案中」看`] : [];
  return {
    text: [`📝 一起想做清單（${places.length}）`, ...lines, ...more, '', '傳「想去 XX」加進來、「去過 XX」打卡、「不想去 XX」拿掉', '投表情：「超想去 XX」🔥、「太貴 XX」💸、「不要 XX」👎（按 👎 的之後不推）'].join('\n'),
    buttons: places.slice(0, 3).map((p) => ({ label: `🏁 去過 ${p.name}`, data: { s: 'wish', a: 'done', id: p.id } })),
  };
}

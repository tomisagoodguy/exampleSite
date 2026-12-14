/**
 * 📔 回憶那天：「回憶 樂成宮」「上次去 樂成宮」→ 最近一次去那裡的日子，那天還去了哪、吃了什麼、花了多少。
 * 「一年前的今天」→ 去年今天（前後 3 天內最近的一天）去了哪。
 * 想法參考 LaimoKarca/TravelMemo 的回憶助理（同一地點去兩次是兩筆足跡、答案附可點開的來源）。
 * 破關地圖沒有多次造訪紀錄，所以只回答「最近一次」；只讀不寫，資料是地點的 visit_date 與公帳連到地點的支出。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export interface RecallPlace {
  id: number;
  name: string;
  category: string;
  visit_date: string | null;
  sort_order: number | null;
  area: string | null;
}

export interface RecallSpend {
  amount: number;
  note: string | null;
  category: string | null;
  place_id: number | null;
}

const CATEGORY_EMOJI: Record<string, string> = {
  food: '🍽️', cafe: '☕', shop: '🛍️', walk: '🚶', museum: '🏛️', diy: '🎨', scenery: '🏞️', stay: '🏨', quest: '🎯',
};
const SPEND_LIST_MAX = 6;
const NAME_MAX = 30;
/** 一年前的今天往前後找幾天 */
const YEAR_AGO_RANGE = 3;

const utcDay = (date: string) => Date.parse(`${date}T00:00:00Z`);
const addDays = (date: string, days: number) => new Date(utcDay(date) + days * 86400_000).toISOString().slice(0, 10);
const dateText = (date: string) => `${Number(date.slice(0, 4))}/${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${'日一二三四五六'[new Date(utcDay(date)).getUTCDay()]}）`;
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** 「回憶 X」「上次去X」「X那天」→ 地點關鍵字；不是這類句子回 null */
export function parseRecall(text: string): string | null {
  const t = text.trim();
  const m =
    /^(?:回憶|想起|上次去|上一次去|那次去)\s*(.+?)\s*(?:那天|那次)?(?:去了哪|做了什麼|吃了什麼|去哪|吃什麼)?[?？]?$/.exec(t) ??
    /^(.+?)那天(?:還)?(?:去了哪|做了什麼|吃了什麼)[?？]?$/.exec(t);
  const q = m?.[1]?.trim();
  if (!q || Array.from(q).length > NAME_MAX) return null;
  return q;
}

/** 名稱最像的那個：完全相同 > 開頭相同 > 名稱最短 */
export function bestMatch<T extends { name: string; visit_date: string | null }>(q: string, list: T[]): T | null {
  const score = (p: T) => (p.name === q ? 0 : p.name.startsWith(q) ? 1 : 2) * 1000 + Array.from(p.name).length;
  return [...list].sort((a, b) => score(a) - score(b) || (b.visit_date ?? '').localeCompare(a.visit_date ?? ''))[0] ?? null;
}

/** 那天的文字：去了哪（照行程順序）＋花了多少 */
export function dayStory(date: string, places: RecallPlace[], spends: RecallSpend[], focusId: number | null): string[] {
  const lines: string[] = [];
  const ordered = [...places].sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999) || a.id - b.id);
  if (ordered.length) {
    lines.push(`📍 那天去了 ${ordered.length} 個地方`);
    ordered.forEach((p, i) => {
      const next = p.id === focusId && ordered[i + 1] ? `（接著去 ${ordered[i + 1].name}）` : '';
      lines.push(`${i + 1}. ${CATEGORY_EMOJI[p.category] ?? '📍'} ${p.name}${p.id === focusId ? ' ⭐' : ''}${next}`);
    });
  }
  const expenses = spends.filter((s) => s.amount > 0);
  if (expenses.length) {
    const total = expenses.reduce((sum, s) => sum + s.amount, 0);
    const byPlace = new Map(places.map((p) => [p.id, p.name]));
    lines.push('', `💰 那天公帳記了 ${expenses.length} 筆，共 ${money(total)}`);
    for (const s of [...expenses].sort((a, b) => b.amount - a.amount).slice(0, SPEND_LIST_MAX)) {
      const where = s.place_id != null && byPlace.has(s.place_id) ? `（${byPlace.get(s.place_id)}）` : '';
      lines.push(`・${s.note?.trim() || '沒寫備註'}${where} ${money(s.amount)}`);
    }
    if (expenses.length > SPEND_LIST_MAX) lines.push(`・其餘 ${expenses.length - SPEND_LIST_MAX} 筆`);
  }
  if (!lines.length) lines.push(`${dateText(date)} 沒有其他紀錄`);
  return lines;
}

async function loadDay(db: SupabaseClient, date: string): Promise<{ places: RecallPlace[]; spends: RecallSpend[] }> {
  const [placesRes, spendRes] = await Promise.all([
    db.from('dating_map_places').select('id,name,category,visit_date,sort_order,area').eq('status', 'done').eq('visit_date', date),
    db.from('dating_map_ledger').select('amount,note,category,place_id').eq('kind', 'expense').eq('spent_on', date),
  ]);
  if (placesRes.error) throw placesRes.error;
  // 公帳讀不到不影響回答去了哪
  if (spendRes.error) console.error('[line-webhook] 回憶讀公帳失敗', spendRes.error.message);
  return { places: (placesRes.data ?? []) as RecallPlace[], spends: (spendRes.data ?? []) as RecallSpend[] };
}

/** 「回憶 X」 */
export async function recallPlace(db: SupabaseClient, q: string): Promise<string> {
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const { data, error } = await db
    .from('dating_map_places')
    .select('id,name,category,visit_date,sort_order,area')
    .eq('status', 'done')
    .ilike('name', like)
    .limit(20);
  if (error) throw error;
  const list = (data ?? []) as RecallPlace[];
  if (!list.length) return `去過的地方裡找不到「${q}」。換個關鍵字，或在網頁把那個地點標成「去過」`;
  const hit = bestMatch(q, list)!;
  if (!hit.visit_date) return `${hit.name} 標了去過，但沒有記日期，查不到那天還做了什麼`;
  const { places, spends } = await loadDay(db, hit.visit_date);
  const others = list.filter((p) => p.id !== hit.id).slice(0, 3).map((p) => p.name);
  return [
    `📔 上次去 ${hit.name} 是 ${dateText(hit.visit_date)}`,
    '',
    ...dayStory(hit.visit_date, places.length ? places : [hit], spends, hit.id),
    ...(others.length ? ['', `也有對到：${others.join('、')}，想看哪個就傳「回憶 完整名稱」`] : []),
    '',
    '只記得最近一次去的日期，更早的那次查不到',
  ].join('\n');
}

/** 「一年前的今天」：去年今天前後 3 天內，離今天最近、有去過地方的那天 */
export async function recallYearAgo(db: SupabaseClient, today: string): Promise<string> {
  const center = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const { data, error } = await db
    .from('dating_map_places')
    .select('visit_date')
    .eq('status', 'done')
    .gte('visit_date', addDays(center, -YEAR_AGO_RANGE))
    .lte('visit_date', addDays(center, YEAR_AGO_RANGE));
  if (error) throw error;
  const dates = [...new Set(((data ?? []) as { visit_date: string }[]).map((r) => r.visit_date))];
  if (!dates.length) return `一年前的這幾天（${dateText(center)} 前後 ${YEAR_AGO_RANGE} 天）沒有記到去過哪`;
  const date = dates.sort((a, b) => Math.abs(utcDay(a) - utcDay(center)) - Math.abs(utcDay(b) - utcDay(center)))[0];
  const { places, spends } = await loadDay(db, date);
  return [`📔 一年前的 ${dateText(date)}`, '', ...dayStory(date, places, spends, null)].join('\n');
}

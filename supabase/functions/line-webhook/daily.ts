/**
 * 每日去哪玩推播：pg_cron 每天台北 12:15 呼叫 /daily-outing，每個收件人推一張這週末的路線卡片，
 * 卡片上按 ❤️ 喜歡、📌 收藏、👍 就去這條都會回饋喜好（dating_map_taste_signals），下次推得更準。
 * 收件人是 dating_map_settings 的 daily_outing_recipients（沒設只推阿康），同一人同一天只推一次。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { weekendDates } from './suggest.ts';
import type { WeeklyPick } from './outing.ts';

export const DAILY_JOB = 'line-daily-outing';
export const SAVED_MAX = 5;
const SAVED_WHY = '📌 你收藏的路線';
const BOTH_SAVED_WHY = '💞 你們都收藏了';

/** 推播收件人：名字陣列（要在 LINE_USER_MAP 裡），讀不到或沒設就只推阿康，省 LINE 用量 */
export async function dailyRecipients(db: SupabaseClient): Promise<string[]> {
  const fallback = ['阿康'];
  const { data, error } = await db.from('dating_map_settings').select('value').eq('key', 'daily_outing_recipients').maybeSingle();
  if (error) {
    console.error('[line-webhook] 每日推播收件人讀取失敗', error.message);
    return fallback;
  }
  return parseRecipients((data as { value?: unknown } | null)?.value) ?? fallback;
}

export function parseRecipients(value: unknown): string[] | null {
  return Array.isArray(value) && value.length && value.every((v) => typeof v === 'string' && v.trim())
    ? [...new Set((value as string[]).map((v) => v.trim()))]
    : null;
}

/** 台北今天 00:00 的 ISO 時間（查「今天推過了沒」用） */
export const taipeiDayStart = (today: string) => new Date(`${today}T00:00:00+08:00`).toISOString();

/** 今天已經推過每日推薦的人；讀不到就丟錯（寧可這次不推，也不要重複推） */
export async function pushedToday(db: SupabaseClient, today: string): Promise<Set<string>> {
  const { data, error } = await db
    .from('dating_map_outing_log')
    .select('person')
    .eq('kind', 'daily')
    .gte('created_at', taipeiDayStart(today));
  if (error) throw new Error(`讀今天的每日推薦失敗：${error.message}`);
  return new Set(((data ?? []) as { person: string }[]).map((r) => r.person));
}

export interface SavedRow {
  person: string;
  guide_id: number | string;
}

/**
 * 「我的收藏」：自己收藏的在前（最多 5 條），再來是對方收藏的（最多 5 條），兩人都收藏的標「💞 你們都收藏了」；
 * rows 要依收藏時間新到舊，日期排在最近能出門的週末那天。label 把對方的資料名字換成稱呼（小黃 → 寶寶）
 */
export function savedPicks(rows: SavedRow[], me: string, now: Date, label: (person: string) => string = (p) => p): WeeklyPick[] {
  const date = weekendDates(now)[0];
  if (!date) return [];
  const savers = new Map<number, Set<string>>();
  const order: { id: number; person: string }[] = [];
  for (const r of rows) {
    const id = Number(r.guide_id);
    const person = String(r.person ?? '').trim();
    if (!Number.isInteger(id) || id <= 0 || !person) continue;
    if (!savers.has(id)) savers.set(id, new Set());
    savers.get(id)!.add(person);
    order.push({ id, person });
  }
  const seen = new Set<number>();
  const mine: WeeklyPick[] = [];
  const theirs: WeeklyPick[] = [];
  for (const { id, person } of order) {
    if (seen.has(id)) continue;
    const who = savers.get(id)!;
    if (who.has(me)) {
      if (mine.length >= SAVED_MAX) continue;
      seen.add(id);
      mine.push({ guide: id, date, why: who.size > 1 ? BOTH_SAVED_WHY : SAVED_WHY });
    } else if (person !== me) {
      if (theirs.length >= SAVED_MAX) continue;
      seen.add(id);
      theirs.push({ guide: id, date, why: `📌 ${label(person)}收藏的路線` });
    }
  }
  return [...mine, ...theirs];
}

/** 兩人的收藏（每人每條最近一次），新到舊 */
export async function fetchSaved(db: SupabaseClient): Promise<SavedRow[]> {
  const { data, error } = await db
    .from('dating_map_outing_saved')
    .select('person,guide_id,saved_at')
    .order('saved_at', { ascending: false })
    .limit(40);
  if (error) throw new Error(error.message);
  return (data ?? []) as SavedRow[];
}

/** 按完 ❤️／📌 後問資料庫：另一個人 30 天內也按過同一條、而且第一次配對，才回那個人（之後重按不再回） */
export async function newMatches(db: SupabaseClient, person: string, guideId: number): Promise<{ partner: string; title: string }[]> {
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!pass) return [];
  const { data, error } = await db.rpc('dating_map_outing_match', { p_passphrase: pass, p_person: person, p_guide_id: guideId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { partner: string; title: string }[]).filter((r) => r.partner && r.title);
}

/**
 * 每日去哪玩推播：pg_cron 每天台北 12:15 呼叫 /daily-outing，每個收件人推一張這週末的路線卡片，
 * 卡片上按 ❤️ 喜歡、📌 收藏、👍 就去這條都會回饋喜好（dating_map_taste_signals），下次推得更準。
 * 收件人是 dating_map_settings 的 daily_outing_recipients（沒設只推阿康），同一人同一天只推一次。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { SavedRow } from './saved.ts';
export { SAVED_MAX, savedPicks, type SavedRow } from './saved.ts';

export const DAILY_JOB = 'line-daily-outing';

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

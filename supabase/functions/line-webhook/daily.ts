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

/** 「我的收藏」：最近收藏的幾條，排在最近能出門的週末那天 */
export function savedPicks(rows: { guide_id: number | string }[], now: Date): WeeklyPick[] {
  const date = weekendDates(now)[0];
  const ids = [...new Set(rows.map((r) => Number(r.guide_id)).filter((id) => Number.isInteger(id) && id > 0))];
  return date ? ids.slice(0, SAVED_MAX).map((guide) => ({ guide, date, why: SAVED_WHY })) : [];
}

export async function fetchSaved(db: SupabaseClient, person: string): Promise<{ guide_id: number }[]> {
  const { data, error } = await db
    .from('dating_map_outing_saved')
    .select('guide_id,saved_at')
    .eq('person', person)
    .order('saved_at', { ascending: false })
    .limit(SAVED_MAX);
  if (error) throw new Error(error.message);
  return (data ?? []) as { guide_id: number }[];
}

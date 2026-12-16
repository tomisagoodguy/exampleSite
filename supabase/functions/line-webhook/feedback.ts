/**
 * LINE「回饋」：補答週一問過的出遊回饋、看最近的回饋。哪些要答、怎麼列都用 feedback-core.ts（網頁回饋卡同一份），
 * 這裡只讀資料；回答按鈕走原本週一推播那顆（postback fb:），寫入同一支 RPC。只回覆，不主動推播
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  FEEDBACK_HISTORY_DAYS,
  FEEDBACK_LOG_COLUMNS,
  feedbackHistory,
  feedbackPending,
  type FeedbackHistoryItem,
  type FeedbackItem,
  type FeedbackLogRow,
} from './feedback-core.ts';

const shift = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

export async function feedbackView(db: SupabaseClient, person: string, today: string): Promise<{ pending: FeedbackItem[]; history: FeedbackHistoryItem[] }> {
  const { data, error } = await db
    .from('dating_map_outing_log')
    .select(FEEDBACK_LOG_COLUMNS)
    .gte('target_date', shift(today, -FEEDBACK_HISTORY_DAYS))
    .lte('target_date', today)
    .order('id')
    .limit(1000);
  if (error) throw error;
  const rows = (data ?? []) as unknown as FeedbackLogRow[];
  const ids = [...new Set(rows.map((r) => r.guide_id))];
  const titles = new Map<number, string>();
  if (ids.length) {
    const g = await db.from('dating_map_guides').select('id,title').in('id', ids);
    if (g.error) throw g.error;
    for (const row of (g.data ?? []) as { id: number; title: string }[]) titles.set(Number(row.id), row.title);
  }
  const titleOf = (id: number) => titles.get(Number(id)) ?? null;
  return { pending: feedbackPending(rows, today, person, titleOf), history: feedbackHistory(rows, titleOf) };
}

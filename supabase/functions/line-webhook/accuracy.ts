/** 推薦準不準：讀每週準確度 view（dating_map_outing_accuracy），排成一段 LINE 文字 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export interface AccuracyRow {
  week_start: string;
  recommended: number;
  swapped: number;
  picked: number;
  went: number;
  loved: number;
  ok: number;
  meh: number;
  pick_rate: number;
  went_rate: number;
  like_rate: number | null;
  /** 每日推播按 ❤️ 喜歡、📌 收藏的條數（dating_map_daily_outing.sql 之後才有，沒有當 0） */
  hearted: number;
  saved: number;
}

const WEEKS = 6;

/** PostgREST 回的 numeric 是字串，這裡統一轉數字；沒有週一日期的丟掉 */
export function normalizeAccuracy(data: unknown): AccuracyRow[] {
  if (!Array.isArray(data)) return [];
  const n = (v: unknown) => Number(v) || 0;
  return data.flatMap((r) => {
    const row = r as Record<string, unknown>;
    const week = String(row.week_start ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return [];
    return [{
      week_start: week,
      recommended: n(row.recommended),
      swapped: n(row.swapped),
      picked: n(row.picked),
      went: n(row.went),
      loved: n(row.loved),
      ok: n(row.ok),
      meh: n(row.meh),
      pick_rate: n(row.pick_rate),
      went_rate: n(row.went_rate),
      like_rate: row.like_rate == null ? null : n(row.like_rate),
      hearted: n(row.hearted),
      saved: n(row.saved),
    }];
  });
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/** 每週一行，最新在上；最後一句比較最近兩週有推薦的選中率 */
export function accuracyText(rows: AccuracyRow[]): string {
  const weeks = [...rows].filter((r) => r.recommended > 0).sort((a, b) => b.week_start.localeCompare(a.week_start)).slice(0, WEEKS);
  if (!weeks.length) return '📊 還沒有推薦紀錄，傳「明天隨便挑」試試，選中的按「👍 就去這條」';
  const lines = weeks.map((w) => {
    const liked = w.loved + w.ok;
    const answered = liked + w.meh;
    const parts = [
      `推 ${w.recommended}`,
      `換掉 ${w.swapped}`,
      `選 ${w.picked}（${pct(w.pick_rate)}）`,
      w.hearted || w.saved ? `❤️ ${w.hearted}・📌 ${w.saved}` : null,
      `出門 ${w.went}`,
      answered ? `喜歡 ${liked}/${answered}` : null,
    ].filter(Boolean);
    return `・${md(w.week_start)} 那週：${parts.join('・')}`;
  });
  const [now, prev] = weeks;
  let trend = '';
  if (now && prev) {
    const diff = Math.round((now.pick_rate - prev.pick_rate) * 100);
    trend = diff > 0 ? `\n選中率比前一週高 ${diff} 個百分點 📈` : diff < 0 ? `\n選中率比前一週低 ${-diff} 個百分點，多按「👍 就去這條」我會學得更快` : '\n選中率跟前一週一樣';
  }
  return `📊 推薦準不準（依出遊日那週）\n${lines.join('\n')}${trend}\n選中＝按了「👍 就去這條」，喜歡＝週一回饋選超喜歡或還好`;
}

export async function accuracyReport(db: SupabaseClient): Promise<string> {
  try {
    const { data, error } = await db
      .from('dating_map_outing_accuracy')
      .select('*')
      .order('week_start', { ascending: false })
      .limit(WEEKS);
    if (error) {
      console.error('[line-webhook] 準確度查詢失敗', error.message);
      return '📊 準確度暫時讀不到，晚點再傳一次「推薦準不準」';
    }
    return accuracyText(normalizeAccuracy(data));
  } catch (err) {
    console.error('[line-webhook] 準確度查詢例外', err instanceof Error ? err.message : 'unknown');
    return '📊 準確度暫時讀不到，晚點再傳一次「推薦準不準」';
  }
}

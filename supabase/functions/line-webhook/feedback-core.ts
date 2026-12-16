/**
 * 📝 出遊回饋（週末去了那條懶人包嗎？）：LINE 週一推播的按鈕、LINE「回饋」和網頁懶人包分頁的回饋卡共用這一份。
 * 選項、哪些要問（和 SQL dating_map_outing_feedback_due 同一套條件）、過去的回饋怎麼列都在這裡。
 * 純函式，不可用 Deno 全域或 npm: 值 import，網頁才能直接打包；寫入一律走 RPC dating_map_outing_feedback
 */

export type FeedbackRating = 'loved' | 'ok' | 'meh' | 'skipped';

export const FEEDBACK_OPTIONS: { rating: FeedbackRating; label: string; emoji: string }[] = [
  { rating: 'loved', label: '😍 超喜歡', emoji: '😍' },
  { rating: 'ok', label: '🙂 還好', emoji: '🙂' },
  { rating: 'meh', label: '😐 普通', emoji: '😐' },
  { rating: 'skipped', label: '❌ 沒去', emoji: '❌' },
];

export const isFeedbackRating = (v: unknown): v is FeedbackRating => FEEDBACK_OPTIONS.some((o) => o.rating === v);

export const feedbackEmoji = (rating: string | null | undefined): string => FEEDBACK_OPTIONS.find((o) => o.rating === rating)?.emoji ?? '';

/** dating_map_outing_log 用到的欄位（網頁和 LINE 讀同樣這些） */
export interface FeedbackLogRow {
  id: number;
  kind: string;
  guide_id: number;
  /** YYYY-MM-DD */
  target_date: string;
  person: string | null;
  replaced_log_id: number | null;
  feedback: string | null;
  feedback_by: string | null;
  feedback_at: string | null;
  picked_at: string | null;
  liked_at: string | null;
  saved_at: string | null;
}

export const FEEDBACK_LOG_COLUMNS =
  'id,kind,guide_id,target_date,person,replaced_log_id,feedback,feedback_by,feedback_at,picked_at,liked_at,saved_at';

/** 每人最多問幾條（和 SQL 一樣） */
export const FEEDBACK_MAX = 3;

export interface FeedbackItem {
  log_id: number;
  guide_id: number;
  title: string;
  target_date: string;
  kind: string;
}

const utc = (d: string) => new Date(`${d}T00:00:00Z`);
const shift = (d: string, n: number) => {
  const x = utc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** 「上週六日」：和 SQL 一樣，今天往前最近一個「已經過完的」週日（今天是週日就算上一個） */
export function lastWeekend(today: string): { sat: string; sun: string } {
  const isodow = utc(today).getUTCDay() || 7;
  const sun = shift(today, -isodow);
  return { sat: shift(sun, -1), sun };
}

/**
 * 這個人還沒回答的上週末推薦：條件和 SQL dating_map_outing_feedback_due 相同
 * （每日推播只看過、沒按任何反應的不問；被「換一個」換掉的不問；同一條只問一次；weekly 優先；最多 3 條），
 * 差別只在不排除「已經推播問過」的——網頁和 LINE「回饋」就是讓人補答推播問過的
 */
export function feedbackPending(
  rows: FeedbackLogRow[],
  today: string,
  person: string,
  titleOf: (guideId: number) => string | null
): FeedbackItem[] {
  const { sat, sun } = lastWeekend(today);
  const replaced = new Set(rows.map((r) => r.replaced_log_id).filter((id): id is number => id != null));
  const weekend = rows.filter(
    (r) =>
      r.person === person &&
      r.target_date >= sat &&
      r.target_date <= sun &&
      (r.kind !== 'daily' || r.picked_at != null || r.liked_at != null || r.saved_at != null)
  );
  const answered = new Set(weekend.filter((r) => r.feedback != null).map((r) => r.guide_id));
  const rank = (r: FeedbackLogRow) => (r.kind === 'weekly' ? 0 : 1);
  const order = (a: FeedbackLogRow, b: FeedbackLogRow) =>
    rank(a) - rank(b) || a.target_date.localeCompare(b.target_date) || a.id - b.id;
  const byGuide = new Map<number, FeedbackLogRow>();
  for (const r of weekend.filter((r) => r.feedback == null && !answered.has(r.guide_id) && !replaced.has(r.id)).sort(order)) {
    if (!byGuide.has(r.guide_id)) byGuide.set(r.guide_id, r);
  }
  return [...byGuide.values()]
    .sort(order)
    .flatMap((r) => {
      const title = titleOf(r.guide_id);
      return title ? [{ log_id: r.id, guide_id: r.guide_id, title, target_date: r.target_date, kind: r.kind }] : [];
    })
    .slice(0, FEEDBACK_MAX);
}

/** 週六、週日算同一個週末（用週日當代表）；平日各自一天，和 RPC 寫入的範圍一樣 */
function weekendKey(date: string): string {
  const isodow = utc(date).getUTCDay() || 7;
  return isodow >= 6 ? shift(date, 7 - isodow) : date;
}

export interface FeedbackHistoryItem {
  guide_id: number;
  title: string;
  target_date: string;
  feedback: FeedbackRating;
  feedback_by: string | null;
}

/** 過去的回饋：同一條同一個週末只列一次（RPC 會把同週末同一條一起寫），新的在前 */
export function feedbackHistory(
  rows: FeedbackLogRow[],
  titleOf: (guideId: number) => string | null,
  limit = 8
): FeedbackHistoryItem[] {
  const seen = new Set<string>();
  const out: FeedbackHistoryItem[] = [];
  const answered = rows
    .filter((r) => isFeedbackRating(r.feedback))
    .sort((a, b) => b.target_date.localeCompare(a.target_date) || (b.feedback_at ?? '').localeCompare(a.feedback_at ?? ''));
  for (const r of answered) {
    const key = `${r.guide_id}|${weekendKey(r.target_date)}|${r.feedback_by ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const title = titleOf(r.guide_id);
    if (!title) continue;
    out.push({ guide_id: r.guide_id, title, target_date: r.target_date, feedback: r.feedback as FeedbackRating, feedback_by: r.feedback_by });
    if (out.length >= limit) break;
  }
  return out;
}

/** 讀多久以前的紀錄（過去的回饋列最近這幾週） */
export const FEEDBACK_HISTORY_DAYS = 70;

const WEEKDAY = '日一二三四五六';

/** 「12/13（六）」 */
export function feedbackDate(date: string): string {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAY[utc(date).getUTCDay()]}）`;
}

/** 誰回答的：小黃在畫面上叫寶寶（和網頁收藏、LINE 一樣） */
export const feedbackWho = (p: string | null): string => (p === '小黃' ? '寶寶' : p ?? '');

/** LINE「回饋」沒有待答時回的文字：過去的回饋，一條一行 */
export function feedbackHistoryText(items: FeedbackHistoryItem[]): string {
  if (!items.length) return '📝 還沒有出遊回饋。週末去玩之後，週一會問你們喜不喜歡';
  return ['📝 最近的出遊回饋', ...items.map((h) => `${feedbackDate(h.target_date)} ${h.title} ${feedbackEmoji(h.feedback)}${h.feedback_by ? ` ${feedbackWho(h.feedback_by)}` : ''}`)].join('\n');
}

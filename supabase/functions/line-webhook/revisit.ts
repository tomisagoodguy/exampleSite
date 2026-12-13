/**
 * 季節路線「去年去過、今年再去」的純邏輯（沒有任何 import，LINE 與網頁規劃器共用）。
 * 花季、節慶路線的站全部標去過之後，到下一年的推薦期間應該再出現；平常的老街夜市不適用，仍留在排除名單。
 */

/** 地點上跟「去過」有關的欄位；LINE 與網頁的地點型別都符合 */
export interface VisitInfo {
  status?: string | null;
  /** 網頁填的去過日期 YYYY-MM-DD */
  visit_date?: string | null;
  /** 網頁的多次造訪紀錄 */
  visits?: { date: string }[] | null;
  /** 資料列最後更新時間（ISO）；沒填去過日期時當作去過的時間 */
  updated_at?: string | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}/;

/** 這個地點最近一次去過的日期；有去過但完全沒有日期回 ''，沒去過回 null */
export function lastVisitDate(p: VisitInfo): string | null {
  if (p.status !== 'done') return null;
  const dates = [p.visit_date, ...(p.visits ?? []).map((v) => v.date), p.updated_at]
    .filter((d): d is string => typeof d === 'string' && DATE_RE.test(d))
    .map((d) => d.slice(0, 10));
  return dates.length ? dates.sort().at(-1)! : '';
}

/**
 * 每一站都去過、而且最近一次都早於這次節慶的推薦期間開始日（windowStart）→ 可以再推一次。
 * 只要有一站沒去過、或去過卻查不到日期（保守起見當作最近去過），都不算
 */
export function seasonalRevisit(places: readonly VisitInfo[], windowStart: string): boolean {
  if (!places.length) return false;
  return places.every((p) => {
    const last = lastVisitDate(p);
    return last != null && last !== '' && last < windowStart;
  });
}

/**
 * 📷 照片打卡：照片的 GPS、近期分享的位置或當天行程 → 這張是在哪個地點拍的。
 * 純邏輯，LINE 與網頁共用；只有 GPS 很明確（150 公尺內只有一個）才直接打卡，其餘列候選讓人按。
 */
import { distanceKm, type NearPoint } from './nearby.ts';

export interface CheckinPlace {
  id: number;
  name: string;
  category: string;
  status: string;
  lat: number | null;
  lng: number | null;
  visit_date?: string | null;
}

export type CheckinBasis = 'gps' | 'near' | 'plan' | 'none';

export interface CheckinPick {
  /** 有把握的那一個：直接打卡 */
  sure: CheckinPlace | null;
  /** 給人挑的（最多 4 個），已經去過的不列 */
  options: CheckinPlace[];
  basis: CheckinBasis;
  /** 行程判斷用的日期（照片拍攝日，沒有就今天） */
  date: string;
}

export const SURE_KM = 0.15;
export const NEAR_KM = 0.3;
const OPTIONS_MAX = 4;

const notDone = (p: CheckinPlace) => p.status !== 'done';

/** gps：照片座標；near：近期分享的位置（不一定是拍照的地方，只當候選）；date：照片拍攝日或今天 */
export function pickCheckin(
  places: CheckinPlace[],
  ctx: { gps?: NearPoint | null; near?: NearPoint | null; date: string },
): CheckinPick {
  const planned = places.filter((p) => notDone(p) && p.status === 'confirmed' && p.visit_date === ctx.date);
  const around = (at: NearPoint) =>
    places
      .filter((p) => notDone(p) && p.lat != null && p.lng != null)
      .map((p) => ({ p, d: distanceKm(at, p.lat!, p.lng!) }))
      .filter((x) => x.d <= NEAR_KM)
      .sort((a, b) => a.d - b.d);
  const merge = (first: CheckinPlace[]) => {
    const seen = new Set<number>();
    return [...first, ...planned].filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true))).slice(0, OPTIONS_MAX);
  };

  if (ctx.gps) {
    const hits = around(ctx.gps);
    const sure = hits.length && hits[0].d <= SURE_KM && !(hits[1] && hits[1].d <= SURE_KM) ? hits[0].p : null;
    if (sure) return { sure, options: [], basis: 'gps', date: ctx.date };
    if (hits.length) return { sure: null, options: merge(hits.map((x) => x.p)), basis: 'gps', date: ctx.date };
  }
  if (ctx.near) {
    const hits = around(ctx.near);
    if (hits.length) return { sure: null, options: merge(hits.map((x) => x.p)), basis: 'near', date: ctx.date };
  }
  if (planned.length) return { sure: null, options: planned.slice(0, OPTIONS_MAX), basis: 'plan', date: ctx.date };
  return { sure: null, options: [], basis: 'none', date: ctx.date };
}

/** 照片拍攝時間（當地時間）取日期；格式不對回 null */
export const photoDate = (takenAt: string | null): string | null => (takenAt && /^\d{4}-\d{2}-\d{2}/.test(takenAt) ? takenAt.slice(0, 10) : null);

/** 問「這張在哪」時的開頭一句 */
export function askText(pick: CheckinPick, today: string): string {
  const day = pick.date === today ? '今天' : `${Number(pick.date.slice(5, 7))}/${Number(pick.date.slice(8, 10))}`;
  if (pick.basis === 'gps') return '📷 這張照片附近有幾個你們想去的地方，是哪一個？';
  if (pick.basis === 'near') return '📷 你剛剛分享的位置附近有這幾個，是在哪拍的？';
  if (pick.basis === 'plan') return `📷 ${day}行程上有這幾個，這張是在哪拍的？`;
  return '📷 看不出這張在哪拍的';
}

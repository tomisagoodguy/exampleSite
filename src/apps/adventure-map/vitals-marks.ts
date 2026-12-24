/**
 * 速度紀錄的兩個自訂時間點（change: adventure-map-vitals）。
 * 主程式 index.ts 在進站流程裡標記，vitals.ts（第一次畫面後才載入的分包）讀出來送進 dating_map_vitals。
 * 這支只放常數與標記函式、不 import 任何模組，主程式與分包共用也不會讓分包引用入口檔。
 */

/** 先用手機裡存的上次資料畫好 */
export const MARK_CACHED_RENDER = 'adv-cached-render';
/** 網路讀回的資料畫好，或確定資料庫沒變而不用重畫 */
export const MARK_FRESH_RENDER = 'adv-fresh-render';

/** adv_fresh_render 那次資料庫沒變（只記一次進站的結果） */
let freshUnchanged = false;

function mark(name: string): void {
  // 同一次進站只記第一次；瀏覽器沒有 User Timing 就略過
  if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return;
  if (performance.getEntriesByName(name, 'mark').length) return;
  performance.mark(name);
}

export function markCachedRender(): void {
  mark(MARK_CACHED_RENDER);
}

export function markFreshRender(unchanged: boolean): void {
  if (typeof performance !== 'undefined' && performance.getEntriesByName(MARK_FRESH_RENDER, 'mark').length) return;
  freshUnchanged = unchanged;
  mark(MARK_FRESH_RENDER);
}

export interface RenderMarks {
  /** 從進站算起幾毫秒，沒標就是 undefined */
  cached?: number;
  fresh?: number;
  unchanged: boolean;
}

/** 給 vitals.ts 讀（由 index.ts 當參數傳過去，分包不 import 這支） */
export function readRenderMarks(): RenderMarks {
  const at = (name: string): number | undefined =>
    typeof performance === 'undefined' ? undefined : performance.getEntriesByName(name, 'mark')[0]?.startTime;
  return { cached: at(MARK_CACHED_RENDER), fresh: at(MARK_FRESH_RENDER), unchanged: freshUnchanged };
}

/**
 * 📈 真實使用者速度紀錄（change: adventure-map-vitals）。
 * 解鎖並畫出第一次畫面後由 index.ts 動態載入；收集 LCP／INP／CLS／FCP／TTFB 與兩個自訂時間點，
 * 頁面切到背景（visibilitychange → hidden）時把還沒送過的一次送出，送失敗不重試。
 * 送出函式由呼叫端傳進來（分包不 import 主程式的 supabase.ts，只用型別）。
 */
import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';
import type { VitalRow } from './supabase';
import type { RenderMarks } from './vitals-marks';

export interface VitalsOptions {
  send: (rows: VitalRow[]) => Promise<boolean>;
  /** 主程式標的兩個時間點（vitals-marks.ts readRenderMarks） */
  readMarks: () => RenderMarks;
}

/** 一次進站一個 id，同一頁送幾次都用同一個 */
const pageId = crypto.randomUUID();
/** 每種指標最新的值；送出後記下送過的值，值沒變就不再送 */
const latest = new Map<string, Omit<VitalRow, 'page_id' | 'device' | 'conn' | 'version'>>();
const sent = new Map<string, number>();
let started = false;

function deviceKind(): 'mobile' | 'desktop' {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return coarse || window.innerWidth < 900 ? 'mobile' : 'desktop';
}

function hasEffectiveType(v: unknown): v is { effectiveType: string } {
  return typeof v === 'object' && v !== null && typeof (v as { effectiveType?: unknown }).effectiveType === 'string';
}

function connType(): string | null {
  const conn: unknown = (navigator as Navigator & { connection?: unknown }).connection;
  return hasEffectiveType(conn) ? conn.effectiveType.slice(0, 16) : null;
}

/** 主程式網址的 ?v=（list.html 依建置時間帶的版本） */
function bundleVersion(): string | null {
  const script = document.querySelector<HTMLScriptElement>('script[src*="/js/adventure-map.bundle."]');
  if (!script) return null;
  try {
    const v = new URL(script.src, location.href).searchParams.get('v');
    return v ? v.slice(0, 40) : null;
  } catch {
    return null;
  }
}

function record(metric: Metric): void {
  latest.set(metric.name, { metric: metric.name, value: Math.max(0, metric.value), rating: metric.rating, note: null });
}

function recordMarks(marks: RenderMarks): void {
  if (marks.cached !== undefined) {
    latest.set('adv_cached_render', { metric: 'adv_cached_render', value: marks.cached, rating: null, note: null });
  }
  if (marks.fresh !== undefined) {
    latest.set('adv_fresh_render', {
      metric: 'adv_fresh_render',
      value: marks.fresh,
      rating: null,
      note: marks.unchanged ? 'unchanged' : null,
    });
  }
}

function flush({ send, readMarks }: VitalsOptions): void {
  recordMarks(readMarks());
  const device = deviceKind();
  const conn = connType();
  const version = bundleVersion();
  const rows: VitalRow[] = [];
  for (const [name, row] of latest) {
    if (sent.get(name) === row.value) continue;
    rows.push({ ...row, page_id: pageId, device, conn, version });
  }
  if (!rows.length) return;
  // 先記成送過：離開頁面時沒機會等回應，失敗也不重送
  rows.forEach((r) => sent.set(r.metric, r.value));
  void send(rows.slice(0, 20));
}

export function startVitals(opts: VitalsOptions): void {
  if (started) return;
  started = true;
  // reportAllChanges：CLS／INP 之後變大也記最新的值，離開時送
  const o = { reportAllChanges: true };
  onLCP(record, o);
  onINP(record, o);
  onCLS(record, o);
  onFCP(record);
  onTTFB(record);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(opts);
  });
}

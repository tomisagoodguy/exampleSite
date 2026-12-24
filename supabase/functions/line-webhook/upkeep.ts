/** 願望清單歇業／展期檢查、排程執行紀錄與每日健康檢查通知 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { DailyLimitError, mapsAccess, search, type HoursTarget } from './hours.ts';

export type StaleReason = 'closed' | 'paused' | 'ended';

export interface PlaceFreshnessRow {
  id: number;
  name: string;
  category: string;
  status: string;
  note: string | null;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean | null;
  stale_reason: StaleReason | null;
  stale_checked_at: string | null;
}

export interface JobHealthRow {
  job: string;
  label: string;
  status: 'ok' | 'failed' | 'missing';
  detail: string | null;
}

export interface FreshnessResult {
  ok: boolean;
  scanned: number;
  ended: number;
  checked: number;
  closed: number;
  paused: number;
  cleared: number;
  stoppedReason: string | null;
}

export interface HealthCheckResult {
  ok: boolean;
  total: number;
  unhealthy: number;
  alerted: number;
  skippedByDedup: number;
}

const PAGE = 1000;
const FRESHNESS_MAX_LOOKUPS = 15;
const FRESHNESS_RECHECK_DAYS = 90;
const ALERT_DEDUP_HOURS = 72;
const SHOP_CATEGORIES = new Set(['food', 'cafe', 'shop', 'diy', 'museum', 'stay']);
const CANDIDATE_STATUSES = ['idea', 'proposed', 'confirmed'] as const;

/** 只認「到／至／~／～／–」後緊接的完整年月日 YYYY/M/D 或 YYYY-MM-DD，取最後一個合法日期 */
const END_DATE_RE = /(?:到|至|~|～|–)\s*(\d{4})([\/-])(\d{1,2})\2(\d{1,2})(?!\d)/g;

/** 檢驗年月日是否為真實日期，合法時正規化為 YYYY-MM-DD */
function normalizeDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return dt.toISOString().slice(0, 10);
}

/** 解析備註裡最後一個展期／活動結束日；無年份或無連接詞一律回 null */
export function extractEndDate(note: string | null | undefined): string | null {
  if (!note) return null;
  let last: string | null = null;
  for (const m of note.matchAll(END_DATE_RE)) {
    const normalized = normalizeDate(Number(m[1]), Number(m[3]), Number(m[4]));
    if (normalized) last = normalized;
  }
  return last;
}

/** 備註裡的結束日早於 today（YYYY-MM-DD）即視為展期已結束 */
export function isExhibitionEnded(note: string | null | undefined, today: string): boolean {
  const endDate = extractEndDate(note);
  return endDate !== null && endDate < today;
}

/** 寫入一筆排程執行紀錄；失敗時只記錄 console.error，不蓋過原本排程流程 */
export async function reportJobRun(
  db: SupabaseClient,
  passphrase: string,
  job: string,
  ok: boolean,
  detail?: string | null
): Promise<boolean> {
  try {
    const { error } = await db.rpc('dating_map_job_report', {
      p_passphrase: passphrase,
      p_job: job,
      p_ok: ok,
      p_detail: detail ?? null,
    });
    if (error) {
      console.error(`[line-webhook] 寫入排程紀錄失敗 (${job})`, error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[line-webhook] 寫入排程紀錄失敗 (${job})`, err instanceof Error ? err.message : String(err));
    return false;
  }
}

/** 靠 /push 送出、由 /push 代寫執行紀錄的雲端排程（排程本身不寫資料庫） */
const PUSH_JOBS: readonly unknown[] = ['weekly-outing'];

export const isPushJob = (v: unknown): v is string => PUSH_JOBS.includes(v);

/** 推播結果換成執行紀錄；卡片做不出來改送純文字也算有跑 */
export function pushJobRun(results: { ok: boolean; status: number }[], cardCount: number): { ok: boolean; detail: string } {
  const failed = results.find((r) => !r.ok);
  if (failed) return { ok: false, detail: `LINE 推播失敗：${failed.status ? `HTTP ${failed.status}` : '連線錯誤'}` };
  return { ok: true, detail: `已推播，${cardCount ? `卡片 ${cardCount} 張` : '純文字'}` };
}

/** 分頁讀出全部未完成地點（idea / proposed / confirmed），避免 PostgREST 1000 筆上限漏資料 */
async function fetchCandidatePlaces(db: SupabaseClient): Promise<PlaceFreshnessRow[]> {
  const rows: PlaceFreshnessRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('dating_map_places')
      .select('id,name,category,status,note,lat,lng,is_indoor,stale_reason,stale_checked_at')
      .in('status', [...CANDIDATE_STATUSES])
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as PlaceFreshnessRow[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** 懶人包停留點的地點 id（推薦、行程都從懶人包出來，先確認這些還開著） */
async function fetchGuidePlaceIds(db: SupabaseClient): Promise<Set<number>> {
  const ids = new Set<number>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('dating_map_guide_stops')
      .select('place_id')
      .not('place_id', 'is', null)
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) {
      // 讀不到就照舊只看查過的先後，不擋整個檢查
      console.error('[line-webhook] 歇業檢查讀懶人包停留點失敗', error.message);
      return ids;
    }
    for (const row of (data ?? []) as { place_id: number | null }[]) if (row.place_id != null) ids.add(row.place_id);
    if (!data || data.length < PAGE) return ids;
  }
}

/** 這次要查哪幾家：店家類、有座標、90 天內沒查過；懶人包用到的先，同一組裡最久沒查的先 */
export function pickShopCandidates<T extends Pick<PlaceFreshnessRow, 'id' | 'category' | 'lat' | 'lng' | 'stale_checked_at'>>(
  places: T[],
  guidePlaceIds: Set<number>,
  now: Date,
  max: number
): T[] {
  const cutoffMs = now.getTime() - FRESHNESS_RECHECK_DAYS * 86_400_000;
  const checkedAt = (p: T) => (p.stale_checked_at ? Date.parse(p.stale_checked_at) : -Infinity);
  return places
    .filter(
      (p) =>
        SHOP_CATEGORIES.has(p.category) &&
        p.lat != null &&
        p.lng != null &&
        (p.stale_checked_at == null || Date.parse(p.stale_checked_at) < cutoffMs)
    )
    .sort((a, b) => {
      const ga = guidePlaceIds.has(a.id) ? 0 : 1;
      const gb = guidePlaceIds.has(b.id) ? 0 : 1;
      if (ga !== gb) return ga - gb;
      const ta = checkedAt(a);
      const tb = checkedAt(b);
      return ta !== tb ? ta - tb : a.id - b.id;
    })
    .slice(0, max);
}

async function setStaleFlag(
  db: SupabaseClient,
  passphrase: string,
  id: number,
  reason: StaleReason | null,
  checkedAt: string | null
): Promise<boolean> {
  const { error } = await db.rpc('dating_map_set_stale', {
    p_passphrase: passphrase,
    p_id: id,
    p_reason: reason,
    p_checked: checkedAt,
  });
  if (error) {
    console.error(`[line-webhook] 更新歇業標記失敗 (id=${id})`, error.message);
    return false;
  }
  return true;
}

/** 每週檢查願望清單：先掃全部候選的展期備註，再輪流以 Google Places 查最多 15 筆商家營業狀態 */
export async function runFreshnessCheck(
  db: SupabaseClient,
  passphrase: string,
  today: string,
  now: Date = new Date()
): Promise<FreshnessResult> {
  const places = await fetchCandidatePlaces(db);
  let ended = 0;
  let checked = 0;
  let closed = 0;
  let paused = 0;
  let cleared = 0;
  let rpcErrors = 0;
  let stoppedReason: string | null = null;

  // 1. 展期結束檢查（不耗 Google 額度，掃全部候選）
  for (const place of places) {
    if (!isExhibitionEnded(place.note, today)) continue;
    if (place.stale_reason === 'ended') continue;
    const ok = await setStaleFlag(db, passphrase, place.id, 'ended', null);
    if (ok) {
      place.stale_reason = 'ended';
      ended += 1;
    } else {
      rpcErrors += 1;
    }
  }

  // 2. 商家歇業檢查（最多 15 筆，90 天內查過的跳過；懶人包會用到的先查，再來最久沒查的）
  const guidePlaceIds = await fetchGuidePlaceIds(db);
  const shopCandidates = pickShopCandidates(places, guidePlaceIds, now, FRESHNESS_MAX_LOOKUPS);

  for (let i = 0; i < shopCandidates.length; i += 1) {
    const place = shopCandidates[i];
    const access = await mapsAccess(db, 1);
    if ('failure' in access) {
      stoppedReason = `停在第 ${i + 1} 筆（${access.failure}）`;
      break;
    }

    let match: Awaited<ReturnType<typeof search>>;
    try {
      const target: HoursTarget = {
        id: place.id,
        name: place.name,
        lat: place.lat!,
        lng: place.lng!,
        is_indoor: place.is_indoor,
      };
      match = await search(access.key, target);
    } catch (err) {
      const msg = err instanceof DailyLimitError ? '每日上限' : err instanceof Error ? err.message : 'Google 查詢失敗';
      console.error(`[line-webhook] 歇業檢查查詢失敗 (id=${place.id})`, msg);
      stoppedReason = `停在第 ${i + 1} 筆（${msg}）`;
      break;
    }

    let nextReason: StaleReason | null = place.stale_reason;
    if (match) {
      if (match.businessStatus === 'CLOSED_PERMANENTLY') {
        nextReason = 'closed';
        if (place.stale_reason !== 'closed') closed += 1;
      } else if (match.businessStatus === 'CLOSED_TEMPORARILY') {
        nextReason = 'paused';
        if (place.stale_reason !== 'paused') paused += 1;
      } else if (place.stale_reason === 'closed' || place.stale_reason === 'paused') {
        nextReason = null;
        cleared += 1;
      }
    }

    const ok = await setStaleFlag(db, passphrase, place.id, nextReason, new Date().toISOString());
    if (ok) {
      checked += 1;
    } else {
      rpcErrors += 1;
    }
  }

  const ok = rpcErrors === 0;
  const parts = [`展期結束 ${ended}`, `查詢 ${checked}/${shopCandidates.length}`, `歇業 ${closed}`, `暫停 ${paused}`];
  if (cleared > 0) parts.push(`恢復營業 ${cleared}`);
  if (stoppedReason) parts.push(stoppedReason);
  if (rpcErrors > 0) parts.push(`寫入失敗 ${rpcErrors}`);

  await reportJobRun(db, passphrase, 'line-places-freshness', ok, parts.join('、'));
  return { ok, scanned: places.length, ended, checked, closed, paused, cleared, stoppedReason };
}

type Flex = Record<string, unknown>;

function buildHealthAlertMessage(alerts: JobHealthRow[]): Flex {
  const rows: Flex[] = alerts.map((a) => {
    const statusLabel = a.status === 'failed' ? '執行失敗' : '逾時未執行';
    const badgeColor = a.status === 'failed' ? '#B8432F' : '#8C6A1B';
    const badgeBg = a.status === 'failed' ? '#FBE3DC' : '#FFF1CC';
    const items: Flex[] = [
      {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        alignItems: 'center',
        contents: [
          { type: 'text', text: a.label, weight: 'bold', size: 'sm', color: '#3E3A39', flex: 1, wrap: true },
          {
            type: 'box',
            layout: 'vertical',
            backgroundColor: badgeBg,
            cornerRadius: 'md',
            paddingTop: 'xs',
            paddingBottom: 'xs',
            paddingStart: 'sm',
            paddingEnd: 'sm',
            flex: 0,
            contents: [{ type: 'text', text: statusLabel, size: 'xs', weight: 'bold', color: badgeColor, wrap: false }],
          },
        ],
      },
    ];
    if (a.detail) {
      items.push({ type: 'text', text: a.detail, size: 'xs', color: '#6F6764', wrap: true, margin: 'xs' });
    }
    return {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#F7F0E4',
      cornerRadius: 'md',
      paddingAll: 'sm',
      contents: items,
    };
  });

  return {
    type: 'flex',
    altText: '⚠️ 排程異常',
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',
        backgroundColor: '#FFFCF6',
        contents: [
          { type: 'text', text: `⚠️ 排程異常（${alerts.length} 項）`, weight: 'bold', size: 'lg', color: '#B8432F' },
          ...rows,
          { type: 'text', text: '同一個異常 72 小時內只通知一次', size: 'xs', color: '#6F6764', wrap: true },
        ],
      },
    },
  };
}

/** 每日 09:30 健康檢查：評估啟用中排程、72 小時去重、異常推給 LINE_REMINDER_OWNER、寫 alert 與 job run */
export async function runHealthCheck(
  db: SupabaseClient,
  passphrase: string,
  config: { userId: string; token: string; now?: Date }
): Promise<HealthCheckResult> {
  const now = config.now ?? new Date();
  const { data, error } = await db.rpc('dating_map_job_health', {
    p_passphrase: passphrase,
    p_now: now.toISOString(),
  });
  if (error) {
    await reportJobRun(db, passphrase, 'health-check', false, `健康檢查查詢失敗：${error.message}`);
    throw error;
  }

  const rows = (data ?? []) as JobHealthRow[];
  const unhealthy = rows.filter((r) => r.status !== 'ok');

  let toAlert: JobHealthRow[] = [];
  if (unhealthy.length > 0) {
    const cutoffIso = new Date(now.getTime() - ALERT_DEDUP_HOURS * 3_600_000).toISOString();
    const { data: recentAlerts, error: alertErr } = await db
      .from('dating_map_job_alerts')
      .select('job,status,alerted_at')
      .gte('alerted_at', cutoffIso);
    if (alertErr) {
      await reportJobRun(db, passphrase, 'health-check', false, `讀取通知紀錄失敗：${alertErr.message}`);
      throw alertErr;
    }
    const alertedKeys = new Set(
      ((recentAlerts ?? []) as { job: string; status: string }[]).map((a) => `${a.job}:${a.status}`)
    );
    toAlert = unhealthy.filter((u) => !alertedKeys.has(`${u.job}:${u.status}`));
  }

  if (toAlert.length > 0) {
    const message = buildHealthAlertMessage(toAlert);
    let res: Response;
    try {
      res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}` },
        body: JSON.stringify({ to: config.userId, messages: [message] }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      const errDetail = `LINE 推播失敗：${err instanceof Error ? err.message : '網路錯誤'}`;
      console.error('[line-webhook] 健康檢查推播失敗', errDetail);
      await reportJobRun(db, passphrase, 'health-check', false, errDetail);
      throw err;
    }
    if (!res.ok) {
      const errDetail = `LINE 推播失敗 HTTP ${res.status}`;
      console.error('[line-webhook] 健康檢查推播失敗', res.status, await res.text());
      await reportJobRun(db, passphrase, 'health-check', false, errDetail);
      throw new Error(errDetail);
    }

    const { error: recErr } = await db.rpc('dating_map_job_record_alerts', {
      p_passphrase: passphrase,
      p_items: toAlert.map((a) => ({ job: a.job, status: a.status })),
    });
    if (recErr) {
      console.error('[line-webhook] 寫入異常通知紀錄失敗', recErr.message);
    }
  }

  const detail =
    toAlert.length > 0
      ? `通知 ${toAlert.length} 項：${toAlert.map((a) => `${a.label}(${a.status})`).join('、')}`
      : unhealthy.length > 0
        ? `異常 ${unhealthy.length} 項（72 小時內已通知）`
        : '全部正常';
  await reportJobRun(db, passphrase, 'health-check', true, detail);

  return {
    ok: true,
    total: rows.length,
    unhealthy: unhealthy.length,
    alerted: toAlert.length,
    skippedByDedup: unhealthy.length - toAlert.length,
  };
}

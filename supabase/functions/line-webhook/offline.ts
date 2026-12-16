/**
 * 📴 LINE「離線行程」：把今天起第一個有計畫的日子（或指定那天）的行程與懶人包寫成一則純文字，
 * 留在聊天室裡，山上沒訊號也翻得到。挑選與排版在 offline-core.ts，網頁離線版用同一支。只讀不寫
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  OFFLINE_DAYS,
  arriveChoices,
  liveLogs,
  offlineAddDays,
  offlineReplyText,
  pickOfflineDays,
  tripDayText,
  tripSteps,
  type OfflineDay,
  type OfflineGuideRow,
  type OfflineLogRow,
  type OfflinePlaceRow,
} from './offline-core.ts';

const PLACE_COLUMNS = 'id,name,category,status,visit_date,sort_order,lat,lng,address,note,mrt_station,is_indoor';
const GUIDE_SELECT = 'id,title,summary,stops:dating_map_guide_stops(seq,place_id,label,time_text,transit,tip,must_try,cost)';

/** asked＝使用者指定的日期（YYYY-MM-DD）；沒指定就從今天看 OFFLINE_DAYS 天 */
export async function offlineReply(db: SupabaseClient, asked: string | null, today: string): Promise<string> {
  return offlineReplyText(await loadOfflineDays(db, asked ?? today, asked ? 1 : OFFLINE_DAYS), asked);
}

/**
 * 🎒 LINE「下一站」：今天走到哪、下一站怎麼去，跟網頁旅途中首頁同一套（offline-core.ts tripSteps）。
 * 按鈕是「🏁 到了」＝跟「去過」同一個打卡流程（wish.ts markDone）
 */
export async function tripNextReply(
  db: SupabaseClient,
  today: string
): Promise<{ text: string; arrive: { placeId: number; name: string }[] }> {
  const [day] = await loadOfflineDays(db, today, 1);
  if (!day || !tripSteps(day).steps.length) {
    return {
      text: '🎒 今天沒有排行程，也沒有選好的懶人包。\n出遊當天先在網頁按「📅 照這個排行程」或在 LINE 按「👍 就去這條」，再傳「下一站」。\n想看之後的安排就傳「離線行程」。',
      arrive: [],
    };
  }
  return { text: tripDayText(day), arrive: arriveChoices(tripSteps(day).steps) };
}

async function loadOfflineDays(db: SupabaseClient, from: string, count: number): Promise<OfflineDay[]> {
  const to = offlineAddDays(from, count - 1);

  const [dayRes, logRes, guideRes] = await Promise.all([
    db.from('dating_map_places').select(PLACE_COLUMNS).in('status', ['confirmed', 'done']).gte('visit_date', from).lte('visit_date', to),
    db.from('dating_map_outing_log').select('id,guide_id,target_date').gte('target_date', from).lte('target_date', to),
    db.from('dating_map_guides').select(GUIDE_SELECT),
  ]);
  if (dayRes.error) throw dayRes.error;
  if (logRes.error) throw logRes.error;
  if (guideRes.error) throw guideRes.error;

  const logs = (logRes.data ?? []) as OfflineLogRow[];
  let replaced: number[] = [];
  if (logs.length) {
    const { data, error } = await db.from('dating_map_outing_log').select('replaced_log_id').in('replaced_log_id', logs.map((l) => l.id));
    if (error) throw error;
    replaced = (data ?? []).map((r: { replaced_log_id: number }) => r.replaced_log_id);
  }

  const guides = (guideRes.data ?? []) as OfflineGuideRow[];
  const dayPlaces = (dayRes.data ?? []) as OfflinePlaceRow[];
  const live = liveLogs(logs, replaced);
  // 先挑出哪幾條懶人包，再只補讀那幾條各站的地點（地址、座標）
  const first = pickOfflineDays({ from, count, places: dayPlaces, guides, logs: live });
  const chosen = new Set(first.flatMap((d) => d.guides.map((g) => g.id)));
  const known = new Set(dayPlaces.map((p) => p.id));
  const needIds = [
    ...new Set(
      guides.filter((g) => chosen.has(g.id)).flatMap((g) => g.stops.flatMap((s) => (s.place_id != null && !known.has(s.place_id) ? [s.place_id] : [])))
    ),
  ];
  let extra: OfflinePlaceRow[] = [];
  if (needIds.length) {
    const { data, error } = await db.from('dating_map_places').select(PLACE_COLUMNS).in('id', needIds);
    if (error) throw error;
    extra = (data ?? []) as OfflinePlaceRow[];
  }

  return extra.length ? pickOfflineDays({ from, count, places: [...dayPlaces, ...extra], guides, logs: live }) : first;
}

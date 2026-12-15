/**
 * 🌙 出發前一晚檢查：每天 20:00 看明天排好的出遊（同雨天 B 計畫的計畫來源：行程那天定案的地點、👍 就去這條／推薦過的懶人包），
 * 每個計畫檢查：天氣與要不要 B 計畫、各站那天有沒有開（Google 營業時間，整次最多 HOURS_BUDGET 個）、
 * 網站標記歇業的站、路上的名單美食有沒有開、哪些要先訂位。結果存 dating_map_night_checks，網頁行程讀同一筆。
 * 純邏輯與文字在 nightcheck-core.ts（網頁也用）
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { HOURS_CATEGORIES, STALE_TEXT } from './checkup.ts';
import { badgeLine, listedNearStops, mapsUrl } from './foodlists.ts';
import { spansText, type DayHours, type HoursLookup, type HoursTarget } from './hours.ts';
import { checkRain, needsPlanB, rainPackLine, swapFor, type RainCheck } from './rain.ts';
import { fetchGuides, type Stop } from './suggest.ts';
import {
  bookingReason,
  listedBookingReason,
  type NightBooking,
  type NightCheckPlan,
  type NightCheckResult,
  type NightFood,
  type NightStop,
  type StopState,
} from './nightcheck-core.ts';

/** 一次檢查最多查幾個地點的營業時間（雨天 B 計畫自己另有 8 個） */
export const HOURS_BUDGET = 10;
/** 每個計畫最多列幾家路上的名單美食 */
const FOOD_MAX = 3;
/** 名單店離站多遠以內 */
const FOOD_KM = 0.8;
const STOPS_MAX = 12;

interface PlaceInfo {
  id: number;
  note: string | null;
  stale_reason: string | null;
  category: string;
}

const meters = (d: number) => (d < 1 ? `${Math.max(50, Math.round(d * 20) * 50)} 公尺` : `${d.toFixed(1)} 公里`);

function hoursNote(h: DayHours): { state: StopState; note: string | null } {
  if (h.state === 'open') return { state: 'open', note: spansText(h.spans) };
  if (h.state === 'closed') return { state: 'closed', note: h.reason };
  return { state: h.state, note: null };
}

/** 一個計畫的每一站：網站標記歇業的直接標；要查營業時間的分類交給 hours（額度 budget 共用） */
async function planStops(
  r: RainCheck,
  info: Map<number, PlaceInfo>,
  hours: HoursLookup,
  budget: { left: number },
): Promise<NightStop[]> {
  const places = r.plan.places.slice(0, STOPS_MAX);
  const targets: HoursTarget[] = places
    .filter((p) => p.lat != null && p.lng != null && HOURS_CATEGORIES.has(p.category) && !info.get(p.id)?.stale_reason)
    .slice(0, budget.left)
    .map((p) => ({ id: p.id, name: p.name, lat: p.lat!, lng: p.lng!, is_indoor: p.is_indoor }));
  budget.left -= targets.length;
  if (targets.length) await hours.load(targets);
  const asked = new Set(targets.map((t) => t.id));
  return places.map((p) => {
    const stale = info.get(p.id)?.stale_reason;
    if (stale) return { name: p.name, state: 'stale', note: STALE_TEXT[stale] ?? '網站標記可能不能去' };
    if (!HOURS_CATEGORIES.has(p.category)) return { name: p.name, state: 'open', note: null };
    if (!asked.has(p.id)) return { name: p.name, state: 'unknown', note: null };
    return { name: p.name, ...hoursNote(hours.on(p.id, r.plan.date)) };
  });
}

/** 路上的名單美食（每站 800 公尺內分數最高的，整條最多 3 家），也查有沒有開；負的 id 只是給營業時間快取用 */
async function planFood(
  db: SupabaseClient,
  r: RainCheck,
  hours: HoursLookup,
  budget: { left: number },
  nextId: { value: number },
): Promise<{ food: NightFood[]; bookings: NightBooking[] }> {
  const stops = r.plan.places;
  const near = await listedNearStops(db, stops, FOOD_KM, 1, FOOD_MAX);
  const picks = [...near.entries()].flatMap(([i, list]) => list.map((x) => ({ ...x, stop: stops[i] })));
  // 已經是行程裡的一站就不重複列
  const names = new Set(stops.map((p) => p.name));
  const fresh = picks.filter((x) => !names.has(x.shop.name));
  const withIds = fresh.map((x) => ({ ...x, id: nextId.value-- }));
  const targets = withIds.slice(0, budget.left).map((x) => ({ id: x.id, name: x.shop.name, lat: x.shop.lat, lng: x.shop.lng, is_indoor: true }));
  budget.left -= targets.length;
  if (targets.length) await hours.load(targets);
  const asked = new Set(targets.map((t) => t.id));
  const food = withIds.map((x) => ({
    name: x.shop.name,
    badges: x.shop.badges,
    near: `離${x.stop.name} ${meters(x.km)}`,
    ...(asked.has(x.id) ? hoursNote(hours.on(x.id, r.plan.date)) : { state: 'unknown' as const, note: null }),
    url: mapsUrl(x.shop),
  }));
  const bookings = withIds.flatMap((x) => {
    const why = listedBookingReason(x.shop.badges);
    return why ? [{ name: x.shop.name, why: `${badgeLine(x.shop.badges, 1)}，${why}` }] : [];
  });
  return { food, bookings };
}

/** 一個計畫要先訂的：懶人包每站的小提醒／必吃／費用、地點備註、DIY */
function planBookings(r: RainCheck, info: Map<number, PlaceInfo>, guideStops: Stop[]): NightBooking[] {
  const out: NightBooking[] = [];
  const seen = new Set<string>();
  const add = (name: string, why: string | null) => {
    if (!why || seen.has(name)) return;
    seen.add(name);
    out.push({ name, why });
  };
  for (const s of guideStops) add(s.place?.name ?? s.label, bookingReason([s.tip, s.must_try, s.cost, s.place ? info.get(s.place.id)?.note : null], s.place?.category));
  for (const p of r.plan.places) add(p.name, bookingReason([info.get(p.id)?.note], p.category));
  return out;
}

/** 檢查那天每個計畫；沒排出遊回 plans: [] */
export async function runNightCheck(db: SupabaseClient, date: string, today: string): Promise<NightCheckResult> {
  const checks = await checkRain(db, date, today);
  const result: NightCheckResult = { date, checkedAt: new Date().toISOString(), plans: [] };
  if (!checks.length) return result;

  const ids = [...new Set(checks.flatMap((r) => r.plan.places.map((p) => p.id)))];
  const info = new Map<number, PlaceInfo>();
  if (ids.length) {
    const { data, error } = await db.from('dating_map_places').select('id,note,stale_reason,category').in('id', ids);
    if (error) throw error;
    for (const row of (data ?? []) as PlaceInfo[]) info.set(row.id, row);
  }

  const budget = { left: HOURS_BUDGET };
  const nextId = { value: -1 };
  for (const r of checks) {
    const hours = r.hours;
    const guideStops = (
      await Promise.all(r.plan.guideIds.map((id) => fetchGuides(db, { id }).then((g) => g[0]?.stops ?? [])))
    ).flat();
    const stops = await planStops(r, info, hours, budget);
    const { food, bookings: foodBookings } = await planFood(db, r, hours, budget, nextId);
    const w = r.forecast?.day;
    const plan: NightCheckPlan = {
      key: r.plan.key,
      title: r.plan.title,
      source: r.plan.source,
      weather: w
        ? {
            rainChance: w.rainChance,
            rainMm: Math.round(w.rainMm * 10) / 10,
            feelsMin: w.feelsMin,
            feelsMax: w.feelsMax,
            wet: r.wet,
            needsB: needsPlanB(r),
            dry: r.dry ? `${r.dry.start}:00–${r.dry.end}:00` : null,
            pack: r.wet ? rainPackLine(w) : null,
          }
        : null,
      stops,
      food,
      bookings: [...planBookings(r, info, guideStops), ...foodBookings],
      b: r.b
        ? { title: r.b.kind === 'guide' ? r.b.candidate.guide.title : r.b.places.map((x) => x.place.name).join('、'), swap: swapFor(r) }
        : null,
      hoursFailure: hours.failure,
    };
    result.plans.push(plan);
  }
  return result;
}

/** 存起來給網頁讀（同一天的舊結果換掉）；失敗只記 log，推播照常 */
export async function saveNightCheck(db: SupabaseClient, pass: string, result: NightCheckResult, by: string | null): Promise<boolean> {
  const { error } = await db.rpc('dating_map_night_check_save', {
    p_passphrase: pass,
    p_target_date: result.date,
    p_plans: result.plans.map((p) => ({ key: p.key, title: p.title, result: { ...p, date: result.date, checkedAt: result.checkedAt } })),
    p_by: by,
  });
  if (error) {
    console.error('[line-webhook] 出發前檢查存檔失敗', error.message);
    return false;
  }
  return true;
}

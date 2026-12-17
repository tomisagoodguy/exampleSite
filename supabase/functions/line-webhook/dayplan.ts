/**
 * 一句話排出一天：用懶人包、願望清單與地點資料，排出最多 3 套行程，核對天氣與營業時間。
 * 只讀資料，不寫入；排版在 dayplan-cards.ts，文字解析在 dayplan-parse.ts。
 */
import { badgeLine, badgesByPlace, listedNearStops } from './foodlists.ts';
import { dayKind, honestExtra, honestNotes, type DayKind, type HonestNote } from './honest.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { ACT_RULE, CATEGORY_ACT, hhmm, type Act, type DayRequest } from './dayplan-parse.ts';
import { getSavedLocation } from './food.ts';
import { guideHasNope, isNoped } from './reactions.ts';
import { HoursLookup, spansText } from './hours.ts';
import { directionsUrl, legMinutes, onTheWay, orderStops, roadKm, routeKm, WALK_KM, type Detour, type LatLng, type RouteStop } from './route.ts';
import { distanceKm, isWet, ORIGIN, summarizeWeather, type DayWeather } from './suggest.ts';

export interface PlanPlace {
  id: number;
  name: string;
  category: string;
  lat: number;
  lng: number;
  is_indoor: boolean | null;
  liked_by: string[] | null;
  status: string | null;
  area: string | null;
  stale_reason?: string | null;
}

export interface PlanGuideStop {
  seq: number;
  label: string;
  cost: string | null;
  tip: string | null;
  must_try: string | null;
  place: (Omit<PlanPlace, 'lat' | 'lng'> & { lat: number | null; lng: number | null }) | null;
}

export interface PlanGuide {
  id: number;
  title: string;
  duration: string;
  occasions?: string[] | null;
  stops: PlanGuideStop[];
}

export interface PlanStop {
  place: PlanPlace;
  act: Act;
  minutes: number;
  /** 兩個人大概花多少 */
  cost: number;
  /** guide＝懶人包原文寫的花費；estimate＝依類型估的 */
  costFrom: 'guide' | 'estimate';
  /** 懶人包的必點／小提醒 */
  hint: string | null;
  /** 懶人包這站的原文（小提醒、必點、花費），誠實提醒會看 */
  texts?: string[];
  /** 🧭 誠實提醒；minutes 已經加上多抓的時間 */
  honest?: HonestNote[];
}

export interface DraftPlan {
  title: string;
  guideId: number | null;
  stops: PlanStop[];
  /** 估計路程（公里） */
  km: number;
  cost: number;
  score: number;
}

export interface TimedStop extends PlanStop {
  arrive: number;
  leave: number;
  /** 到這站的交通；第一站是 null */
  legKm: number | null;
  /** 營業時間的說明或警告 */
  hours?: { info?: string; warn?: string };
}

export interface DayPlan {
  title: string;
  guideId: number | null;
  stops: TimedStop[];
  km: number;
  cost: number;
  /** 預算內 true、超過 false、沒給預算 null */
  inBudget: boolean | null;
  end: number;
  overtime: boolean;
  /** 路上順便可去的想做清單 */
  onWay: Detour<PlanPlace>[];
  /** 各站 800 公尺內的名單美食（米其林、必比登、500碗…），一行一家；名單讀不到是空陣列 */
  nearFood?: string[];
  mapUrl: string | null;
}

export interface DayPlanResult {
  req: DayRequest;
  plans: DayPlan[];
  weather: DayWeather | null;
  originLabel: string;
  /** 給使用者看的說明，例如對不到地名、都超過預算 */
  notices: string[];
  /** 營業時間整個沒查到的原因 */
  hoursFailure: string | null;
}

export interface BuildContext {
  origin: LatLng;
  /** 那天會下雨；查不到天氣是 null */
  wet: boolean | null;
  rng: () => number;
}

const PLANS_MAX = 3;
/** 排好後多留幾套，營業時間對不上時遞補 */
const DRAFTS_MAX = 8;
/** 補站時離行程多近才算順 */
const FILL_KM = 1.5;
const FILL_KM_WIDE = 3;
/** 兩套行程中心太近就只留一套，給的選擇才不一樣 */
const SAME_AREA_KM = 0.8;
/** 起點多遠以內：半天 25 公里、一整天 50 公里；有指定地區就不限 */
const HALF_DAY_KM = 25;
const FULL_DAY_KM = 50;
const ANCHORS_MAX = 40;
/** 一次最多查幾個地點的營業時間（Google 每天只有 100 次） */
export const HOURS_CAP = 12;
/** 交通每段兩個人大概多少，只算車程那段 */
const TRANSIT_COST = 60;
const CHECK_HOURS = new Set(['food', 'cafe', 'museum', 'shop', 'diy']);
const OUTDOOR_CATEGORIES = new Set(['walk', 'scenery']);
const ALWAYS_OPEN = new Set(['walk', 'scenery']);

export const isWishPlace = (p: { status: string | null }) => p.status === 'proposed' || p.status === 'confirmed';
const isDonePlace = (p: { status: string | null }) => p.status === 'done';
const isOutdoor = (p: PlanPlace) => p.is_indoor === false || (p.is_indoor == null && OUTDOOR_CATEGORIES.has(p.category));
const located = (p: PlanGuideStop['place']): p is PlanPlace => p != null && p.lat != null && p.lng != null;
const usable = (p: PlanPlace) => !p.stale_reason && p.category !== 'stay';

/** 這個地點能不能當這件事 */
export function fits(place: PlanPlace, act: Act): boolean {
  const rule = ACT_RULE[act];
  if (!rule.categories.includes(place.category)) return false;
  if (rule.nameRequired && !rule.name?.test(place.name)) return false;
  return true;
}

/** 越高越適合：名稱對得上（甜點店、夜市）、在想做清單、被按讚的優先，去過的往後 */
function placeScore(place: PlanPlace, act: Act): number {
  const rule = ACT_RULE[act];
  return (
    (rule.name?.test(place.name) ? 1 : 0) +
    (isWishPlace(place) ? 1.2 : 0) +
    (place.liked_by?.length ? 0.3 : 0) -
    (isDonePlace(place) ? 0.8 : 0)
  );
}

/** 懶人包原文的花費：「約 150 元」「人均 300」「免費」；讀不到數字回 null */
export function parseCost(text: string | null): number | null {
  if (!text) return null;
  if (/免費|不用錢|0 ?元/.test(text) && !/\d{2,}/.test(text.replace(/0 ?元/, ''))) return 0;
  const nums = [...text.replace(/,/g, '').matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])).filter((n) => n >= 10 && n <= 100000);
  if (!nums.length) return null;
  const n = Math.max(...nums);
  return /人均|每人|一人|\/人|／人|每位|一位/.test(text) ? n * 2 : n;
}

function toStop(place: PlanPlace, act: Act, guideStop?: PlanGuideStop): PlanStop {
  const rule = ACT_RULE[act];
  const fromGuide = parseCost(guideStop?.cost ?? null);
  return {
    place,
    act,
    minutes: rule.minutes,
    cost: fromGuide ?? rule.cost,
    costFrom: fromGuide != null ? 'guide' : 'estimate',
    hint: guideStop?.must_try || guideStop?.tip || null,
    texts: [guideStop?.tip, guideStop?.must_try, guideStop?.cost].filter((t): t is string => !!t),
  };
}

/** 加上誠實提醒：要排隊、假日人多、步道比官方久的站，待的時間多抓（honest.ts，跟健檢同一支） */
export function applyHonest(
  stops: PlanStop[],
  day: DayKind,
  notes: ReadonlyMap<number, string | null> = new Map(),
  badges: ReadonlyMap<number, string[]> = new Map()
): PlanStop[] {
  return stops.map((s) => {
    const honest = honestNotes(
      {
        name: s.place.name,
        category: s.place.category,
        texts: [...(s.texts ?? []), notes.get(s.place.id)],
        badges: badges.get(s.place.id),
        baseMinutes: s.minutes,
      },
      day
    );
    return honest.length ? { ...s, minutes: s.minutes + honestExtra(honest), honest } : s;
  });
}

/** 排進去的站的地點備註（全部地點不讀備註，太大） */
async function fetchNotes(db: SupabaseClient, ids: number[]): Promise<Map<number, string | null>> {
  const out = new Map<number, string | null>();
  if (!ids.length) return out;
  const { data, error } = await db.from('dating_map_places').select('id,note').in('id', ids);
  if (error) {
    console.error('[line-webhook] 排一天讀備註失敗', error.message);
    return out;
  }
  for (const r of (data ?? []) as { id: number; note: string | null }[]) out.set(r.id, r.note);
  return out;
}

/** 一站一站算時間：從起始時間開始，每站待預估的時間，加上站與站之間的交通 */
export function schedule(stops: PlanStop[], start: number): { stops: TimedStop[]; end: number } {
  let t = start;
  const out: TimedStop[] = [];
  stops.forEach((s, i) => {
    const legKm = i ? roadKm(stops[i - 1].place, s.place) : null;
    if (legKm != null) t += legMinutes(legKm);
    // 對齊到 5 分鐘，看起來比較像人排的
    const arrive = Math.round(t / 5) * 5;
    const leave = arrive + s.minutes;
    out.push({ ...s, arrive, leave, legKm });
    t = leave;
  });
  return { stops: out, end: t };
}

export function planCost(stops: PlanStop[]): number {
  const legs = stops.slice(1).filter((s, i) => roadKm(stops[i].place, s.place) > WALK_KM).length;
  return stops.reduce((sum, s) => sum + s.cost, 0) + legs * TRANSIT_COST;
}

const centroid = (stops: PlanStop[]): LatLng => ({
  lat: stops.reduce((s, x) => s + x.place.lat, 0) / stops.length,
  lng: stops.reduce((s, x) => s + x.place.lng, 0) / stops.length,
});

const matchesNear = (near: string, p: PlanPlace) => p.name.includes(near) || (p.area ?? '').includes(near);

/** 排順序：說了「再／然後」就照說的；沒說就排最短，晚餐和夜市放最後 */
function arrange(stops: PlanStop[], req: DayRequest, keepOrder: boolean): PlanStop[] {
  if (req.fixedOrder) {
    const rank = (s: PlanStop) => {
      const i = req.acts.indexOf(s.act);
      return i < 0 ? req.acts.length : i;
    };
    return stops.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map((x) => x.s);
  }
  if (keepOrder) return stops;
  const dinnerAct = req.acts.includes('night') ? 'night' : 'meal';
  const route: RouteStop<PlanStop>[] = stops.map((s) => ({
    item: s,
    at: s.place,
    pin: req.dinnerLast && s.act === dinnerAct ? 'last' : undefined,
  }));
  return orderStops(route).stops.map((r) => r.item);
}

/** 把補的站插進懶人包順序裡多繞最少的位置 */
function insertCheapest(base: PlanStop[], extra: PlanStop): PlanStop[] {
  let best = base.length;
  let bestExtra = Infinity;
  for (let i = 0; i <= base.length; i++) {
    const a = base[i - 1]?.place;
    const b = base[i]?.place;
    const add = (a ? roadKm(a, extra.place) : 0) + (b ? roadKm(extra.place, b) : 0) - (a && b ? roadKm(a, b) : 0);
    if (add < bestExtra) {
      bestExtra = add;
      best = i;
    }
  }
  return [...base.slice(0, best), extra, ...base.slice(best)];
}

/** 在 around 附近找一個能做 act 的地點；先找 1.5 公里內，沒有再放寬到 3 公里 */
function pickNear(act: Act, around: LatLng[], places: PlanPlace[], used: Set<number>, wet: boolean | null): PlanPlace | null {
  const near = (limit: number) =>
    places
      .filter((p) => !used.has(p.id) && fits(p, act))
      .map((p) => ({ p, km: Math.min(...around.map((a) => distanceKm(a, p))) }))
      .filter((x) => x.km <= limit);
  const list = near(FILL_KM).length ? near(FILL_KM) : near(FILL_KM_WIDE);
  if (!list.length) return null;
  const value = (x: { p: PlanPlace; km: number }) => placeScore(x.p, act) - x.km * 0.6 - (wet && isOutdoor(x.p) ? 1 : 0);
  return list.sort((a, b) => value(b) - value(a))[0].p;
}

/** 一條懶人包裡最符合的一段連續站；回傳涵蓋幾件想做的事 */
function bestWindow(stops: { stop: PlanGuideStop; place: PlanPlace }[], acts: Act[], maxStops: number) {
  let best: { from: number; to: number; covered: Set<Act>; wish: number } | null = null;
  for (let from = 0; from < stops.length; from++) {
    for (let to = from; to < Math.min(stops.length, from + maxStops); to++) {
      const slice = stops.slice(from, to + 1);
      const covered = new Set(acts.filter((a) => slice.some((s) => fits(s.place, a))));
      const wish = slice.filter((s) => isWishPlace(s.place)).length;
      const better =
        !best ||
        covered.size > best.covered.size ||
        (covered.size === best.covered.size && (wish > best.wish || (wish === best.wish && to - from < best.to - best.from)));
      if (better) best = { from, to, covered, wish };
    }
  }
  return best;
}

function maxStopsFor(req: DayRequest): number {
  const minutes = req.window.end - req.window.start;
  return Math.max(2, Math.min(6, Math.floor(minutes / 75)));
}

/** 這套行程給幾分；越高越先推 */
function scorePlan(stops: PlanStop[], fromGuide: boolean, req: DayRequest, ctx: BuildContext): number {
  const wish = stops.filter((s) => isWishPlace(s.place)).length;
  const liked = stops.filter((s) => s.place.liked_by?.length).length;
  const done = stops.filter((s) => isDonePlace(s.place)).length;
  const outdoorShare = stops.filter((s) => isOutdoor(s.place)).length / stops.length;
  const km = orderKm(stops);
  const cost = planCost(stops);
  const fromOrigin = distanceKm(ctx.origin, centroid(stops));
  let score =
    Math.min(wish, 2) +
    liked * 0.3 -
    done * 0.6 +
    (fromGuide ? 0.5 : 0) -
    km * 0.03 -
    (fromOrigin / FULL_DAY_KM) * 0.4 +
    ctx.rng() * 0.6;
  if (ctx.wet) score -= outdoorShare * 1.5;
  if (req.budget != null && cost > req.budget) score -= 3 + (cost - req.budget) / req.budget;
  return score;
}

const orderKm = (stops: PlanStop[]) => stops.slice(1).reduce((sum, s, i) => sum + roadKm(stops[i].place, s.place), 0);

function titleFor(stops: PlanStop[], near: string | null, guideTitle: string | null): string {
  if (guideTitle) return guideTitle;
  const area = near ?? stops.map((s) => s.place.area?.slice(3) || s.place.area?.slice(0, 3)).find((a) => a) ?? '';
  const acts = [...new Set(stops.map((s) => ACT_RULE[s.act].label))].join('＋');
  return [area, acts].filter(Boolean).join(' ');
}

/**
 * 排出候選行程（還沒查營業時間）。兩種來源：
 * 1. 懶人包裡最符合的一段，缺的事從附近地點補；
 * 2. 從想做清單（或符合的地點）出發，附近湊齊每一件事。
 * 每套都要做到句子裡說的每一件事；依分數排好、同一區只留一套。
 */
export function buildPlans(req: DayRequest, guides: PlanGuide[], allPlaces: PlanPlace[], ctx: BuildContext): DraftPlan[] {
  const places = allPlaces.filter(usable);
  const maxStops = maxStopsFor(req);
  const acts = req.acts;
  const nearHits = req.near ? places.filter((p) => matchesNear(req.near!, p)) : [];
  const near = nearHits.length ? req.near : null;
  const limitKm = req.window.end - req.window.start > 330 ? FULL_DAY_KM : HALF_DAY_KM;
  const nearCenter: LatLng | null = nearHits.length
    ? { lat: nearHits.reduce((s, p) => s + p.lat, 0) / nearHits.length, lng: nearHits.reduce((s, p) => s + p.lng, 0) / nearHits.length }
    : null;
  // 有指定地區：一半以上的站在那一區，或整套中心離那一區 3 公里內；沒指定就看離起點多遠
  const inRange = (stops: PlanStop[]) =>
    near && nearCenter
      ? stops.filter((s) => matchesNear(near, s.place)).length * 2 >= stops.length || distanceKm(centroid(stops), nearCenter) <= FILL_KM_WIDE
      : distanceKm(ctx.origin, centroid(stops)) <= limitKm;

  const drafts: DraftPlan[] = [];
  const push = (stops: PlanStop[], guide: PlanGuide | null, keepOrder: boolean) => {
    if (!stops.length || !inRange(stops)) return;
    if (acts.some((a) => !stops.some((s) => s.act === a))) return;
    const arranged = arrange(stops, req, keepOrder);
    drafts.push({
      title: titleFor(arranged, near, guide?.title ?? null),
      guideId: guide?.id ?? null,
      stops: arranged,
      km: orderKm(arranged),
      cost: planCost(arranged),
      score: scorePlan(arranged, guide != null, req, ctx),
    });
  };

  // 1. 懶人包
  for (const guide of guides) {
    if (!['half', 'day'].includes(guide.duration) || guide.occasions?.length) continue;
    const stops = guide.stops
      .filter((s) => located(s.place) && usable(s.place as PlanPlace))
      .map((stop) => ({ stop, place: stop.place as PlanPlace }));
    if (!stops.length || stops.every((s) => isDonePlace(s.place))) continue;
    if (!acts.length) {
      // 沒說要做什麼：整條懶人包（太長就取前幾站）
      push(stops.slice(0, maxStops).map((s) => toStop(s.place, CATEGORY_ACT[s.place.category] ?? 'walk', s.stop)), guide, true);
      continue;
    }
    const win = bestWindow(stops, acts, maxStops);
    if (!win || !win.covered.size) continue;
    const used = new Set<Act>();
    let chosen = stops.slice(win.from, win.to + 1).map((s) => {
      const act = acts.find((a) => !used.has(a) && fits(s.place, a)) ?? CATEGORY_ACT[s.place.category] ?? 'walk';
      used.add(act);
      return toStop(s.place, act, s.stop);
    });
    const taken = new Set(chosen.map((s) => s.place.id));
    for (const act of acts.filter((a) => !win.covered.has(a))) {
      const place = pickNear(act, chosen.map((s) => s.place), places, taken, ctx.wet);
      if (!place) break;
      taken.add(place.id);
      chosen = insertCheapest(chosen, toStop(place, act));
    }
    if (chosen.length <= maxStops + 1) push(chosen, guide, true);
  }

  // 2. 從單一地點湊
  if (acts.length) {
    const anchors = places
      .filter((p) => acts.some((a) => fits(p, a)) && (!near || matchesNear(near, p)))
      .map((p) => ({ p, v: (isWishPlace(p) ? 2 : 0) + (p.liked_by?.length ? 0.5 : 0) - (isDonePlace(p) ? 1 : 0) + ctx.rng() }))
      .sort((a, b) => b.v - a.v)
      .slice(0, ANCHORS_MAX);
    for (const { p: anchor } of anchors) {
      const anchorAct = acts.find((a) => fits(anchor, a))!;
      const taken = new Set([anchor.id]);
      const stops = [toStop(anchor, anchorAct)];
      for (const act of acts.filter((a) => a !== anchorAct)) {
        const place = pickNear(act, stops.map((s) => s.place), places, taken, ctx.wet);
        if (!place) break;
        taken.add(place.id);
        stops.push(toStop(place, act));
      }
      push(stops, null, false);
    }
  }

  // 同一組地點只留一套；中心太近的只留分數高的
  const chosen: DraftPlan[] = [];
  for (const d of drafts.sort((a, b) => b.score - a.score)) {
    const key = d.stops.map((s) => s.place.id).sort().join(',');
    const c = centroid(d.stops);
    // 指定了地區時每套本來就在同一區，只要求站不一樣
    const sameArea = (x: DraftPlan) => !near && distanceKm(centroid(x.stops), c) < SAME_AREA_KM;
    const sameStops = (x: DraftPlan) => x.stops.filter((s) => d.stops.some((t) => t.place.id === s.place.id)).length * 2 > d.stops.length;
    if (chosen.some((x) => x.stops.map((s) => s.place.id).sort().join(',') === key || sameArea(x) || sameStops(x))) continue;
    chosen.push(d);
    if (chosen.length >= DRAFTS_MAX) break;
  }
  return chosen;
}

/** 營業時間對不對得上這站排的時間；查不到就不判斷 */
export function hoursNote(spans: [number, number][], arrive: number, leave: number): { info: string; warn?: string } {
  const info = `營業 ${spansText(spans)}`;
  if (spans.some(([s, e]) => arrive >= s && leave <= e)) return { info };
  // 排的時間之後最近的一段營業時間
  const next = spans.find(([, e]) => e > arrive);
  if (next && arrive < next[0]) return { info, warn: `${hhmm(next[0])} 才開` };
  if (next && leave > next[1]) return { info, warn: `${hhmm(next[1] % 1440)} 就關` };
  return { info, warn: '排的時間已經關了' };
}

/** 那天那一帶白天的天氣；超過預報範圍或查不到回 null */
async function fetchDayWeather(at: LatLng, date: string): Promise<DayWeather | null> {
  const params = new URLSearchParams({
    latitude: String(at.lat),
    longitude: String(at.lng),
    hourly: 'apparent_temperature,precipitation_probability,precipitation,wind_gusts_10m',
    timezone: 'Asia/Taipei',
    start_date: date,
    end_date: date,
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return summarizeWeather(await res.json(), [date])[0] ?? null;
  } catch (err) {
    console.error('[line-webhook] 排行程天氣查詢失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

const PLACE_COLUMNS = 'id,name,category,lat,lng,is_indoor,liked_by,reactions,status,area,stale_reason';
const GUIDE_COLUMNS = `id,title,duration,occasions,stops:dating_map_guide_stops(seq,label,cost,tip,must_try,place:dating_map_places(${PLACE_COLUMNS}))`;
const PAGE = 1000;

/** 有座標的地點全部讀進來（分頁，PostgREST 一次最多 1000 筆） */
export async function fetchPlanPlaces(db: SupabaseClient): Promise<PlanPlace[]> {
  const out: PlanPlace[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('dating_map_places')
      .select(PLACE_COLUMNS)
      .not('lat', 'is', null)
      .not('lng', 'is', null)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    // 有人按 👎 的不排進行程
    out.push(...((data ?? []) as PlanPlace[]).filter((p) => !isNoped(p)));
    if (!data || data.length < PAGE) return out;
  }
}

async function fetchPlanGuides(db: SupabaseClient): Promise<PlanGuide[]> {
  const { data, error } = await db.from('dating_map_guides').select(GUIDE_COLUMNS).in('duration', ['half', 'day']).order('id');
  if (error) throw error;
  return ((data ?? []) as unknown as PlanGuide[])
    .filter((g) => !guideHasNope(g))
    .map((g) => ({ ...g, stops: [...g.stops].sort((a, b) => a.seq - b.seq) }));
}

const taipeiToday = (now: Date) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);

/** 從句子排出最多 3 套行程：讀資料 → 排候選 → 查天氣與營業時間 → 補順路的想做清單 */
export async function planDay(db: SupabaseClient, req: DayRequest, actor: string, now: Date = new Date()): Promise<DayPlanResult> {
  const [saved, guides, places] = await Promise.all([getSavedLocation(db, actor), fetchPlanGuides(db), fetchPlanPlaces(db)]);
  const origin = saved ?? ORIGIN;
  const notices: string[] = [];
  const nearHits = req.near ? places.filter((p) => usable(p) && matchesNear(req.near!, p)) : [];
  if (req.near && !nearHits.length) notices.push(`地圖上沒有「${req.near}」的地點，改從${saved ? '目前位置' : '士林'}附近排`);
  const weatherAt = nearHits[0] ?? origin;
  const weather = await fetchDayWeather(weatherAt, req.date);

  const built = buildPlans(req, guides, places, { origin, wet: weather ? isWet(weather) : null, rng: Math.random });
  const stopPlaces = [...new Map(built.flatMap((d) => d.stops.map((s) => [s.place.id, s.place] as const))).values()];
  const [notes, badges] = await Promise.all([
    fetchNotes(db, stopPlaces.map((p) => p.id)),
    badgesByPlace(db, stopPlaces).catch(() => new Map<number, string[]>()),
  ]);
  const day = dayKind(req.date);
  const drafts = built.map((d) => ({ ...d, stops: applyHonest(d.stops, day, notes, badges) }));
  const hours = new HoursLookup(db, taipeiToday(now));
  let looked = 0;
  const plans: DayPlan[] = [];
  let closedSkipped = 0;
  for (const draft of drafts) {
    if (plans.length >= PLANS_MAX) break;
    const { stops, end } = schedule(draft.stops, req.window.start);
    const targets = stops.map((s) => s.place).filter((p) => CHECK_HOURS.has(p.category));
    if (looked + targets.length <= HOURS_CAP) {
      looked += targets.length;
      await hours.load(targets);
    }
    let closed = false;
    for (const s of stops) {
      if (ALWAYS_OPEN.has(s.place.category)) continue;
      const day = hours.on(s.place.id, req.date);
      if (day.state === 'closed') closed = true;
      if (day.state === 'open') s.hours = hoursNote(day.spans, s.arrive, s.leave);
      if (day.state === 'no-hours') s.hours = { info: 'Google 沒寫營業時間' };
    }
    if (closed) {
      closedSkipped++;
      continue;
    }
    plans.push({
      title: draft.title,
      guideId: draft.guideId,
      stops,
      km: draft.km,
      cost: draft.cost,
      inBudget: req.budget == null ? null : draft.cost <= req.budget,
      end,
      overtime: end > req.window.end + 20,
      onWay: [],
      mapUrl: directionsUrl(stops.map((s) => s.place), stops.slice(1).every((s) => (s.legKm ?? 0) <= WALK_KM)),
    });
  }
  if (closedSkipped) notices.push(`有 ${closedSkipped} 套那天有店公休，已經換掉`);
  if (req.budget != null && plans.length && plans.every((p) => p.inBudget === false)) {
    notices.push(`每套都會超過預算 $${req.budget.toLocaleString('en-US')}，最省的排在前面`);
    plans.sort((a, b) => a.cost - b.cost);
  }

  // 順路的想做清單：不在任何一套裡、有座標、沒去過
  const wish = places.filter((p) => isWishPlace(p) && usable(p));
  for (const plan of plans) {
    const exclude = new Set(plans.flatMap((p) => p.stops.map((s) => s.place.id)));
    plan.onWay = onTheWay(plan.stops.map((s) => s.place), wish, { exclude, limit: 2, score: (p) => (p.liked_by?.length ? 1 : 0) });
  }
  // 順路的名單美食：已經排進去的吃飯站若本身就在名單上也會列出來，等於幫這站背書
  await Promise.all(plans.map(async (plan) => {
    const near = await listedNearStops(db, plan.stops.map((s) => s.place), 0.8, 1, 3);
    plan.nearFood = [...near.entries()].sort(([a], [b]) => a - b).flatMap(([i, picks]) =>
      picks.map(({ shop, km: d }) => `${shop.name}（${badgeLine(shop.badges, 1)}）・${plan.stops[i].place.name}旁 ${Math.round(d * 1000 / 50) * 50 || 50} 公尺`)
    );
  }));
  return { req, plans, weather, originLabel: saved ? saved.label : '士林', notices, hoursFailure: hours.failure };
}

export interface RouteResult {
  /** 排好的順序 */
  stops: PlanPlace[];
  km: number;
  /** 照原本給的順序要走多遠；沒給順序（行程裡的地點）時是 null */
  givenKm: number | null;
  onWay: Detour<PlanPlace>[];
  missing: string[];
  noCoords: string[];
  /** 從行程排的話是哪一天 */
  date: string | null;
  startLabel: string | null;
  mapUrl: string | null;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const norm = (s: string) => s.normalize('NFKC').replace(/\s+/g, '').replaceAll('臺', '台').toLowerCase();

async function findPlace(db: SupabaseClient, name: string): Promise<(Omit<PlanPlace, 'lat' | 'lng'> & { lat: number | null; lng: number | null }) | null> {
  const { data, error } = await db.from('dating_map_places').select(PLACE_COLUMNS).ilike('name', `%${escapeLike(name)}%`).limit(20);
  if (error) throw error;
  const q = norm(name);
  const rows = (data ?? []) as (Omit<PlanPlace, 'lat' | 'lng'> & { lat: number | null; lng: number | null })[];
  const rank = (p: { name: string; status: string | null; lat: number | null }) =>
    (norm(p.name) === q ? 0 : norm(p.name).startsWith(q) ? 1 : 2) * 100 + (p.lat == null ? 50 : 0) + (isWishPlace(p) ? 0 : 10) + norm(p.name).length;
  return rows.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** 「排順序」：給名稱就排那幾個；沒給就排最近一天行程（網站已定案、有日期的地點） */
export async function planRoute(db: SupabaseClient, names: string[], actor: string, today: string): Promise<RouteResult> {
  const saved = await getSavedLocation(db, actor);
  const missing: string[] = [];
  const noCoords: string[] = [];
  let date: string | null = null;
  let picked: PlanPlace[] = [];
  if (names.length) {
    const found = await Promise.all(names.map((n) => findPlace(db, n)));
    found.forEach((p, i) => {
      if (!p) missing.push(names[i]);
      else if (p.lat == null || p.lng == null) noCoords.push(p.name);
      else if (!picked.some((x) => x.id === p.id)) picked.push(p as PlanPlace);
    });
  } else {
    const { data, error } = await db
      .from('dating_map_places')
      .select(`${PLACE_COLUMNS},visit_date,sort_order`)
      .eq('status', 'confirmed')
      .gte('visit_date', today)
      .order('visit_date')
      .order('sort_order', { nullsFirst: false })
      .limit(40);
    if (error) throw error;
    const rows = (data ?? []) as (PlanPlace & { visit_date: string; lat: number | null; lng: number | null })[];
    date = rows[0]?.visit_date ?? null;
    for (const p of rows.filter((r) => r.visit_date === date)) {
      if (p.lat == null || p.lng == null) noCoords.push(p.name);
      else picked.push(p);
    }
  }
  const start = saved ?? null;
  const route = orderStops(picked.map((p) => ({ item: p, at: p })), start);
  picked = route.stops.map((r) => r.item);
  const given = names.length && picked.length > 1 ? routeKm(givenOrder(names, picked).map((p) => ({ item: p, at: p })), start) : null;

  const { data: wishRows, error: wishErr } = await db
    .from('dating_map_places')
    .select(PLACE_COLUMNS)
    .in('status', ['proposed', 'confirmed'])
    .not('lat', 'is', null)
    .limit(500);
  if (wishErr) console.error('[line-webhook] 順路清單查詢失敗', wishErr.message);
  const wish = ((wishRows ?? []) as PlanPlace[]).filter((p) => usable(p) && !isNoped(p));
  const onWay = picked.length
    ? onTheWay(picked, wish, { start, exclude: new Set(picked.map((p) => p.id)), score: (p) => (p.liked_by?.length ? 1 : 0) })
    : [];
  const points: LatLng[] = [...(start ? [start] : []), ...picked];
  return {
    stops: picked,
    km: route.km,
    givenKm: given,
    onWay,
    missing,
    noCoords,
    date,
    startLabel: saved?.label ?? null,
    mapUrl: directionsUrl(points, route.km <= 3),
  };
}

/** 使用者原本列的順序（只留找得到的） */
function givenOrder(names: string[], picked: PlanPlace[]): PlanPlace[] {
  const out: PlanPlace[] = [];
  for (const n of names) {
    const q = norm(n);
    const p = picked.find((x) => !out.includes(x) && (norm(x.name).includes(q) || q.includes(norm(x.name))));
    if (p) out.push(p);
  }
  return out.length === picked.length ? out : picked;
}

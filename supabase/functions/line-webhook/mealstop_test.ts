import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { planBubble } from './cards.ts';
import { HoursLookup } from './hours.ts';
import { fetchMealStops, mealShops, nearSlot, slotAnchors, type MealSources } from './mealdb.ts';
import { chooseMeal, mealLines, planMealSlots, type MealCandidate, type MealSlotStop, type MealStop } from './mealstop.ts';
import type { GuideRow, Place } from './ranking.ts';
import type { Plan } from './suggest.ts';

const st = (time_text: string | null, over: Partial<MealSlotStop> = {}): MealSlotStop => ({
  label: '公園', time_text, tip: null, must_try: null, place: { category: 'walk' }, ...over,
});
const slots = (...times: (string | null)[]) => planMealSlots(times.map((t) => st(t))).map((s) => `${s.meal}@${s.after + 1}`);

Deno.test('插在哪：依時間放午餐、晚餐，沒時間放中間', () => {
  assertEquals(slots('10:00', '11:30', '14:00'), ['lunch@2']);
  assertEquals(slots('10:00', '14:00', '17:00'), ['lunch@1', 'dinner@3']);
  assertEquals(slots('14:00', '15:30'), []);
  assertEquals(slots(null, null, null, null), ['lunch@2']);
  assertEquals(slots(null), []);
  assertEquals(slots('10:00–11:30', '11:40–13:00'), ['lunch@2']);
  // 時間沒照順序就當沒寫；同一個空檔只插一個
  assertEquals(slots('14:00', '10:00', null), ['lunch@2']);
  assertEquals(slots('10:00', '19:00'), ['lunch@1']);
});

Deno.test('路線本來就有吃的：不插', () => {
  for (const eat of [{ place: { category: 'food' } }, { label: '士林夜市' }, { tip: '中午在附近吃午餐' }, { time_text: '午餐後' }]) {
    assertEquals(planMealSlots([st(null), st(null, eat), st(null)]), [], JSON.stringify(eat));
  }
  assertEquals(planMealSlots([st(null), st(null, { place: { category: 'cafe' } })]).length, 1);
});

const cand = (name: string, source: 'saved' | 'list', fit: MealCandidate['fit']): MealCandidate => ({
  name, lat: 25, lng: 121.5, source, from: source, km: 0.2, nearSeq: 2, url: name, fit,
});
const open = { fit: 'open', closesAt: 1200 } as const;
const unknown = { fit: 'unknown' } as const;
const closed = { fit: 'no', why: '公休' } as const;
const pick = (...c: MealCandidate[]) => chooseMeal({ after: 0, meal: 'lunch' }, c)?.name ?? null;

Deno.test('選店：有開的先，同樣有開時存過的先，沒開的不要', () => {
  assertEquals(pick(cand('名單', 'list', open), cand('存過', 'saved', open)), '存過');
  assertEquals(pick(cand('存過', 'saved', closed), cand('名單', 'list', open)), '名單');
  assertEquals(pick(cand('存過', 'saved', unknown), cand('名單', 'list', open)), '名單');
  assertEquals(pick(cand('名單', 'list', unknown), cand('存過', 'saved', unknown)), '存過');
  assertEquals(pick(cand('存過', 'saved', closed)), null);
});

const at = { lat: 25.05, lng: 121.5 };
const spot = (name: string, dLat: number) => ({ name, lat: at.lat + dLat, lng: at.lng });
const place = (id: number, name: string, dLat: number): Place => ({
  id, ...spot(name, dLat), category: 'walk', is_indoor: false, liked_by: null,
});
const guide: GuideRow = {
  id: 1, title: '散步', summary: null, duration: 'half', region: 'north', seasons: null, scenes: null, trip_key: null,
  stops: [place(1, '大湖公園', 0), place(2, '碧湖步道', 0.01)].map((p, i) => ({
    seq: i + 1, label: p.name, time_text: null, transit: null, tip: null, must_try: null, cost: null, place: p,
  })),
};
const sources: MealSources = {
  saved: [{ ...spot('阿明麵店', 0.002), category: 'food' }, { ...spot('難吃小館', 0.001), category: 'food', reactions: { 阿康: 'nope' } }, { ...spot('慢慢咖啡', 0.001), category: 'cafe' }],
  google: [
    { ...spot('巷口食堂', 0.003), list_names: ['🥟 台式小吃'], food_kinds: ['chinese', 'any_food'] },
    { ...spot('某某神學院', 0.001), list_names: ['台南之旅'], food_kinds: ['any_food'] },
    { ...spot('得獎羊肉', 0.002), list_names: ['台北 500碗 2025–2026'], food_kinds: ['chinese'] },
    { ...spot('難吃小館', 0.001), list_names: ['🥟 台式小吃'], food_kinds: ['chinese'] },
  ],
  listed: [
    { id: 9, ...spot('得獎羊肉', 0.002), address: '某路 1 號', area: null, badges: ['🥣 500碗'], dishes: null, rank: 50, food_kinds: ['chinese'], list_keys: ['bowl500'] },
    { id: 8, ...spot('冰冰甜品', 0.002), address: null, area: null, badges: ['🍰 500甜'], dishes: null, rank: 90, food_kinds: [], list_keys: ['sweet500'] },
    { id: 7, ...spot('很遠的店', 0.05), address: null, area: null, badges: ['🍽️ 必比登'], dishes: null, rank: 99, food_kinds: ['chinese'], list_keys: ['bib'] },
  ],
};

Deno.test('候選：👎、咖啡甜點、沒分類的點不算；只在得獎清單的歸名單；800 公尺外不要', () => {
  const shops = mealShops(sources, [spot('大湖公園', 0)]);
  assertEquals(shops.map((s) => `${s.source}:${s.name}`), ['saved:阿明麵店', 'saved:巷口食堂', 'list:得獎羊肉', 'list:很遠的店']);
  const near = nearSlot(slotAnchors(guide, 0), shops, () => 0.5);
  assertEquals(near.map((s) => s.name), ['阿明麵店', '巷口食堂', '得獎羊肉']);
  assertEquals(near[0].nearSeq, 1);
});

/** 只回各表資料的假資料庫；rpc 記次數，永遠拒絕（額度用完） */
function fakeDb(tables: Record<string, unknown[]>, fail = false) {
  let rpcCalls = 0;
  const from = (table: string) => {
    const result = fail ? { data: null, error: { message: 'x' } } : { data: tables[table] ?? [], error: null };
    const q: unknown = new Proxy({}, {
      get: (_t, key) => (key === 'then' ? (ok: (v: unknown) => void) => ok(result) : () => q),
    });
    return q;
  };
  const db = { from, rpc: () => (rpcCalls++, Promise.resolve({ data: false, error: null })) } as unknown as SupabaseClient;
  return { db, calls: () => rpcCalls };
}
const tables = {
  dating_map_places: sources.saved, dating_map_google_saved: sources.google, dating_map_food_list_spots: sources.listed,
};

Deno.test('抓資料：網頁不查 Google、資料表讀不到就不插', async () => {
  const ok = fakeDb(tables);
  const meals = await fetchMealStops(ok.db, guide, '2026-12-19', { lookups: 0, rand: () => 0.5 });
  assertEquals(meals.map((m) => [m.after, m.meal, m.name, m.open]), [[0, 'lunch', '阿明麵店', 'unknown']]);
  assertEquals(ok.calls(), 0);
  assertEquals(await fetchMealStops(fakeDb(tables, true).db, guide, '2026-12-19', { lookups: 0 }), []);
});

Deno.test('沒寫時間：正中間附近沒店就看旁邊的空檔；有寫時間的不換', async () => {
  const far = (i: number) => ({ ...guide.stops[0], seq: i + 1, label: `站${i + 1}`, place: place(i + 10, `站${i + 1}`, i * 0.1) });
  const long: GuideRow = { ...guide, stops: [0, 1, 2, 3, 4].map(far) };
  assertEquals(planMealSlots(long.stops), [{ after: 2, meal: 'lunch', alts: [1, 3, 0] }]);
  // 假資料庫不管範圍，店都在第 1 站旁：只有第 1 站後面的空檔搆得到
  const meals = await fetchMealStops(fakeDb(tables).db, long, '2026-12-19', { lookups: 0, rand: () => 0.5 });
  assertEquals(meals.map((m) => [m.after, m.nearSeq]), [[0, 1]]);
  const timed = { ...long, stops: long.stops.map((s, i) => ({ ...s, time_text: `${10 + i}:30` })) };
  assertEquals(await fetchMealStops(fakeDb(tables).db, timed, '2026-12-19', { lookups: 0 }), []);
});

Deno.test('即時查：額度用完照插、標沒確認，只登記一次', async () => {
  Deno.env.set('GOOGLE_MAPS_API_KEY', 'fake');
  const f = fakeDb(tables);
  const [m] = await fetchMealStops(f.db, guide, '2026-12-19', { lookups: 3, rand: () => 0.5 });
  Deno.env.delete('GOOGLE_MAPS_API_KEY');
  assertEquals([m.open, f.calls()], ['unknown', 1]);
});

Deno.test('抓資料：快取說有開的名單店，贏過沒確認的存過店', async () => {
  const period = (day: number) => ({ open: { day, hour: 10, minute: 0 }, close: { day, hour: 20, minute: 0 } });
  const row = { shop_id: 9, google_id: 'g', checked_at: '2026-12-10T00:00:00Z', place: { regularOpeningHours: { periods: [0, 1, 2, 3, 4, 5, 6].map(period) } } };
  const { db } = fakeDb({ ...tables, dating_map_food_shop_google: [row] });
  const [meal] = await fetchMealStops(db, guide, '2026-12-19', { lookups: 0, now: new Date('2026-12-16T04:00:00Z') });
  assertEquals([meal.name, meal.open, meal.source], ['得獎羊肉', 'open', 'list']);
});

const meal: MealStop = {
  after: 0, meal: 'lunch', name: '阿明麵店', lat: 25, lng: 121.5, source: 'saved', from: '⭐ 你們存過的',
  km: 0.21, nearSeq: 1, open: 'unknown', closesAt: null, url: 'https://www.google.com/maps/search/?api=1&query=x',
};

Deno.test('文字：餐別、來源、距離、有沒有確認', () => {
  assertEquals(mealLines(meal), { title: '🍱 午餐：阿明麵店', note: '⭐ 你們存過的・離第 1 站約 200 公尺', hours: '🕒 營業時間沒確認，出發前看一下' });
  assertEquals(mealLines({ ...meal, open: 'open' }).hours, '🟢 12:00 有開');
});

Deno.test('LINE 卡片：插在第 1 站後面、站號不變；沒有吃飯站照常', () => {
  const p = guide.stops[0].place as Place & { lat: number; lng: number };
  const plan = {
    pick: { candidate: { guide, km: 3, indoorShare: 0, active: false, calm: true, outdoor: [], liked: false, spot: p, wish: [], doneShare: 0 }, date: '2026-12-19', weather: null, notice: null },
    backup: null, hours: new HoursLookup(fakeDb({}).db, '2026-12-16'), originLabel: '士林', meals: [meal],
  } as unknown as Plan;
  const card = JSON.stringify(planBubble(plan, []));
  const order = ['1. 大湖公園', '🍱 午餐：阿明麵店', '2. 碧湖步道'].map((s) => card.indexOf(s));
  assert(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), String(order));
  assert(!JSON.stringify(planBubble({ ...plan, meals: [] }, [])).includes('午餐'));
});

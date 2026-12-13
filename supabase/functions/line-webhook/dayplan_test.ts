// 一句話排一天與排順序的單元測試：只測不連網的部分。
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import {
  parseBudget,
  parseChineseNumber,
  parseDate,
  parseDayRequest,
  parseRouteRequest,
  parseWindow,
} from './dayplan-parse.ts';
import { buildPlans, hoursNote, parseCost, planCost, schedule, type PlanGuide, type PlanPlace } from './dayplan.ts';
import { parseText } from './parse.ts';

// 2026-12-13 是週日、2026-12-16 是週三
const SUN = '2026-12-13';
const WED = '2026-12-16';

Deno.test('中文數字與預算', () => {
  assert.equal(parseChineseNumber('一千五'), 1500);
  assert.equal(parseChineseNumber('三百五'), 350);
  assert.equal(parseChineseNumber('兩萬'), 20000);
  assert.equal(parseChineseNumber('十五'), 15);
  assert.equal(parseChineseNumber('一千零五十'), 1050);
  assert.equal(parseBudget('預算一千'), 1000);
  assert.equal(parseBudget('預算1.5k'), 1500);
  assert.equal(parseBudget('預算 兩千五'), 2500);
  assert.equal(parseBudget('一千五以內'), 1500);
  assert.equal(parseBudget('預算3,000元'), 3000);
  assert.equal(parseBudget('吃甜點再散步'), null);
});

Deno.test('日期：週幾、下週、週末、M/D', () => {
  assert.equal(parseDate('週六', SUN)?.date, '2026-12-19');
  assert.equal(parseDate('週六', WED)?.date, '2026-12-19');
  assert.equal(parseDate('下週六', WED)?.date, '2026-12-26');
  assert.equal(parseDate('週一', WED)?.date, '2026-12-21');
  assert.equal(parseDate('週末', WED)?.date, '2026-12-19');
  assert.equal(parseDate('週末', SUN)?.date, SUN);
  assert.equal(parseDate('明天', SUN)?.date, '2026-12-14');
  assert.equal(parseDate('1/3', SUN)?.date, '2027-01-03');
  assert.equal(parseDate('吃甜點', SUN), null);
});

Deno.test('時段：下午、下午茶不算時段、晚餐、幾點開始', () => {
  assert.deepEqual(parseWindow('下午吃甜點', ['dessert']), { start: 810, end: 1080, label: '下午' });
  assert.equal(parseWindow('喝下午茶', ['dessert']).label, '下午'); // 沒說時段，短行程預設下午
  assert.equal(parseWindow('下午逛街再吃晚餐', ['shop', 'meal']).label, '下午到晚餐');
  assert.equal(parseWindow('下午2點看展', ['museum']).start, 14 * 60);
  assert.equal(parseWindow('看展、爬山、吃飯', ['museum', 'nature', 'meal']).label, '一整天');
});

Deno.test('一句話排一天：範例句', () => {
  const req = parseDayRequest('週六下午吃甜點再散步，預算一千', SUN);
  assert.ok(req);
  assert.equal(req.date, '2026-12-19');
  assert.deepEqual(req.acts, ['dessert', 'walk']);
  assert.equal(req.fixedOrder, true);
  assert.equal(req.budget, 1000);
  assert.equal(req.window.start, 810);
  assert.equal(req.near, null);
});

Deno.test('一句話排一天：地區、晚餐排最後、開頭指令', () => {
  const req = parseDayRequest('幫我排週末在大稻埕散步跟吃晚餐 預算2000', WED);
  assert.ok(req);
  assert.equal(req.near, '大稻埕');
  assert.equal(req.budget, 2000);
  assert.equal(req.dinnerLast, true);
  assert.equal(req.date, '2026-12-19');
  const short = parseDayRequest('排 明天 看展 咖啡', SUN);
  assert.ok(short);
  assert.deepEqual(short.acts, ['museum', 'cafe']);
  assert.equal(short.fixedOrder, false);
  assert.equal(short.date, '2026-12-14');
});

Deno.test('一句話排一天：不搶記帳、抽籤', () => {
  assert.equal(parseDayRequest('午餐 120', SUN), null);
  assert.equal(parseDayRequest('週六 咖啡 120', SUN), null);
  assert.equal(parseDayRequest('排骨飯 120', SUN), null);
  assert.equal(parseDayRequest('週六下午甜點還是火鍋', SUN), null);
  assert.equal(parseText('午餐 120', SUN)?.type, 'draft');
  assert.equal(parseText('週六下午吃甜點再散步 預算1000', SUN)?.type, 'day_plan');
  assert.equal(parseText('想去 九份', SUN)?.type, 'wish');
});

Deno.test('排順序指令', () => {
  assert.deepEqual(parseRouteRequest('排順序 華山1914、松菸, 四四南村'), { names: ['華山1914', '松菸', '四四南村'] });
  assert.deepEqual(parseRouteRequest('排順序'), { names: [] });
  assert.deepEqual(parseRouteRequest('排順序 淡水'), { names: ['淡水'] });
  assert.equal(parseRouteRequest('排行程 週六 看展'), null);
  assert.equal(parseText('排順序 A店、B店', SUN)?.type, 'route');
  assert.equal(parseDayRequest('排順序 A店、B店', SUN), null);
});

Deno.test('懶人包花費：人均乘二、免費、讀不到', () => {
  assert.equal(parseCost('人均 300'), 600);
  assert.equal(parseCost('約 150 元'), 150);
  assert.equal(parseCost('免費'), 0);
  assert.equal(parseCost('看心情'), null);
  assert.equal(parseCost(null), null);
});

Deno.test('營業時間對照排的時間', () => {
  assert.deepEqual(hoursNote([[660, 1260]], 600, 660), { info: '營業 11:00–21:00', warn: '11:00 才開' });
  assert.deepEqual(hoursNote([[660, 1260]], 720, 780), { info: '營業 11:00–21:00' });
  assert.equal(hoursNote([[660, 1080]], 1050, 1110).warn, '18:00 就關');
});

// 大稻埕一帶的假資料：座標接近真實，彼此幾百公尺
const place = (id: number, name: string, category: string, lat: number, lng: number, extra: Partial<PlanPlace> = {}): PlanPlace => ({
  id, name, category, lat, lng, is_indoor: category === 'walk' || category === 'scenery' ? false : true,
  liked_by: null, status: 'idea', area: '台北市大同區', stale_reason: null, ...extra,
});
const PLACES: PlanPlace[] = [
  place(1, '小春日和甜點', 'cafe', 25.0560, 121.5100, { status: 'proposed' }),
  place(2, '大稻埕碼頭河濱', 'walk', 25.0565, 121.5080),
  place(3, '迪化街咖啡', 'cafe', 25.0570, 121.5098),
  place(4, '永樂市場小吃', 'food', 25.0550, 121.5105),
  place(5, '霞海城隍廟', 'museum', 25.0556, 121.5101),
  // 很遠的甜點店（台中），不該被排進同一套
  place(6, '台中甜點', 'cafe', 24.1500, 120.6600, { area: '台中市西區' }),
  place(7, '歇業甜點', 'cafe', 25.0561, 121.5099, { stale_reason: 'closed' }),
];
const CTX = { origin: { lat: 25.0936, lng: 121.5262 }, wet: false, rng: () => 0.5 };

Deno.test('buildPlans：每套都做到說的每件事，照說的先後', () => {
  const req = parseDayRequest('週六下午吃甜點再散步，預算一千', SUN)!;
  const plans = buildPlans(req, [], PLACES, CTX);
  assert.ok(plans.length >= 1);
  for (const p of plans) {
    assert.deepEqual(p.stops.map((s) => s.act), ['dessert', 'walk']);
    assert.ok(!p.stops.some((s) => s.place.id === 6 || s.place.id === 7));
  }
  // 名稱像甜點店又在想做清單的排第一
  assert.equal(plans[0].stops[0].place.id, 1);
});

Deno.test('buildPlans：懶人包取最符合的一段，缺的從附近補', () => {
  const guide: PlanGuide = {
    id: 99, title: '大稻埕老街慢慢走', duration: 'day', occasions: [],
    stops: [
      { seq: 1, label: '河濱', cost: null, tip: null, must_try: null, place: PLACES[1] },
      { seq: 2, label: '城隍廟', cost: null, tip: '求月老', must_try: null, place: PLACES[4] },
      { seq: 3, label: '小吃', cost: '人均 200', tip: null, must_try: '米粉湯', place: PLACES[3] },
    ],
  };
  const req = parseDayRequest('排 週六 看展 咖啡', SUN)!;
  const plans = buildPlans(req, [guide], PLACES, CTX);
  const fromGuide = plans.find((p) => p.guideId === 99);
  assert.ok(fromGuide);
  assert.ok(fromGuide.stops.some((s) => s.act === 'museum' && s.place.id === 5));
  assert.ok(fromGuide.stops.some((s) => s.act === 'cafe'));
  assert.equal(fromGuide.title, '大稻埕老街慢慢走');
});

Deno.test('buildPlans：做不到的事就不給', () => {
  const req = parseDayRequest('排 週六 泡湯 看展', SUN)!;
  assert.deepEqual(buildPlans(req, [], PLACES, CTX), []);
});

Deno.test('schedule 與 planCost', () => {
  const req = parseDayRequest('週六下午吃甜點再散步，預算一千', SUN)!;
  const [plan] = buildPlans(req, [], PLACES, CTX);
  const { stops, end } = schedule(plan.stops, 810);
  assert.equal(stops[0].arrive, 810);
  assert.equal(stops[0].leave, 870);
  assert.ok(stops[1].arrive >= 870 && stops[1].arrive <= 890);
  assert.ok(end > stops[1].arrive);
  // 甜點估 400，散步 0，走路不算交通費
  assert.equal(planCost(plan.stops), 400);
});

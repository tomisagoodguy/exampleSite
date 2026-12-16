// 網頁與 LINE 同步缺口（長假規劃器、帳本預算與飲料上限、出遊回饋、雨天備案）：只測不連網的部分。
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import type { GuideRow, Place } from './ranking.ts';

const place = (id: number, lat: number, lng: number, category = 'scenery'): Place => ({
  id, name: `點${id}`, category, lat, lng, is_indoor: false, liked_by: null, status: 'idea', area: '花蓮縣花蓮市',
});
const hualien = (id: number, lat: number): GuideRow => ({
  id, title: `花蓮一日 ${id}`, summary: null, duration: 'day', region: 'east', seasons: [], scenes: ['nature'], trip_key: null, occasions: [],
  stops: [1, 2].map((seq) => ({
    seq, label: `站${seq}`, time_text: null, transit: null, tip: null, must_try: null, cost: '免費',
    place: place(id * 10 + seq, lat + seq * 0.01, 121.6),
  })),
});

Deno.test('長假：LINE「連假 N天」的解析', async () => {
  const { parseTripRequest, tripCommand } = await import('./tripplan.ts');
  const today = '2026-12-16';
  assert.deepEqual(parseTripRequest('連假', today), { help: true });
  assert.deepEqual(parseTripRequest('連假 7天', today), { help: true });
  assert.equal(parseTripRequest('連假去哪玩', today), null);
  assert.equal(parseTripRequest('午餐 120', today), null);
  const r = parseTripRequest('連假 4天 預算 2萬 開車 12/26 沒去過 方案2', today);
  assert.deepEqual(r, { days: 4, budget: 20000, start: '2026-12-26', transport: 'drive', preferNew: true, pick: 2 });
  assert.equal(tripCommand(r as never, 3), '連假 4天 預算20000 12/26 開車 沒去過 方案3');
  assert.deepEqual(parseTripRequest(tripCommand(r as never, 3), today), { ...(r as object), pick: 3 });
  assert.equal((parseTripRequest('長假 三天', today) as { days: number }).days, 3);
});

Deno.test('長假：記帳解析不會把「連假 3天 預算15000」當成一筆帳', async () => {
  const { parseText } = await import('./parse.ts');
  assert.equal(parseText('連假 3天 預算15000', '2026-12-16')?.type, 'trip_plan');
  assert.equal(parseText('長假', '2026-12-16')?.type, 'trip_help');
});

Deno.test('長假：網頁和 LINE 用 tripplan-core.ts 同一支 planTrips', async () => {
  const { planTrips, planText } = await import('./tripplan-core.ts');
  const { tripReplyText } = await import('./tripplan.ts');
  const guides = [hualien(1, 23.97), hualien(2, 23.99), hualien(3, 24.01)];
  const places = [...guides.flatMap((g) => g.stops.map((s) => s.place!)), place(99, 23.98, 121.6, 'stay')];
  const options = planTrips({ guides, places, occasions: [] }, { days: 3, budget: null, startDate: '2027-01-09', transport: 'public', preferNew: false });
  assert.ok(options.length >= 1);
  assert.equal(options[0].days.length, 3);
  const reply = tripReplyText(options, { days: 3, budget: null, start: null, transport: 'public', preferNew: false, pick: 1 });
  assert.ok(reply.text.endsWith(planText(options[0])));
});

Deno.test('帳本：預算和寶寶飲料用 ledger-rules.ts 同一份，LINE 只寫成文字', async () => {
  const rules = await import('./ledger-rules.ts');
  const { afterSaveLines, budgetLines, drinkLine } = await import('./ledger-line.ts');
  const row = (spent_on: string, amount: number, category: string, is_drink = false) => ({
    kind: 'expense', amount, method: 'card', checked: false, spent_on, category, is_drink,
  });
  const rows = [
    row('2026-12-07', 50, 'cafe', true), // 上週一
    row('2026-12-14', 60, 'cafe', true), // 這週一
    row('2026-12-15', 70, 'cafe', true),
    row('2026-12-15', -70, 'cafe', true), // 退款不算一次
    row('2026-12-16', 1000, 'food'),
  ];
  const today = '2026-12-16';
  assert.equal(rules.weekStart('2026-12-20'), '2026-12-14'); // 週日屬於週一開始那週
  assert.deepEqual(rules.drinkWeeks(rows, today, 2), [{ start: '2026-12-07', count: 1 }, { start: '2026-12-14', count: 2 }]);
  assert.equal(rules.drinkFreeDays(rows, today), 1);
  assert.equal(drinkLine(rows, today), '🧋 寶寶的飲料 本週 2／2・🌱 已經 1 天沒喝');

  assert.equal(rules.monthlyBudgetFrom([]), rules.LEDGER_MONTHLY_BUDGET);
  assert.equal(rules.monthlyBudgetFrom([{ key: 'ledger_monthly_budget', value: null }]), null);
  assert.equal(rules.monthlyBudgetFrom([{ key: 'ledger_monthly_budget', value: 3000 }]), 3000);
  assert.deepEqual(rules.budgetLeft(1000, 3000, today), { remain: 2000, daysLeft: 16, perDay: 125 });

  const cats = [
    { key: 'food', label: '吃飯', emoji: '🍜', monthly_budget: 1000 },
    { key: 'cafe', label: '咖啡甜點', emoji: '☕', monthly_budget: null },
  ];
  assert.deepEqual(budgetLines(rows, cats, 3000, today), [
    '🎯 預算',
    '總預算 $1,110／$3,000・已用 37%，剩 16 天每天約 $118',
    '🍜 吃飯 $1,000／$1,000・已用 100%',
  ]);
  assert.deepEqual(afterSaveLines(rows, cats, 3000, today, { category: 'food', drink: false, spentOn: today }), ['🎯 🍜 吃飯這個月已用 100%']);
  assert.deepEqual(afterSaveLines(rows, cats, null, today, { category: 'cafe', drink: true, spentOn: today }), [drinkLine(rows, today)]);
});

Deno.test('出遊回饋：網頁和 LINE「回饋」用 feedback-core.ts 同一套挑法（和 SQL 週一要問的條件一樣）', async () => {
  const core = await import('./feedback-core.ts');
  const cards = await import('./cards.ts');
  assert.equal(cards.FEEDBACK_OPTIONS, core.FEEDBACK_OPTIONS);
  assert.deepEqual(core.lastWeekend('2026-12-14'), { sat: '2026-12-12', sun: '2026-12-13' }); // 週一
  assert.deepEqual(core.lastWeekend('2026-12-13'), { sat: '2026-12-05', sun: '2026-12-06' }); // 週日算上一個
  const base = { person: '阿康', replaced_log_id: null, feedback: null, feedback_by: null, feedback_at: null, picked_at: null, liked_at: null, saved_at: null };
  const rows = [
    { ...base, id: 1, kind: 'daily', guide_id: 10, target_date: '2026-12-12' }, // 每日只看過：不問
    { ...base, id: 2, kind: 'daily', guide_id: 11, target_date: '2026-12-13', liked_at: 'x' },
    { ...base, id: 3, kind: 'weekly', guide_id: 12, target_date: '2026-12-13' },
    { ...base, id: 4, kind: 'suggest', guide_id: 13, target_date: '2026-12-12' },
    { ...base, id: 5, kind: 'suggest', guide_id: 14, target_date: '2026-12-12', replaced_log_id: 4 }, // 換一個：4 不問
    { ...base, id: 6, kind: 'suggest', guide_id: 15, target_date: '2026-12-12', feedback: 'loved', feedback_by: '小黃', feedback_at: 't' },
    { ...base, id: 7, kind: 'suggest', guide_id: 16, target_date: '2026-12-13', person: '小黃' },
    { ...base, id: 8, kind: 'suggest', guide_id: 17, target_date: '2026-12-06' }, // 上上週末
  ];
  const titleOf = (id: number) => `路線${id}`;
  const pending = core.feedbackPending(rows, '2026-12-16', '阿康', titleOf);
  assert.deepEqual(pending.map((p) => p.log_id), [3, 5, 2]); // weekly 優先，其次日期、id；最多 3 條
  assert.deepEqual(core.feedbackHistory(rows, titleOf).map((h) => [h.title, h.feedback, h.feedback_by]), [['路線15', 'loved', '小黃']]);
  assert.match(core.feedbackHistoryText(core.feedbackHistory(rows, titleOf)), /12\/12（六） 路線15 😍 寶寶/);
  const { parseText } = await import('./parse.ts');
  assert.equal(parseText('回饋', '2026-12-16')?.type, 'feedback');
});

Deno.test('雨天備案：網頁和 LINE 共用的挑選規則', async () => {
  const { rainDayShape, rainGuidePool, rainPlaceOrder, B_GUIDE_KM } = await import('./rainplan-core.ts');
  const { toCandidate } = await import('./ranking.ts');
  // 那天一站戶外、一站室內：中心在戶外站
  const outdoor = place(1, 24.0, 121.6);
  const indoor = { ...place(2, 24.05, 121.6, 'museum'), is_indoor: true };
  const shape = rainDayShape([outdoor, indoor]);
  assert.deepEqual(shape.anchor, { lat: 24.0, lng: 121.6 });
  assert.equal(shape.indoorShare, 0.5);
  // 沒有座標：回士林
  assert.equal(rainDayShape([]).anchorLabel, '士林');

  // 懶人包：室內為主才算；太遠、跟這天同一條、整條去過的不算；近的先
  const indoorGuide = (id: number, lat: number, done = false): GuideRow => ({
    ...hualien(id, lat),
    stops: hualien(id, lat).stops.map((s) => ({ ...s, place: { ...s.place!, is_indoor: true, status: done ? 'done' : 'idea' } })),
  });
  const pool = rainGuidePool(
    [indoorGuide(1, 24.05), indoorGuide(2, 24.0), indoorGuide(3, 24.0, true), indoorGuide(4, 25.0), hualien(5, 24.0), indoorGuide(6, 24.0)]
      .map((g) => toCandidate(g, shape.anchor)!),
    { guideIds: [6] },
  );
  assert.deepEqual(pool.map((c) => c.guide.id), [2, 1]);
  assert.ok(pool.every((c) => c.km <= B_GUIDE_KM));

  // 室內地點：3 公里內、提案中的先、分類錯開、去過與這天已有的不推
  const cand = [
    { ...place(10, 24.001, 121.6, 'cafe'), is_indoor: true },
    { ...place(11, 24.002, 121.6, 'cafe'), is_indoor: true },
    { ...place(12, 24.01, 121.6, 'museum'), is_indoor: true, status: 'proposed' },
    { ...place(13, 24.003, 121.6, 'shop'), is_indoor: true, status: 'done' },
    { ...place(14, 24.2, 121.6, 'shop'), is_indoor: true },
    indoor,
  ];
  const order = rainPlaceOrder(cand, shape.around, { placeIds: new Set([2]) });
  assert.deepEqual(order.map((x) => x.place.id), [12, 10, 11]);
});

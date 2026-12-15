import { assert, assertEquals } from 'jsr:@std/assert@1';
import { kindsFor, mealOf, openFit, resolveWhen, whenText } from './foodrules.ts';
import { decodePendingFood, encodePendingFood } from './food.ts';
import { isOutingStep } from './outing.ts';
import { parseText } from './parse.ts';

/** 台北時間 → Date */
const tpe = (iso: string) => new Date(`${iso}+08:00`);

Deno.test('依時間自動判斷餐別，凌晨算宵夜', () => {
  assertEquals(mealOf(7 * 60), 'breakfast');
  assertEquals(mealOf(12 * 60), 'lunch');
  assertEquals(mealOf(15 * 60), 'tea');
  assertEquals(mealOf(19 * 60), 'dinner');
  assertEquals(mealOf(23 * 60), 'night');
  assertEquals(mealOf(1 * 60), 'night');
  assertEquals(kindsFor('breakfast')[0], 'breakfast');
  assertEquals(kindsFor('night')[0], 'night');
});

Deno.test('選餐別：現在、今天晚一點、已過就看明天', () => {
  const noon = tpe('2026-12-15T12:05:00');
  assertEquals(resolveWhen(noon), { date: '2026-12-15', minute: 725, meal: 'lunch', isNow: true });
  assertEquals(resolveWhen(noon, 'lunch'), { date: '2026-12-15', minute: 725, meal: 'lunch', isNow: true });
  assertEquals(resolveWhen(noon, 'dinner'), { date: '2026-12-15', minute: 1110, meal: 'dinner', isNow: false });
  assertEquals(resolveWhen(noon, 'breakfast'), { date: '2026-12-16', minute: 480, meal: 'breakfast', isNow: false });
  assertEquals(whenText(resolveWhen(noon, 'breakfast'), '2026-12-15'), '明天 8:00 早餐');
  // 凌晨 1 點：拿前一天的營業時間，分鐘超過 1440
  const late = resolveWhen(tpe('2026-12-16T01:00:00'));
  assertEquals(late, { date: '2026-12-15', minute: 1500, meal: 'night', isNow: true });
  // 行程卡片點進來的別天、沒選餐別：只看那天有沒有開
  assertEquals(resolveWhen(noon, undefined, '2026-12-20'), { date: '2026-12-20', minute: null, meal: null, isNow: false });
});

Deno.test('還沒開門的店不推（原本的問題）', () => {
  const at11 = { minute: 11 * 60 };
  const fit = openFit({ state: 'open', spans: [[17 * 60, 22 * 60]] }, at11);
  assertEquals(fit, { fit: 'no', why: '17:00 才開' });
  assertEquals(openFit({ state: 'open', spans: [[10 * 60, 21 * 60]] }, at11).fit, 'open');
  assertEquals(openFit({ state: 'open', spans: [[7 * 60, 11 * 60 + 20]] }, at11).fit, 'no');
  assertEquals(openFit({ state: 'open', spans: [[7 * 60, 12 * 60]] }, at11).fit, 'closing');
  assertEquals(openFit({ state: 'closed', reason: '今天公休' }, at11), { fit: 'no', why: '今天公休' });
  assertEquals(openFit({ state: 'no-hours' }, at11).fit, 'unknown');
  // 開到凌晨 2 點的宵夜店，凌晨 1 點還算有開但快打烊
  assertEquals(openFit({ state: 'open', spans: [[18 * 60, 26 * 60]] }, { minute: 25 * 60 }).fit, 'closing');
});

Deno.test('待定位意圖可以帶餐別和名單', () => {
  for (const p of [
    { mode: 'ask', meal: 'breakfast' },
    { mode: 'ask' },
    { mode: 'rnd', kind: 'breakfast', price: 'high', meal: 'breakfast' },
    { mode: 'midrnd', kind: 'breakfast', price: 'high', meal: 'breakfast' },
    { mode: 'food', kind: 'night', meal: 'night' },
    { mode: 'list', list: 'bowl500' },
  ] as const) {
    const raw = encodePendingFood(p)!;
    assert(raw.length <= 20, raw);
    assertEquals(decodePendingFood(raw), p);
  }
  // 舊資料照讀
  assertEquals(decodePendingFood('hotpot:low'), { mode: 'food', kind: 'hotpot', price: 'low' });
});

Deno.test('按鈕資料帶餐別、名單', () => {
  assert(isOutingStep({ s: 'eat', c: 'cafe', p: [25.09, 121.52], n: '士林站', o: 0, m: 'tea' }));
  assert(isOutingStep({ s: 'lists', c: 'cafe', p: [25.09, 121.52], n: '士林站', o: 0 }));
  assert(isOutingStep({ s: 'food', c: 'cafe', p: [25.09, 121.52], n: '士林站', o: 0, l: 'michelin' }));
  assert(!isOutingStep({ s: 'food', c: 'cafe', p: [25.09, 121.52], n: '士林站', o: 0, l: 'nope' }));
  assert(!isOutingStep({ s: 'eat', c: 'cafe', p: [25.09, 121.52], n: '士林站', o: 0, m: 'brunch' }));
});

Deno.test('文字指令：去哪吃、早午晚餐', () => {
  assertEquals(parseText('去哪吃', '2026-12-15'), { type: 'food_ask' });
  assertEquals(parseText('早餐', '2026-12-15'), { type: 'food_ask', meal: 'breakfast' });
  assertEquals(parseText('晚餐去哪吃', '2026-12-15'), { type: 'food_ask', meal: 'dinner' });
  assertEquals(parseText('午餐吃什麼', '2026-12-15'), { type: 'food_blind', meal: 'lunch' });
  assertEquals(parseText('宵夜隨便吃火鍋', '2026-12-15'), { type: 'food_blind', kind: 'hotpot', meal: 'night' });
  // 記帳不受影響
  assertEquals(parseText('早餐 80', '2026-12-15')?.type, 'draft');
});

Deno.test('網頁去哪吃：條件檢查跟 LINE 按鈕一樣', async () => {
  const { webFoodStep } = await import('./webfood.ts');
  assertEquals(webFoodStep({ lat: 25.09, lng: 121.52, kind: 'hotpot', meal: 'dinner' }), {
    s: 'food', c: 'hotpot', p: [25.09, 121.52], n: '目前位置', o: 0, m: 'dinner',
  });
  const list = webFoodStep({ lat: 25.09, lng: 121.52, list: 'bib', price: 'low', offset: 5, label: '公司' });
  assertEquals(list, { s: 'food', c: 'cafe', p: [25.09, 121.52], n: '公司', o: 5, l: 'bib' });
  assertEquals(webFoodStep({ lat: 25.09, lng: 121.52 }), null);
  assertEquals(webFoodStep({ lat: 999, lng: 121.52, kind: 'cafe' }), null);
  assertEquals(webFoodStep({ lat: 25.09, lng: 121.52, kind: 'pizza' }), null);
});

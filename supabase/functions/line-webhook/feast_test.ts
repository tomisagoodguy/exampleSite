import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { foodMenu } from './cards.ts';
import { FEAST_SHOP_COLUMNS, bookingReminder, dismissKey, feastDates, feastKindsOf, holidayNote, parseSavedDates, pickFeast, type FeastListed, type FeastQuery, type FeastShop } from './feast-rules.ts';
import { feastReply, isFeastStep, type FeastStep } from './feast.ts';
import { parseText } from './parse.ts';
import type { OccasionRow } from './ranking.ts';

const TODAY = '2026-12-17';
const occ = (key: string, start: string, end = start): OccasionRow => ({ key, label: key, emoji: '🎄', kind: 'festival', start_date: start, end_date: end, lead_days: 21 });
const shop = (name: string, o: Partial<FeastShop> = {}): FeastShop => ({
  name, google_place_id: `id-${name}`, address: '台北市中山區測試路1號', area: '台北市中山區', lat: 25.05, lng: 121.52, kinds: ['italian'],
  price_min: null, price_max: null, price_note: null, phone: null, closed_weekdays: [], reason: '測試用的店', buzz: null,
  sources: [{ title: '來源', url: 'https://example.com/a&b/中文' }], checked_at: TODAY, ...o,
});
const listed = (name: string, o: Partial<FeastListed> = {}): FeastListed => ({
  name, address: null, area: '台北市中山區', lat: 25.1, lng: 121.6, badges: ['🌟 米其林入選', '🍛 500盤2盤'], dishes: null, rank: 50, cuisine: '義式', list_keys: ['michelin', 'plate500'], ...o,
});
const q = (o: Partial<FeastQuery> = {}): FeastQuery => ({ kind: 'all', budget: 'any', date: null, ...o });
const names = (xs: { name: string }[]) => xs.map((x) => x.name);

Deno.test('存的日子換成下一次，2/29 平年用 2/28', () => {
  for (const [md, date, left] of [['12-20', '2026-12-20', 3], ['12-17', '2026-12-17', 0], ['03-01', '2027-03-01', 74], ['02-29', '2027-02-28', 73]] as const) {
    const [d] = feastDates([], [{ key: 'd1', label: '生日', md }], TODAY);
    assertEquals([d.date, d.daysLeft, d.emoji], [date, left, '🎂']);
  }
  assertEquals(feastDates([], [{ key: 'd1', label: 'x', md: '02-29' }], '2028-02-01')[0].date, '2028-02-29');
});

Deno.test('節日拿最近一次還沒過的，過到一半算今天，花季和其他節慶不列', () => {
  const rows = [occ('xmas', '2027-12-24', '2027-12-25'), occ('xmas', '2026-12-24', '2026-12-25'), occ('valentine', '2026-02-14'), occ('valentine', '2027-02-14'), occ('sakura', '2027-02-01')];
  assertEquals(feastDates(rows, [], TODAY).map((d) => d.date), ['2026-12-24', '2027-02-14']);
  assertEquals(feastDates(rows, [], '2026-12-25')[0], { key: 'xmas', label: 'xmas', emoji: '🎄', date: '2026-12-25', daysLeft: 0 });
});

Deno.test('設定裡壞掉的日期略過', () => {
  assertEquals(parseSavedDates([{ key: 'd1', label: '生日', md: '12-20' }, null, { key: 'd2', label: 'x', md: 5 }, 'x']).length, 1);
  assertEquals(parseSavedDates({ a: 1 }), []);
});

Deno.test('預算：價格有重疊才算，沒價格的排後面並標出來', () => {
  const shops = [shop('沒價格'), shop('便宜', { price_min: 1150, price_max: 1500 }), shop('跨級距', { price_min: 2180, price_max: 4380 }), shop('貴', { price_min: 3001, price_max: 5000 })];
  const r = pickFeast(shops, [], q({ budget: 'b2' }));
  assertEquals(names(r.picks), ['跨級距']);
  assertEquals(r.unknownPrice.map((p) => [p.name, p.price]), [['沒價格', '價格沒查到']]);
  assertEquals(names(pickFeast(shops, [], q()).picks), ['便宜', '跨級距', '貴', '沒價格']);
  assertEquals(names(pickFeast(shops, [], q({ budget: 'b1' })).picks), ['便宜']);
  assertEquals(names(pickFeast(shops, [], q({ budget: 'b3' })).picks), ['跨級距', '貴']);
});

Deno.test('週一公休那天不列；沒確認公休的留著並註明', () => {
  const r = pickFeast([shop('週一休', { closed_weekdays: [1] }), shop('沒確認', { closed_weekdays: null })], [], q({ date: '2026-12-21' }));
  assertEquals(names(r.picks), ['沒確認']);
  assert(r.picks[0].closedUnknown);
  assertEquals(r.closed, ['週一休']);
  assertEquals(pickFeast([shop('週一休', { closed_weekdays: [1] })], [], q({ date: '2026-12-22' })).picks.length, 1);
});

Deno.test('精選在前；兩邊都有的只留一筆加米其林徽章；對不到類型、外縣市、不是米其林的不列', () => {
  const shops = [shop('Tutto Bello'), shop('小館 中山店', { lat: 25.06 })];
  const list = [
    listed('TUTTO BELLO'), listed('小館', { lat: 25.0605, lng: 121.52 }), listed('名氣高', { rank: 90 }), listed('名氣低', { rank: 10 }),
    listed('沒類型', { cuisine: null }), listed('台中店', { area: '台中市西區' }), listed('只有500盤', { list_keys: ['plate500'] }),
  ];
  const r = pickFeast(shops, list, q());
  assertEquals(names(r.picks), ['Tutto Bello', '小館 中山店', '名氣高', '名氣低']);
  assertEquals(r.picks.map((p) => p.badges), Array(4).fill(['🌟 米其林入選']));
  // 精選那筆因為公休拿掉時，名單那筆也不能又冒出來
  assertEquals(names(pickFeast([shop('Tutto Bello', { closed_weekdays: [1] })], [list[0]], q({ date: '2026-12-21' })).picks), []);
});

Deno.test('名單的料理類型換成過節類型', () => {
  assertEquals(feastKindsOf("ROBIN'S 鐵板燒", '法式'), ['teppanyaki']);
  assertEquals(feastKindsOf('A CUT牛排館', '法式'), ['steak']);
  assertEquals(feastKindsOf('鮨某', '日式'), ['japanese', 'omakase']);
  assertEquals(feastKindsOf('某店', '時尚法國菜'), ['french']);
  assertEquals(feastKindsOf('某店', '台式'), []);
  assertEquals(feastKindsOf('某店', null), []);
});

Deno.test('訂位提醒：21 天內、沒關掉的最近一個', () => {
  const at = (date: string, key = 'a') => ({ key, label: key, emoji: '', date, daysLeft: 0 });
  assertEquals(bookingReminder([at('2027-01-08')], TODAY, []), null);
  assertEquals(bookingReminder([at('2027-01-07')], TODAY, [])?.date, '2027-01-07');
  assertEquals(bookingReminder([at('2026-12-17')], TODAY, [])?.date, '2026-12-17');
  const [near, later] = [at('2026-12-24'), at('2026-12-31', 'b')];
  assertEquals(bookingReminder([later, near], TODAY, [dismissKey(near)])?.key, 'b');
  // 明年同一個日子要再出現
  assertEquals(bookingReminder([at('2027-12-24')], '2027-12-10', [dismissKey(near)])?.date, '2027-12-24');
});

Deno.test('指令進流程，後面有金額的還是記帳', () => {
  for (const t of ['吃大餐', '平日大餐', '約會餐廳', '過節大餐', '節日大餐', '慶生餐廳', '生日大餐', '約會大餐']) assertEquals(parseText(t, TODAY)?.type, 'feast');
  const p = parseText('生日大餐 3200', TODAY);
  assert(p && p.type !== 'feast' && JSON.stringify(p).includes('3200'));
});

/** 假的查詢：每張表給資料或錯誤，過濾條件不管 */
function fakeDb(tables: Record<string, unknown[] | 'fail'>): SupabaseClient {
  const from = (t: string) => {
    const rows = tables[t] ?? [];
    const res = rows === 'fail' ? { data: null, error: { message: '測試失敗' } } : { data: rows, error: null };
    const chain: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(res).then(ok) };
    for (const m of ['select', 'eq', 'gte', 'or', 'contains', 'order', 'limit']) chain[m] = () => chain;
    return chain;
  };
  return { from } as unknown as SupabaseClient;
}
const OCC = [occ('xmas', '2026-12-24', '2026-12-25')];
const ask = (step: Omit<FeastStep, 's'>, tables: Record<string, unknown[] | 'fail'>) =>
  feastReply(fakeDb({ dating_map_occasions: OCC, ...tables }), { s: 'ft', ...step }, TODAY);
const ALL = { o: 'xmas', k: 'all', b: 'any' } as const;

Deno.test('LINE：類型 → 一次列完全部（不分頁），postback 都在 300 字元內', async () => {
  const shops = Array.from({ length: 80 }, (_, i) => shop(`店${i}`, i ? {} : { phone: '02-1234-5678' }));
  const tables = { dating_map_feast_shops: shops };
  const steps = [await ask({}, tables), await ask({ o: 'xmas' }, tables), await ask({ o: 'xmas', k: 'all' }, tables), await ask(ALL, tables)];
  assert(JSON.stringify(steps[0].messages).includes('12/24（四）'));
  const all = JSON.stringify(steps);
  for (const m of all.matchAll(/"data":"((?:[^"\\]|\\.)*)"/g)) {
    const data: string = JSON.parse(`"${m[1]}"`);
    assert(data.length <= 300);
    assert(isFeastStep(JSON.parse(data)), data);
  }
  for (const b of steps.flatMap((s) => s.buttons)) assert(isFeastStep(b.data));
  // 沒給預算＝不限，直接出結果
  assertEquals(JSON.stringify(steps[2].messages), JSON.stringify(steps[3].messages));
  const card = JSON.stringify(steps[3].messages);
  for (const s of shops) assert(card.includes(`"text":"${s.name}"`), s.name);
  // LINE 上限：一次 5 則、一則 12 張、一則 50KB；Quick Reply 13 顆
  assertEquals(steps[3].messages.length, 2);
  for (const m of steps[3].messages) {
    const c = (m as unknown as { contents: { contents: unknown[] } }).contents;
    assert(c.contents.length <= 12 && new TextEncoder().encode(JSON.stringify(c)).length < 50_000);
  }
  assert(steps[3].buttons.length <= 11);
  assertEquals(card.match(/📞 訂位/g)?.length, 2); // 一顆按鈕：顯示文字＋動作標籤
  assert(card.includes('tel:0212345678') && card.includes('節日套餐'));
  assert(card.includes('https://example.com/a&b/%E4%B8%AD'));
  // 舊卡片的「再看 5 家」按了還是列全部
  assertEquals(JSON.stringify((await ask({ ...ALL, n: 5 }, tables)).messages), card);
});

Deno.test('平常日不看公休，改寫固定公休日', async () => {
  const card = JSON.stringify((await ask({ o: '-', k: 'all' }, { dating_map_feast_shops: [shop('甲', { closed_weekdays: [0, 2, 1] })] })).messages);
  assert(card.includes('平常日') && card.includes('週一、週二、週日公休') && !card.includes('節日套餐'));
  assert(JSON.stringify((await ask({ o: '-' }, {})).messages).includes('要過節？挑日子'));
});

Deno.test('沒有電話就沒有訂位按鈕，地圖還在', async () => {
  const card = JSON.stringify((await ask(ALL, { dating_map_feast_shops: [shop('甲')] })).messages);
  assert(!card.includes('訂位"') && card.includes('📍 地圖'));
});

Deno.test('一份讀不到照樣回另一份並說明；兩份都讀不到才回失敗', async () => {
  const a = JSON.stringify((await ask(ALL, { dating_map_feast_shops: [shop('甲')], dating_map_food_list_spots: 'fail' })).messages);
  assert(a.includes('甲') && a.includes('米其林名單這次沒讀到'));
  const b = JSON.stringify((await ask(ALL, { dating_map_feast_shops: 'fail', dating_map_food_list_spots: [listed('乙')] })).messages);
  assert(b.includes('乙') && b.includes('精選店這次沒讀到'));
  const c = JSON.stringify((await ask(ALL, { dating_map_feast_shops: 'fail', dating_map_food_list_spots: 'fail' })).messages);
  assert(c.includes('暫時讀不到') && !c.includes('沒有符合'));
});

Deno.test('0 家時給不限預算；節慶表讀不到仍能選存的日子', async () => {
  const none = await ask({ ...ALL, b: 'b3' }, { dating_map_feast_shops: [shop('便宜', { price_min: 1000, price_max: 1000 })] });
  assert(JSON.stringify(none.messages).includes('沒有符合的店'));
  assert(none.buttons.some((b) => b.data.b === 'any' && b.label.includes('不限預算')));
  const dates = await ask({}, { dating_map_occasions: 'fail', dating_map_settings: [{ value: [{ key: 'd1', label: '生日', md: '12-20' }] }] });
  assert(JSON.stringify(dates.messages).includes('生日 12/20（日）'));
});

Deno.test('不合格的 postback 不收；找吃的選單有吃大餐；節日提醒只在那幾天', () => {
  for (const bad of [null, { s: 'ft', k: 'x' }, { s: 'ft', b: 'toString' }, { s: 'ft', o: 5 }, { s: 'ft', n: -1 }, { s: 'ev' }]) assert(!isFeastStep(bad));
  assert(JSON.stringify(foodMenu({ p: [25.09, 121.52], n: '士林站' })).includes('🥂 吃大餐'));
  assertEquals([holidayNote('2026-12-24') !== null, holidayNote('2027-02-14'), holidayNote(null)], [true, null, null]);
  assert(FEAST_SHOP_COLUMNS.includes('google_place_id'));
});

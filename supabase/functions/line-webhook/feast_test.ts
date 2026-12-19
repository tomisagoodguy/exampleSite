import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { foodMenu } from './cards.ts';
import { FEAST_HOME, FEAST_LEARN_FAILED, FEAST_SHOP_COLUMNS, bookingReminder, feastDistanceText, dismissKey, feastDates, feastKindsOf, holidayNote, parseSavedDates, pickFeast, reactionsFor, feastReactReply, type FeastLearned, type FeastReaction, type FeastListed, type FeastQuery, type FeastShop } from './feast-rules.ts';
import { feastReact, feastReply, isFeastReactStep, isFeastStep, type FeastStep } from './feast.ts';
import { parseText } from './parse.ts';
import type { OccasionRow } from './ranking.ts';

const TODAY = '2026-12-17';
const occ = (key: string, start: string, end = start): OccasionRow => ({ key, label: key, emoji: '🎄', kind: 'festival', start_date: start, end_date: end, lead_days: 21 });
const shop = (name: string, o: Partial<FeastShop> = {}): FeastShop => ({
  name, google_place_id: `id-${Array.from(name).map((c) => c.codePointAt(0)!.toString(16)).join('')}-test`, address: '台北市中山區測試路1號', area: '台北市中山區', lat: 25.05, lng: 121.52, kinds: ['italian'],
  price_min: null, price_max: null, price_note: null, phone: null, closed_weekdays: [], reason: '測試用的店', buzz: null,
  sources: [{ title: '來源', url: 'https://example.com/a&b/中文' }], checked_at: TODAY, ...o,
});
let nextId = 1;
const listed = (name: string, o: Partial<FeastListed> = {}): FeastListed => ({
  id: nextId++, name, address: null, area: '台北市中山區', lat: 25.1, lng: 121.6, badges: ['🌟 米其林入選', '🍛 500盤2盤'], dishes: null, rank: 50, cuisine: '義式', list_keys: ['michelin', 'plate500'], ...o,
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

Deno.test('精選在前；兩邊都有的只留一筆加米其林徽章；小吃、外縣市、不是米其林的不列', () => {
  const shops = [shop('Tutto Bello'), shop('小館 中山店', { lat: 25.06 })];
  const list = [
    listed('TUTTO BELLO'), listed('小館', { lat: 25.0605, lng: 121.52 }), listed('名氣高', { rank: 90 }), listed('名氣低', { rank: 10 }),
    listed('小吃', { cuisine: '小吃' }), listed('台中店', { area: '台中市西區' }), listed('只有500盤', { list_keys: ['plate500'] }),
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
  assertEquals(feastKindsOf('某店', '台式'), ['taiwanese']);
  assertEquals(feastKindsOf('某店', '客家菜'), ['taiwanese']);
  assertEquals(feastKindsOf('頤宮', '粵式'), ['chinese']);
  assertEquals(feastKindsOf('某店', '江浙菜'), ['chinese']);
  assertEquals(feastKindsOf('某店', '中式'), ['chinese']);
  assertEquals(feastKindsOf('某店', '拉丁美洲'), []);
  assertEquals(feastKindsOf('某店', null), []);
});

Deno.test('分不進類型的米其林店只在「都可以」列，小吃麵店不列', () => {
  const list = [listed('拉美', { cuisine: '拉丁美洲' }), listed('沒寫', { cuisine: null }), listed('小吃攤', { cuisine: '小吃' }), listed('麵店', { cuisine: '麵食' }), listed('台菜館', { cuisine: '台式' })];
  const all = pickFeast([], list, q());
  assertEquals(names(all.picks).sort(), ['台菜館', '拉美', '沒寫'].sort());
  assertEquals(all.picks.find((p) => p.name === '拉美')?.kinds, []);
  assertEquals(names(pickFeast([], list, q({ kind: 'taiwanese' })).picks), ['台菜館']);
  assertEquals(names(pickFeast([], list, q({ kind: 'italian' })).picks), []);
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
    assert(isFeastStep(JSON.parse(data)) || isFeastReactStep(JSON.parse(data)), data);
  }
  for (const b of steps.flatMap((s) => s.buttons)) assert(isFeastStep(b.data));
  // 沒給預算＝不限，直接出結果
  assertEquals(JSON.stringify(steps[2].messages), JSON.stringify(steps[3].messages));
  const card = JSON.stringify(steps[3].messages);
  for (const s of shops) assertEquals(card.split(`"text":"${s.name}"`).length, 2, s.name);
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

// ───────────── 回饋與喜好（change: feast-learning） ─────────────

const row = (s: FeastShop, person: string, reaction: FeastReaction, at = '2026-12-18T00:00:00Z') => ({ shop_key: `g:${s.google_place_id}`, person, reaction, updated_at: at });
const kindsOf = (name: string, ...kinds: string[]) => shop(name, { kinds });
const EMPTY: FeastLearned = { reactions: [], taste: [] };

Deno.test('沒有任何回饋：順序跟原本一模一樣', () => {
  const shops = ['甲', '乙', '丙', '丁', '戊', '己'].map((n, i) => kindsOf(n, i % 2 ? 'steak' : 'italian'));
  const list = [listed('名單')];
  for (const query of [q(), q({ budget: 'b2' })]) assertEquals(pickFeast(shops, list, query, EMPTY), pickFeast(shops, list, query));
  assertEquals(names(pickFeast(shops, [], q()).picks), ['甲', '乙', '丙', '丁', '戊', '己']);
});

Deno.test('想吃、好吃的排前面，同類型跟著上來（規格的例子）', () => {
  const [a, b, c, d] = [kindsOf('A', 'steak'), kindsOf('B', 'teppanyaki'), kindsOf('C', 'italian'), kindsOf('D', 'teppanyaki')];
  const r = pickFeast([a, b, c, d], [], q(), {
    reactions: [row(c, '阿康', 'want'), row(d, '阿康', 'good')],
    taste: [{ person: '阿康', kind: 'italian', weight: 0.25, confidence: 0.333 }, { person: '阿康', kind: 'teppanyaki', weight: 0.4, confidence: 0.333 }],
  });
  assertEquals(names(r.picks), ['C', 'D', 'B', 'A']);
  assertEquals(r.picks[0].reactions, { 阿康: 'want' });
});

Deno.test('有選預算時，價格沒查到的不會因為想吃就排到符合的前面', () => {
  const [known, unknown] = [shop('有價格', { price_min: 1800, price_max: 2000 }), shop('沒價格')];
  const r = pickFeast([known, unknown], [], q({ budget: 'b2' }), { reactions: [row(unknown, '小黃', 'want')], taste: [] });
  assertEquals([names(r.picks), names(r.unknownPrice)], [['有價格'], ['沒價格']]);
});

Deno.test('一個人不要、另一個想吃：還是不列，但數得到；公休那天不會重複算', () => {
  const [a, b] = [shop('甲'), shop('乙', { closed_weekdays: [1] })];
  const learned = { reactions: [row(a, '阿康', 'want'), row(a, '小黃', 'nope'), row(b, '小黃', 'nope')], taste: [] };
  const r = pickFeast([a, b], [listed('甲')], q(), learned);
  assertEquals([names(r.picks), names(r.hidden)], [[], ['甲', '乙']]);
  assertEquals(names(pickFeast([a, b], [], q({ date: '2026-12-21' }), learned).hidden), ['甲']);
});

Deno.test('第 5 家留給沒試過的類型；沒有就不動；有人想吃的不往後推', () => {
  const shops = ['1', '2', '3', '4', '5', '6'].map((n) => kindsOf(n, 'teppanyaki'));
  const fresh = kindsOf('法式', 'french');
  const taste = [{ person: '阿康', kind: 'teppanyaki', weight: 0.4, confidence: 1 }];
  const r = pickFeast([...shops, fresh], [], q(), { reactions: [], taste });
  assertEquals(names(r.picks), ['1', '2', '3', '4', '法式', '5', '6']);
  assertEquals(r.picks.map((p) => p.explore), [false, false, false, false, true, false, false]);
  assertEquals(pickFeast(shops, [], q(), { reactions: [], taste }).picks.some((p) => p.explore), false);
  const wants = shops.slice(0, 5).map((s) => row(s, '阿康', 'want'));
  assertEquals(names(pickFeast([...shops, fresh], [], q(), { reactions: wants, taste }).picks).slice(0, 5), ['1', '2', '3', '4', '5']);
});

Deno.test('米其林店後來變精選：舊回饋還認得，兩個鍵都有就看比較新的', () => {
  const l = listed('小館', { lat: 25.05, lng: 121.52 });
  const s = shop('小館');
  const old = { shop_key: `m:${l.id}`, person: '阿康', reaction: 'want' as const, updated_at: '2026-12-01T00:00:00Z' };
  const pick = pickFeast([s], [l], q(), { reactions: [old], taste: [] }).picks[0];
  assertEquals([pick.keys, pick.reactions], [[`g:${s.google_place_id}`, `m:${l.id}`], { 阿康: 'want' }]);
  assertEquals(reactionsFor(pick.keys, [row(s, '阿康', 'ok'), old]), { 阿康: 'ok' });
});

Deno.test('按完的回覆：取消、兩人都想吃', () => {
  assert(feastReactReply('甲', '阿康', 'want', {}).startsWith('已取消'));
  assert(feastReactReply('甲', '阿康', 'want', { 阿康: 'want', 小黃: 'want' }).includes('你們都想吃'));
  assert(!feastReactReply('甲', '阿康', 'want', { 阿康: 'want', 小黃: 'good' }).includes('你們都想吃'));
});

Deno.test('LINE 按鈕：吃過了先問好不好吃，寫入用資料庫的店名和類型', async () => {
  const s = kindsOf('甲', 'steak');
  const calls: Record<string, unknown>[] = [];
  const db = (rpc: 'ok' | 'fail', shops: FeastShop[] = [s]) =>
    Object.assign(fakeDb({ dating_map_feast_shops: shops }), {
      rpc: (_: string, args: Record<string, unknown>) => {
        calls.push(args);
        return Promise.resolve(rpc === 'ok' ? { data: [row(s, '阿康', 'good'), row(s, '小黃', 'want')], error: null } : { data: null, error: { message: '測試失敗' } });
      },
    }) as unknown as SupabaseClient;
  const k = `g:${s.google_place_id}`;
  const asked = await feastReact(db('ok'), 'pw', '阿康', { s: 'fr', k, r: 'ate' });
  assertEquals([calls.length, asked.buttons.map((b) => b.data.r)], [0, ['good', 'ok', 'nope']]);
  assert(asked.buttons.every((b) => isFeastReactStep(b.data)));
  assert((await feastReact(db('ok'), 'pw', '阿康', asked.buttons[0].data)).text.includes('😋 好吃：甲'));
  assertEquals(calls[0], { p_passphrase: 'pw', p_person: '阿康', p_shop_keys: [k], p_name: '甲', p_kinds: ['steak'], p_reaction: 'good' });
  let failed = false;
  await feastReact(db('fail'), 'pw', '阿康', { s: 'fr', k, r: 'want' }).catch(() => (failed = true));
  assert(failed);
  assert((await feastReact(db('ok', []), 'pw', '阿康', { s: 'fr', k, r: 'want' })).text.includes('不在清單'));
  for (const bad of [{ s: 'fr', k: 'x', r: 'want' }, { s: 'fr', k, r: 'love' }, { s: 'fr', k: "m:1' or 1", r: 'want' }]) assert(!isFeastReactStep(bad));
});

Deno.test('LINE：喜好讀不到照原本順序列店並說明；不要的店寫出幾家', async () => {
  const [a, b] = [shop('甲'), shop('乙')];
  const tables = { dating_map_feast_shops: [a, b], dating_map_feast_reactions: [row(b, '阿康', 'want')] };
  const fail = JSON.stringify((await ask(ALL, { ...tables, dating_map_feast_taste: 'fail' })).messages);
  assert(fail.includes(FEAST_LEARN_FAILED) && fail.indexOf('"text":"甲"') < fail.indexOf('"text":"乙"'));
  const ok = JSON.stringify((await ask(ALL, tables)).messages);
  assert(ok.indexOf('"text":"乙"') < ok.indexOf('"text":"甲"') && ok.includes('🔥 想吃 阿康') && !ok.includes(FEAST_LEARN_FAILED));
  const nope = JSON.stringify((await ask(ALL, { ...tables, dating_map_feast_reactions: [row(a, '小黃', 'nope')] })).messages);
  assert(nope.includes('不要的 1 家') && !nope.includes('"text":"甲"'));
});

Deno.test('LINE：內容很長也不超過 50 KB，而且每家都列到', async () => {
  const sources = Array.from({ length: 5 }, (_, i) => ({ title: `很長的來源標題${'字'.repeat(40)}${i}`, url: `https://example.com/${'a'.repeat(150)}${i}` }));
  const shops = Array.from({ length: 60 }, (_, i) => shop(`長店${i}`, { phone: '02-1234-5678', reason: '字'.repeat(80), buzz: '字'.repeat(40), sources }));
  const { messages } = await ask(ALL, { dating_map_feast_shops: shops });
  const card = JSON.stringify(messages);
  for (const s of shops) assertEquals(card.split(`"text":"${s.name}"`).length, 2, s.name);
  for (const m of messages) assert(new TextEncoder().encode(JSON.stringify(m)).length < 50_000);
});

// ───────────── 收藏過的店（change: taste-hub） ─────────────

Deno.test('收藏過的店當輕的想吃：排在沒人按的前面、想吃的後面（規格的例子）', () => {
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n) => shop(n));
  const r = pickFeast([a, b, c, d], [], q(), { reactions: [row(d, '小黃', 'want')], taste: [], saved: [`g:${b.google_place_id}`] });
  assertEquals(names(r.picks), ['D', 'B', 'A', 'C']);
  assertEquals(r.picks.some((p) => p.explore), false);
});

Deno.test('沒有回饋也會因收藏過而上移；收藏過但有人不要的照樣不列', () => {
  const [a, b] = [shop('甲'), shop('乙')];
  assertEquals(names(pickFeast([a, b], [], q(), { reactions: [], taste: [], saved: [`g:${b.google_place_id}`] }).picks), ['乙', '甲']);
  const r = pickFeast([a, b], [], q(), { reactions: [row(b, '阿康', 'nope')], taste: [], saved: [`g:${b.google_place_id}`] });
  assertEquals([names(r.picks), names(r.hidden)], [['甲'], ['乙']]);
});

Deno.test('收藏的鍵對不到任何一家：順序跟原本一樣', () => {
  const shops = ['甲', '乙', '丙'].map((n) => shop(n));
  assertEquals(pickFeast(shops, [], q(), { reactions: [], taste: [], saved: ['g:ChIJnotinlist00'] }), pickFeast(shops, [], q()));
});

Deno.test('吃大餐：每家都算距離，預設從士林站、有定位就從那裡算，名單店沒座標是 null', () => {
  const q: FeastQuery = { kind: 'all', budget: 'any', date: null };
  const home = pickFeast([shop('精選')], [listed('沒座標', { lat: null, lng: null })], q).picks;
  const km = home.find((p) => p.name === '精選')!.km!;
  assert(km > 4 && km < 6, `士林站到中山區約 5 公里，算出 ${km}`);
  assertEquals(home.find((p) => p.name === '沒座標')?.km, null);
  assertEquals(feastDistanceText(km), `📍 離${FEAST_HOME.label}約 ${km.toFixed(1)} 公里`);
  const near = pickFeast([shop('精選')], [], { ...q, origin: { lat: 25.05, lng: 121.52, label: '你' } }).picks[0];
  assert(near.km! < 0.01);
  assertEquals(feastDistanceText(near.km, { lat: 0, lng: 0, label: '你' }), '📍 離你約 0.0 公里');
  assertEquals(feastDistanceText(null), null);
});

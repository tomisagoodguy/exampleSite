/**
 * 推薦學習（change: taste-learning）的純邏輯測試，不連資料庫：兩人都喜歡、情境喜好、準確度文字、「就去這條」按鈕。
 * 執行（在 repo 根目錄）：deno test --allow-env --node-modules-dir=none supabase/tests/line-webhook/
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert';
import { contextWeights, dateContext, pairScore, type PersonTaste } from '../../functions/line-webhook/taste.ts';
import { accuracyText, normalizeAccuracy } from '../../functions/line-webhook/accuracy.ts';
import { encodeOutingStep } from '../../functions/line-webhook/cards.ts';
import { isOutingStep, weatherTag } from '../../functions/line-webhook/outing.ts';
import { parseText } from '../../functions/line-webhook/parse.ts';
import { tasteScore, weatherTasteNudge, type Candidate, type DayWeather } from '../../functions/line-webhook/suggest.ts';

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

Deno.test('兩人都喜歡：一人線索很少時主要看另一人，兩人都夠時看比較不喜歡的', () => {
  assertEquals(pairScore([]), 0);
  assert(close(pairScore([{ score: 0.6, confidence: 1 }]), 0.6));
  // 寶寶 confidence 0.08：trust 0.08，結果接近阿康的 0.6
  const few = pairScore([{ score: 0.6, confidence: 1 }, { score: -0.5, confidence: 0.08 }]);
  assert(few > 0.4 && few < 0.6, String(few));
  // 兩人都 1：等於最低分
  assert(close(pairScore([{ score: 0.6, confidence: 1 }, { score: -0.2, confidence: 1 }]), -0.2));
  // 沒線索的人不算
  assert(close(pairScore([{ score: 0.3, confidence: 0.5 }, { score: -1, confidence: 0 }]), 0.3));
});

Deno.test('情境喜好：有情境列用情境，沒有用整體，多個情境平均', () => {
  const overall = new Map([['museum', -0.4], ['scenery', 0.4]]);
  const rows = [
    { person: '阿康', dim: 'weather', ctx: 'wet', key: 'museum', weight: 0.2 },
    { person: '小黃', dim: 'weather', ctx: 'wet', key: 'museum', weight: 0.9 },
  ];
  const w = contextWeights(overall, rows, '阿康', [{ dim: 'season', ctx: 'winter' }, { dim: 'weather', ctx: 'wet' }]);
  assert(close(w.get('museum')!, (-0.4 + 0.2) / 2));
  assert(close(w.get('scenery')!, 0.4));
  assertEquals(contextWeights(overall, rows, '阿康', []).get('museum'), -0.4);
});

Deno.test('出遊日的季節與平假日', () => {
  assertEquals(dateContext('2026-12-19'), [{ dim: 'season', ctx: 'winter' }, { dim: 'daytype', ctx: 'weekend' }]);
  assertEquals(dateContext('2026-04-15'), [{ dim: 'season', ctx: 'spring' }, { dim: 'daytype', ctx: 'weekday' }]);
  assertEquals(dateContext('not-a-date'), []);
});

const weather = (rainChance: number): DayWeather => ({ date: '2026-12-19', rainChance, rainMm: 0, gust: 10, feelsMin: 14, feelsMax: 20 });

Deno.test('推薦紀錄的天氣標記', () => {
  assertEquals(weatherTag(weather(80)), 'wet');
  assertEquals(weatherTag(weather(10)), 'dry');
  assertEquals(weatherTag(null), undefined);
});

const museumGuide = {
  guide: {
    id: 7,
    title: '博物館一日',
    scenes: ['city'],
    stops: [{ label: '故宮', cost: '350', place: { id: 1, name: '故宮', category: 'museum', is_indoor: true, lat: 25.1, lng: 121.55 } }],
  },
  km: 3,
  wish: [],
  occasions: [],
  doneShare: 0,
  liked: false,
} as unknown as Candidate;

const person = (name: string, confidence: number, museum: number): PersonTaste => ({
  person: name,
  confidence,
  weights: new Map([['museum', museum], ['city', 0], ['indoor', museum]]),
});

Deno.test('排序用兩人都喜歡，下雨天學到愛室內就微調加分', () => {
  const pair = [person('阿康', 1, 0.5), person('小黃', 1, -0.5)];
  // 兩人都 confidence 1：取比較不喜歡的，喜好分是負的
  assert(tasteScore(museumGuide, { pair }) < 0);
  // 沒有個人線索時退回兩人合計 taste
  assert(tasteScore(museumGuide, { pair: [person('阿康', 0, 0.5)], taste: new Map([['museum', 0.5]]) }) > 0);
  const ctx = { pair, pairWeather: { wet: [person('阿康', 1, 0.8), person('小黃', 1, 0.6)], dry: pair } };
  assert(weatherTasteNudge(museumGuide, weather(80), ctx) > 0);
  assertEquals(weatherTasteNudge(museumGuide, weather(10), ctx), 0);
  assertEquals(weatherTasteNudge(museumGuide, null, ctx), 0);
});

Deno.test('「就去這條」按鈕與「推薦準不準」指令', () => {
  const step = { s: 'take', g: 12, d: '2026-12-19', l: 345 } as const;
  assert(isOutingStep(JSON.parse(encodeOutingStep(step))));
  assert(!isOutingStep({ s: 'take', g: 12, d: '12/19' }));
  assert(!isOutingStep({ s: 'take', g: 0, d: '2026-12-19' }));
  assertEquals(parseText('推薦準不準', '2026-12-13'), { type: 'accuracy' });
  assertEquals(parseText('推薦準確度', '2026-12-13'), { type: 'accuracy' });
});

Deno.test('準確度文字：最新的週在上，比較前一週的選中率', () => {
  const rows = normalizeAccuracy([
    { week_start: '2026-12-07', recommended: 9, swapped: 7, picked: '0', went: 0, loved: 0, ok: 0, meh: 0, pick_rate: '0.00', went_rate: '0', like_rate: null },
    { week_start: '2026-12-14', recommended: 4, swapped: 1, picked: 2, went: 1, loved: 1, ok: 0, meh: 0, pick_rate: '0.50', went_rate: '0.25', like_rate: '1.00' },
    { week_start: 'bad' },
  ]);
  assertEquals(rows.length, 2);
  const text = accuracyText(rows);
  assert(text.indexOf('12/14') < text.indexOf('12/7'), text);
  assert(text.includes('選 2（50%）'), text);
  assert(text.includes('喜歡 1/1'), text);
  assert(text.includes('高 50 個百分點'), text);
  assert(accuracyText([]).includes('還沒有推薦紀錄'));
});

// 網頁與 LINE 共用的規則（ranking.ts、lightup-rules.ts）單元測試（含 saved.ts）：只測不連網的部分。
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import { capThreads, isThreadsPick, type EventRankRow } from './event-rank.ts';
import { isEventStep } from './events.ts';
import { parseText } from './parse.ts';
import { HOME_COUNTY, keysOf, nextWindow, rankNextCounties } from './lightup-rules.ts';
import { candidateScore, isCheapGuide, THRIFTY_BOOST, toCandidate, type GuideRow } from './ranking.ts';

const guide = (over: Partial<GuideRow> = {}): GuideRow => ({
  id: 1,
  title: '士林散步',
  summary: null,
  duration: 'day',
  region: 'north',
  seasons: [],
  scenes: ['city'],
  trip_key: null,
  occasions: [],
  stops: [
    {
      seq: 1,
      label: '士林夜市',
      time_text: null,
      transit: null,
      tip: null,
      must_try: null,
      cost: '免費',
      place: { id: 1, name: '士林夜市', category: 'walk', lat: 25.088, lng: 121.524, is_indoor: false, liked_by: null, status: 'idea', area: '台北市士林區' },
    },
  ],
  ...over,
});

Deno.test('下一塊拼圖：家不列、已點亮的不列，離島徽章算到所屬縣市', () => {
  const ranked = rankNextCounties([{ id: 9, trip_key: null, seasons: null, areas: ['屏東縣琉球鄉'] }], new Set([HOME_COUNTY, '新北市']), '2026-12-14');
  assert.ok(ranked.length > 0);
  assert.ok(ranked.every((r) => r.key !== HOME_COUNTY && r.key !== '新北市'));
  assert.deepEqual(keysOf('屏東縣琉球鄉'), ['屏東縣', '小琉球']);
  assert.equal(ranked.find((r) => r.key === '屏東縣')?.units, 1);
});

Deno.test('出遊時段：要三天的配國定連假，一天的配週末', () => {
  assert.equal(nextWindow('2026-12-14', 3).official, true);
  assert.equal(nextWindow('2026-12-14', 1).start, '2026-12-19');
});

Deno.test('推薦分數：省錢月便宜路線加分', () => {
  const c = toCandidate(guide());
  assert.ok(c && isCheapGuide(c.guide));
  assert.ok(Math.abs(candidateScore(c, 'any', { thrifty: true }) - candidateScore(c, 'any', {}) - THRIFTY_BOOST) < 1e-9);
});

Deno.test('我的收藏：LINE daily.ts 與網頁用的是 saved.ts 同一支 savedPicks', async () => {
  const daily = await import('./daily.ts');
  const saved = await import('./saved.ts');
  assert.equal(daily.savedPicks, saved.savedPicks);
  const picks = saved.savedPicks(
    [
      { person: '小黃', guide_id: 3 },
      { person: '阿康', guide_id: 7 },
      { person: '阿康', guide_id: 3 },
    ],
    '阿康',
    new Date('2026-12-15T04:00:00Z'),
    (p) => (p === '小黃' ? '寶寶' : p)
  );
  assert.deepEqual(
    picks.map((p) => [p.guide, p.why]),
    [
      [3, saved.BOTH_SAVED_WHY],
      [7, saved.SAVED_WHY],
    ]
  );
});

Deno.test('公帳：自己付沒核對不影響餘額，餘額與本月分類小計用 ledger-rules.ts 同一份', async () => {
  const { balanceThrough, potEffect, spendByCategory, sumAmount, expensesIn } = await import('./ledger-rules.ts');
  const rows = [
    { kind: 'deposit', amount: 5000, method: 'transfer', checked: false, spent_on: '2026-12-01', category: null },
    { kind: 'expense', amount: 300, method: 'card', checked: false, spent_on: '2026-12-02', category: 'food' },
    { kind: 'expense', amount: 200, method: 'own', checked: false, spent_on: '2026-12-03', category: 'food' },
    { kind: 'expense', amount: 100, method: 'own', checked: true, spent_on: '2026-12-04', category: 'fun' },
    { kind: 'expense', amount: 999, method: 'card', checked: false, spent_on: '2026-12-20', category: 'fun' },
  ];
  assert.equal(potEffect(rows[2]), 0);
  assert.equal(potEffect(rows[3]), -100);
  assert.equal(balanceThrough(rows, '2026-12-15'), 4600);
  assert.equal(sumAmount(expensesIn(rows, '2026-12')), 1599);
  assert.deepEqual(spendByCategory(rows, '2026-12'), [
    { key: 'fun', amount: 1099 },
    { key: 'food', amount: 500 },
  ]);
});

Deno.test('下雨：特報也算，LINE suggest.ts 與網頁用 weather-rules.ts 同一支 isWet', async () => {
  const rules = await import('./weather-rules.ts');
  const suggest = await import('./suggest.ts');
  assert.equal(suggest.isWet, rules.isWet);
  assert.equal(rules.isWet({ rainChance: 60, rainMm: 0 }), true);
  assert.equal(rules.isWet({ rainChance: 30, rainMm: 2.5 }), true);
  assert.equal(rules.isWet({ rainChance: 30, rainMm: 0, alerts: ['豪雨特報'] }), true);
  assert.equal(rules.isWet({ rainChance: 30, rainMm: 0, alerts: ['低溫特報'] }), false);
});

Deno.test('節慶推薦期間：開始前 lead_days 天到結束日', async () => {
  const { occasionActiveOn, occasionBadgeText } = await import('./ranking.ts');
  const xmas = { key: 'xmas', label: '聖誕', emoji: '🎄', kind: 'festival' as const, start_date: '2026-12-20', end_date: '2026-12-25', lead_days: 7 };
  assert.equal(occasionActiveOn(xmas, '2026-12-12'), false);
  assert.equal(occasionActiveOn(xmas, '2026-12-13'), true);
  assert.equal(occasionActiveOn(xmas, '2026-12-25'), true);
  assert.equal(occasionActiveOn(xmas, '2026-12-26'), false);
  assert.equal(occasionBadgeText(xmas), '🎄 聖誕限定');
});

Deno.test('網頁小幫手：LINE 卡片轉成文字＋按鈕，不收的按鈕拿掉', async () => {
  const { toWebReply } = await import('./webview.ts');
  const { goMenu } = await import('./cards.ts');
  const onlyRandom = { text: (t: string) => t === '明天隨便挑', data: () => false };
  const menu = toWebReply(goMenu(), [{ type: 'action', action: { type: 'location', label: '📍 分享目前位置' } }], onlyRandom);
  assert.ok(menu.text.startsWith('🗺️ 想去哪玩？'));
  assert.deepEqual(menu.buttons, [
    { label: '🎲 明天隨便挑', text: '明天隨便挑' },
    { label: '📍 分享目前位置', location: true },
  ]);
  const plain = toWebReply({ type: 'text', text: '你好' }, [{ type: 'action', action: { type: 'uri', label: 'x', uri: 'javascript:alert(1)' } }], onlyRandom);
  assert.deepEqual(plain, { text: '你好', buttons: [] });
});

Deno.test('🧵 Threads 推薦：只認排程寫入、external_id 開頭是 threads- 的', () => {
  assert.equal(isThreadsPick({ source: 'curated', external_id: 'threads-2026-a' }), true);
  assert.equal(isThreadsPick({ source: 'curated', external_id: 'xmas-2026-a' }), false);
  assert.equal(isThreadsPick({ source: 'iculture', external_id: 'threads-2026-a' }), false);
  assert.equal(isEventStep({ s: 'ev', c: 'all', th: 1, o: 0 }), true);
  assert.equal(isEventStep({ s: 'ev', c: 'all', th: 2, o: 0 }), false);
  assert.deepEqual(parseText('Threads推薦', '2026-12-19'), { type: 'events', step: { s: 'ev', c: 'all', th: 1, o: 0 } });
});

Deno.test('🧵 Threads 推薦：第一頁最多 3 場，多的挪到第二頁，其他不夠時照樣補滿', () => {
  const row = (id: number, threads: boolean): EventRankRow => ({
    id, source: threads ? 'curated' : 'iculture', external_id: threads ? `threads-${id}` : `x${id}`, category: 'market',
    start_date: '2026-12-19', end_date: '2026-12-20', area: null, venue: null, lat: null, lng: null,
    is_indoor: true, is_free: true, featured: threads,
  });
  const order = (rows: EventRankRow[]) => { capThreads(rows, 5); return rows.map((r) => r.id); };
  assert.deepEqual(order([1, 2, 3, 4, 5, 6, 7, 8].map((id) => row(id, id <= 5))), [1, 2, 3, 6, 7, 4, 5, 8]);
  assert.deepEqual(order([1, 2, 3, 4, 5, 6].map((id) => row(id, true))), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(order([1, 2, 3, 4, 5].map((id) => row(id, id <= 4))), [1, 2, 3, 5, 4]);
});

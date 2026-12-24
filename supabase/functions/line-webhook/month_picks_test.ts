// 🌟 這個月先去（month-picks.ts）的單元測試：純計算，不連網。
// 執行：cd supabase/functions/line-webhook && npx -y deno test --no-lock --node-modules-dir=none --allow-env month_picks_test.ts
import assert from 'node:assert/strict';
import { monthPickDate, monthPicks } from './month-picks.ts';
import { parseText } from './parse.ts';
import { MONTH_PICK_PAGE, monthPicksMessage } from './cards.ts';
import type { GuideRow, OccasionRow, Place, RankingContext } from './ranking.ts';

const place = (id: number, extra: Partial<Place> = {}): Place => ({
  id,
  name: `地點${id}`,
  category: 'scenery',
  lat: 25.03 + id * 0.0001,
  lng: 121.56,
  is_indoor: false,
  liked_by: [],
  status: 'idea',
  ...extra,
});

const guide = (id: number, extra: Partial<GuideRow> = {}, places: Place[] = [place(id * 10)]): GuideRow =>
  ({
    id,
    title: `路線${id}`,
    summary: null,
    duration: 'day',
    region: 'north',
    seasons: null,
    scenes: null,
    trip_key: null,
    occasions: null,
    sort_order: id,
    stops: places.map((p, i) => ({ seq: i + 1, label: p.name, time_text: null, transit: null, tip: null, must_try: null, cost: null, place: p })),
    ...extra,
  }) as GuideRow;

const occasion = (key: string, start: string, end: string, lead = 14, label = key): OccasionRow => ({
  key,
  label,
  emoji: '🌸',
  kind: 'bloom',
  start_date: start,
  end_date: end,
  lead_days: lead,
});

const xmas: OccasionRow = { key: 'xmas', label: '聖誕', emoji: '🎄', kind: 'festival', start_date: '2026-12-20', end_date: '2026-12-25', lead_days: 21 };
const TODAY = '2026-12-24';
const ids = (picks: { id: number }[]) => picks.map((p) => p.id);
/** 想做清單 +1：拿來拉開分數 */
const wished = (id: number) => [place(id * 10, { status: 'proposed' })];

Deno.test('分組優先於分數：節慶 > 當季 > 全年皆宜', () => {
  const picks = monthPicks({
    guides: [
      guide(3, {}, wished(3)), // 全年皆宜，分數最高
      guide(2, { seasons: ['winter'] }, [place(20, { liked_by: ['阿康'] })]), // 當季
      guide(1, { occasions: ['xmas'] }, [place(10), place(11, { status: 'done' })]), // 節慶，去過一半扣分
    ],
    occasions: [xmas],
    month: 12,
    today: TODAY,
  });
  assert.deepEqual(ids(picks), [1, 2, 3]);
  assert.deepEqual(picks.map((p) => p.tier), ['occasion', 'season', 'all-year']);
  assert.equal(picks[0].label, '🎄 聖誕限定');
  assert.equal(picks[2].label, '🌿 全年皆宜');
  assert.ok(picks[2].reasons.includes('📝 想做清單'));
});

Deno.test('同樣輸入兩次結果一樣，同分依 id 小的先', () => {
  const input = { guides: [guide(9), guide(4), guide(7), guide(5)], occasions: [], month: 12, today: TODAY };
  const a = monthPicks(input);
  const b = monthPicks(input);
  assert.deepEqual(ids(a), ids(b));
  assert.deepEqual(ids(a).length, 3);
  // 全部同分（同一組最多 2 條，第三條補回）：4、5 先，7 補上
  assert.deepEqual(ids(a), [4, 5, 7]);
});

Deno.test('多日旅行整趟算一條，用第一天的 id', () => {
  const trip = [
    guide(31, { trip_key: 'hualien-3d', duration: 'multi', sort_order: 101 }, wished(31)),
    guide(32, { trip_key: 'hualien-3d', duration: 'multi', sort_order: 102 }),
    guide(33, { trip_key: 'hualien-3d', duration: 'multi', sort_order: 103 }),
  ];
  const picks = monthPicks({ guides: [...trip, guide(1), guide(2)], occasions: [], month: 12, today: TODAY });
  assert.deepEqual(ids(picks), [31, 1, 2]);
  assert.equal(picks[0].guides.length, 3);
  assert.ok(picks[0].reasons.includes('🧳 3 天'));
});

Deno.test('同一個節慶最多 2 條，其他組補上', () => {
  const xmasGuides = [1, 2, 3, 4, 5].map((id) => guide(id, { occasions: ['xmas'] }));
  const picks = monthPicks({ guides: [...xmasGuides, guide(6)], occasions: [xmas], month: 12, today: TODAY });
  assert.deepEqual(ids(picks), [1, 2, 6]);
});

Deno.test('只有同一組時放寬上限', () => {
  const xmasGuides = [1, 2, 3, 4].map((id) => guide(id, { occasions: ['xmas'] }));
  const picks = monthPicks({ guides: xmasGuides, occasions: [xmas], month: 12, today: TODAY });
  assert.deepEqual(ids(picks), [1, 2, 3]);
});

Deno.test('max 多要幾條：前 3 條不變、不重複，每批同一組最多 2 條', () => {
  const xmasGuides = [1, 2, 3, 4, 5].map((id) => guide(id, { occasions: ['xmas'] }));
  const input = { guides: [...xmasGuides, guide(6), guide(7)], occasions: [xmas], month: 12, today: TODAY };
  assert.deepEqual(ids(monthPicks(input)), [1, 2, 6]);
  assert.deepEqual(ids(monthPicks({ ...input, max: 6 })), [1, 2, 6, 3, 4, 7]);
  assert.deepEqual(ids(monthPicks({ ...input, max: Infinity })), [1, 2, 6, 3, 4, 7, 5]);
});

Deno.test('有站被 👎 的不列', () => {
  const picks = monthPicks({
    guides: [guide(1, {}, [place(10, { status: 'proposed', reactions: { 小黃: 'nope' } })]), guide(2)],
    occasions: [],
    month: 12,
    today: TODAY,
  });
  assert.deepEqual(ids(picks), [2]);
});

Deno.test('全部去過的一般路線、沒有座標的路線不列', () => {
  const picks = monthPicks({
    guides: [
      guide(1, {}, [place(10, { status: 'done', visit_date: '2026-05-01' })]),
      guide(2, {}, [place(20, { lat: null, lng: null })]),
      guide(3),
    ],
    occasions: [],
    month: 12,
    today: TODAY,
  });
  assert.deepEqual(ids(picks), [3]);
});

Deno.test('去年那輪去過的花季路線，今年照樣列', () => {
  const sakura = occasion('sakura', '2027-01-20', '2027-03-20', 14, '櫻花');
  const visited = (date: string) => [place(10, { status: 'done', visit_date: date })];
  const old = monthPicks({ guides: [guide(1, { occasions: ['sakura'] }, visited('2026-02-10'))], occasions: [sakura], month: 1, today: TODAY });
  assert.deepEqual(ids(old), [1]);
  assert.equal(old[0].label, '🌸 櫻花季');
  // 這一輪推薦期間（2027-01-06 起）去過的就不再列
  const fresh = monthPicks({ guides: [guide(1, { occasions: ['sakura'] }, visited('2027-01-25'))], occasions: [sakura], month: 2, today: '2027-02-01' });
  assert.deepEqual(ids(fresh), []);
});

Deno.test('代表日：本月用今天，其他月份用那個月第一天', () => {
  assert.equal(monthPickDate(12, TODAY), TODAY);
  assert.equal(monthPickDate(3, TODAY), '2027-03-01');
  assert.equal(monthPickDate(1, TODAY), '2027-01-01');
});

Deno.test('讀不到喜好、收藏時照樣回傳；有兩人口味時標合你們口味', () => {
  assert.deepEqual(ids(monthPicks({ guides: [guide(1), guide(2)], occasions: [], month: 12, today: TODAY, ctx: {} })), [1, 2]);
  const ctx: RankingContext = {
    pair: [
      { person: '阿康', weights: new Map([['scenery', 0.8]]), confidence: 1 },
      { person: '小黃', weights: new Map([['scenery', 0.8]]), confidence: 1 },
    ],
    saved: new Set([20]),
  };
  const picks = monthPicks({ guides: [guide(1), guide(2)], occasions: [], month: 12, today: TODAY, ctx });
  assert.ok(picks[0].reasons.includes('💞 合你們口味'));
  assert.equal(picks[0].id, 2);
  assert.ok(picks[0].reasons.includes('📌 收藏過'));
});

Deno.test('LINE 指令：本月首選、N月去哪，這個月仍是記帳月報', () => {
  const cases: [string, unknown][] = [
    ['這個月去哪', { type: 'month_picks', month: 12 }],
    ['這個月去哪玩', { type: 'month_picks', month: 12 }],
    ['本月首選', { type: 'month_picks', month: 12 }],
    ['每月首選', { type: 'month_picks', month: 12 }],
    ['12月去哪', { type: 'month_picks', month: 12 }],
    ['3月去哪玩', { type: 'month_picks', month: 3 }],
    ['3月去哪玩 第1批', { type: 'month_picks', month: 3 }],
    ['3月去哪玩 第2批', { type: 'month_picks', month: 3, page: 2 }],
  ];
  for (const [text, want] of cases) assert.deepEqual(parseText(text, TODAY), want, text);
  assert.notEqual(parseText('13月去哪', TODAY)?.type, 'month_picks');
  assert.notEqual(parseText('0月去哪', TODAY)?.type, 'month_picks');
  assert.equal(parseText('這個月', TODAY)?.type, 'month');
});

Deno.test('LINE 卡片：分批看完全部，不漏不重複，「再看」的字 bot 認得', () => {
  const guides = Array.from({ length: 23 }, (_, i) => guide(i + 1, { title: '很長的路線標題'.repeat(6), summary: '很長的摘要'.repeat(40) }));
  const picks = monthPicks({ guides, occasions: [], month: 12, today: TODAY, max: Infinity });
  assert.equal(picks.length, 23);
  const seen: number[] = [];
  let page = 1;
  for (;;) {
    const json = JSON.stringify(monthPicksMessage(12, picks, page));
    const msg = JSON.parse(json) as { contents: { contents: unknown[] } };
    assert.ok(msg.contents.contents.length <= 12);
    assert.ok(new TextEncoder().encode(json).length < 50_000);
    seen.push(...[...json.matchAll(/\\"s\\":\\"info\\",\\"g\\":(\d+)/g)].map((m) => Number(m[1])));
    const say = /12月去哪玩 第\d+批/.exec(json)?.[0];
    if (!say) break;
    assert.deepEqual(parseText(say, TODAY), { type: 'month_picks', month: 12, page: page + 1 });
    page++;
  }
  assert.equal(page, Math.ceil(23 / MONTH_PICK_PAGE));
  assert.deepEqual(seen, ids(picks));
});

Deno.test('LINE 卡片：3 條是 carousel、每張有 📖 詳細、大小在 LINE 上限內', () => {
  const trip = [
    guide(31, { trip_key: 'hualien-3d', title: 'Day 1：花蓮海邊', summary: '很長的摘要'.repeat(30) }),
    guide(32, { trip_key: 'hualien-3d', title: 'Day 2：太魯閣' }),
  ];
  const picks = monthPicks({ guides: [...trip, guide(1, { occasions: ['xmas'] }), guide(2)], occasions: [xmas], month: 12, today: TODAY });
  const msg = monthPicksMessage(12, picks) as { type: string; altText: string; contents: { type: string; contents: unknown[] } };
  assert.equal(msg.type, 'flex');
  assert.equal(msg.contents.type, 'carousel');
  assert.equal(msg.contents.contents.length, 3);
  const json = JSON.stringify(msg);
  assert.ok(json.includes('"text":"花蓮海邊"') && !json.includes('"text":"Day 1：花蓮海邊"'), '多日旅行標題拿掉 Day 前綴');
  assert.equal((json.match(/\\"s\\":\\"info\\"/g) ?? []).length, 3);
  assert.ok(new TextEncoder().encode(json).length < 50_000);
  assert.ok(Array.from(msg.altText).length <= 300);
});

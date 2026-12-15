// 網頁與 LINE 共用的規則（ranking.ts、lightup-rules.ts）單元測試：只測不連網的部分。
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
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

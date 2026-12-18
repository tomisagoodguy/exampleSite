// 📌 存過的地點加分（change: taste-hub）：網頁與 LINE 共用 ranking.ts
import assert from 'node:assert/strict';
import { candidateScore, SAVED_BOOST, savedStops, toCandidate, WISH_BOOST, type GuideRow, type Stop } from './ranking.ts';

const stop = (id: number, seq: number): Stop => ({
  seq,
  label: `站${id}`,
  time_text: null,
  transit: null,
  tip: null,
  must_try: null,
  cost: null,
  place: { id, name: `站${id}`, category: 'museum', lat: 25.09 + id / 1000, lng: 121.52, is_indoor: true, liked_by: null, status: 'idea', area: '台北市士林區' },
});
const guide = (ids: number[]): GuideRow => ({
  id: 9,
  title: '測試',
  summary: null,
  duration: 'day',
  region: 'north',
  seasons: [],
  scenes: ['city'],
  trip_key: null,
  occasions: [],
  stops: ids.map((id, i) => stop(id, i + 1)),
});
const score = (ids: number[], saved?: Set<number>) => candidateScore(toCandidate(guide(ids))!, 'any', saved ? { saved } : undefined);

Deno.test('收藏過的站：0 站不變、1 站加 0.5、3 站也只加一次', () => {
  const saved = new Set([1, 2, 3]);
  const base = score([4, 5, 6]);
  assert.equal(score([4, 5, 6], saved), base);
  assert.equal(Math.round((score([1, 5, 6], saved) - base) * 1000) / 1000, SAVED_BOOST);
  assert.equal(Math.round((score([1, 2, 6], saved) - score([4, 5, 6], saved)) * 1000) / 1000, SAVED_BOOST);
  assert.equal(SAVED_BOOST, 0.5);
  assert.ok(SAVED_BOOST < WISH_BOOST);
});

Deno.test('讀不到收藏（沒有或空的）時分數跟原本一樣', () => {
  assert.equal(score([1, 2]), score([1, 2], new Set()));
  assert.equal(savedStops(guide([1, 2])), 0);
});

Deno.test('同一個地點出現兩次只算一站', () => {
  assert.equal(savedStops(guide([1, 1, 2]), new Set([1])), 1);
});

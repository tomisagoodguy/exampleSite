// 熱度分數檢查：npx -y tsx scripts/check-heat.ts
import assert from 'node:assert/strict';
import { isBaobaoWant, placeFans, placeHeat } from '../src/apps/adventure-map/heat';
import type { PlaceEntry } from '../src/shared/types';

const TODAY = '2026-12-24';

const place = (over: Partial<PlaceEntry>): PlaceEntry => ({
  id: 1,
  name: '測試地點',
  category: 'cafe',
  lat: 25.05,
  lng: 121.5,
  status: 'idea',
  ...over,
});

// spectra-scenario: adventure-map-today-picks / Nope excludes regardless of likes / heat values
const rows: [Partial<PlaceEntry>, number | null][] = [
  [{ liked_by: [], reactions: {}, note: undefined, created_at: '2026-10-01T03:00:00Z' }, 0],
  [{ liked_by: ['阿康'], reactions: {}, created_at: '2026-10-01T03:00:00Z' }, 2],
  [{ liked_by: ['阿康'], reactions: { 阿康: 'fire' }, created_at: '2026-10-01T03:00:00Z' }, 3],
  [{ liked_by: [], reactions: { 小黃: 'fire', 阿康: 'fire' }, note: '💕 寶寶要去的', created_at: '2026-12-20T03:00:00Z' }, 9],
  [{ liked_by: ['阿康'], reactions: {}, created_at: '2026-12-20T03:00:00Z', stale_reason: 'closed' }, null],
];
rows.forEach(([over, want], i) => assert.equal(placeHeat(place(over), TODAY), want, `heat values 第 ${i + 1} 列`));

// spectra-scenario: adventure-map-today-picks / Nope excludes regardless of likes
assert.equal(placeHeat(place({ liked_by: ['阿康', '小黃'], reactions: { 阿康: 'nope' } }), TODAY), null);

// 14 天邊界：台北時間第 13 天前算新、第 14 天前不算；台北跨日（UTC 16:00 後）要算隔天
assert.equal(placeHeat(place({ created_at: '2026-12-11T03:00:00Z' }), TODAY), 1);
assert.equal(placeHeat(place({ created_at: '2026-12-10T03:00:00Z' }), TODAY), 0);
assert.equal(placeHeat(place({ created_at: '2026-12-10T17:00:00Z' }), TODAY), 1);
assert.equal(placeHeat(place({ created_at: 'not-a-date' }), TODAY), 0);

// 💕 寶寶要去：備註有寶寶或小黃按 🔥；阿康按 🔥 不算
assert.equal(isBaobaoWant(place({ note: '💕 寶寶要去的' })), true);
assert.equal(isBaobaoWant(place({ reactions: { 小黃: 'fire' } })), true);
assert.equal(isBaobaoWant(place({ reactions: { 阿康: 'fire' } })), false);

// 誰表態：🔥 在前、同一人不重複、空白名字丟掉
assert.deepEqual(placeFans(place({ liked_by: ['阿康', ' ', '小黃'], reactions: { 小黃: 'fire' } })), [
  { name: '小黃', fire: true },
  { name: '阿康', fire: false },
]);

console.log('check-heat: all passed');

import assert from 'node:assert/strict';
import { listedRestaurant } from './food.ts';
import type { ListedShop } from './foodlists.ts';
import { resolveWhen } from './foodrules.ts';

const shop = (extra: Partial<ListedShop>): ListedShop => ({
  id: 1, name: '阜杭豆漿', lat: 25.0443, lng: 121.5247, address: null, area: null,
  badges: ['🍽️ 必比登'], dishes: null, rank: 70, food_kinds: ['breakfast'], ...extra,
});
const when = resolveWhen(new Date('2026-12-16T01:00:00Z'));

Deno.test('名單店：資料庫連好的 Google 收藏清單直接顯示，自訂清單排前面', () => {
  const r = listedRestaurant(shop({ google_lists: ['想去的地方', '台北早餐'] }), null, { lat: 25.044, lng: 121.524 }, when, '2026-12-16');
  assert.deepEqual(r.googleLists, ['台北早餐', '想去的地方']);
  assert.equal(r.saved, true);
  assert.equal(r.inDatingMap, false);
});

Deno.test('名單店：沒連到收藏也沒連到地點就不算存過', () => {
  const r = listedRestaurant(shop({}), null, { lat: 25.044, lng: 121.524 }, when, '2026-12-16');
  assert.deepEqual(r.googleLists, []);
  assert.equal(r.saved, false);
});

Deno.test('名單店：連到破關地圖地點算存過', () => {
  const r = listedRestaurant(shop({ place_id: 9 }), null, { lat: 25.044, lng: 121.524 }, when, '2026-12-16');
  assert.equal(r.saved, true);
  assert.equal(r.inDatingMap, true);
});

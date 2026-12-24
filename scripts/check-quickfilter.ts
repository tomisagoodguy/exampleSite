// 願望清單快速篩選檢查：npx -y tsx scripts/check-quickfilter.ts
import assert from 'node:assert/strict';
import { filterPlaces } from '../src/apps/adventure-map/data';
import { applyQuick, NEAR_KM, QUICK_NONE, quickActive } from '../src/apps/adventure-map/quickfilter';
import type { PlaceEntry } from '../src/shared/types';

const TODAY = '2026-12-24';
const OLD = '2026-10-01T03:00:00Z';
const SHILIN = { lat: 25.0936, lng: 121.5262 };

const place = (id: number, over: Partial<PlaceEntry> = {}): PlaceEntry => ({
  id,
  name: `地點${id}`,
  category: 'cafe',
  lat: 25.05,
  lng: 121.5,
  status: 'idea',
  created_at: OLD,
  is_indoor: false,
  ...over,
});
const ids = (list: PlaceEntry[]) => list.map((p) => p.id);

// spectra-scenario: adventure-map-wishlist-browse / Combine chips with search
{
  const places = [
    place(1, { name: '巷口咖啡', is_indoor: true }),
    place(2, { name: '河堤咖啡', is_indoor: false }),
    place(3, { name: '室內書店', is_indoor: true }),
    place(4, { name: '老宅', note: '想喝咖啡', is_indoor: true }),
  ];
  // ☔ 下雨可去＝filterPlaces 的 rainOnly，搜尋同時套用；快速篩選全關時 applyQuick 不動清單
  const filtered = applyQuick(filterPlaces(places, 'all', '咖啡', 'all', true), QUICK_NONE, TODAY);
  assert.deepEqual(ids(filtered), [1, 4]);
}

// 💕 寶寶要去＝備註寫寶寶，或小黃 🔥；🆕＝14 天內加入；兩個一起開是 AND
{
  const places = [
    place(1, { note: '💕 寶寶要去的' }),
    place(2, { reactions: { 小黃: 'fire' } }),
    place(3, { reactions: { 阿康: 'fire' } }),
    place(4, { note: '寶寶說想去', created_at: '2026-12-20T03:00:00Z' }),
    place(5, { created_at: '2026-12-20T03:00:00Z' }),
  ];
  assert.deepEqual(ids(applyQuick(places, { ...QUICK_NONE, baobao: true }, TODAY)), [1, 2, 4]);
  assert.deepEqual(ids(applyQuick(places, { ...QUICK_NONE, fresh: true }, TODAY)), [4, 5]);
  assert.deepEqual(ids(applyQuick(places, { ...QUICK_NONE, baobao: true, fresh: true }, TODAY)), [4]);
  assert.equal(quickActive(QUICK_NONE), false);
  assert.equal(quickActive({ ...QUICK_NONE, fresh: true }), true);
}

// 📍 附近：10 公里內、依距離近到遠；沒座標的不列
{
  const places = [
    place(1, { lat: 25.033, lng: 121.5654 }), // 台北 101，約 7.8 公里
    place(2, { lat: 25.0954, lng: 121.5246 }), // 士林站旁
    place(3, { lat: 24.8138, lng: 120.9675 }), // 新竹，遠
    place(4, { lat: null, lng: null }),
  ];
  const near = applyQuick(places, { ...QUICK_NONE, near: SHILIN }, TODAY);
  assert.deepEqual(ids(near), [2, 1]);
  assert.equal(NEAR_KM, 10);
}

console.log('check-quickfilter: all passed');

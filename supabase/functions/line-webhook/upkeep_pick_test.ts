import assert from 'node:assert/strict';
import { pickShopCandidates } from './upkeep.ts';

const now = new Date('2026-12-16T00:00:00Z');
const row = (id: number, extra: Partial<{ category: string; lat: number | null; stale_checked_at: string | null }> = {}) => ({
  id,
  category: 'food',
  lat: 25 as number | null,
  lng: 121.5 as number | null,
  stale_checked_at: null as string | null,
  ...extra,
});

Deno.test('歇業檢查：懶人包用到的先查，同一組最久沒查的先', () => {
  const places = [
    row(1),
    row(2, { stale_checked_at: '2026-01-01T00:00:00Z' }),
    row(3, { stale_checked_at: '2026-05-01T00:00:00Z' }),
    row(4),
    row(5, { stale_checked_at: '2026-12-01T00:00:00Z' }),
  ];
  const picked = pickShopCandidates(places, new Set([3, 4, 5]), now, 10).map((p) => p.id);
  // 5 在 90 天內查過，跳過；懶人包的 4（沒查過）、3 先，其他的 1（沒查過）、2 後
  assert.deepEqual(picked, [4, 3, 1, 2]);
});

Deno.test('歇業檢查：只查店家類、有座標，最多 max 筆', () => {
  const places = [row(1, { category: 'walk' }), row(2, { lat: null }), row(3), row(4), row(5)];
  assert.deepEqual(pickShopCandidates(places, new Set(), now, 2).map((p) => p.id), [3, 4]);
});

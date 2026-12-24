// 今天推薦檢查：npx -y tsx scripts/check-today-picks.ts
import assert from 'node:assert/strict';
import { placeSeasons, seasonOfDate, todayPicks } from '../src/apps/adventure-map/today';
import type { PlaceEntry } from '../src/shared/types';

const TODAY = '2026-12-24';
const OLD = '2026-10-01T03:00:00Z';
const none = new Map<number, Set<string>>();

const place = (id: number, over: Partial<PlaceEntry> = {}): PlaceEntry => ({
  id,
  name: `地點${id}`,
  category: 'cafe',
  lat: 25.05,
  lng: 121.5,
  status: 'idea',
  created_at: OLD,
  is_indoor: true,
  ...over,
});
const ids = (list: { place: PlaceEntry }[]) => list.map((p) => p.place.id);

assert.equal(seasonOfDate('2026-12-24'), 'winter');
assert.equal(seasonOfDate('2026-03-01'), 'spring');

// spectra-scenario: adventure-map-today-picks / Area variety
{
  const daTong = '臺北市大同區';
  const places = [
    place(1, { area: daTong, reactions: { 小黃: 'fire', 阿康: 'fire' } }), // 6
    place(2, { area: daTong, reactions: { 小黃: 'fire' }, liked_by: ['阿康'] }), // 5
    place(3, { area: daTong, reactions: { 小黃: 'fire' } }), // 3
    place(4, { area: daTong, liked_by: ['阿康', '小黃'] }), // 4
    place(5, { area: '新北市瑞芳區', liked_by: ['阿康'] }), // 2
    place(6, { area: '新北市淡水區', created_at: '2026-12-20T03:00:00Z' }), // 1：14 天內新加入
  ];
  // 前四高都在大同區、第五高在瑞芳區 → 兩個大同區、瑞芳區、再來是大同區以外的下一名
  assert.deepEqual(ids(todayPicks(places, { today: TODAY, inSeason: none, wet: null })), [1, 2, 5, 6]);
}

// 最多 5 個；同分新的在前、再 id 大的在前
{
  const places = Array.from({ length: 8 }, (_, i) => place(i + 1, { area: `區${i}`, liked_by: ['阿康'] }));
  assert.deepEqual(ids(todayPicks(places, { today: TODAY, inSeason: none, wet: null })), [8, 7, 6, 5, 4]);
}

// spectra-scenario: adventure-map-today-picks / In season through a guide
{
  const guides = [
    { seasons: ['winter'], stops: [{ place_id: 7 }, { place_id: null }] },
    { seasons: [], stops: [{ place_id: 8 }] }, // 全年皆宜不算
  ];
  const inSeason = placeSeasons(guides);
  assert.equal(inSeason.has(8), false);
  const picks = todayPicks([place(7), place(8)], { today: TODAY, inSeason, wet: null });
  assert.deepEqual(ids(picks), [7]);
  assert.ok(picks[0].reasons.includes('❄️ 當季'));
  // 當季加 1 分：表態同分時當季的排前面
  const ranked = todayPicks([place(9, { liked_by: ['阿康'] }), place(7, { liked_by: ['阿康'] })], {
    today: TODAY,
    inSeason,
    wet: null,
  });
  assert.deepEqual(ids(ranked), [7, 9]);
}

// 表態過的有 3 個以上就不用當季補位
{
  const inSeason = placeSeasons([{ seasons: ['winter'], stops: [{ place_id: 20 }] }]);
  const places = [place(20), place(1, { liked_by: ['阿康'] }), place(2, { liked_by: ['阿康'] }), place(3, { liked_by: ['阿康'] })];
  assert.deepEqual(ids(todayPicks(places, { today: TODAY, inSeason, wet: null })), [3, 2, 1]);
}

// spectra-scenario: adventure-map-today-picks / Nothing signalled yet
assert.deepEqual(todayPicks([place(1), place(2)], { today: TODAY, inSeason: none, wet: null }), []);

// spectra-scenario: adventure-map-today-picks / Rainy day
{
  const places = [place(1, { liked_by: ['阿康', '小黃'], is_indoor: false }), place(2, { liked_by: ['阿康'], is_indoor: true })];
  const picks = todayPicks(places, { today: TODAY, inSeason: none, wet: true });
  assert.deepEqual(ids(picks), [2]);
  assert.ok(picks[0].reasons.includes('☔ 室內'));
}

// spectra-scenario: adventure-map-today-picks / Weather unavailable
{
  const places = [place(1, { liked_by: ['阿康', '小黃'], is_indoor: false }), place(2, { liked_by: ['阿康'] })];
  assert.deepEqual(ids(todayPicks(places, { today: TODAY, inSeason: none, wet: null })), [1, 2]);
}

// 👎、歇業、不是 idea 的不推；理由文字
{
  const places = [
    place(1, { liked_by: ['阿康'], reactions: { 小黃: 'nope' } }),
    place(2, { liked_by: ['阿康'], stale_reason: 'closed' }),
    place(3, { liked_by: ['阿康'], status: 'proposed' }),
    place(4, { reactions: { 小黃: 'fire' }, liked_by: ['阿康'], note: '💕 寶寶要去的', created_at: '2026-12-22T03:00:00Z' }),
  ];
  const picks = todayPicks(places, { today: TODAY, inSeason: none, wet: false });
  assert.deepEqual(ids(picks), [4]);
  assert.deepEqual(picks[0].reasons, ['🔥 寶寶超想去', '❤️ 阿康按讚', '🆕 新加入']);
}

console.log('check-today-picks: all passed');

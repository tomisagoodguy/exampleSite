// 行程排序檢查：npx -y tsx scripts/check-itinerary-days.ts
import assert from 'node:assert/strict';
import { groupItineraryByDay, splitItineraryDays, UNSCHEDULED_KEY } from '../src/apps/adventure-map/itinerary-days';
import type { PlaceEntry } from '../src/shared/types';

const place = (id: number, over: Partial<PlaceEntry> = {}): PlaceEntry => ({
  id,
  name: `地點${id}`,
  category: 'food',
  lat: null,
  lng: null,
  status: 'confirmed',
  ...over,
});

// spectra-scenario: adventure-map-mobile-nav / Upcoming before history
{
  const done = Array.from({ length: 26 }, (_, i) =>
    place(100 + i, { status: 'done', visit_date: `2026-${String(1 + (i % 11)).padStart(2, '0')}-${String(1 + i).padStart(2, '0')}` })
  );
  const itinerary = [...done, place(1, { visit_date: '2026-12-27' }), place(2, { visit_date: '2026-12-26' })];
  const { upcoming, past } = splitItineraryDays(groupItineraryByDay(itinerary), '2026-12-24');
  assert.deepEqual(upcoming.map(([key]) => key), ['2026-12-26', '2026-12-27']);
  assert.equal(past.reduce((n, [, list]) => n + list.length, 0), 26);
  // 已去過近到遠
  const pastKeys = past.map(([key]) => key);
  assert.deepEqual(pastKeys, [...pastKeys].sort().reverse());
}

// 今天算未來；未排日期排在未來的日子後面、不進已去過；同一天依 sort_order 再 id
{
  const itinerary = [
    place(1, { visit_date: '2026-12-24', sort_order: 2 }),
    place(2, { visit_date: '2026-12-24', sort_order: 1 }),
    place(3),
    place(4, { visit_date: '2026-12-23', status: 'done' }),
  ];
  const { upcoming, past } = splitItineraryDays(groupItineraryByDay(itinerary), '2026-12-24');
  assert.deepEqual(upcoming.map(([key, list]) => [key, list.map((p) => p.id)]), [
    ['2026-12-24', [2, 1]],
    [UNSCHEDULED_KEY, [3]],
  ]);
  assert.deepEqual(past.map(([key]) => key), ['2026-12-23']);
}

console.log('check-itinerary-days: all passed');

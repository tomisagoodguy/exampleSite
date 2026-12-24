/** 行程依日期分組與排序（純函式，不碰 DOM）；ui.ts 的行程清單與海報都用這裡 */
import type { PlaceEntry } from '../../shared/types';

export const UNSCHEDULED_KEY = '__unscheduled__';

/** 依 visit_date 分組；組內依 sort_order、再 id；組依日期升冪，未排日期放最後 */
export function groupItineraryByDay(itinerary: PlaceEntry[]): [string, PlaceEntry[]][] {
  const groups = new Map<string, PlaceEntry[]>();
  for (const place of itinerary) {
    const key = place.visit_date || UNSCHEDULED_KEY;
    if (!groups.has(key)) groups.set(key, []);
    (groups.get(key) as PlaceEntry[]).push(place);
  }

  for (const list of groups.values()) {
    list.sort((a, b) => {
      const orderA = a.sort_order ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.sort_order ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return a.id - b.id;
    });
  }

  return Array.from(groups.entries()).sort(([a], [b]) => {
    if (a === UNSCHEDULED_KEY) return 1;
    if (b === UNSCHEDULED_KEY) return -1;
    return a.localeCompare(b);
  });
}

/** 今天以後的日子先列（近到遠）、再來未排日期；過去的日子另外一組（近到遠），畫面上收進「📒 已去過」 */
export function splitItineraryDays(
  groups: [string, PlaceEntry[]][],
  today: string
): { upcoming: [string, PlaceEntry[]][]; past: [string, PlaceEntry[]][] } {
  const isPast = (key: string) => key !== UNSCHEDULED_KEY && key < today;
  return {
    upcoming: groups.filter(([key]) => !isPast(key)),
    past: groups.filter(([key]) => isPast(key)).reverse(),
  };
}

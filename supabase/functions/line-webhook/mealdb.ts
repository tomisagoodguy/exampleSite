/** 🍴 吃飯站的查資料部分：從存過的店、Google 收藏、美食名單找順路的店。規則與文字在 mealstop.ts。只讀不寫 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { fetchGoogleSaved, fetchSaved, isFresh, matchesSaved, pickDisplayLists, readShopGoogle } from './food.ts';
import { badgeLine, boxAround, fetchListed, mapsUrl, type ListedShop } from './foodlists.ts';
import { MEALS, openFit, shopSearchUrl, taipeiClock } from './foodrules.ts';
import { hoursOn, HoursLookup, km, type DayHours } from './hours.ts';
import { MEAL_KM, chooseMeal, planMealSlots, type MealCandidate, type MealSlot, type MealStop, type PlannedSlot } from './mealstop.ts';
import { isLocated, type GuideRow, type LocatedPlace } from './ranking.ts';
import { isNoped } from './reactions.ts';

/** 每個來源只從前幾家裡隨機挑，換一次就可能換一家 */
const POOL = 6;
/** 一張卡最多多查幾次 Google */
export const MEAL_LOOKUPS = 3;

/** 只賣這些的不算一餐；any_food 只代表「在某份清單裡」，行程清單會混進景點 */
const NOT_A_MEAL = new Set(['cafe', 'dessert', 'breakfast', 'night', 'any_food']);
/** 使用者把得獎名單匯進 Google 收藏的清單，不算自己存的 */
const AWARD_LIST = /500碗|500盤|500甜|米其林|必比登|黃仁勳/;

const servesMeal = (kinds: string[] | null | undefined) => (kinds ?? []).some((k) => !NOT_A_MEAL.has(k));

interface Spot {
  name: string;
  lat: number;
  lng: number;
}

export interface MealSources {
  saved: (Spot & { reactions?: unknown; category?: string })[];
  google: (Spot & { list_names: string[] | null; food_kinds: string[] | null })[];
  listed: ListedShop[];
}

type Shop = Omit<MealCandidate, 'fit' | 'km' | 'nearSeq'> & { shopId?: number; rank: number };

/** 三個來源合成一份：同一家只留一筆（存過的優先），去掉 👎、路線上已有、不算一餐的 */
export function mealShops(src: MealSources, onRoute: Spot[]): Shop[] {
  const noped = src.saved.filter((s) => isNoped(s));
  const out: Shop[] = [];
  const add = (shop: Shop) => {
    if ([...noped, ...onRoute, ...out].some((s) => matchesSaved(s, shop.name, shop))) return;
    out.push(shop);
  };
  const listedAs = (s: Spot) => src.listed.find((l) => matchesSaved(l, s.name, s));
  const own = (s: Spot, from: string) => {
    const hit = listedAs(s);
    const badge = hit?.badges.length ? `・${badgeLine(hit.badges, 1)}` : '';
    add({ name: s.name, lat: s.lat, lng: s.lng, source: 'saved', from: `${from}${badge}`, url: shopSearchUrl(s.name, hit?.address ?? null), shopId: hit?.id, rank: hit?.rank ?? 0 });
  };
  for (const s of src.saved) if (s.category !== 'cafe') own(s, '⭐ 你們存過的');
  for (const g of src.google) {
    const lists = pickDisplayLists(g.list_names).filter((l) => !AWARD_LIST.test(l));
    if (lists.length && servesMeal(g.food_kinds)) own(g, `📌 Google 收藏・${lists[0]}`);
  }
  for (const l of src.listed) {
    const sweetOnly = Boolean(l.list_keys?.length) && l.list_keys!.every((k) => k === 'sweet500');
    if (sweetOnly || (l.food_kinds.length && !servesMeal(l.food_kinds))) continue;
    add({ name: l.name, lat: l.lat, lng: l.lng, source: 'list', from: badgeLine(l.badges, 1) || '🏅 美食名單', url: mapsUrl(l), shopId: l.id, rank: l.rank });
  }
  return out;
}

function shuffled<T>(list: T[], rand: () => number): T[] {
  return list.map((v) => ({ v, k: rand() })).sort((a, b) => a.k - b.k).map((x) => x.v);
}

type Near = Shop & { km: number; nearSeq: number };
type Anchor = { i: number; place: LocatedPlace };

/** 空檔前後最近的有座標的站 */
export function slotAnchors(guide: GuideRow, after: number): Anchor[] {
  const spots = guide.stops.flatMap((s, i) => (isLocated(s.place) ? [{ i, place: s.place }] : []));
  return [spots.filter((s) => s.i <= after).at(-1), spots.find((s) => s.i > after)].filter((s) => s != null);
}

/** 前後兩站 800 公尺內的店：存過的近的先、名單名氣高的先，各取前幾家打散，存過的排前面 */
export function nearSlot(anchors: Anchor[], shops: Shop[], rand: () => number): Near[] {
  const near = shops.flatMap((shop): Near[] => {
    const best = anchors.map((a) => ({ i: a.i, km: km(a.place, shop.lat, shop.lng) })).sort((a, b) => a.km - b.km)[0];
    return best && best.km <= MEAL_KM ? [{ ...shop, km: best.km, nearSeq: best.i + 1 }] : [];
  });
  const pool = (source: Shop['source'], by: (a: Near, b: Near) => number) =>
    shuffled(near.filter((s) => s.source === source).sort(by).slice(0, POOL), rand);
  return [...pool('saved', (a, b) => a.km - b.km), ...pool('list', (a, b) => b.rank - a.rank || a.km - b.km)];
}

/**
 * 這條懶人包那天的吃飯站。lookups 是最多能即時查幾次 Google（網頁給 0，只用快取）。
 * 任何一步失敗都回空陣列，推薦卡照常出
 */
export async function fetchMealStops(
  db: SupabaseClient,
  guide: GuideRow,
  date: string,
  opts: { lookups: number; now?: Date; rand?: () => number }
): Promise<MealStop[]> {
  try {
    const slots = planMealSlots(guide.stops);
    const route = guide.stops.map((s) => s.place).filter(isLocated);
    if (!slots.length || !route.length) return [];
    const now = opts.now ?? new Date();
    const rand = opts.rand ?? Math.random;
    const today = taipeiClock(now).date;

    // 一站一站查，不用整條路線的大框：市區店多，大框會被查詢筆數上限截掉
    const around = new Map<number, Promise<MealSources>>();
    const sourcesAt = ({ i, place }: Anchor): Promise<MealSources> => {
      const known = around.get(i);
      if (known) return known;
      const area = boxAround(place, MEAL_KM);
      const found = Promise.all([fetchSaved(db, area), fetchGoogleSaved(db, area), fetchListed(db, area)])
        .then(([saved, google, listed]) => ({ saved, google, listed }));
      around.set(i, found);
      return found;
    };
    const fill = async ({ alts, ...slot }: PlannedSlot): Promise<{ slot: MealSlot; near: Near[] }[]> => {
      for (const after of [slot.after, ...alts]) {
        const anchors = slotAnchors(guide, after);
        const all = await Promise.all(anchors.map(sourcesAt));
        const shops = mealShops(
          { saved: all.flatMap((s) => s.saved), google: all.flatMap((s) => s.google), listed: all.flatMap((s) => s.listed) },
          route
        );
        const near = nearSlot(anchors, shops, rand);
        if (near.length) return [{ slot: { ...slot, after }, near }];
      }
      return [];
    };
    const bySlot = (await Promise.all(slots.map(fill))).flat();
    if (!bySlot.length) return [];

    const ids = [...new Set(bySlot.flatMap((s) => s.near.flatMap((n) => n.shopId ?? [])))];
    const cache = await readShopGoogle(db, ids);
    const cached = (shop: Near): DayHours | null => {
      const row = shop.shopId != null ? cache.get(shop.shopId) : undefined;
      return row?.place && isFresh(row, now) ? hoursOn(row.place, date, today) : null;
    };

    // 沒快取的即時查幾家；用自己的 HoursLookup 與序號，不會跟懶人包地點的 id 撞在一起
    const live = new HoursLookup(db, today);
    const liveId = new Map<Shop['url'], number>();
    if (opts.lookups > 0) {
      const perSlot = bySlot.map(({ near }) => near.filter((n) => !cached(n)));
      for (let k = 0; liveId.size < opts.lookups && perSlot.some((l) => l[k]); k++) {
        for (const list of perSlot) if (list[k] && liveId.size < opts.lookups) liveId.set(list[k].url, liveId.get(list[k].url) ?? liveId.size + 1);
      }
      const all = new Map(bySlot.flatMap(({ near }) => near.map((n) => [n.url, n] as const)));
      await live.load([...liveId].map(([url, id]) => {
        const s = all.get(url)!;
        return { id, name: s.name, lat: s.lat, lng: s.lng, is_indoor: true };
      }));
    }

    const used = new Set<string>();
    return bySlot.flatMap(({ slot, near }) => {
      const candidates = near.filter((n) => !used.has(n.url)).map((n): MealCandidate => {
        const { shopId: _id, rank: _rank, ...shop } = n;
        const id = liveId.get(n.url);
        const hours = cached(n) ?? (id ? live.on(id, date) : { state: 'unknown' as const });
        return { ...shop, fit: openFit(hours, { minute: MEALS[slot.meal].at }) };
      });
      const meal = chooseMeal(slot, candidates);
      if (meal) used.add(meal.url);
      return meal ? [meal] : [];
    });
  } catch (err) {
    console.error('[line-webhook] 吃飯站挑選失敗', err instanceof Error ? err.message : 'unknown');
    return [];
  }
}

/**
 * 網頁用的「兩人都喜歡」分數：懶人包分頁排序、長假規劃器共用。
 * 算法直接 import LINE 的 supabase/functions/line-webhook/taste.ts（特徵、兩人合併、情境），
 * 網頁與 LINE 同一套、不另抄一份；這裡只負責讀資料與把網頁的 Guide／PlaceEntry 轉成它吃的形狀。
 */
import type { PlaceEntry } from '../../shared/types';
import type { Guide } from './supabase';
import {
  contextWeights,
  dateContext,
  guideFeatures,
  pairGuideTaste,
  type ContextRow,
  type PersonTaste,
  type TastePersonRow,
} from '../../../supabase/functions/line-webhook/taste';
import type { GuideRow, Place, Stop } from '../../../supabase/functions/line-webhook/suggest';

/** 兩人的個人喜好與情境喜好；讀不到的部分是空的，分數就退回 0（排序維持原樣） */
export interface TasteBundle {
  byPerson: Map<string, TastePersonRow[]>;
  ctx: ContextRow[];
}

/** 分數高於這個才在卡片上標「合你們口味」 */
export const TASTE_BADGE_MIN = 0.15;

/** 有沒有任何一個人的線索足以算分 */
export function hasTaste(bundle: TasteBundle | null): bundle is TasteBundle {
  return Boolean(bundle && [...bundle.byPerson.values()].some((rows) => (rows[0]?.confidence ?? 0) > 0));
}

/** 出遊日（季節、平假日）的每人喜好，跟 LINE suggest.ts pairContext 的 pair 相同 */
export function peopleOn(bundle: TasteBundle, date: string): PersonTaste[] {
  const picks = dateContext(date);
  return [...bundle.byPerson].map(([person, rows]) => ({
    person,
    confidence: rows[0]?.confidence ?? 0,
    weights: contextWeights(new Map(rows.map((r) => [r.key, r.weight])), bundle.ctx, person, picks),
  }));
}

/** 網頁的懶人包轉成 LINE 算分吃的 GuideRow；沒連到地點的站 place 是 null */
export function toGuideRow(guide: Guide, placeById: ReadonlyMap<number, PlaceEntry>): GuideRow {
  return {
    id: guide.id,
    title: guide.title,
    summary: guide.summary,
    duration: guide.duration ?? 'day',
    region: guide.region,
    seasons: guide.seasons,
    scenes: guide.scenes,
    trip_key: guide.trip_key,
    occasions: guide.occasions,
    stops: guide.stops.map((s): Stop => {
      const p = s.place_id != null ? placeById.get(s.place_id) : undefined;
      const place: Place | null = p
        ? {
            id: p.id,
            name: p.name,
            category: p.category,
            lat: p.lat,
            lng: p.lng,
            is_indoor: p.is_indoor ?? null,
            liked_by: p.liked_by ?? null,
            status: p.status,
            area: p.area ?? null,
          }
        : null;
      return { seq: s.seq, label: s.label, time_text: s.time_text, transit: s.transit, tip: s.tip, must_try: s.must_try, cost: s.cost, place };
    }),
  };
}

/** 一條懶人包對兩人合起來的分數，−1 到 1；沒有任何線索時是 0 */
export function guideTasteScore(guide: Guide, placeById: ReadonlyMap<number, PlaceEntry>, people: readonly PersonTaste[]): number {
  return pairGuideTaste(guideFeatures(toGuideRow(guide, placeById)), people);
}

/**
 * 依分數由高到低排；同分維持原順序。多日旅行（同 trip_key）整趟一起排，用各天的平均分，天數順序不動，
 * 才不會 Day 3 排在 Day 1 前面
 */
export function sortByTaste(guides: readonly Guide[], scoreOf: (g: Guide) => number): Guide[] {
  const groups = new Map<string, Guide[]>();
  for (const g of guides) {
    const key = g.trip_key ? `trip:${g.trip_key}` : `guide:${g.id}`;
    groups.set(key, [...(groups.get(key) ?? []), g]);
  }
  return [...groups.values()]
    .map((list, order) => ({ list, order, score: list.reduce((s, g) => s + scoreOf(g), 0) / list.length }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .flatMap((x) => x.list);
}

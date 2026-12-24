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
import { isFired, nopedStops } from '../../../supabase/functions/line-webhook/reactions';
import {
  activeOccasionKeys,
  candidateScore,
  DETECTIVE_PERSON,
  isCheapGuide,
  isWish,
  occasionBadges,
  THRIFTY_BADGE,
  toCandidate,
  type GuideRow,
  type OccasionRow,
  type Place,
  type RankingContext,
  type Stop,
} from '../../../supabase/functions/line-webhook/ranking';
import { monthPickDate, monthPicks, type MonthPick } from '../../../supabase/functions/line-webhook/month-picks';

/** 兩人的個人喜好與情境喜好；讀不到的部分是空的，分數就退回 0（排序維持原樣） */
export interface TasteBundle {
  byPerson: Map<string, TastePersonRow[]>;
  ctx: ContextRow[];
  /** 兩人合計的喜好（dating_map_taste）；個人線索不足時 LINE 用它排，網頁也一樣 */
  group?: Map<string, number>;
  /** 對得上自己 Google 收藏的地點 id（view dating_map_saved_matches）；讀不到是空的，排序不變 */
  saved?: Set<number>;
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

/** 網頁的地點轉成 LINE 的 Place（含去過的日期，季節路線隔年回訪用） */
export function toPlace(p: PlaceEntry): Place {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    lat: p.lat,
    lng: p.lng,
    is_indoor: p.is_indoor ?? null,
    liked_by: p.liked_by ?? null,
    reactions: p.reactions ?? null,
    status: p.status,
    area: p.area ?? null,
    visit_date: p.visit_date ?? null,
    updated_at: p.updated_at ?? null,
    visits: p.visits ?? null,
  };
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
      return { seq: s.seq, label: s.label, time_text: s.time_text, transit: s.transit, tip: s.tip, must_try: s.must_try, cost: s.cost, place: p ? toPlace(p) : null };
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

/** 一條懶人包在網頁上的排序結果：score 跟 LINE 「去哪玩」抽樣用的同一個分數，fit 是兩人口味分，badges 是卡片上的理由 */
export interface GuideRank {
  score: number;
  fit: number;
  badges: string[];
}

/** 沒有座標的懶人包 LINE 不會推；網頁仍列出，排在有座標的後面 */
const UNLOCATED_SCORE = -10;
/** 有人按 👎 的站：LINE 不推，網頁仍列出但排到最後 */
const NOPE_SCORE = -20;

/** 排序情境：出遊日的兩人喜好（季節、平假日）、兩人合計、寶寶個人、收藏、省錢月；跟 LINE suggest.ts 的 rankCtx 同樣組法 */
export function rankingContext(bundle: TasteBundle | null, thrifty: boolean, date: string): RankingContext {
  const detective = bundle?.byPerson.get(DETECTIVE_PERSON) ?? [];
  return {
    thrifty,
    pair: bundle ? peopleOn(bundle, date) : [],
    taste: bundle?.group ?? new Map(),
    personTaste: new Map(detective.map((r) => [r.key, r.weight])),
    saved: bundle?.saved,
  };
}

/** 網頁最多挑幾條首選（先列 6 條、按鈕展開），LINE 是前 3 條 */
const WEB_MONTH_PICK_MAX = 18;

/**
 * 🌟 這個月先去：跟 LINE「本月首選」同一支 monthPicks。guides 要是讀進來的順序（sort_order），
 * 拿索引當 sort_order，多日旅行才找得到第一天。省錢月只算本月（預算是這個月的）
 */
export function webMonthPicks(
  guides: readonly Guide[],
  placeById: ReadonlyMap<number, PlaceEntry>,
  opts: { bundle: TasteBundle | null; thrifty: boolean; occasions: readonly OccasionRow[]; month: number; today: string }
): MonthPick[] {
  const date = monthPickDate(opts.month, opts.today);
  const thisMonth = date === opts.today;
  return monthPicks({
    guides: guides.map((g, i) => ({ ...toGuideRow(g, placeById), sort_order: i })),
    occasions: [...opts.occasions],
    month: opts.month,
    today: opts.today,
    ctx: rankingContext(opts.bundle, opts.thrifty && thisMonth, date),
    max: WEB_MONTH_PICK_MAX,
  });
}

/**
 * 網頁「💞 適合我們」的排序：直接用 LINE ranking.ts 的 toCandidate＋candidateScore
 * （想做清單、節慶、兩人口味、省錢月、去過、距離），網頁與 LINE 同一個分數。
 * 差別只有：LINE 抽樣（加權隨機、最近推過往後放），網頁照分數由高到低固定排。
 */
export function rankGuides(
  guides: readonly Guide[],
  placeById: ReadonlyMap<number, PlaceEntry>,
  opts: { bundle: TasteBundle | null; thrifty: boolean; occasions: readonly OccasionRow[]; date: string }
): Map<number, GuideRank> {
  const rows = [...opts.occasions];
  const active = activeOccasionKeys(rows, [opts.date]);
  const ctx = rankingContext(opts.bundle, opts.thrifty, opts.date);
  const pair = ctx.pair ?? [];
  const out = new Map<number, GuideRank>();
  for (const g of guides) {
    const row = toGuideRow(g, placeById);
    const fit = pair.some((p) => p.confidence > 0) ? pairGuideTaste(guideFeatures(row), pair) : 0;
    const base = toCandidate(row);
    const nope = nopedStops(row);
    const hit = (row.occasions ?? []).filter((k) => active.has(k));
    const badges = [
      ...occasionBadges(row, rows, opts.date),
      ...(row.stops.some((s) => isWish(s.place)) ? ['📝 想做清單'] : []),
      ...(opts.thrifty && isCheapGuide(row) ? [THRIFTY_BADGE] : []),
      ...(nope.length ? [`👎 ${nope[0]}${nope.length > 1 ? ` 等 ${nope.length} 站` : ''}`] : row.stops.some((s) => isFired(s.place)) ? ['🔥 超想去'] : []),
    ];
    const score = nope.length ? NOPE_SCORE + fit : base ? candidateScore({ ...base, occasions: hit }, 'any', ctx) : UNLOCATED_SCORE + fit;
    out.set(g.id, { score, fit, badges });
  }
  return out;
}

/**
 * 🌟 這個月先去：依月份從懶人包挑首選（預設 3 條，網頁用 max 多要幾批；純邏輯，網頁懶人包分頁與 LINE「本月首選」共用）。
 * 分組沿用 month-rules.ts（節慶 > 當季 > 全年皆宜），同組依 ranking.ts candidateScore 由高到低；
 * 結果是確定的（不加權隨機），同一天網頁的前 3 條就是 LINE 的 3 條。
 */
import { guideMonthSections, monthRange, type SectionKind } from './month-rules.ts';
import {
  candidateScore,
  hasPair,
  isWish,
  savedStops,
  shiftDate,
  toCandidate,
  type GuideRow,
  type OccasionRow,
  type Place,
  type RankingContext,
} from './ranking.ts';
import { guideHasNope, isFired } from './reactions.ts';
import { seasonalRevisit } from './revisit.ts';
import { guideFeatures, pairGuideTaste } from './taste.ts';

/** 一批幾條，也是沒給 max 時的條數（LINE 卡片） */
export const MONTH_PICK_MAX = 3;
/** 同一組（同一個節慶、當季、全年皆宜）最多幾條，避免 12 月 3 條全是聖誕 */
export const MONTH_PICK_PER_SECTION = 2;
/** 「💞 合你們口味」的門檻，跟網頁 pairtaste.ts TASTE_BADGE_MIN 同值 */
export const MONTH_PICK_TASTE_MIN = 0.15;

export interface MonthPick {
  /** 代表那天（整趟取 sort_order 最小那天）的懶人包 id */
  id: number;
  /** 單日一條；多日旅行是整趟各天，依 sort_order 排 */
  guides: GuideRow[];
  tier: SectionKind;
  sectionKey: string;
  /** 「🎄 聖誕限定」「❄️ 冬天也適合」「🌿 全年皆宜」 */
  label: string;
  score: number;
  /** 📝 想做清單、💞 合你們口味、📌 收藏過、🔥 超想去、🧳 N 天 */
  reasons: string[];
}

export interface MonthPickInput {
  guides: readonly GuideRow[];
  occasions: readonly OccasionRow[];
  month: number;
  /** 台北今天 YYYY-MM-DD */
  today: string;
  ctx?: RankingContext;
  /** 最多幾條，預設 3；多要的一批一批往後挑，前 3 條不會因此改變 */
  max?: number;
}

const TIER_ORDER: Record<SectionKind, number> = { occasion: 0, season: 1, 'all-year': 2 };

/** 排序情境用的代表日：本月用今天，其他月份用那個月第一天 */
export function monthPickDate(month: number, today: string): string {
  return Number(today.slice(5, 7)) === month ? today : monthRange(month, today).startDate;
}

const orderOf = (g: GuideRow): number => g.sort_order ?? Number.POSITIVE_INFINITY;
const byDay = (a: GuideRow, b: GuideRow): number => orderOf(a) - orderOf(b) || a.id - b.id;

/** 整趟合成一條：站接起來、場景取聯集，給 toCandidate／candidateScore 用 */
function mergeUnit(days: GuideRow[]): GuideRow {
  if (days.length === 1) return days[0];
  const first = days[0];
  return {
    ...first,
    scenes: [...new Set(days.flatMap((d) => d.scenes ?? []))],
    seasons: [...new Set(days.flatMap((d) => d.seasons ?? []))],
    occasions: [...new Set(days.flatMap((d) => d.occasions ?? []))],
    stops: days.flatMap((d) => d.stops),
  };
}

function sectionLabel(kind: SectionKind, emoji: string, label: string, occasion?: OccasionRow): string {
  if (kind === 'occasion' && occasion) return `${occasion.emoji} ${occasion.label}${occasion.kind === 'festival' ? '限定' : '季'}`;
  return `${emoji} ${label}`;
}

function reasonsOf(row: GuideRow, days: number, ctx?: RankingContext): string[] {
  const places = row.stops.map((s) => s.place).filter((p): p is Place => p != null);
  const fit = hasPair(ctx) ? pairGuideTaste(guideFeatures(row), ctx.pair) : 0;
  return [
    ...(places.some(isWish) ? ['📝 想做清單'] : []),
    ...(fit >= MONTH_PICK_TASTE_MIN ? ['💞 合你們口味'] : []),
    ...(savedStops(row, ctx?.saved) ? ['📌 收藏過'] : []),
    ...(places.some((p) => isFired(p)) ? ['🔥 超想去'] : []),
    ...(days > 1 ? [`🧳 ${days} 天`] : []),
  ];
}

/** 最多 max 條首選；👎、沒座標、全去過（節慶路線去年那輪去的不算）的不列 */
export function monthPicks(input: MonthPickInput): MonthPick[] {
  const { month, today, ctx, max = MONTH_PICK_MAX } = input;
  const sections = guideMonthSections(input.guides, input.occasions, month, today);
  const ranked: MonthPick[] = [];
  for (const section of sections) {
    const units = new Map<string, GuideRow[]>();
    for (const g of section.guides) {
      const key = g.trip_key ? `trip:${g.trip_key}` : `guide:${g.id}`;
      units.set(key, [...(units.get(key) ?? []), g]);
    }
    for (const unit of units.values()) {
      const days = [...unit].sort(byDay);
      const row = mergeUnit(days);
      if (guideHasNope(row)) continue;
      const base = toCandidate(row);
      if (!base) continue;
      let doneShare = base.doneShare;
      if (doneShare === 1) {
        const o = section.occasion;
        const places = row.stops.map((s) => s.place).filter((p): p is Place => p != null);
        if (!o || !seasonalRevisit(places, shiftDate(o.start_date, -o.lead_days))) continue;
        doneShare = 0;
      }
      const occasions = section.kind === 'occasion' && section.occasion ? [section.occasion.key] : [];
      ranked.push({
        id: days[0].id,
        guides: days,
        tier: section.kind,
        sectionKey: section.key,
        label: sectionLabel(section.kind, section.emoji, section.label, section.occasion),
        score: candidateScore({ ...base, doneShare, occasions }, 'far', ctx),
        reasons: reasonsOf(row, days.length, ctx),
      });
    }
  }
  ranked.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || b.score - a.score || a.id - b.id);

  const picks: MonthPick[] = [];
  let rest = ranked;
  while (picks.length < max && rest.length) {
    const batch = pickBatch(rest);
    picks.push(...batch);
    rest = rest.filter((p) => !batch.includes(p));
  }
  return picks.slice(0, max);
}

/** 從排好的名單挑一批（最多 3 條）：同一組最多 2 條，不夠再放寬；維持原本的排序 */
function pickBatch(ranked: MonthPick[]): MonthPick[] {
  const picks: MonthPick[] = [];
  const skipped: MonthPick[] = [];
  const perSection = new Map<string, number>();
  for (const p of ranked) {
    if (picks.length >= MONTH_PICK_MAX) break;
    const n = perSection.get(p.sectionKey) ?? 0;
    if (n >= MONTH_PICK_PER_SECTION) {
      skipped.push(p);
      continue;
    }
    perSection.set(p.sectionKey, n + 1);
    picks.push(p);
  }
  picks.push(...skipped.slice(0, MONTH_PICK_MAX - picks.length));
  return picks.sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b));
}

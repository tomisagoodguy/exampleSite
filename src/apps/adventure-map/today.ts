/**
 * ✨ 今天推薦：從願望清單挑最多 5 個「今天可以去」的地點。純函式，不碰畫面與網路（天氣由呼叫端查好傳進來）。
 * 分數＝熱度（heat.ts）＋當季 1；當季＝有這個地點當站的懶人包標了這一季（地點本身沒有季節欄位，全年皆宜的懶人包不算）。
 * 同一個鄉鎮區最多 2 個；表態過的不到 3 個時，用當季、熱度 0 的地點補位；下雨只推室內。
 */
import { seasonOfMonth, type Season } from '../../../supabase/functions/line-webhook/month-rules';
import { whoReacted } from '../../../supabase/functions/line-webhook/reactions';
import type { PlaceEntry } from '../../shared/types';
import { BAOBAO, isNewPlace, placeFans, placeHeat, showName } from './heat';

export const TODAY_PICK_MAX = 5;
/** 表態過的少於這個數才用當季地點補位 */
const SIGNALLED_MIN = 3;
const PER_AREA_MAX = 2;

const SEASON_EMOJI: Record<Season, string> = { spring: '🌸', summer: '☀️', autumn: '🍂', winter: '❄️' };

export interface SeasonedGuide {
  seasons: readonly string[];
  stops: readonly { place_id: number | null }[];
}

export interface TodayPick {
  place: PlaceEntry;
  reasons: string[];
}

export interface TodayOptions {
  /** 台北日期 YYYY-MM-DD */
  today: string;
  /** 地點 id → 有它當站的懶人包標過的季節（placeSeasons 的結果） */
  inSeason: Map<number, Set<string>>;
  /** 今天會下雨；null＝天氣查不到，不篩室內 */
  wet: boolean | null;
}

/** 台北日期的季節（3–5 春、6–8 夏、9–11 秋、12–2 冬） */
export function seasonOfDate(today: string): Season {
  return seasonOfMonth(Number(today.slice(5, 7)));
}

/** 地點 id → 季節集合；只收有標季節的懶人包 */
export function placeSeasons(guides: readonly SeasonedGuide[]): Map<number, Set<string>> {
  const out = new Map<number, Set<string>>();
  for (const g of guides) {
    if (!g.seasons.length) continue;
    for (const stop of g.stops) {
      if (stop.place_id == null) continue;
      const set = out.get(stop.place_id) ?? new Set<string>();
      g.seasons.forEach((s) => set.add(s));
      out.set(stop.place_id, set);
    }
  }
  return out;
}

/** 卡片上「為什麼推這個」 */
function reasonsFor(p: PlaceEntry, opts: TodayOptions, season: Season, seasonal: boolean): string[] {
  const out: string[] = [];
  const fans = placeFans(p);
  const fired = fans.filter((f) => f.fire).map((f) => showName(f.name));
  const liked = fans.filter((f) => !f.fire).map((f) => showName(f.name));
  if (fired.length) out.push(`🔥 ${fired.join('、')}超想去`);
  if (liked.length) out.push(`❤️ ${liked.join('、')}按讚`);
  if ((p.note ?? '').includes('寶寶') && !whoReacted(p, 'fire').includes(BAOBAO)) out.push('💕 寶寶要去的');
  if (seasonal) out.push(`${SEASON_EMOJI[season]} 當季`);
  if (isNewPlace(p, opts.today)) out.push('🆕 新加入');
  if (opts.wet === true) out.push('☔ 室內');
  return out;
}

/** 新的在前，再來 id 大的在前 */
const newerFirst = (a: PlaceEntry, b: PlaceEntry): number =>
  (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id;

/** 今天推薦：最多 5 個，同區最多 2 個 */
export function todayPicks(places: readonly PlaceEntry[], opts: TodayOptions): TodayPick[] {
  const season = seasonOfDate(opts.today);
  const scored: { place: PlaceEntry; heat: number; score: number; seasonal: boolean }[] = [];
  for (const place of places) {
    if (place.status !== 'idea') continue;
    if (opts.wet === true && place.is_indoor !== true) continue;
    const heat = placeHeat(place, opts.today);
    if (heat == null) continue;
    const seasonal = opts.inSeason.get(place.id)?.has(season) ?? false;
    scored.push({ place, heat, score: heat + (seasonal ? 1 : 0), seasonal });
  }

  const picked: typeof scored = [];
  const perArea = new Map<string, number>();
  const take = (list: typeof scored) => {
    for (const item of list) {
      if (picked.length >= TODAY_PICK_MAX) return;
      const area = item.place.area;
      if (area) {
        const n = perArea.get(area) ?? 0;
        if (n >= PER_AREA_MAX) continue;
        perArea.set(area, n + 1);
      }
      picked.push(item);
    }
  };

  const signalled = scored.filter((s) => s.heat >= 1).sort((a, b) => b.score - a.score || newerFirst(a.place, b.place));
  take(signalled);
  if (signalled.length < SIGNALLED_MIN) {
    take(scored.filter((s) => s.heat === 0 && s.seasonal).sort((a, b) => newerFirst(a.place, b.place)));
  }

  return picked.map((s) => ({ place: s.place, reasons: reasonsFor(s.place, opts, season, s.seasonal) }));
}

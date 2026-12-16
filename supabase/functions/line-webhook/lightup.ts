/**
 * LINE「點亮」：🏮 點亮台灣的進度、還沒去過的縣市、下一塊拼圖（只讀資料，排版在 cards.ts lightUpMessage）。
 * 規則與常數在 lightup-rules.ts，網頁 src/apps/adventure-map/lightup.ts 也 import 同一支：
 * 縣市亮不亮看五種證據——去過的地點、出發日已到的旅行、連到地點或旅行的記帳（旅行出發前的不算）、已解鎖成就的連結地點、手動章
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import {
  COUNTY_INFO,
  COUNTY_KEYS,
  HOME_COUNTY,
  ISLAND_BADGES,
  keysOf,
  normArea,
  rankNextCounties,
  tripStartDate,
  windowText,
} from './lightup-rules.ts';

const PAGE = 1000;

// ───────────────────────── 讀資料（只讀） ─────────────────────────

type AreaRef = { area: string | null } | null;
interface PlaceRow { area: string | null; category: string | null }
interface TripRow { slug: string; date_text: string | null; area_prefix: string | null }
interface LedgerRow { spent_on: string; trip_slug: string | null; place: AreaRef }
interface AchievementRow { done_date: string | null; links: { place: { area: string | null; status: string } | null }[] | null }
interface StampRow { county: string }
interface GuideRow {
  id: number;
  title: string;
  trip_key: string | null;
  seasons: string[] | null;
  sort_order: number | null;
  stops: { seq: number; place: AreaRef }[] | null;
}

async function pages<T>(run: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await run(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const list = (data ?? []) as T[];
    rows.push(...list);
    if (list.length < PAGE) return rows;
  }
}

// ───────────────────────── 計算 ─────────────────────────

export interface LightUpView {
  lit: string[];
  unlit: string[];
  badges: { key: string; stamp: string; lit: boolean }[];
  homeUnlit: boolean;
  next: {
    county: string;
    name: string;
    stamp: string;
    when: string;
    official: boolean;
    why: string[];
    guides: { id: number; title: string }[];
  } | null;
}

export const displayName = (key: string) => COUNTY_INFO[key]?.short ?? key;

/** 點亮的證據與結果；📊 探索雷達（explore.ts）也用這份，不必再讀一次 */
export interface LightEvidence {
  lit: Set<string>;
  /** 去過的地點 */
  places: PlaceRow[];
  /** 全部成就數、已解鎖幾個（解鎖＝手動解鎖，或任一連結地點已去過，同網頁 achievementUnlock） */
  achievementsTotal: number;
  achievementsUnlocked: number;
}

/** 讀五種證據算出點亮的縣市與離島徽章（只讀） */
export async function lightEvidence(db: SupabaseClient, today: string): Promise<LightEvidence> {
  const [places, trips, ledger, achievements, stamps] = await Promise.all([
    pages<PlaceRow>((from, to) => db.from('dating_map_places').select('area,category').eq('status', 'done').order('id').range(from, to)),
    db.from('dating_map_docs').select('slug,date_text,area_prefix').then(({ data, error }) => {
      if (error) throw new Error(error.message);
      return (data ?? []) as TripRow[];
    }),
    pages<LedgerRow>((from, to) =>
      db.from('dating_map_ledger')
        .select('spent_on,trip_slug,place:dating_map_places(area)')
        .eq('kind', 'expense')
        .or('place_id.not.is.null,trip_slug.not.is.null')
        .order('id')
        .range(from, to)
    ),
    db.from('dating_map_achievements')
      .select('done_date,links:dating_map_achievement_places(place:dating_map_places(area,status))')
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (data ?? []) as unknown as AchievementRow[];
      }),
    // 手動章的表可能還沒建：讀不到就當沒有
    db.from('dating_map_county_stamps').select('county').then(({ data, error }) => {
      if (error) console.warn('[line-webhook] 讀不到手動章，先當作沒有', error.message);
      return ((error ? [] : data) ?? []) as StampRow[];
    }),
  ]);

  const lit = new Set<string>();
  const light = (area: string | null | undefined) => keysOf(area).forEach((k) => lit.add(k));
  places.forEach((p) => light(p.area));
  const tripStart = new Map<string, string | null>();
  const tripArea = new Map<string, string | null>();
  trips.forEach((t) => {
    const start = tripStartDate(t.date_text);
    tripStart.set(t.slug, start);
    tripArea.set(t.slug, t.area_prefix);
    if (t.area_prefix && start && start <= today) light(t.area_prefix);
  });
  ledger.forEach((e) => {
    light(e.place?.area);
    if (!e.trip_slug) return;
    const start = tripStart.get(e.trip_slug);
    if (!start || e.spent_on >= start) light(tripArea.get(e.trip_slug));
  });
  // 成就解鎖＝手動解鎖，或任一連結地點已去過（同網頁 achievementUnlock）
  let achievementsUnlocked = 0;
  achievements.forEach((a) => {
    const links = (a.links ?? []).map((l) => l.place).filter((p): p is { area: string | null; status: string } => !!p);
    if (!a.done_date && !links.some((p) => p.status === 'done')) return;
    achievementsUnlocked += 1;
    links.forEach((p) => light(p.area));
  });
  stamps.forEach((s) => lit.add(normArea(s.county)));
  ISLAND_BADGES.forEach((b) => {
    if (lit.has(b.key)) lit.add(b.parent);
  });
  return { lit, places, achievementsTotal: achievements.length, achievementsUnlocked };
}

export async function lightUpView(db: SupabaseClient, today: string): Promise<LightUpView> {
  const [{ lit }, guides] = await Promise.all([
    lightEvidence(db, today),
    db.from('dating_map_guides')
      .select('id,title,trip_key,seasons,sort_order,stops:dating_map_guide_stops(seq,place:dating_map_places(area))')
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('id')
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (data ?? []) as unknown as GuideRow[];
      }),
  ]);

  const litCounties = COUNTY_KEYS.filter((k) => lit.has(k));
  const rows = guides.map((g) => ({ id: g.id, title: g.title, trip_key: g.trip_key, seasons: g.seasons, areas: (g.stops ?? []).map((s) => s.place?.area) }));
  const ranked = rankNextCounties(rows, lit, today).map((r) => {
    // 按鈕挑 2 條：當季的優先，多日旅行只放第一天
    const seen = new Set<string>();
    const picks = [...r.list]
      .sort((a, b) => Number(r.fits(b)) - Number(r.fits(a)))
      .filter((g) => {
        const unit = g.trip_key || `#${g.id}`;
        if (seen.has(unit)) return false;
        seen.add(unit);
        return true;
      })
      .slice(0, 2)
      .map((g) => {
        const first = g.trip_key ? r.list.find((x) => x.trip_key === g.trip_key) ?? g : g;
        return { id: first.id, title: first.title };
      });
    return { ...r, picks };
  });

  const top = ranked[0];
  return {
    lit: litCounties,
    unlit: COUNTY_KEYS.filter((k) => !lit.has(k)),
    badges: [
      ...['澎湖縣', '金門縣', '連江縣'].map((k) => ({ key: displayName(k).replace(/縣$/, ''), stamp: COUNTY_INFO[k].stamp, lit: lit.has(k) })),
      ...ISLAND_BADGES.map((b) => ({ key: b.key, stamp: b.stamp, lit: lit.has(b.key) })),
    ],
    homeUnlit: !lit.has(HOME_COUNTY),
    next: top
      ? {
          county: top.key,
          name: displayName(top.key),
          stamp: COUNTY_INFO[top.key].stamp,
          when: windowText(top.window),
          official: top.window.official,
          why: top.why,
          guides: top.picks,
        }
      : null,
  };
}

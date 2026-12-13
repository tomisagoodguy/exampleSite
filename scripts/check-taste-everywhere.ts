/**
 * 「喜好接到網頁與長假規劃」與「季節路線隔年回訪」的純函式檢查（不連網路、不碰資料庫）。
 *
 * 執行：npx -y tsx scripts/check-taste-everywhere.ts
 * 全部通過印「✓ N 項通過」並 exit 0；任一項不符印出差異並 exit 1。
 * 測試資料取自 openspec/changes/taste-everywhere/specs 的情境，改規格時一起改這裡。
 */
import {
  guideTasteScore,
  hasTaste,
  peopleOn,
  sortByTaste,
  type TasteBundle,
} from '../src/apps/adventure-map/pairtaste';
import type { Guide } from '../src/apps/adventure-map/supabase';
import type { PlaceEntry } from '../src/shared/types';
import { lastVisitDate, seasonalRevisit } from '../supabase/functions/line-webhook/revisit';
import {
  activeOccasionKeys,
  toCandidates,
  type GuideRow,
  type OccasionRow,
} from '../supabase/functions/line-webhook/suggest';
import type { TastePersonRow } from '../supabase/functions/line-webhook/taste';

let passed = 0;
const failures: string[] = [];
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) passed++;
  else failures.push(`✗ ${name}\n    預期 ${e}\n    實際 ${a}`);
}

// ── 季節路線隔年回訪 ──
check('沒去過：不算', lastVisitDate({ status: 'idea' }), null);
check('去過取最近一次', lastVisitDate({ status: 'done', visit_date: '2025-03-20', visits: [{ date: '2025-04-01' }] }), '2025-04-01');
check('去過但沒日期：空字串', lastVisitDate({ status: 'done' }), '');
check('updated_at 當去過時間', lastVisitDate({ status: 'done', updated_at: '2025-03-20T08:00:00Z' }), '2025-03-20');
check('去年去過、今年期間開始前：可再去', seasonalRevisit([{ status: 'done', visit_date: '2026-03-25' }], '2027-01-13'), true);
check('今年期間內已去過：不再推', seasonalRevisit([{ status: 'done', visit_date: '2027-02-01' }], '2027-01-13'), false);
check('有一站沒去過：不算整條都去過', seasonalRevisit([{ status: 'done', visit_date: '2026-03-25' }, { status: 'idea' }], '2027-01-13'), false);
check('去過卻沒日期：保守不推', seasonalRevisit([{ status: 'done' }], '2027-01-13'), false);
check('沒有站：不推', seasonalRevisit([], '2027-01-13'), false);

const sakura: OccasionRow = { key: 'sakura', label: '櫻花', emoji: '🌸', kind: 'bloom', start_date: '2027-01-20', end_date: '2027-03-20', lead_days: 7 };
function row(id: number, occasions: string[], visit: string | null): GuideRow {
  return {
    id, title: `路線 ${id}`, summary: '', duration: 'day', region: '台北', seasons: [], scenes: ['city'], trip_key: null, occasions,
    stops: [{
      seq: 1, label: '站', time_text: null, transit: null, tip: null, must_try: null, cost: null,
      place: { id, name: '站', category: 'walk', lat: 25.09, lng: 121.52, is_indoor: false, status: visit ? 'done' : 'idea', liked_by: [], visit_date: visit },
    }],
  };
}
const ids = (guides: GuideRow[], date: string, season = 'winter') =>
  toCandidates(guides, season, activeOccasionKeys([sakura], [date])).map((c) => c.guide.id);
check('去年賞過的花季路線，今年期間再出現', ids([row(1, ['sakura'], '2026-03-25')], '2027-02-20'), [1]);
check('今年已賞過的花季路線不再推', ids([row(1, ['sakura'], '2027-02-01')], '2027-02-20'), []);
check('平常的路線全部去過仍不推', ids([row(2, [], '2025-01-01')], '2027-02-20'), []);
check('回訪的路線不吃去過扣分', toCandidates([row(1, ['sakura'], '2026-03-25')], 'winter', activeOccasionKeys([sakura], ['2027-02-20']))[0]?.doneShare, 0);

// ── 懶人包依兩人喜好排序 ──
const place = (id: number, category: string): PlaceEntry =>
  ({ id, name: `站${id}`, category, lat: 25.09, lng: 121.52, status: 'idea', is_indoor: category === 'cafe' }) as PlaceEntry;
const stop = (seq: number, placeId: number) => ({ id: seq, seq, place_id: placeId, label: `站${placeId}`, time_text: null, transit: null, tip: null, must_try: null, cost: null });
const guide = (id: number, placeId: number, trip_key: string | null = null): Guide =>
  ({ id, title: `路線 ${id}`, summary: null, region: null, source: null, source_url: null, tags: [], seasons: [], scenes: [], duration: 'day', trip_key, proposed_by: null, created_at: '2026-01-01', occasions: [], stops: [stop(1, placeId)] }) as Guide;
const places = new Map([[1, place(1, 'cafe')], [2, place(2, 'museum')], [3, place(3, 'cafe')]]);

function person(rows: Record<string, number>, confidence: number): TastePersonRow[] {
  return Object.entries(rows).map(([key, weight]) => ({
    key, kind: 'category', raw: weight, weight, recent: 0, evidence_n: 3, evidence: {}, person_events: 10, person_sources: {}, confidence,
  }));
}
const bundle: TasteBundle = { byPerson: new Map([['阿康', person({ cafe: 0.8, museum: -0.6 }, 1)], ['小黃', person({ cafe: 0.6, museum: -0.4 }, 1)]]), ctx: [] };
check('有線索', hasTaste(bundle), true);
check('沒資料', hasTaste(null), false);
check('沒有任何人有線索', hasTaste({ byPerson: new Map([['阿康', person({ cafe: 0.5 }, 0)]]), ctx: [] }), false);

const people = peopleOn(bundle, '2027-02-20');
const score = (g: Guide) => guideTasteScore(g, places, people);
check('兩人都愛咖啡：分數為正', score(guide(1, 1)) > 0, true);
check('兩人都不愛博物館：分數為負', score(guide(2, 2)) < 0, true);

const list = [guide(2, 2), guide(1, 1), guide(3, 3)];
check('依分數由高到低，同分維持原順序', sortByTaste(list, score).map((g) => g.id), [1, 3, 2]);
check('全部同分維持原順序', sortByTaste(list, () => 0).map((g) => g.id), [2, 1, 3]);

const trip = [guide(10, 2, 'k'), guide(11, 1, 'k'), guide(12, 3)];
const sorted = sortByTaste(trip, score).map((g) => g.id);
check('多日旅行整趟一起排、天數順序不動', sorted.filter((id) => id !== 12), [10, 11]);
check('多日旅行相鄰', Math.abs(sorted.indexOf(10) - sorted.indexOf(11)), 1);

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} 項失敗、${passed} 項通過`);
  process.exit(1);
}
console.log(`✓ ${passed} 項通過`);

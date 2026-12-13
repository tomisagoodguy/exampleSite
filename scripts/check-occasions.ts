/**
 * 節慶推薦的純函式檢查（不連網路、不碰資料庫）。
 *
 * 執行：npx -y tsx scripts/check-occasions.ts
 * 全部通過印「✓ N 項通過」並 exit 0；任一項不符印出差異並 exit 1。
 * 測試資料取自 openspec/specs/guide-occasions 與 occasion-suggest 的範例表，改規格時一起改這裡。
 */
import { occasionBadge, occasionPhase } from '../src/apps/adventure-map/occasions';
import type { Occasion } from '../src/apps/adventure-map/supabase';
import {
  activeOccasionKeys,
  candidateScore,
  occasionBadges,
  occasionDateOk,
  toCandidates,
  type Candidate,
  type GuideRow,
  type OccasionRow,
} from '../supabase/functions/line-webhook/suggest.ts';

let passed = 0;
const failures: string[] = [];
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) passed++;
  else failures.push(`✗ ${name}\n    預期 ${e}\n    實際 ${a}`);
}

const xmas: OccasionRow = { key: 'xmas', label: '聖誕', emoji: '🎄', kind: 'festival', start_date: '2026-12-24', end_date: '2026-12-25', lead_days: 21 };
const sakura: OccasionRow = { key: 'sakura', label: '櫻花', emoji: '🌸', kind: 'bloom', start_date: '2027-01-20', end_date: '2027-03-20', lead_days: 7 };
const rows = [xmas, sakura];

// guide-occasions「Occasion active window」範例：xmas 2026, lead_days 21
const web = { id: 1, ...xmas } as unknown as Occasion;
for (const [date, expected] of [
  ['2026-12-02', null],
  ['2026-12-03', { phase: 'upcoming', countdown: 21 }],
  ['2026-12-13', { phase: 'upcoming', countdown: 11 }],
  ['2026-12-24', { phase: 'ongoing' }],
  ['2026-12-26', null],
] as const) {
  check(`occasionPhase xmas ${date}`, occasionPhase(web, date), expected);
}
check('occasionBadge 節日', occasionBadge(xmas), '🎄 聖誕限定');
check('occasionBadge 花季', occasionBadge(sakura), '🌸 櫻花季');

// 路線樣本：一站、有座標，季節只標冬天
function guide(id: number, occasions: string[], seasons: string[] = []): GuideRow {
  return {
    id, title: `路線 ${id}`, summary: '', region: '台北', seasons, scenes: ['city'], trip_key: null, occasions,
    stops: [{ seq: 1, label: '站', tip: null, place: { id, name: '站', category: 'walk', lat: 25.09, lng: 121.52, is_indoor: false, status: 'idea', liked_by: [] } }],
  } as unknown as GuideRow;
}
const xmasGuide = guide(10, ['xmas']);
const sakuraGuide = guide(11, ['sakura'], ['spring']);
const plain = guide(12, []);

// occasion-suggest「Occasion-limited candidates」
const ids = (cs: Candidate[]) => cs.map((c) => c.guide.id);
check('7 月：聖誕路線不進候選', ids(toCandidates([xmasGuide, plain], 'summer', activeOccasionKeys(rows, ['2026-07-04']))), [12]);
check('12/19：聖誕路線進候選', ids(toCandidates([xmasGuide, plain], 'winter', activeOccasionKeys(rows, ['2026-12-19']))), [10, 12]);
check('2/20：櫻花路線不看季節也進候選', ids(toCandidates([sakuraGuide], 'winter', activeOccasionKeys(rows, ['2027-02-20']))), [11]);
check('節慶表讀不到：有標的全部不推', ids(toCandidates([xmasGuide, plain], 'winter')), [12]);

// 標籤與日期限制（planFor 與即時推薦共用）
check('12/19 標籤', occasionBadges(xmasGuide, rows, '2026-12-19'), ['🎄 聖誕限定']);
check('12/30 無標籤', occasionBadges(xmasGuide, rows, '2026-12-30'), []);
check('occasionDateOk 期間內', occasionDateOk(xmasGuide, rows, '2026-12-19'), true);
check('occasionDateOk 期間外', occasionDateOk(xmasGuide, rows, '2026-12-26'), false);
check('occasionDateOk 節慶表 null', occasionDateOk(xmasGuide, null, '2026-12-19'), false);
check('occasionDateOk 沒標節慶', occasionDateOk(plain, null, '2026-07-04'), true);

// occasion-suggest「Occasion boost」範例：偏好分數（抽樣時換成權重 e^分數）
const base = toCandidates([plain], 'winter')[0];
const order = (c: Partial<Candidate>) => Number(candidateScore({ ...base, ...c }).toFixed(2));
check('偏好分數 A（節慶）', order({ occasions: ['xmas'] }), 1.5);
check('偏好分數 B（想做清單）', order({ wish: ['站'] }), 1);
check('偏好分數 C（按讚）', order({ liked: true }), 0.15);

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`✗ ${failures.length} 項不符，${passed} 項通過`);
  process.exit(1);
}
console.log(`✓ ${passed} 項通過`);

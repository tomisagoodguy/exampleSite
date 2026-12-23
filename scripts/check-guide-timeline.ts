import assert from 'node:assert/strict';
import { guideMonthForOccasion, guideMonthSections, monthRange } from '../src/apps/adventure-map/guide-timeline';
import type { Guide, Occasion, Season } from '../src/apps/adventure-map/supabase';

let passed = 0;
const failures: string[] = [];

function check(name: string, actual: unknown, expected: unknown): void {
  try {
    assert.deepEqual(actual, expected);
    passed++;
  } catch {
    failures.push(`✗ ${name}\n    預期 ${JSON.stringify(expected)}\n    實際 ${JSON.stringify(actual)}`);
  }
}

function guide(
  id: number,
  options: { occasions?: string[]; seasons?: Season[]; tripKey?: string | null } = {}
): Guide {
  return {
    id,
    title: `路線 ${id}`,
    summary: null,
    region: null,
    source: null,
    source_url: null,
    tags: [],
    seasons: options.seasons ?? [],
    scenes: [],
    duration: 'half',
    trip_key: options.tripKey ?? null,
    proposed_by: null,
    created_at: '2026-01-01T00:00:00Z',
    occasions: options.occasions ?? [],
    stops: [],
  };
}

function occasion(
  key: string,
  startDate: string,
  endDate: string,
  leadDays = 0,
  label = key
): Occasion {
  return {
    key,
    label,
    emoji: '🌿',
    kind: 'bloom',
    start_date: startDate,
    end_date: endDate,
    lead_days: leadDays,
  };
}

check('January rolls into next year', monthRange(1, '2026-12-23'), {
  year: 2027,
  month: 1,
  startDate: '2027-01-01',
  endDate: '2027-01-31',
});
check('December remains in the current year', monthRange(12, '2026-12-23'), {
  year: 2026,
  month: 12,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
});
check('February includes leap day', monthRange(2, '2028-01-31').endDate, '2028-02-29');
assert.throws(() => monthRange(0, '2026-12-23'), RangeError);
assert.throws(() => monthRange(1, '2026-02-30'), RangeError);

const maple = occasion('maple', '2026-11-15', '2027-01-15', 14, '楓葉');
const mapleSections = guideMonthSections([guide(1, { occasions: ['maple'] })], [maple], 1, '2026-12-23');
check('Cross-year occasion overlaps January', mapleSections.map((section) => section.key), ['occasion:maple:2026-11-15']);
check('Ongoing cross-year occasion status', mapleSections[0]?.badge, '11/15–1/15 · 進行中');
check('Ongoing cross-year occasion stays in the current month', guideMonthForOccasion(maple, '2026-12-23'), 12);

const sakura = occasion('sakura', '2027-01-20', '2027-03-20', 14, '櫻花');
check('Upcoming occasion navigates to its start month', guideMonthForOccasion(sakura, '2026-12-23'), 1);
check(
  'lead_days do not pull an occasion into December',
  guideMonthSections([guide(2, { occasions: ['sakura'] })], [sakura], 12, '2026-12-23'),
  []
);

const earlier = occasion('earlier', '2027-01-05', '2027-01-12', 0, '較早節慶');
const later = occasion('later', '2027-01-10', '2027-01-20', 0, '較晚節慶');
const duplicateSections = guideMonthSections(
  [guide(3, { occasions: ['later', 'earlier'] })],
  [later, earlier],
  1,
  '2027-01-01'
);
check('Multiple matching occasions assign once to earliest date', duplicateSections.map((section) => section.key), [
  'occasion:earlier:2027-01-05',
]);

const seasonal = guide(4, { seasons: ['winter'] });
const allYear = guide(5);
const otherSeason = guide(6, { seasons: ['spring'] });
const seasonSections = guideMonthSections([seasonal, allYear, otherSeason], [], 1, '2027-01-01');
check('Seasonal and all-year placement', seasonSections.map((section) => [section.key, section.guides.map((item) => item.id)]), [
  ['season:winter', [4]],
  ['all-year', [5]],
]);
check('Tagged guide without a matching date stays out of month sections', guideMonthSections(
  [guide(7, { occasions: ['xmas'] })],
  [],
  1,
  '2027-01-01'
), []);

const tripSections = guideMonthSections(
  [guide(8, { occasions: ['sakura'], tripKey: 'spring-trip' }), guide(9, { tripKey: 'spring-trip' })],
  [sakura],
  1,
  '2027-01-01'
);
check('One matching day keeps all trip days together', tripSections.map((section) => [
  section.key,
  section.guides.map((item) => item.id),
]), [['occasion:sakura:2027-01-20', [8, 9]]]);

const phaseOccasion = occasion('phase', '2027-01-10', '2027-01-20', 21, '狀態測試');
const phaseGuide = [guide(10, { occasions: ['phase'] })];
check('Upcoming status counts to actual start date', guideMonthSections(phaseGuide, [phaseOccasion], 1, '2027-01-05')[0]?.badge, '1/10–1/20 · 倒數 5 天');
check('Start date is ongoing', guideMonthSections(phaseGuide, [phaseOccasion], 1, '2027-01-10')[0]?.badge, '1/10–1/20 · 進行中');
check('Ended status shows dates only', guideMonthSections(phaseGuide, [phaseOccasion], 1, '2027-01-21')[0]?.badge, '1/10–1/20');

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`✗ ${failures.length} 項不符，${passed} 項通過`);
  process.exit(1);
}

console.log(`✓ ${passed} 項通過`);

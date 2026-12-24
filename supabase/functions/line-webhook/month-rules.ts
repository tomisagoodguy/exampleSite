/**
 * 懶人包月份規則（純模組，不 import 任何東西）：月份範圍、月份對季節、節慶／當季／全年皆宜分組。
 * 網頁時間軸（src/apps/adventure-map/guide-timeline.ts 轉出）與「🌟 這個月先去」（month-picks.ts）共用。
 */

export interface MonthRange {
  year: number;
  month: number;
  startDate: string;
  endDate: string;
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** 月份分組需要的懶人包欄位；網頁 Guide 與 LINE GuideRow 都符合 */
export interface MonthGuide {
  id: number;
  trip_key: string | null;
  seasons?: readonly string[] | null;
  occasions?: readonly string[] | null;
}

/** 月份分組需要的節慶欄位；網頁 Occasion 與 LINE OccasionRow 都符合 */
export interface MonthOccasion {
  key: string;
  label: string;
  emoji: string;
  start_date: string;
  end_date: string;
}

export type SectionKind = 'occasion' | 'season' | 'all-year';

export interface GuideMonthSection<G extends MonthGuide = MonthGuide, O extends MonthOccasion = MonthOccasion> {
  key: string;
  kind: SectionKind;
  label: string;
  emoji: string;
  badge: string;
  /** 節慶分組對應的那一列節慶；季節與全年皆宜沒有 */
  occasion?: O;
  guides: G[];
}

interface SectionSeed<O extends MonthOccasion> {
  key: string;
  label: string;
  emoji: string;
  badge: string;
  kind: SectionKind;
  startDate: string;
  occasion?: O;
}

interface GuideGroup<G, O extends MonthOccasion> {
  guides: G[];
  matches: SectionSeed<O>[];
}

const SEASON_BY_MONTH: Record<number, Season> = {
  1: 'winter',
  2: 'winter',
  3: 'spring',
  4: 'spring',
  5: 'spring',
  6: 'summer',
  7: 'summer',
  8: 'summer',
  9: 'autumn',
  10: 'autumn',
  11: 'autumn',
  12: 'winter',
};

const SEASON_SECTION: Record<Season, { label: string; emoji: string }> = {
  spring: { label: '春天也適合', emoji: '🌸' },
  summer: { label: '夏天也適合', emoji: '☀️' },
  autumn: { label: '秋天也適合', emoji: '🍁' },
  winter: { label: '冬天也適合', emoji: '❄️' },
};

function parseDate(value: string, name: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`${name} must be a valid YYYY-MM-DD date`);

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1000 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new RangeError(`${name} must be a valid YYYY-MM-DD date`);
  }

  return { year, month, day };
}

/** 月份對季節：3–5 春、6–8 夏、9–11 秋、12–2 冬 */
export function seasonOfMonth(month: number): Season {
  return SEASON_BY_MONTH[month];
}

function utcDay(value: string, name: string): number {
  const { year, month, day } = parseDate(value, name);
  return Date.UTC(year, month - 1, day);
}

function daysBetween(from: string, to: string): number {
  return Math.round((utcDay(to, 'to') - utcDay(from, 'from')) / 86_400_000);
}

function shortDate(value: string): string {
  const { month, day } = parseDate(value, 'date');
  return `${month}/${day}`;
}

function compareOccasions(a: MonthOccasion, b: MonthOccasion): number {
  return a.start_date.localeCompare(b.start_date) || a.key.localeCompare(b.key);
}

function occasionSeed<O extends MonthOccasion>(occasion: O, today: string): SectionSeed<O> {
  if (occasion.end_date < occasion.start_date) {
    throw new RangeError(`Occasion ${occasion.key} ends before it starts`);
  }

  let status = '';
  if (today < occasion.start_date) {
    status = `倒數 ${daysBetween(today, occasion.start_date)} 天`;
  } else if (today <= occasion.end_date) {
    status = '進行中';
  }

  const dateRange = `${shortDate(occasion.start_date)}–${shortDate(occasion.end_date)}`;
  return {
    key: `occasion:${occasion.key}:${occasion.start_date}`,
    label: occasion.label,
    emoji: occasion.emoji,
    badge: status ? `${dateRange} · ${status}` : dateRange,
    kind: 'occasion',
    startDate: occasion.start_date,
    occasion,
  };
}

function compareSeeds<O extends MonthOccasion>(a: SectionSeed<O>, b: SectionSeed<O>): number {
  if (a.kind === 'occasion' && b.kind === 'occasion') {
    return a.startDate.localeCompare(b.startDate) || a.key.localeCompare(b.key);
  }
  if (a.kind === b.kind) return a.key.localeCompare(b.key);
  const order: Record<SectionKind, number> = { occasion: 0, season: 1, 'all-year': 2 };
  return order[a.kind] - order[b.kind];
}

/** Return the full calendar month for its next occurrence, using Taipei's date as the reference. */
export function monthRange(month: number, today: string): MonthRange {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError('month must be an integer from 1 to 12');
  }

  const todayParts = parseDate(today, 'today');
  const year = month < todayParts.month ? todayParts.year + 1 : todayParts.year;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return {
    year,
    month,
    startDate: `${year}-${String(month).padStart(2, '0')}-01`,
    endDate: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function guideMonthForOccasion(occasion: Pick<MonthOccasion, 'start_date' | 'end_date'>, today: string): number {
  const start = parseDate(occasion.start_date, 'occasion start_date');
  const end = parseDate(occasion.end_date, 'occasion end_date');
  const current = parseDate(today, 'today');
  if (occasion.end_date < occasion.start_date) {
    throw new RangeError('occasion end_date must not precede start_date');
  }
  return occasion.start_date <= today && today <= occasion.end_date ? current.month : start.month;
}

/** Build month sections from actual occasion dates; input order is preserved within each section. */
export function guideMonthSections<G extends MonthGuide, O extends MonthOccasion>(
  guides: readonly G[],
  occasions: readonly O[],
  month: number,
  today: string
): GuideMonthSection<G, O>[] {
  const range = monthRange(month, today);
  parseDate(today, 'today');

  const matchingOccasions = occasions
    .filter((occasion) => {
      parseDate(occasion.start_date, `occasion ${occasion.key} start_date`);
      parseDate(occasion.end_date, `occasion ${occasion.key} end_date`);
      if (occasion.end_date < occasion.start_date) {
        throw new RangeError(`Occasion ${occasion.key} ends before it starts`);
      }
      return occasion.start_date <= range.endDate && occasion.end_date >= range.startDate;
    })
    .sort(compareOccasions);
  const occasionsByKey = new Map<string, O[]>();
  matchingOccasions.forEach((occasion) => {
    const rows = occasionsByKey.get(occasion.key) ?? [];
    rows.push(occasion);
    occasionsByKey.set(occasion.key, rows);
  });

  const season = SEASON_BY_MONTH[month];
  const groups = new Map<string, GuideGroup<G, O>>();
  guides.forEach((guide) => {
    const groupKey = guide.trip_key ? `trip:${guide.trip_key}` : `guide:${guide.id}`;
    const group = groups.get(groupKey) ?? { guides: [], matches: [] };
    group.guides.push(guide);

    if (guide.occasions?.length) {
      const taggedRows = guide.occasions.flatMap((key) => occasionsByKey.get(key) ?? []);
      if (taggedRows.length) group.matches.push(occasionSeed(taggedRows.sort(compareOccasions)[0], today));
    } else if (guide.seasons?.includes(season)) {
      const section = SEASON_SECTION[season];
      group.matches.push({
        key: `season:${season}`,
        label: section.label,
        emoji: section.emoji,
        badge: '',
        kind: 'season',
        startDate: '',
      });
    } else if (!guide.seasons?.length) {
      group.matches.push({
        key: 'all-year',
        label: '全年皆宜',
        emoji: '🌿',
        badge: '',
        kind: 'all-year',
        startDate: '',
      });
    }

    groups.set(groupKey, group);
  });

  const sections = new Map<string, GuideMonthSection<G, O>>();
  const sectionKinds = new Map<string, SectionKind>();
  const sectionDates = new Map<string, string>();
  groups.forEach((group) => {
    if (!group.matches.length) return;
    const seed = group.matches.sort(compareSeeds)[0];
    let section = sections.get(seed.key);
    if (!section) {
      section = { key: seed.key, kind: seed.kind, label: seed.label, emoji: seed.emoji, badge: seed.badge, guides: [] };
      if (seed.occasion) section.occasion = seed.occasion;
      sections.set(seed.key, section);
      sectionKinds.set(seed.key, seed.kind);
      sectionDates.set(seed.key, seed.startDate);
    }
    section.guides.push(...group.guides);
  });

  return [...sections.values()].sort((a, b) => {
    const aKind = sectionKinds.get(a.key);
    const bKind = sectionKinds.get(b.key);
    if (aKind === 'occasion' && bKind === 'occasion') {
      return (sectionDates.get(a.key) ?? '').localeCompare(sectionDates.get(b.key) ?? '') || a.key.localeCompare(b.key);
    }
    if (aKind === bKind) return a.key.localeCompare(b.key);
    const order: Record<SectionKind, number> = { occasion: 0, season: 1, 'all-year': 2 };
    return order[aKind ?? 'all-year'] - order[bKind ?? 'all-year'];
  });
}

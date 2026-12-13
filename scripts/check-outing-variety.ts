/**
 * 「去哪玩」推薦多樣性的純函式檢查（不連網路、不碰資料庫）。
 *
 * 執行：npx -y tsx scripts/check-outing-variety.ts
 * 全部通過印「✓ N 項通過」並 exit 0；任一項不符印出差異並 exit 1。
 * 規格在 openspec/changes/outing-suggest-variety，改規格時一起改這裡。
 * 隨機用固定種子的亂數產生器，結果每次一樣。
 */
import {
  candidateScore,
  recentAges,
  recentPenalty,
  sampleCandidates,
  toCandidates,
  weightedKey,
  type Candidate,
  type GuideRow,
} from '../supabase/functions/line-webhook/suggest.ts';

let passed = 0;
const failures: string[] = [];
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) passed++;
  else failures.push(`✗ ${name}\n    預期 ${e}\n    實際 ${a}`);
}
function checkTrue(name: string, ok: boolean, detail: string): void {
  if (ok) passed++;
  else failures.push(`✗ ${name}\n    ${detail}`);
}

/** mulberry32：固定種子的 0–1 亂數 */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 士林附近一站的路線；indoor 決定室內或戶外，occasions 標節慶 */
function guide(id: number, opts: { indoor?: boolean; occasions?: string[] } = {}): GuideRow {
  return {
    id, title: `路線 ${id}`, summary: '', duration: 'half', region: '台北', seasons: [], scenes: ['city'], trip_key: null,
    occasions: opts.occasions ?? [],
    stops: [{
      seq: 1, label: '站', time_text: null, transit: null, tip: null, must_try: null, cost: null,
      place: { id, name: `站 ${id}`, category: 'walk', lat: 25.0936, lng: 121.5262, is_indoor: opts.indoor ?? false, status: 'idea', liked_by: [] },
    }],
  };
}

const round = (n: number) => Number(n.toFixed(2));

// 1. 偏好分數：最近推過扣分，今天扣滿 2.5、3.5 天前扣一半、7 天後不扣
check('recentPenalty 沒推過', recentPenalty(undefined), 0);
check('recentPenalty 今天', recentPenalty(0), 2.5);
check('recentPenalty 3.5 天前', recentPenalty(3.5), 1.25);
check('recentPenalty 7 天前', recentPenalty(7), 0);
check('recentPenalty 10 天前', recentPenalty(10), 0);

const [festive] = toCandidates([guide(1, { occasions: ['maple'] })], 'winter', new Set(['maple']));
const [plain] = toCandidates([guide(2)], 'winter');
check('節慶路線偏好分數 1.5', round(candidateScore(festive)), 1.5);
check('節慶路線今天推過後 1.5 − 2.5', round(candidateScore(festive, 'any', { recent: new Map([[1, 0]]) })), -1);
check('沒推過的路線不受影響', round(candidateScore(plain, 'any', { recent: new Map([[1, 0]]) })), 0);

// 2. 推薦紀錄 → 距今天數，同一條取最近一次
const now = new Date('2026-12-13T12:00:00Z');
const ages = recentAges([
  { guide_id: 5, created_at: '2026-12-13T00:00:00Z' },
  { guide_id: 5, created_at: '2026-12-10T12:00:00Z' },
  { guide_id: '7', created_at: '2026-12-11T12:00:00Z' },
  { guide_id: 'x', created_at: '2026-12-11T12:00:00Z' },
], now);
check('recentAges', [...ages.entries()], [[5, 0.5], [7, 2]]);

// 3. 加權隨機鍵：分數越高鍵越大；random 固定時隨分數遞增
check('weightedKey 單調', weightedKey(1, () => 0.5) > weightedKey(0, () => 0.5), true);
check('weightedKey 分數 0 等於 u', weightedKey(0, () => 0.25), 0.25);

// 4. 實際抽樣：40 條戶外＋6 條室內，看第一條的分布
const RUNS = 3000;
const outdoor = Array.from({ length: 40 }, (_, i) => guide(100 + i, { occasions: i === 0 ? ['maple'] : [] }));
const indoor = Array.from({ length: 6 }, (_, i) => guide(200 + i, { indoor: true }));
const all = toCandidates([...outdoor, ...indoor], 'winter', new Set(['maple']));
function firstPicks(ctx: Parameters<typeof sampleCandidates>[3], kind: 'any' | 'in' = 'any', seed = 1) {
  const random = seeded(seed);
  const counts = new Map<number, number>();
  const sampleSets = new Set<string>();
  for (let i = 0; i < RUNS; i++) {
    const { sample } = sampleCandidates(all, { kind, shown: [] }, random, ctx);
    const first = sample[0].guide.id;
    counts.set(first, (counts.get(first) ?? 0) + 1);
    sampleSets.add(sample.map((c: Candidate) => c.guide.id).sort().join(','));
  }
  return { counts, sampleSets };
}

const fresh = firstPicks({});
const festiveRate = (fresh.counts.get(100) ?? 0) / RUNS;
// 權重 e^1.5 ≈ 4.48，其他 45 條約 1：期望約 9%；舊算法是 100%
checkTrue('節慶路線第一條機率比一般高、但不是每次', festiveRate > 0.05 && festiveRate < 0.2, `實際 ${(festiveRate * 100).toFixed(1)}%`);
checkTrue('沒推過時第一條至少出現 30 種', fresh.counts.size >= 30, `實際 ${fresh.counts.size} 種`);

const afterShown = firstPicks({ recent: new Map([[100, 0]]) }, 'any', 2);
const shownRate = (afterShown.counts.get(100) ?? 0) / RUNS;
// 今天推過：分數 −1，權重 0.37
checkTrue('今天推過的節慶路線很少排第一', shownRate < 0.03, `實際 ${(shownRate * 100).toFixed(1)}%`);

// 5. 下雨備用的室內路線不再固定：室內 6 條、每次抽樣只留 3 條，組合要會變
const indoorSlots = new Set<string>();
{
  const random = seeded(3);
  for (let i = 0; i < 500; i++) {
    const { sample } = sampleCandidates(all, { kind: 'any', shown: [] }, random, {});
    indoorSlots.add(sample.filter((c) => c.indoorShare >= 0.5).map((c) => c.guide.id).sort().join(','));
  }
}
checkTrue('室內備用組合會變', indoorSlots.size >= 10, `實際 ${indoorSlots.size} 種組合`);
const inKind = firstPicks({}, 'in', 4);
checkTrue('室內的：6 條室內輪流排第一', [...inKind.counts.keys()].filter((id) => id >= 200).length === 6, `實際 ${[...inKind.counts.keys()].join(',')}`);

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`✗ ${failures.length} 項不符，${passed} 項通過`);
  process.exit(1);
}
console.log(`✓ ${passed} 項通過`);

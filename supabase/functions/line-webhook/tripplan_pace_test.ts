// 長假規劃器的慢步調、避開排隊、頭尾兩天時間（change enrich-island-and-planner）。資料全是虛構的。
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import type { GuideRow, OccasionRow, Place, Stop } from './ranking.ts';
import { type PlannerData, type PlannerInput, missedPlaceIds, type PlanOption, planText, planTrips, withWeather } from './tripplan-core.ts';

interface StopSpec {
  time?: string | null;
  tip?: string | null;
}

const COUNTY = {
  hualien: { area: '花蓮縣花蓮市', lat: 23.97, lng: 121.6 },
  tainan: { area: '台南市中西區', lat: 22.99, lng: 120.2 },
  yilan: { area: '宜蘭縣礁溪鄉', lat: 24.82, lng: 121.77 },
} as const;

/** 一條虛構懶人包；north 越大越靠北，拼縣市行程會從最北（離士林最近）的開始接 */
function guide(id: number, county: keyof typeof COUNTY, north: number, stops: StopSpec[], extra: Partial<GuideRow> = {}): GuideRow {
  const c = COUNTY[county];
  return {
    id, title: `虛構路線 ${id}`, summary: null, duration: 'day', region: null, seasons: [], scenes: ['nature'], trip_key: null, occasions: [],
    stops: stops.map((s, i): Stop => {
      const pid = id * 100 + i;
      const place: Place = {
        id: pid, name: `虛構點 ${pid}`, category: 'food', lat: c.lat + north * 0.01 + i * 0.0001, lng: c.lng,
        is_indoor: false, liked_by: null, status: 'idea', area: c.area,
      };
      return { seq: i + 1, label: `站 ${pid}`, time_text: s.time ?? null, transit: null, tip: s.tip ?? null, must_try: null, cost: '100 元', place };
    }),
    ...extra,
  };
}

const plain = (n: number): StopSpec[] => Array.from({ length: n }, () => ({}));
const dataOf = (guides: GuideRow[], occasions: OccasionRow[] = []): PlannerData => ({
  guides, places: guides.flatMap((g) => g.stops.map((s) => s.place!)), occasions,
});
const BASE: PlannerInput = { days: 2, budget: null, startDate: '2027-01-09', transport: 'public', preferNew: false };
const brief = (list: PlanOption[]) =>
  list.map((o) => [o.key, o.title, o.days.map((d) => d.info.guide.id).join(','), Number(o.score.toFixed(6)), o.notes, o.reasons]);

const MIXED = dataOf([
  guide(1, 'hualien', 9, plain(6)),
  guide(2, 'hualien', 8, [{ tip: '假日要排隊' }, {}]),
  guide(3, 'hualien', 3, plain(3)),
  guide(4, 'hualien', 1, plain(4), { seasons: ['winter'] }),
  guide(5, 'tainan', 5, plain(5), { trip_key: 'tn', duration: 'multi', title: '台南虛構兩日・Day 1' }),
  guide(6, 'tainan', 4, plain(2), { trip_key: 'tn', duration: 'multi', title: '台南虛構兩日・Day 2', seasons: ['summer'] }),
  guide(7, 'yilan', 2, plain(5)),
  guide(8, 'yilan', 1, plain(6)),
]);

// 2026-12-26 改核心之前錄下的結果
const GOLDEN = [
  [
    ["cluster:宜蘭縣", "宜蘭 2 天（懶人包拼的）", "7,8", -0.15, [], []],
    ["cluster:花蓮縣", "花蓮 2 天（懶人包拼的）", "1,2", -0.475, [], []],
    ["trip:tn", "台南虛構兩日", "5,6", -1.225, ["「台南虛構兩日・Day 2」不是這個季節最好的時候"], ["🧭 整趟有人走過"]],
  ],
  [
    ["cluster:花蓮縣", "花蓮 3 天（懶人包拼的）", "1,2,3", 0.016667, [], ["🗺️ 還沒去過"]],
  ],
];

// spectra-scenario: trip-planner-pace / No new input
Deno.test('長假：新選項都不用時，方案、順序、分數、提醒與改版前相同', () => {
  const got = [
    brief(planTrips(MIXED, BASE)),
    brief(planTrips(MIXED, { ...BASE, days: 3, budget: 12000, transport: 'drive', preferNew: true })),
  ];
  assert.deepEqual(got, GOLDEN);
});

const optionOf = (list: PlanOption[], key: string): PlanOption => {
  const o = list.find((x) => x.key === key);
  assert.ok(o, `沒有方案 ${key}`);
  return o;
};
const ids = (o: PlanOption) => o.days.map((d) => d.info.guide.id);

// spectra-scenario: trip-planner-pace / Slow guides preferred
Deno.test('慢步調：夠排就只用 4 站以內的路線', () => {
  const o = optionOf(planTrips(MIXED, { ...BASE, slow: true }), 'cluster:花蓮縣');
  assert.deepEqual(ids(o), [2, 3]);
  assert.ok(!o.notes.some((n) => n.includes('站，比慢步調多')));
});

// spectra-scenario: trip-planner-pace / Not enough slow guides
Deno.test('慢步調：湊不滿就退回全部路線，並寫明哪天站數多', () => {
  const list = planTrips(MIXED, { ...BASE, slow: true });
  const o = optionOf(list, 'cluster:宜蘭縣');
  assert.deepEqual(ids(o), [7, 8]);
  assert.ok(o.notes.includes('🐢 第 1 天有 5 站，比慢步調多'));
  assert.ok(o.notes.includes('🐢 第 2 天有 6 站，比慢步調多'));
  // 兩天都超過 4 站，要排在做得到的縣市後面
  assert.ok(list.indexOf(o) > list.indexOf(optionOf(list, 'cluster:花蓮縣')));
});

Deno.test('慢步調：現成多日旅行照列，依超過的天數扣分', () => {
  const trip = optionOf(planTrips(MIXED, { ...BASE, slow: true }), 'trip:tn');
  const before = optionOf(planTrips(MIXED, BASE), 'trip:tn');
  assert.ok(trip.score < before.score);
  assert.ok(trip.notes.includes('🐢 第 1 天有 5 站，比慢步調多'));
});

// spectra-scenario: trip-planner-pace / Queueing guide replaced
Deno.test('避開排隊：改用沒有排隊提醒的路線', () => {
  const o = optionOf(planTrips(MIXED, { ...BASE, avoidQueue: true }), 'cluster:花蓮縣');
  assert.deepEqual(ids(o), [1, 3]);
  assert.ok(!o.notes.some((n) => n.startsWith('🚫')));
});

// spectra-scenario: trip-planner-pace / Queue cannot be avoided
Deno.test('避開排隊：避不掉就寫明第幾天、哪一站', () => {
  const data = dataOf([guide(1, 'hualien', 9, plain(2)), guide(2, 'hualien', 8, [{}, { tip: '不接受訂位' }])]);
  const o = optionOf(planTrips(data, { ...BASE, avoidQueue: true }), 'cluster:花蓮縣');
  assert.ok(o.notes.includes('🚫 第 2 天可能要排隊：站 201'));
});

Deno.test('慢步調＋避開排隊：兩個條件都符合才優先', () => {
  const o = optionOf(planTrips(MIXED, { ...BASE, slow: true, avoidQueue: true }), 'cluster:花蓮縣');
  assert.deepEqual(ids(o), [3, 4]);
});

// 花蓮單程 2.5 小時：09:00 出門約 11:30 到，19:00 到家約 16:30 要離開
const HOURS = { departAt: '09:00', homeBy: '19:00' };
const twoDays = (first: StopSpec[], last: StopSpec[]) => dataOf([guide(1, 'hualien', 9, first), guide(2, 'hualien', 1, last)]);
const missedOf = (first: StopSpec[], last: StopSpec[], input: Partial<PlannerInput> = HOURS) =>
  optionOf(planTrips(twoDays(first, last), { ...BASE, ...input }), 'cluster:花蓮縣').days.map((d) => d.missed.map((m) => m.label));

// spectra-scenario: trip-planner-pace / Late arrival / boundary cases with arrival 11:30 and latest departure 16:30
Deno.test('頭尾時間：規格表格的邊界', () => {
  const first = ['09:00–12:00', '10:00–11:00', '11:30', '午餐', '10:00', '13:00', null].map((time) => ({ time }));
  const last = ['16:00–17:30', '16:30', '傍晚', '09:00'].map((time) => ({ time }));
  assert.deepEqual(missedOf(first, last), [['站 101', '站 104'], ['站 201']]);
  const o = planTrips(twoDays(first, last), { ...BASE, ...HOURS })[0];
  assert.equal(o.arriveAt, '11:30');
  assert.equal(o.leaveAt, '16:30');
});

Deno.test('頭尾時間：只影響第一天與最後一天，跨午夜的時段算到隔天', () => {
  const data = dataOf([1, 2, 3].map((id) => guide(id, 'hualien', 9 - id, [{ time: '08:00' }, { time: '20:00' }, { time: '22:00–01:00' }])));
  const o = optionOf(planTrips(data, { ...BASE, days: 3, ...HOURS }), 'cluster:花蓮縣');
  assert.deepEqual(o.days.map((d) => d.missed.length), [1, 0, 2]);
});

Deno.test('頭尾時間：格式不對當作沒填；凌晨到家算隔天', () => {
  const stops = [{ time: '08:00' }, { time: '20:00' }];
  for (const bad of ['', '9:00', '25:00', '09:60', 'abc', null]) {
    assert.deepEqual(missedOf(stops, stops, { departAt: bad, homeBy: bad }), [[], []]);
  }
  assert.deepEqual(missedOf(stops, stops, { homeBy: '00:00' }), [[], []]);
});

Deno.test('頭尾時間：整天都來不及要說清楚，複製文字也列出來', () => {
  const o = planTrips(twoDays([{ time: '08:00' }, { time: '09:00' }], [{ time: '10:00' }]), { ...BASE, ...HOURS })[0];
  assert.ok(o.notes.includes('⏰ 第 1 天幾乎都在交通，那天的站都來不及'));
  const text = planText(o);
  assert.match(text, /約 11:30 到/);
  assert.match(text, /約 16:30 要離開/);
  assert.match(text, /來不及：站 100、站 101/);
});

Deno.test('排進行程：同一地點有一次來得及就不跳過', () => {
  const data = twoDays([{ time: '08:00' }, { time: '09:00' }, { time: '14:00' }], [{}]);
  const g = data.guides[0];
  g.stops[2].place = g.stops[0].place;
  const o = planTrips(data, { ...BASE, ...HOURS })[0];
  assert.deepEqual(missedPlaceIds(o.days[0]), [101]);
});

// spectra-scenario: trip-planner-pace / Weather reorder
Deno.test('天氣重排：換到第一天的路線要重新算來不及', async () => {
  const data = twoDays([{ time: '08:00' }, {}], [{ time: '10:00' }, {}, {}, {}, {}]);
  const input = { ...BASE, ...HOURS, slow: true };
  const options = planTrips(data, input);
  assert.deepEqual(options[0].days.map((d) => d.missed.map((m) => m.label)), [['站 100'], []]);
  const realFetch = globalThis.fetch;
  // 路線 1 在第一天下大雨、第二天放晴；路線 2 反過來
  globalThis.fetch = (() =>
    Promise.resolve(Response.json([[90, 0], [0, 90]].map((p) => ({
      daily: { time: ['2027-01-09', '2027-01-10'], temperature_2m_max: [20, 20], temperature_2m_min: [10, 10], precipitation_probability_max: p },
    }))))) as typeof fetch;
  try {
    const [o] = await withWeather(options, data, input, '2027-01-08');
    assert.deepEqual(ids(o), [2, 1]);
    assert.deepEqual(o.days.map((d) => d.missed.map((m) => m.label)), [['站 200'], []]);
    assert.ok(o.notes.includes('🐢 第 1 天有 5 站，比慢步調多'));
    assert.ok(!o.notes.some((n) => n.startsWith('🐢 第 2 天')));
  } finally {
    globalThis.fetch = realFetch;
  }
});

Deno.test('頭尾時間：開車比大眾運輸久的地方用開車時數，離島開不了車就照大眾運輸', () => {
  const o = optionOf(planTrips(twoDays([{ time: '11:45' }], [{}]), { ...BASE, ...HOURS, transport: 'drive' }), 'cluster:花蓮縣');
  assert.equal(o.arriveAt, '12:00');
  assert.equal(o.leaveAt, '16:00');
  assert.deepEqual(o.days[0].missed.map((m) => m.label), ['站 100']);
});

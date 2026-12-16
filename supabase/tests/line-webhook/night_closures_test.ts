/**
 * 出發前檢查的封閉與路況：步道公告、森林遊樂區休園、附近省道封閉、特報那行，以及推播文字。不連網路。
 * 樣本格式照 2026-12-16 林業保育署 OpenStatus/Trail、OpenStatus/RA 實際回應，省道照 TDX LiveEvent 欄位。
 * 執行（在 repo 根目錄）：deno test --allow-env --node-modules-dir=none supabase/tests/line-webhook/
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert';
import {
  isoDate,
  parkClosures,
  parseParkStatus,
  parseRoadEvents,
  parseTrailNotices,
  roadClosures,
  trailClosures,
  trailCore,
  trailMatches,
  wktPoints,
} from '../../functions/line-webhook/closures-core.ts';
import { closureLine, nightCheckText, planHasIssue, planLines, type NightCheckPlan } from '../../functions/line-webhook/nightcheck-core.ts';

const TRAILS = [
  {
    TRAILID: '002', TR_CNAME: '南澳古道', TR_TYP: '暫停開放', TITLE: '颱風造成路基崩塌，步道暫停開放', CONTENT: '颱風造成路基崩塌，步道暫停開放',
    ANN_DATE: '20260902', opendate: '20270701', closedate: '20260902', TR_SUB: '全線', DEP_NAME: '宜蘭分署',
  },
  {
    TRAILID: '004', TR_CNAME: '金瓜寮魚蕨步道', TR_TYP: '部分封閉', TITLE: '步道內0.3K處持續有落石發生，為保障遊客安全，0-0.6K暫停開放', CONTENT: null,
    ANN_DATE: '20260902', opendate: '20270101', closedate: '20260902', TR_SUB: '全線', DEP_NAME: '宜蘭分署',
  },
  {
    TRAILID: '019', TR_CNAME: '見晴懷古步道', TR_TYP: '部分封閉', TITLE: '因二號吊橋檢修，步道開放至0.75K', CONTENT: '因二號吊橋檢修，步道開放至0.75K',
    ANN_DATE: '20261208', opendate: '20270209', closedate: '20261220', TR_SUB: '全線', DEP_NAME: '宜蘭分署',
  },
];

const PARKS = [
  { ann_date: '20231130', opendt: null, closedt: null, TYP: '0', TYP_ID: '0200002', RA_name: '內洞國家森林遊樂區', open: '開園', WEEK_DAYS: '1,2,3,4,5,6,0', DEP_NAME: '新竹分署' },
  { ann_date: '20261201', opendt: '20270115', closedt: '20261201', TYP: '0', TYP_ID: '0200004', RA_name: '觀霧國家森林遊樂區', open: '休園', WEEK_DAYS: '1,2,3,4,5,6,0', DEP_NAME: '新竹分署' },
  { ann_date: '20231130', opendt: null, closedt: null, TYP: '0', TYP_ID: '0200003', RA_name: '東眼山國家森林遊樂區', open: '開園', WEEK_DAYS: '2,3,4,5,6,0', DEP_NAME: '新竹分署' },
];

Deno.test('日期與名稱：各種日期格式、步道字尾', () => {
  assertEquals(isoDate('20270701'), '2027-07-01');
  assertEquals(isoDate('2027/7/1 08:00'), '2027-07-01');
  assertEquals(isoDate('2026-12-19T08:00:00+08:00'), '2026-12-19');
  assertEquals(isoDate('持續管制'), null);
  assertEquals(trailCore('金瓜寮魚蕨步道'), '金瓜寮魚蕨');
  assertEquals(trailCore('大屯自然步道'), '大屯');
  assert(trailMatches('坪林金瓜寮魚蕨步道', '金瓜寮魚蕨步道'));
  assert(trailMatches('金瓜寮魚蕨', '金瓜寮魚蕨步道'));
  assert(trailMatches('魚蕨步道', '金瓜寮魚蕨步道'));
  assert(!trailMatches('步道', '金瓜寮魚蕨步道'));
  // 去掉字尾只剩 2 個字的不拿來比，避免「大屯」配到所有大屯山的站
  assert(!trailMatches('大屯山主峰', '大屯自然步道'));
});

Deno.test('步道：那天在封閉期間才列，開始前與預計開放後都不列', () => {
  const notices = parseTrailNotices(TRAILS);
  assertEquals(notices.length, 3);
  assertEquals(notices[1].text, '步道內0.3K處持續有落石發生，為保障遊客安全，0-0.6K暫停開放');
  const stops = ['坪林老街', '金瓜寮魚蕨步道', '見晴懷古步道', '南澳古道'];
  const hits = trailClosures(stops, notices, '2026-12-19');
  assertEquals(hits.map((h) => [h.name, h.level]), [['南澳古道', 'closed'], ['金瓜寮魚蕨步道', 'partial']]);
  // 見晴懷古步道 12/20 才開始封閉
  assertEquals(trailClosures(stops, notices, '2026-12-20').length, 3);
  // 預計 2027/1/1 開放，那天起就不列
  assertEquals(trailClosures(['金瓜寮魚蕨步道'], notices, '2027-01-01').length, 0);
});

Deno.test('森林遊樂區：公告休園、每週休園日、沒對到的不列', () => {
  const parks = parseParkStatus(PARKS);
  const stops = [
    { name: '觀霧森林遊樂區', category: 'scenery' },
    { name: '東眼山', category: 'scenery' },
    { name: '內洞森林遊樂區', category: 'scenery' },
  ];
  const sat = parkClosures(stops, parks, '2026-12-19');
  assertEquals(sat.map((c) => [c.name, c.detail]), [['觀霧國家森林遊樂區', '休園，預計 1/15 開園']]);
  // 12/21 是週一，東眼山 WEEK_DAYS 沒有 1
  const mon = parkClosures(stops, parks, '2026-12-21');
  assert(mon.some((c) => c.name === '東眼山國家森林遊樂區' && c.detail === '每週一休園'));
  // 預計開園日起不算
  assertEquals(parkClosures(stops, parks, '2027-01-16').length, 0);
  // 名字有「東眼」但是吃的店、也沒有森林字樣，不算
  assertEquals(parkClosures([{ name: '東眼小吃', category: 'food' }], parks, '2026-12-21').length, 0);
});

Deno.test('省道：只列封閉類、5 公里內、還沒解除的', () => {
  assertEquals(wktPoints('POINT(121.3 24.7)'), [{ lat: 24.7, lng: 121.3 }]);
  const body = {
    LiveEvents: [
      {
        EventID: 'A1', EventTitle: '台7線 坍方', Description: '台7線 60K 坍方，雙向封閉', Positions: 'POINT(121.42 24.71)',
        Location: { Highway: { Road: '台7線' } }, EffectiveTime: '2026-12-10T08:00:00+08:00', ExpireTime: '2026-12-31T17:00:00+08:00',
      },
      {
        EventID: 'A2', EventTitle: '台7線 施工', Description: '台7線 62K 施工，單線通行', Positions: 'POINT(121.43 24.71)',
        Location: { Highway: { Road: '台7線' } }, EffectiveTime: '2026-12-10T08:00:00+08:00',
      },
      {
        EventID: 'A3', EventTitle: '台9線 封閉', Description: '蘇花路廊封閉', Positions: 'POINT(121.8 24.4)',
        Location: { Highway: { Road: '台9線' } }, EffectiveTime: '2026-12-10T08:00:00+08:00',
      },
      {
        EventID: 'A4', EventTitle: '台7線 落石封閉', Description: '已搶通', Positions: 'POINT(121.42 24.71)',
        Location: { Highway: { Road: '台7線' } }, EffectiveTime: '2026-12-01T08:00:00+08:00', ExpireTime: '2026-12-05T08:00:00+08:00',
      },
    ],
  };
  const events = parseRoadEvents(body);
  assertEquals(events.length, 4);
  const hits = roadClosures([{ name: '拉拉山', lat: 24.70, lng: 121.43 }, { name: '沒座標', lat: null, lng: null }], events, '2026-12-19');
  assertEquals(hits.map((h) => h.name), ['台7線']);
  assert(hits[0].status.startsWith('離拉拉山 '));
  assertEquals(hits[0].until, '2026-12-31');
});

const plan = (over: Partial<NightCheckPlan> = {}): NightCheckPlan => ({
  key: 'day',
  title: '坪林一日',
  source: 'itinerary',
  weather: { rainChance: 10, rainMm: 0, feelsMin: 18, feelsMax: 24, wet: false, needsB: false, dry: null, pack: null },
  stops: [{ name: '金瓜寮魚蕨步道', state: 'open', note: null }],
  food: [],
  bookings: [],
  b: null,
  hoursFailure: null,
  ...over,
});

Deno.test('推播文字：特報、封閉、來源沒讀到；舊結果沒有這些欄位照常', () => {
  const old = plan();
  assert(!planHasIssue(old));
  assert(!nightCheckText({ date: '2026-12-19', checkedAt: '', plans: [old] })!.includes('林業保育署'));

  const closures = trailClosures(['金瓜寮魚蕨步道'], parseTrailNotices(TRAILS), '2026-12-19');
  const p = plan({ alerts: ['新北市 大雨特報'], closures, closureFailure: '森林遊樂區開休園這次沒讀到' });
  assert(planHasIssue(p));
  const lines = planLines(p);
  assert(lines.includes('⚠️ 氣象署特報：新北市 大雨特報'));
  assert(lines.includes('🚧 步道與路況'));
  assert(lines.includes('🚧 金瓜寮魚蕨步道 部分封閉，預計 1/1 開放：步道內0.3K處持續有落石發生，為保障遊客安全，0-0.6K暫停開放'));
  assert(lines.includes('⚠️ 森林遊樂區開休園這次沒讀到，出門前再看一下官網'));
  const text = nightCheckText({ date: '2026-12-19', checkedAt: '', plans: [p] })!;
  assert(text.startsWith('🌙 12/19（六） 出發前檢查：1 個計畫有要注意的'));
  assert(text.endsWith('營業時間來自 Google 地圖、天氣來自 Open-Meteo，步道與道路封閉來自林業保育署、公路局，特報來自氣象署，臨時公休還是可能有'));

  // 只有「注意」類的公告不算要注意
  assert(!planHasIssue(plan({ closures: [{ ...closures[0], level: 'note', status: '注意' }] })));
  assertEquals(
    closureLine({ kind: 'road', level: 'road', name: '台7線', stop: '拉拉山', status: '離拉拉山 1.2 公里', detail: '60K 坍方，雙向封閉', until: '2026-12-31', source: '公路局' }),
    '🚧 台7線（離拉拉山 1.2 公里）：60K 坍方，雙向封閉，預計 12/31 解除',
  );
});

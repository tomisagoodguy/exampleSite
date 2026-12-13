/**
 * 即時資料（氣象署、空品、TDX）的解析與合併測試，不連外網：回應用假資料，fetch 換成假的。
 * 執行（在 repo 根目錄）：deno test --allow-env --node-modules-dir=none supabase/tests/line-webhook/
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert';
import { alertsOn, COUNTY_DATASET, fetchCwaForecast, parseTownForecast, parseWarnings, splitArea } from '../../functions/line-webhook/cwa.ts';
import { airFor, aqiLevel, parseAirForecast, parseAirStations } from '../../functions/line-webhook/aqi.ts';
import { mergeOfficial } from '../../functions/line-webhook/official.ts';
import { busText, joinBikes, pickBuses, transitReport, transitText } from '../../functions/line-webhook/tdx.ts';
import { score, isWet, type Candidate, type DayWeather } from '../../functions/line-webhook/suggest.ts';
import { encodeOutingStep, transitStep, weatherLines } from '../../functions/line-webhook/cards.ts';
import { isOutingStep } from '../../functions/line-webhook/outing.ts';
import { parseText } from '../../functions/line-webhook/parse.ts';

const D = '2026-12-14';

/** 新版（2024 起）F-D0047 回應的樣子：PascalCase、中文 ElementName、數值是字串 */
const townForecast = {
  success: 'true',
  records: {
    Locations: [{
      LocationsName: '新北市',
      Location: [{
        LocationName: '瑞芳區',
        Latitude: '25.10',
        Longitude: '121.80',
        WeatherElement: [
          {
            ElementName: '3小時降雨機率',
            Time: [
              { StartTime: `${D}T06:00:00+08:00`, EndTime: `${D}T09:00:00+08:00`, ElementValue: [{ ProbabilityOfPrecipitation: '20' }] },
              { StartTime: `${D}T09:00:00+08:00`, EndTime: `${D}T12:00:00+08:00`, ElementValue: [{ ProbabilityOfPrecipitation: '40' }] },
              { StartTime: `${D}T12:00:00+08:00`, EndTime: `${D}T15:00:00+08:00`, ElementValue: [{ ProbabilityOfPrecipitation: '70' }] },
              { StartTime: `${D}T15:00:00+08:00`, EndTime: `${D}T18:00:00+08:00`, ElementValue: [{ ProbabilityOfPrecipitation: '-' }] },
              { StartTime: `${D}T18:00:00+08:00`, EndTime: `${D}T21:00:00+08:00`, ElementValue: [{ ProbabilityOfPrecipitation: '90' }] },
            ],
          },
          {
            ElementName: '體感溫度',
            Time: [
              { DataTime: `${D}T05:00:00+08:00`, ElementValue: [{ ApparentTemperature: '9' }] },
              { DataTime: `${D}T08:00:00+08:00`, ElementValue: [{ ApparentTemperature: '13' }] },
              { DataTime: `${D}T14:00:00+08:00`, ElementValue: [{ ApparentTemperature: '19' }] },
              { DataTime: `${D}T20:00:00+08:00`, ElementValue: [{ ApparentTemperature: '11' }] },
            ],
          },
          { ElementName: '溫度', Time: [{ DataTime: `${D}T08:00:00+08:00`, ElementValue: [{ Temperature: '15' }] }] },
        ],
      }],
    }],
  },
};

const warnings = {
  records: {
    location: [
      {
        locationName: '新北市',
        hazardConditions: {
          hazards: [
            { info: { phenomena: '大雨', significance: '特報' }, validTime: { startTime: `${D} 05:00:00`, endTime: `${D} 23:00:00` } },
            { info: { phenomena: '陸上強風', significance: '特報' }, validTime: { startTime: '2026-12-15 05:00:00', endTime: '2026-12-15 20:00:00' } },
          ],
        },
      },
      { locationName: '臺北市', hazardConditions: { hazards: [] } },
    ],
  },
};

function candidate(indoorShare: number): Candidate {
  const spot = { id: 1, name: '九份', category: 'walk', lat: 25.1, lng: 121.84, is_indoor: false, liked_by: null, area: '新北市瑞芳區' };
  return {
    guide: { id: 1, title: 't', summary: null, duration: 'day', region: 'north', seasons: [], scenes: [], trip_key: null, stops: [] },
    km: 30, indoorShare, active: false, calm: true, outdoor: ['九份'], liked: false, spot, wish: [], doneShare: 0, occasions: [],
  };
}
const day = (over: Partial<DayWeather> = {}): DayWeather => ({ date: D, rainChance: 10, rainMm: 0, gust: 10, feelsMin: 14, feelsMax: 20, ...over });

Deno.test('splitArea 把網站的「台」換成氣象署的「臺」，不認得的縣市回 null', () => {
  assertEquals(splitArea('新北市瑞芳區'), { county: '新北市', town: '瑞芳區' });
  assertEquals(splitArea('台北市士林區'), { county: '臺北市', town: '士林區' });
  assertEquals(splitArea('台中市'), { county: '臺中市', town: null });
  assertEquals(splitArea('東京都'), null);
  assertEquals(splitArea(null), null);
  assertEquals(Object.keys(COUNTY_DATASET).length, 22);
});

Deno.test('鄉鎮預報只取白天 8–18 點：降雨取最大、跳過「-」、體感取最小最大', () => {
  const towns = parseTownForecast(townForecast, [D, '2026-12-15']);
  assertEquals(towns.get('瑞芳區'), [{ date: D, rainChance: 70, feelsMin: 13, feelsMax: 19 }]);
});

Deno.test('舊版 camelCase 的鄉鎮預報也讀得懂', () => {
  const old = {
    records: {
      locations: [{
        location: [{
          locationName: '士林區',
          weatherElement: [{
            elementName: '3小時降雨機率',
            time: [{ startTime: `${D} 09:00:00`, endTime: `${D} 12:00:00`, elementValue: [{ probabilityOfPrecipitation: '30' }] }],
          }],
        }],
      }],
    },
  };
  assertEquals(parseTownForecast(old, [D]).get('士林區'), [{ date: D, rainChance: 30, feelsMin: null, feelsMax: null }]);
});

Deno.test('特報依縣市整理，只掛在有效時間碰到白天的那天', () => {
  const map = parseWarnings(warnings);
  assertEquals(map.has('臺北市'), false);
  const alerts = map.get('新北市')!;
  assertEquals(alertsOn(alerts, D, D), ['大雨特報']);
  assertEquals(alertsOn(alerts, '2026-12-15', D), ['陸上強風特報']);
  assertEquals(alertsOn([{ label: '濃霧特報', start: null, end: null }], '2026-12-15', D), []);
});

Deno.test('空品預報：陣列或包在 records 裡都可以，同一天用最新發布', () => {
  const rows = [
    { area: '北部', forecastdate: `${D}`, aqi: '80', publishtime: '2026-12-13 10:30' },
    { area: '北部', forecastdate: `${D}`, aqi: '120', publishtime: '2026-12-13 16:30' },
    { area: '竹苗', forecastdate: `${D}`, aqi: 'x', publishtime: '2026-12-13 16:30' },
  ];
  assertEquals(parseAirForecast(rows).get('北部')?.get(D), 120);
  assertEquals(parseAirForecast({ records: rows }).get('北部')?.get(D), 120);
  assertEquals(parseAirForecast(rows).has('竹苗'), false);
});

Deno.test('今天用 15 公里內最近測站，其他天用空品區預報', () => {
  const stations = parseAirStations([
    { sitename: '士林', aqi: '55', latitude: '25.105', longitude: '121.515' },
    { sitename: '遠的', aqi: '180', latitude: '24.0', longitude: '120.6' },
  ]);
  const data = { forecast: new Map([['北部', new Map([['2026-12-15', 130]])]]), stations };
  const spot = { lat: 25.0936, lng: 121.5262, area: '台北市士林區' };
  assertEquals(airFor(data, spot, D, D), { aqi: 55, from: 'now' });
  assertEquals(airFor(data, spot, '2026-12-15', D), { aqi: 130, from: 'forecast' });
  assertEquals(airFor(data, { lat: 23.97, lng: 121.6, area: '花蓮縣花蓮市' }, '2026-12-15', D), null);
  assertEquals(aqiLevel(120).color, '橘');
});

Deno.test('合併：氣象署降雨機率取代 open-meteo，特報與空品掛上；open-meteo 查不到時用氣象署補', () => {
  const spots = [{ lat: 25.1, lng: 121.84, area: '新北市瑞芳區' }, { lat: 25.09, lng: 121.52, area: '台北市士林區' }];
  const official = {
    cwa: [[{ date: D, rainChance: 70, feelsMin: 13, feelsMax: 19 }], []],
    warnings: parseWarnings(warnings),
    air: { forecast: new Map([['北部', new Map([[D, 120]])]]), stations: [] },
  };
  const merged = mergeOfficial([[day({ rainChance: 20 })], [day()]], official, spots, [D], '2026-12-13')!;
  assertEquals(merged[0][0].rainChance, 70);
  assertEquals(merged[0][0].source, 'cwa');
  assertEquals(merged[0][0].gust, 10);
  assertEquals(merged[0][0].alerts, ['大雨特報']);
  assertEquals(merged[0][0].aqi, 120);
  assertEquals(merged[1][0].source, 'open-meteo');
  assertEquals(merged[1][0].alerts, undefined);

  const onlyCwa = mergeOfficial(null, official, spots, [D], '2026-12-13')!;
  assertEquals(onlyCwa[0][0], { date: D, rainChance: 70, rainMm: 0, gust: 0, feelsMin: 13, feelsMax: 19, source: 'cwa', alerts: ['大雨特報'], aqi: 120, aqiFrom: 'forecast' });
  assertEquals(onlyCwa[1], []);

  assertEquals(mergeOfficial(null, { cwa: null, warnings: null, air: null }, spots, [D], D), null);
});

Deno.test('打分數：大雨特報、AQI 紅色讓戶外為主的不推；AQI 橘色依戶外比例扣分', () => {
  assert(isWet(day({ alerts: ['大雨特報'] })));
  assertEquals(score(candidate(0), day({ alerts: ['大雨特報'] }), 'any'), null);
  assertEquals(score(candidate(0), day({ alerts: ['陸上強風特報'] }), 'any'), null);
  assertEquals(score(candidate(0), day({ aqi: 160 }), 'any'), null);
  assert(score(candidate(1), day({ aqi: 160 }), 'any') != null);
  const clean = score(candidate(0.5), day({ aqi: 40 }), 'any')!;
  const orange = score(candidate(0.5), day({ aqi: 120 }), 'any')!;
  assertEquals(Math.round((clean - orange) * 100) / 100, 0.5);
});

Deno.test('卡片天氣小卡標出資料來源、特報與空品', () => {
  const info = weatherLines(day({ rainChance: 70, source: 'cwa', alerts: ['大雨特報'], aqi: 120, aqiFrom: 'forecast' }), '明天・九份');
  assert(info.text.includes('降雨 70%（氣象署）'));
  assert(info.text.includes('⚠️ 氣象署大雨特報'));
  assert(info.text.includes('空品橘・AQI 120'));
  assertEquals(info.warn, true);
  assertEquals(weatherLines(day(), '明天').warn, false);
});

Deno.test('氣象署：依縣市挑資料集、帶鄉鎮篩選；篩選被拒時改抓整個縣市', async () => {
  const urls: string[] = [];
  const realFetch = globalThis.fetch;
  Deno.env.set('CWA_API_KEY', 'test-key');
  globalThis.fetch = ((input: string | URL) => {
    const url = String(input);
    urls.push(url);
    if (url.includes('LocationName=')) return Promise.resolve(new Response('bad', { status: 400 }));
    return Promise.resolve(new Response(JSON.stringify(townForecast), { status: 200 }));
  }) as typeof fetch;
  try {
    const out = await fetchCwaForecast(['新北市瑞芳區', null, '東京都'], [D]);
    assertEquals(out, [[{ date: D, rainChance: 70, feelsMin: 13, feelsMax: 19 }], [], []]);
    assertEquals(urls.length, 2);
    assert(urls[0].includes('/F-D0047-069?') && urls[0].includes(`LocationName=${encodeURIComponent('瑞芳區')}`));
    assert(!urls[1].includes('LocationName='));
  } finally {
    globalThis.fetch = realFetch;
    Deno.env.delete('CWA_API_KEY');
  }
  assertEquals(await fetchCwaForecast(['新北市瑞芳區'], [D]), null);
});

Deno.test('YouBike：站點和即時車數對起來，停用的站不列，依距離排', () => {
  const origin = { lat: 25.0936, lng: 121.5262 };
  const stations = [
    { StationUID: 'TPE1', StationName: { Zh_tw: 'YouBike2.0_捷運士林站(2號出口)' }, StationPosition: { PositionLat: 25.0937, PositionLon: 121.5263 } },
    { StationUID: 'TPE2', StationName: { Zh_tw: 'YouBike2.0_士林國小' }, StationPosition: { PositionLat: 25.0960, PositionLon: 121.5270 } },
    { StationUID: 'TPE3', StationName: { Zh_tw: 'YouBike2.0_停用站' }, StationPosition: { PositionLat: 25.0936, PositionLon: 121.5262 } },
  ];
  const availability = [
    { StationUID: 'TPE2', ServiceStatus: 1, AvailableRentBikes: 3, AvailableReturnBikes: 20, AvailableRentBikesDetail: { GeneralBikes: 3, ElectricBikes: 0 } },
    { StationUID: 'TPE1', ServiceStatus: 1, AvailableRentBikes: 7, AvailableReturnBikes: 5, AvailableRentBikesDetail: { GeneralBikes: 5, ElectricBikes: 2 } },
    { StationUID: 'TPE3', ServiceStatus: 2, AvailableRentBikes: 9, AvailableReturnBikes: 9 },
  ];
  const bikes = joinBikes(origin, stations, availability);
  assertEquals(bikes.map((b) => b.name), ['捷運士林站(2號出口)', '士林國小']);
  assertEquals(bikes[0].electric, 2);
});

Deno.test('公車：同路線同站留最快的，末班已過與今日未營運不列', () => {
  const rows = [
    { RouteName: { Zh_tw: '紅30' }, StopName: { Zh_tw: '士林站' }, StopStatus: 0, EstimateTime: 600 },
    { RouteName: { Zh_tw: '紅30' }, StopName: { Zh_tw: '士林站' }, StopStatus: 0, EstimateTime: 180 },
    { RouteName: { Zh_tw: '304' }, StopName: { Zh_tw: '士林站' }, StopStatus: 1 },
    { RouteName: { Zh_tw: '220' }, StopName: { Zh_tw: '士林站' }, StopStatus: 3 },
    { RouteName: { Zh_tw: '紅12' }, StopName: { Zh_tw: '士林站' }, StopStatus: 0, EstimateTime: 30 },
  ];
  const buses = pickBuses(rows);
  assertEquals(buses.map((b) => `${b.route} ${busText(b)}`), ['紅12 進站中', '紅30 3 分', '304 尚未發車']);
});

Deno.test('即時交通文字：各段失敗分開說，附大眾運輸路線連結', () => {
  const place = { lat: 25.0936, lng: 121.5262, name: '士林站' };
  const text = transitText(place, null, [], new Date('2026-12-13T06:00:00Z'));
  assert(text.startsWith('🚏 士林站附近即時交通（14:00）'));
  assert(text.includes('🚲 YouBike\n這次沒查到'));
  assert(text.includes('公尺內的站牌現在沒有車'));
  assert(text.includes('travelmode=transit'));
});

Deno.test('沒設 TDX 金鑰：回說明與 Google 地圖連結，不打 API', async () => {
  Deno.env.delete('TDX_CLIENT_ID');
  const text = await transitReport({ lat: 25.09, lng: 121.52, name: '士林站' });
  assert(text.includes('還沒開通'));
});

Deno.test('即時交通按鈕與指令', () => {
  const step = transitStep({ lat: 25.093612345, lng: 121.526298765, name: '國立故宮博物院正館與至善園一日遊集合點' });
  assert(encodeOutingStep(step).length <= 300);
  assert(isOutingStep(step));
  assertEquals(isOutingStep({ s: 'tr', p: [999, 1], n: 'x' }), false);
  assertEquals(parseText('附近交通', D), { type: 'transit' });
  assertEquals(parseText('YouBike', D), { type: 'transit' });
});

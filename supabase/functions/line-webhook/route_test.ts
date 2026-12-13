// 多站自動排順序＋順路推薦的單元測試
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import { directionsUrl, extraText, legMinutes, onTheWay, orderStops, routeKm } from './route.ts';

// 同一條緯線上往東每格約 1 公里
const at = (km: number, north = 0) => ({ lat: 25.05 + north / 111, lng: 121.5 + km / 100.8 });
const stop = (name: string, km: number, pin?: 'first' | 'last') => ({ item: name, at: at(km), pin });

Deno.test('排成最短：一條線上亂給的順序會排回去', () => {
  const { stops, km } = orderStops([stop('C', 2), stop('A', 0), stop('D', 3), stop('B', 1)]);
  const names = stops.map((s) => s.item).join('');
  assert.ok(names === 'ABCD' || names === 'DCBA');
  assert.ok(Math.abs(km - 3 * 1.3) < 0.1);
});

Deno.test('有起點：從離起點近的那頭開始', () => {
  const { stops } = orderStops([stop('C', 2), stop('A', 0), stop('B', 1)], at(-1));
  assert.deepEqual(stops.map((s) => s.item), ['A', 'B', 'C']);
});

Deno.test('晚餐固定最後，其他照最短', () => {
  const { stops } = orderStops([stop('晚餐', 0, 'last'), stop('B', 1), stop('C', 2)]);
  assert.equal(stops.at(-1)!.item, '晚餐');
  assert.deepEqual(stops.map((s) => s.item), ['C', 'B', '晚餐']);
});

Deno.test('站多時用近似解，結果不比原順序長', () => {
  const many = Array.from({ length: 10 }, (_, i) => stop(`P${i}`, (i * 7) % 10));
  const before = routeKm(many);
  const { km } = orderStops(many);
  assert.ok(km <= before);
  assert.ok(Math.abs(km - 9 * 1.3) < 0.2);
});

Deno.test('順路推薦：路上的會推、遠的不推，插在對的位置', () => {
  const route = [at(0), at(2), at(4)];
  const cands = [
    { id: 1, ...at(1, 0.1) }, // 第一段中間，多繞很少
    { id: 2, ...at(3, 3) }, // 北邊 3 公里，太遠
    { id: 3, ...at(2.5, 0.05) },
  ];
  const found = onTheWay(route, cands);
  assert.deepEqual(found.map((d) => d.place.id).sort(), [1, 3]);
  assert.equal(found.find((d) => d.place.id === 1)!.after, 1);
  assert.equal(found.find((d) => d.place.id === 3)!.after, 2);
  assert.ok(found.every((d) => d.extraKm < 0.5));
});

Deno.test('順路推薦：同樣近的，分數高的先；排除已在行程的', () => {
  const route = [at(0), at(2)];
  const cands = [{ id: 1, ...at(1, 0.05) }, { id: 2, ...at(1.1, 0.05) }, { id: 3, ...at(0.9, 0.05) }];
  const found = onTheWay(route, cands, { score: (p) => (p.id === 2 ? 1 : 0), exclude: new Set([3]) });
  assert.deepEqual(found.map((d) => d.place.id), [2, 1]);
});

Deno.test('交通時間、文字、地圖網址', () => {
  assert.equal(legMinutes(0.5), 8);
  assert.equal(legMinutes(5), 25);
  assert.equal(extraText(0.34), '多繞 300 公尺');
  assert.equal(extraText(1.26), '多繞 1.3 公里');
  const url = directionsUrl([at(0), at(1), at(2)], true)!;
  assert.match(url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/);
  assert.match(url, /waypoints=/);
  assert.match(url, /travelmode=walking/);
  assert.equal(directionsUrl([at(0)]), null);
});

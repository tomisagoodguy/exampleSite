/**
 * 懶人包「🚶 散步路線」與「🌆 下班散步」純函式檢查（不連網路、不碰資料庫）。
 *
 * 執行：npx -y tsx scripts/check-walk-guides.ts
 */
import { isAfterWorkWalkGuide, isWalkGuide, type WalkGuideLike } from '../src/apps/adventure-map/data';
import type { PlaceEntry } from '../src/shared/types';

let passed = 0;
const failures: string[] = [];

function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) passed++;
  else failures.push(`✗ ${name}\n    預期 ${e}\n    實際 ${a}`);
}

function place(id: number, overrides: Partial<PlaceEntry>): PlaceEntry {
  return {
    id,
    name: `地點 ${id}`,
    category: 'cafe',
    region: 'north',
    area: '台北市大安區',
    mrt_station: '忠孝新生站',
    lat: 25.042,
    lng: 121.533,
    is_indoor: true,
    status: 'idea',
    liked_by: [],
    ...overrides,
  } as PlaceEntry;
}

function guide(overrides: Partial<WalkGuideLike>): WalkGuideLike {
  return {
    title: '青田街昭和老宅靜巷半日散步',
    duration: 'half',
    scenes: ['city'],
    trip_key: null,
    stops: [{ place_id: 1 }, { place_id: 2 }, { place_id: 3 }],
    ...overrides,
  };
}

const places = new Map<number, PlaceEntry>([
  // 台北大安區捷運沿線（約 0.3 km 間隔）
  [1, place(1, { lat: 25.0285, lng: 121.5315 })],
  [2, place(2, { lat: 25.0265, lng: 121.5322 })],
  [3, place(3, { lat: 25.0250, lng: 121.5330 })],
  // 距離第 3 站約 2.5 km（超過單段 1.5 km）
  [4, place(4, { lat: 25.0475, lng: 121.5330 })],
  // 嘉義市區（非北北基，但兩站距離近約 0.4 km）
  [10, place(10, { region: 'central_south', area: '嘉義市東區', mrt_station: null, lat: 23.4835, lng: 120.4535 })],
  [11, place(11, { region: 'central_south', area: '嘉義市東區', mrt_station: null, lat: 23.4865, lng: 120.4555 })],
  // 陽明山 scenery（在台北市但無捷運站、category=scenery → ideaTier = 'weekend'）
  [20, place(20, { region: 'north', area: '台北市士林區', mrt_station: null, category: 'scenery', lat: 25.1645, lng: 121.5475 })],
  [21, place(21, { region: 'north', area: '台北市士林區', mrt_station: null, category: 'scenery', lat: 25.1680, lng: 121.5495 })],
  // 連續 6 站每段 1.1 km（總步距 5.5 km > 5 km）
  [30, place(30, { lat: 25.000, lng: 121.530 })],
  [31, place(31, { lat: 25.010, lng: 121.530 })],
  [32, place(32, { lat: 25.020, lng: 121.530 })],
  [33, place(33, { lat: 25.030, lng: 121.530 })],
  [34, place(34, { lat: 25.040, lng: 121.530 })],
  [35, place(35, { lat: 25.050, lng: 121.530 })],
]);

// 1. 台北捷運半日短程散步 → 兩者皆符合
const tpHalf = guide({});
check('台北半日捷運散步 isWalkGuide', isWalkGuide(tpHalf, places), true);
check('台北半日捷運散步 isAfterWorkWalkGuide', isAfterWorkWalkGuide(tpHalf, places), true);

// 2. 台北捷運一日短程散步 → 屬散步路線，但不屬下班散步
const tpDay = guide({ duration: 'day', title: '大稻埕抹茶選物一日散步' });
check('台北一日散步 isWalkGuide', isWalkGuide(tpDay, places), true);
check('台北一日散步 isAfterWorkWalkGuide', isAfterWorkWalkGuide(tpDay, places), false);

// 3. 外縣市半日短程散步 → 屬散步路線，但不屬下班散步
const chiayiHalf = guide({ title: '嘉義市區檜木聚落半日散步', stops: [{ place_id: 10 }, { place_id: 11 }] });
check('嘉義半日散步 isWalkGuide', isWalkGuide(chiayiHalf, places), true);
check('嘉義半日散步 isAfterWorkWalkGuide', isAfterWorkWalkGuide(chiayiHalf, places), false);

// 4. 中間穿插無固定地點的站（place_id: null）不影響判斷
const withNullStop = guide({ stops: [{ place_id: null }, { place_id: 1 }, { place_id: null }, { place_id: 2 }] });
check('含 null 站仍正確判斷散步', isWalkGuide(withNullStop, places), true);
check('含 null 站仍正確判斷下班散步', isAfterWorkWalkGuide(withNullStop, places), true);

// 5. 單段超過 1.5 km → 不算散步
const tooFarLeg = guide({ stops: [{ place_id: 1 }, { place_id: 3 }, { place_id: 4 }] });
check('單段 >1.5km 非散步', isWalkGuide(tooFarLeg, places), false);
check('單段 >1.5km 非下班散步', isAfterWorkWalkGuide(tooFarLeg, places), false);

// 6. 總步距超過 5 km → 不算散步
const tooLongTotal = guide({
  stops: [{ place_id: 30 }, { place_id: 31 }, { place_id: 32 }, { place_id: 33 }, { place_id: 34 }, { place_id: 35 }],
});
check('總步距 >5km 非散步', isWalkGuide(tooLongTotal, places), false);

// 7. 只有 1 站有座標 → 不算路線
const singleStop = guide({ stops: [{ place_id: 1 }] });
check('單站不算散步路線', isWalkGuide(singleStop, places), false);

// 8. 多日旅行（trip_key 或 duration='multi'）→ 排除
check('trip_key 多日排除', isWalkGuide(guide({ trip_key: 'tainan-3d' }), places), false);
check('duration=multi 排除', isWalkGuide(guide({ duration: 'multi' }), places), false);

// 9. 非散步活動標題（登山縱走、浮潛、泛舟）→ 排除
check('登山縱走排除', isWalkGuide(guide({ title: '平溪孝子山・慈母峰縱走' }), places), false);
check('浮潛排除', isWalkGuide(guide({ title: '卯澳灣浮潛＋漁村散步' }), places), false);

// 10. 純山區且標題沒寫散步 → 排除；若標題明確寫散步（如陽明山秋芒散步）→ 算散步但不算下班散步
const pureMountain = guide({ title: '文山親山步道 2 選', scenes: ['mountain'], stops: [{ place_id: 20 }, { place_id: 21 }] });
check('純山區無散步字樣排除', isWalkGuide(pureMountain, places), false);

const yangmingWalk = guide({ title: '陽明山秋芒散步', scenes: ['mountain'], stops: [{ place_id: 20 }, { place_id: 21 }] });
check('陽明山秋芒散步 isWalkGuide', isWalkGuide(yangmingWalk, places), true);
check('陽明山 scenery 非下班散步', isAfterWorkWalkGuide(yangmingWalk, places), false);

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`✓ ${passed} 項通過`);

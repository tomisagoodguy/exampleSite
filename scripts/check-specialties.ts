// 縣市名產清單檢查：npx -y tsx scripts/check-specialties.ts
import assert from 'node:assert/strict';
import { COUNTY_SPECIALTIES, specialtyMapUrl } from '../src/apps/adventure-map/specialties';
import { TAIWAN_COUNTIES } from '../src/apps/adventure-map/taiwan-shape';

// 鍵要跟地圖的縣市名完全一樣，不能多也不能少
assert.deepEqual(Object.keys(COUNTY_SPECIALTIES).sort(), [...new Set(TAIWAN_COUNTIES.map((c) => c.name))].sort());

for (const [county, items] of Object.entries(COUNTY_SPECIALTIES)) {
  assert.ok(items.length >= 3 && items.length <= 4, `${county} 要有 3 到 4 樣，現在 ${items.length} 樣`);
  assert.equal(new Set(items).size, items.length, `${county} 有重複`);
}

// spectra-scenario: county-map-picker / Selecting a county / search link
const url = new URL(specialtyMapUrl('台南市', '牛肉湯'));
assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/search/');
assert.equal(url.searchParams.get('query'), '台南市 牛肉湯');

console.log('✓ 22 縣市名產齊全');

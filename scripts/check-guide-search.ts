import assert from 'node:assert/strict';
import { matchGuideSearch, type SearchableGuide } from '../src/apps/adventure-map/data';
import type { PlaceEntry } from '../src/shared/types';

const places = new Map<number, PlaceEntry>([
  [
    1,
    {
      id: 1,
      name: '迪化街老宅咖啡',
      category: 'cafe',
      lat: 25.055,
      lng: 121.51,
      status: 'idea',
      area: '臺北市大同區',
      address: '台北市大同區迪化街一段100號',
      mrt_station: '北門站',
    },
  ],
  [
    2,
    {
      id: 2,
      name: '大稻埕碼頭',
      category: 'scenery',
      lat: 25.056,
      lng: 121.508,
      status: 'idea',
      area: '臺北市大同區',
      address: '台北市大同區民生西路底',
      mrt_station: '大橋頭站',
    },
  ],
]);

const guide: SearchableGuide = {
  title: '大稻埕午後慢走',
  summary: '避開正午酷熱，先喝手沖再去河岸看夕陽',
  region: '台北',
  source: 'picnicstory.tw',
  tags: ['散步', '老宅'],
  stops: [
    {
      place_id: 1,
      label: '老宅手沖咖啡',
      must_try: '肉桂捲與西西里咖啡',
      tip: '週二公休，建議下午兩點前到',
      transit: '北門站步行 8 分鐘',
    },
    {
      place_id: 2,
      label: '河岸貨櫃市集',
      must_try: null,
      tip: '五點半看夕陽最美',
      transit: '步行 6 分鐘',
    },
  ],
};

// 空查詢一律通過
assert.equal(matchGuideSearch(guide, '', places), true);
assert.equal(matchGuideSearch(guide, '   　 ', places), true);

// 單一欄位：標題、地區、地點 area、捷運站、必吃、提醒、標籤
assert.equal(matchGuideSearch(guide, '大稻埕', places), true);
assert.equal(matchGuideSearch(guide, '台北', places), true);
assert.equal(matchGuideSearch(guide, '臺北', places), true); // 台／臺通用
assert.equal(matchGuideSearch(guide, '大同區', places), true);
assert.equal(matchGuideSearch(guide, '北門站', places), true);
assert.equal(matchGuideSearch(guide, '大橋頭', places), true);
assert.equal(matchGuideSearch(guide, '肉桂捲', places), true);
assert.equal(matchGuideSearch(guide, '夕陽', places), true);

// 多關鍵字 AND（半形＋全形空白）
assert.equal(matchGuideSearch(guide, '台北 咖啡 夕陽', places), true);
assert.equal(matchGuideSearch(guide, '大同區　肉桂捲', places), true);
assert.equal(matchGuideSearch(guide, '台北 台南', places), false);
assert.equal(matchGuideSearch(guide, '高雄', places), false);

console.log('✓ check-guide-search passed');

import { assert, assertEquals } from 'jsr:@std/assert@1';
import { badgeLine, matchListed, nearest, nearLine, type ListedShop } from '../../functions/line-webhook/foodlists.ts';
import { detailText } from '../../functions/line-webhook/cards.ts';
import { parseText } from '../../functions/line-webhook/parse.ts';

const shop = (name: string, lat: number, lng: number, rank: number, badges: string[]): ListedShop => ({
  name, lat, lng, rank, badges, address: null, area: null, dishes: null, food_kinds: ['chinese'],
});

const ahming = shop('阿明豬心冬粉', 22.6212, 120.2871, 75, ['🍽️ 必比登', '🥣 500碗 2 碗']);
const haili = shop('HAILI', 22.6225, 120.2938, 85, ['🌟 米其林一星']);

Deno.test('名單店比對：150 公尺內店名像才算，分店名也算', () => {
  assertEquals(matchListed([ahming, haili], '阿明豬心冬粉', { lat: 22.6213, lng: 120.2872 })?.name, '阿明豬心冬粉');
  assertEquals(matchListed([ahming], '阿明豬心冬粉 鹽埕店', { lat: 22.6212, lng: 120.2871 })?.name, '阿明豬心冬粉');
  assertEquals(matchListed([ahming], '阿明豬心冬粉', { lat: 22.64, lng: 120.30 }), null);
  assertEquals(matchListed([ahming], '鴨肉飯', { lat: 22.6212, lng: 120.2871 }), null);
});

Deno.test('附近名單：範圍內名氣高的先、同一家不重複', () => {
  const near = nearest([ahming, haili], { lat: 22.6218, lng: 120.2900 }, 1, 5);
  assertEquals(near.map((x) => x.shop.name), ['HAILI', '阿明豬心冬粉']);
  assertEquals(nearest([ahming, haili], { lat: 25.0, lng: 121.5 }, 1, 5).length, 0);
  assertEquals(badgeLine(ahming.badges, 1), '🍽️ 必比登');
  assert(nearLine(near.slice(0, 1)).startsWith('🍜 附近名單：HAILI（米其林一星）'));
});

Deno.test('「📖 詳細」每站加附近名單一行', () => {
  const guide = {
    id: 1, title: '鹽埕散步', summary: null, duration: 'half', region: null, seasons: null, scenes: null, trip_key: null,
    stops: [{ seq: 1, label: '駁二', time_text: '10:00', transit: null, tip: null, must_try: null, cost: null, place: null }],
  };
  const text = detailText(guide, true, new Set(), new Map([[0, nearest([ahming], ahming, 1, 1)]]));
  assert(text.includes('🍜 附近名單：阿明豬心冬粉（必比登）'));
  assert(text.includes('800 公尺內'));
  assert(!detailText(guide).includes('🍜'));
});

Deno.test('「附近名店」指令', () => {
  for (const t of ['附近名店', '名店', '名單美食']) assertEquals(parseText(t, '2026-12-14')?.type, 'food_lists');
});

Deno.test('直接點名單：米其林、必比登、500碗', () => {
  assertEquals(parseText('米其林', '2026-12-14'), { type: 'food_list', list: 'michelin' });
  assertEquals(parseText('附近必比登', '2026-12-14'), { type: 'food_list', list: 'bib' });
  assertEquals(parseText('500碗', '2026-12-14'), { type: 'food_list', list: 'bowl500' });
  assertEquals(parseText('500甜', '2026-12-14'), { type: 'food_list', list: 'sweet500' });
});

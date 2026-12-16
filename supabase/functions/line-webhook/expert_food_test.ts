import { assert, assertEquals } from 'jsr:@std/assert@1';
import { blindFoodMessage, foodMenu, foodMessage, listMenu } from './cards.ts';
import { decodePendingFood, encodePendingFood, pickNearListed, type FoodResult, type FoodStep, type Restaurant } from './food.ts';
import type { ListedShop } from './foodlists.ts';
import { isListPick, listInfo, resolveWhen } from './foodrules.ts';
import { isOutingStep } from './outing.ts';
import { parseText } from './parse.ts';
import { webFoodReply, webFoodStep } from './webfood.ts';

/** 台北時間 → Date */
const tpe = (iso: string) => new Date(`${iso}+08:00`);
const noon = tpe('2026-12-16T12:05:00');
const at = { lat: 25.0936, lng: 121.5262 };

const shop = (name: string, dLat: number, rank: number, badges: string[], kinds: string[], id: number): ListedShop => ({
  id, name, lat: at.lat + dLat, lng: at.lng, rank, badges, address: null, area: null, dishes: null, food_kinds: kinds, list_keys: [],
});

const restaurant = (name: string, listRank = 0): Restaurant => ({
  name, type: '咖啡廳', price: '$200–400', rating: 4.5, reviews: 300, km: 0.3,
  hours: { state: 'open', spans: [[600, 1260]] }, fit: { fit: 'open', closesAt: 1260 },
  saved: false, inDatingMap: false, googleLists: [], listBadges: listRank ? ['🍽️ 必比登'] : [], listRank,
  url: 'https://www.google.com/maps/search/?api=1&query=x',
});

const deep = (v: unknown): string => JSON.stringify(v);

Deno.test('專家說好吃的：一個代號、文字指令、待定位、按鈕都認得', () => {
  assert(isListPick('expert'));
  assert(isListPick('michelin'));
  assert(!isListPick('nope'));
  assertEquals(listInfo('expert'), { label: '🏅 專家說好吃的', short: '專家推薦', url: null });
  for (const t of ['專家推薦', '專家說好吃的', '附近專家名單', '找專家推薦']) {
    assertEquals(parseText(t, '2026-12-16'), { type: 'food_list', list: 'expert' }, t);
  }
  // 原本一份一份的指令照舊
  assertEquals(parseText('米其林', '2026-12-16'), { type: 'food_list', list: 'michelin' });
  const raw = encodePendingFood({ mode: 'list', list: 'expert' })!;
  assert(raw.length <= 20);
  assertEquals(decodePendingFood(raw), { mode: 'list', list: 'expert' });
  assert(isOutingStep({ s: 'food', c: 'cafe', p: [25.09, 121.52], n: '士林站', o: 0, l: 'expert' }));
  assertEquals(webFoodStep({ lat: 25.09, lng: 121.52, list: 'expert' }), { s: 'food', c: 'cafe', p: [25.09, 121.52], n: '目前位置', o: 0, l: 'expert' });
});

Deno.test('找吃的選單：名單只剩一顆「專家說好吃的」，按下去直接找', () => {
  const menu = deep(foodMenu({ p: [at.lat, at.lng], n: '士林站' }, { now: noon }));
  assert(menu.includes('🏅 專家說好吃的'));
  assert(!menu.includes('米其林・名單'));
  assert(menu.includes('\\"l\\":\\"expert\\"'));
  // 「只看一份名單」還在：最上面是六份一起，下面六份
  const lists = deep(listMenu({ c: 'cafe', p: [at.lat, at.lng], n: '士林站' }, noon));
  assert(lists.includes('🏅 專家說好吃的（全部）'));
  assert(lists.includes('🌟 米其林'));
});

Deno.test('附近專家名單：1 公里內、沒列過的、同類先', () => {
  const listed = [
    shop('遠的米其林', 0.02, 95, ['🌟 米其林一星'], ['japanese'], 1), // 約 2.2 公里
    shop('必比登麵店', 0.005, 70, ['🍽️ 必比登'], ['snack'], 2),
    shop('500甜咖啡', 0.004, 40, ['🍰 500甜'], ['cafe'], 3),
    shop('已經列出來的店', 0.001, 80, ['🥣 500碗'], ['cafe'], 4),
  ];
  const picks = pickNearListed(listed, [{ name: '已經列出來的店', listRank: 80 }], 'cafe', at);
  assertEquals(picks.map((x) => x.shop.name), ['500甜咖啡', '必比登麵店']);
});

Deno.test('找吃的結果卡片下面列附近的專家名單店，網頁回同一份', () => {
  const step: FoodStep = { s: 'food', c: 'cafe', p: [at.lat, at.lng], n: '士林站', o: 0 };
  const result: FoodResult = {
    items: [restaurant('一般咖啡廳')],
    date: '2026-12-16', today: true, when: resolveWhen(noon), todayDate: '2026-12-16',
    next: 0, total: 1, notice: null,
    nearListed: [
      { name: '必比登麵店', badge: '🍽️ 必比登', km: 0.55, hours: '🟢 現在有開・11:00–20:00', url: 'https://www.google.com/maps/search/?api=1&query=a' },
      { name: '500甜咖啡', badge: '🍰 500甜', km: 0.44, hours: null, url: 'https://www.google.com/maps/search/?api=1&query=b' },
    ],
  };
  const card = deep(foodMessage(step, result));
  assert(card.includes('附近 1 公里也有專家說好吃的'));
  assert(card.includes('必比登麵店'));
  assert(card.includes('550 公尺・🟢 現在有開'));
  assert(card.includes('沒寫營業時間的是還沒查過'));
  // 沒找到有開的一般店，也照樣告訴名單店
  assert(deep(foodMessage(step, { ...result, items: [], total: 0 })).includes('必比登麵店'));
  const web = webFoodReply(step, result);
  assertEquals(web.nearListed.map((x) => x.name), ['必比登麵店', '500甜咖啡']);
  assertEquals(web.list, null);
  // 沒有附近名單店就不多一段
  assert(!deep(foodMessage(step, { ...result, nearListed: [] })).includes('專家說好吃的'));
});

Deno.test('專家推薦的結果：可以改成只看一份，沒有單一整理頁', () => {
  const step: FoodStep = { s: 'food', c: 'cafe', p: [at.lat, at.lng], n: '士林站', o: 0, l: 'expert' };
  const result: FoodResult = {
    items: [restaurant('必比登麵店', 70)],
    date: '2026-12-16', today: true, when: resolveWhen(noon), todayDate: '2026-12-16',
    list: 'expert', next: 0, total: 1, notice: null, nearListed: [],
  };
  const card = deep(foodMessage(step, result));
  assert(card.includes('🏅 專家說好吃的'));
  assert(card.includes('🏅 只看一份名單'));
  assert(!card.includes('📖 整份'));
  assertEquals(webFoodReply(step, result).list, { key: 'expert', label: '🏅 專家說好吃的', url: null });
  // 單一份名單照舊有整理頁與「換名單」
  const bib = deep(foodMessage({ ...step, l: 'bib' }, { ...result, list: 'bib' }));
  assert(bib.includes('📖 整份必比登名單'));
  assert(bib.includes('🏅 換名單'));
});

Deno.test('盲抽卡片附一行附近的專家名單店', () => {
  const card = deep(
    blindFoodMessage(
      { s: 'blind', c: 'cafe', p: [at.lat, at.lng], n: '士林站', o: 0 },
      {
        item: restaurant('一般咖啡廳'), kind: 'cafe', date: '2026-12-16', today: true, when: resolveWhen(noon), todayDate: '2026-12-16',
        next: 0, total: 1, notice: null,
        nearListed: [{ name: '必比登麵店', badge: '🍽️ 必比登', km: 0.3, hours: null, url: 'https://www.google.com/maps/search/?api=1&query=a' }],
      },
      noon
    )
  );
  assert(card.includes('🏅 附近也有專家名單：必比登麵店（必比登）300 公尺'));
});

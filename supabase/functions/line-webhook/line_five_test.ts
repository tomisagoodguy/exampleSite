// 轉傳收藏、附近有什麼、照片打卡、群組、圖文選單的單元測試（change: line-five）
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import { areaFromAddress, classifyLink, decide, extractLinks, parseMapsUrl, searchQueryOf, titleToQuery, type LinkCandidate } from './linkparse.ts';
import { nearbyPicks, nearbyText, type NearListed, type NearPlace } from './nearby.ts';
import { readExif } from './exif.ts';
import { pickCheckin, photoDate, type CheckinPlace } from './checkin.ts';
import { parseGroup } from './group.ts';
import { cells, cleanLiffId, imageUrl, richMenuBody } from './richmenu.ts';
import { parseText } from './parse.ts';

Deno.test('連結分類：地圖、短網址、IG、部落格；影片和購物不收', () => {
  assert.equal(classifyLink('https://www.google.com/maps/place/%E9%BC%8E%E6%B3%B0%E8%B1%90/@25.03,121.52,17z'), 'maps');
  assert.equal(classifyLink('https://maps.app.goo.gl/AbCdEf123'), 'maps_short');
  assert.equal(classifyLink('https://www.instagram.com/p/Cxyz123/'), 'instagram');
  assert.equal(classifyLink('https://someblog.tw/2026/12/cafe'), 'web');
  assert.equal(classifyLink('https://youtu.be/abc'), null);
  assert.equal(classifyLink('https://shopee.tw/item/1'), null);
  assert.deepEqual(extractLinks('看這間 https://maps.app.goo.gl/AbCdEf123 好像不錯').map((l) => l.kind), ['maps_short']);
  assert.deepEqual(extractLinks('午餐 120'), []);
});

Deno.test('Google 地圖網址：店名＋座標，pin 優先於畫面中心', () => {
  const info = parseMapsUrl('https://www.google.com/maps/place/%E9%BC%8E%E6%B3%B0%E8%B1%90+%E4%BF%A1%E7%BE%A9%E5%BA%97/@25.0330,121.5300,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d25.0336!4d121.5299');
  assert.equal(info.name, '鼎泰豐 信義店');
  assert.equal(info.lat, 25.0336);
  assert.equal(info.lng, 121.5299);
  assert.equal(searchQueryOf('https://www.google.com/search?q=%E9%98%BF%E5%AE%97%E9%BA%B5%E7%B7%9A'), '阿宗麵線');
});

Deno.test('文章標題轉搜尋字：去掉網站名稱、hashtag、emoji', () => {
  assert.equal(titleToQuery('阿宗麵線 | 某某美食部落格', 'web'), '阿宗麵線');
  assert.equal(titleToQuery('【台北美食】阿宗麵線｜西門町必吃 - 某某部落格', 'web'), '阿宗麵線');
  const ig = titleToQuery('小黃 on Instagram: "士林夜市 豪大雞排 🍗 #台北美食"', 'instagram');
  assert.ok(ig && ig.includes('豪大雞排'), String(ig));
});

const cand = (name: string, lat = 25.03, lng = 121.5): LinkCandidate => ({ name, lat, lng, address: '台北市大安區', category: 'food', badges: [] });

Deno.test('判斷有沒有把握：地圖直接存，搜尋只有一個名稱吻合才存', () => {
  assert.equal(decide('maps', [cand('鼎泰豐')], null).sure?.name, '鼎泰豐');
  assert.equal(decide('search', [cand('阿宗麵線')], '阿宗麵線').sure?.name, '阿宗麵線');
  const many = decide('search', [cand('咖啡A'), cand('咖啡B'), cand('咖啡C'), cand('咖啡D')], '台北咖啡廳推薦');
  assert.equal(many.sure, null);
  assert.equal(many.options.length, 3);
  assert.equal(areaFromAddress('106台北市大安區忠孝東路'), '台北市大安區');
  assert.equal(areaFromAddress('臺南市中西區民族路'), '台南市中西區');
});

Deno.test('附近有什麼：名單店太少就放大範圍，去過的不列在清單', () => {
  const at = { lat: 25.0478, lng: 121.5170 };
  const listed: NearListed[] = [
    { name: '近的店', lat: 25.048, lng: 121.518, address: null, badges: ['🏅 必比登'], dishes: null, rank: 5 },
    { name: '遠的店', lat: 25.08, lng: 121.55, address: null, badges: ['⭐ 米其林'], dishes: null, rank: 9 },
  ];
  const places: NearPlace[] = [
    { id: 1, name: '想去的', category: 'food', lat: 25.049, lng: 121.517, status: 'idea' },
    { id: 2, name: '去過的', category: 'food', lat: 25.049, lng: 121.517, status: 'done' },
  ];
  const picks = nearbyPicks(at, { listed, places, guides: [] });
  assert.equal(picks.foodKm, 6);
  assert.equal(picks.food.length, 2);
  assert.deepEqual(picks.wish.map((w) => w.item.name), ['想去的']);
  assert.equal(picks.doneCount, 1);
  assert.ok(nearbyText('台北車站', picks).includes('想去的'));
});

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/4QC6RXhpZgAATU0AKgAAAAgAAodpAAQAAAABAAAAJoglAAQAAAABAAAATAAAAAAAAZADAAIAAAAUAAAAOAAAAAAyMDI2OjEyOjE0IDE1OjMwOjEyAAAEAAEAAgAAAAJOAAAAAAIABQAAAAMAAACCAAMAAgAAAAJFAAAAAAQABQAAAAMAAACaAAAAAAAAABkAAAABAAAABQAAAAEAAAAYAAAAAQAAAHkAAAABAAAAHwAAAAEAAAAeAAAAAf/bAEMACAYGBwYFCAcHBwkJCAoMFA0MCwsMGRITDxQdGh8eHRocHCAkLicgIiwjHBwoNyksMDE0NDQfJzk9ODI8LjM0Mv/bAEMBCQkJDAsMGA0NGDIhHCEyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMv/AABEIAAgACAMBIgACEQEDEQH/xAAfAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoWFxgZGiUmJygpKjQ1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4eLj5OXm5+jp6vHy8/T19vf4+fr/xAAfAQADAQEBAQEBAQEBAAAAAAAAAQIDBAUGBwgJCgv/xAC1EQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/AI6KKK+aPsD/2Q==';

Deno.test('EXIF：讀出拍攝時間和 GPS；不是 JPEG 回空', () => {
  const bytes = Uint8Array.from(atob(JPEG), (c) => c.charCodeAt(0));
  const info = readExif(bytes);
  assert.equal(info.takenAt, '2026-12-14T15:30:12');
  assert.equal(info.lat, 25.09);
  assert.equal(info.lng, 121.525);
  assert.equal(photoDate(info.takenAt), '2026-12-14');
  assert.deepEqual(readExif(new Uint8Array([1, 2, 3])), { takenAt: null, lat: null, lng: null });
});

const place = (id: number, name: string, lat: number, lng: number, extra: Partial<CheckinPlace> = {}): CheckinPlace =>
  ({ id, name, category: 'sight', status: 'idea', lat, lng, visit_date: null, ...extra });

Deno.test('照片打卡：GPS 150 公尺內只有一個才直接打卡，否則列候選；沒位置就看當天行程', () => {
  const a = place(1, '象山', 25.0271, 121.5707);
  const b = place(2, '隔壁步道', 25.0275, 121.5709);
  const far = place(3, '淡水', 25.17, 121.44, { status: 'confirmed', visit_date: '2026-12-14' });
  const gps = { lat: 25.0271, lng: 121.5707 };
  assert.equal(pickCheckin([a, far], { gps, date: '2026-12-14' }).sure?.id, 1);
  const two = pickCheckin([a, b, far], { gps, date: '2026-12-14' });
  assert.equal(two.sure, null);
  assert.deepEqual(two.options.map((p) => p.id), [1, 2, 3]);
  const plan = pickCheckin([a, far], { date: '2026-12-14' });
  assert.equal(plan.basis, 'plan');
  assert.deepEqual(plan.options.map((p) => p.id), [3]);
  // 近期分享的位置不一定是拍照的地方，只當候選
  const near = pickCheckin([a], { near: gps, date: '2026-12-15' });
  assert.equal(near.sure, null);
  assert.equal(near.basis, 'near');
  assert.equal(pickCheckin([place(4, '已去過', 25.0271, 121.5707, { status: 'done' })], { gps, date: '2026-12-14' }).basis, 'none');
});

Deno.test('群組設定與新指令', () => {
  assert.equal(parseGroup({ id: 'C' + 'a'.repeat(32), by: '阿康', at: '2026-12-15T00:00:00Z' })?.by, '阿康');
  assert.equal(parseGroup({ id: 'U123' }), null);
  assert.equal(parseGroup(null), null);
  assert.equal(parseText('綁定群組', '2026-12-15')?.type, 'group_bind');
  assert.equal(parseText('附近有什麼', '2026-12-15')?.type, 'nearby');
  assert.equal(parseText('打卡', '2026-12-15')?.type, 'checkin_ask');
  assert.equal(parseText('打卡 象山', '2026-12-15')?.type, 'wish');
});

Deno.test('圖文選單：10 格鋪滿 2500x1686，保留原本記帳六格，圖片只讀指定 commit', () => {
  const menu = richMenuBody('1234567890-abcdefgh');
  assert.equal(menu.areas.length, 10);
  const area = menu.areas.reduce((sum, a) => sum + a.bounds.width * a.bounds.height, 0);
  assert.equal(area, 2500 * 1686);
  assert.ok(menu.areas.every((a) => a.bounds.x + a.bounds.width <= 2500 && a.bounds.y + a.bounds.height <= 1686));
  assert.ok(menu.areas.every((a) => a.action.label.length <= 20));
  const labels = cells('X').map((c) => c.label);
  for (const old of ['記一筆', '帳本', '去哪玩', '找吃的', '餘額', '復原']) assert.ok(labels.includes(old), old);
  const book = menu.areas[1].action;
  assert.equal(book.type === 'uri' && book.uri, 'https://liff.line.me/1234567890-abcdefgh?view=book');
  // 送出的文字都要是 bot 認得的指令
  for (const c of cells('X')) if (c.action.type === 'message') assert.ok(parseText(c.action.text, '2026-12-15'), c.label);
  assert.ok(imageUrl('main'));
  assert.ok(imageUrl('f2e6c7b'));
  assert.equal(imageUrl('../../evil'), null);
  // 環境變數多了換行也要能用，網址裡不能有空白
  assert.equal(cleanLiffId(' 1234567890-abcdefgh\n'), '1234567890-abcdefgh');
  assert.equal(cleanLiffId('https://liff.line.me/x'), null);
  assert.equal(cleanLiffId(undefined), null);
  assert.ok(richMenuBody(cleanLiffId('1234567890-abcdefgh\n')!).areas.every((a) => a.action.type !== 'uri' || !/\s/.test(a.action.uri)));
});

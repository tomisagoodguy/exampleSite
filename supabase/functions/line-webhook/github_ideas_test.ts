import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { betterOrder, checkupText, costEstimate, holidayOf, judgeHours, runCheckup, schedule, sunsetMinutes, type CheckPlace } from './checkup.ts';
import { futureDate } from './checkup-date.ts';
import { bestMatch, dayStory, parseRecall } from './recall.ts';
import { dedupKey, NEWS_FEEDS, parseRss, pickNews, splitTitle } from './travelnews.ts';
import { parseText } from './parse.ts';

const place = (id: number, name: string, category: string, lat: number | null, lng: number | null, extra: Partial<CheckPlace> = {}): CheckPlace => ({
  id, name, category, lat, lng, is_indoor: false, stale_reason: null, sort_order: id, ...extra,
});

Deno.test('futureDate：月日、明天、週幾都往後找', () => {
  assertEquals(futureDate('12/20', '2026-12-14'), '2026-12-20');
  assertEquals(futureDate('1/3', '2026-12-14'), '2027-01-03');
  assertEquals(futureDate('明天', '2026-12-14'), '2026-12-15');
  assertEquals(futureDate('週六', '2026-12-14'), '2026-12-19'); // 12/14 是週一
  assertEquals(futureDate('下週六', '2026-12-14'), '2026-12-26');
  assertEquals(futureDate('2/30', '2026-12-14'), null);
  assertEquals(futureDate('淡水', '2026-12-14'), null);
});

Deno.test('parseText：健檢、回憶、旅遊快訊', () => {
  assertEquals(parseText('健檢', '2026-12-14'), { type: 'checkup', date: null });
  assertEquals(parseText('健檢 12/20', '2026-12-14'), { type: 'checkup', date: '2026-12-20' });
  assertEquals(parseText('行程健檢 週六', '2026-12-14'), { type: 'checkup', date: '2026-12-19' });
  assertEquals(parseText('回憶 樂成宮', '2026-12-14'), { type: 'recall', q: '樂成宮' });
  assertEquals(parseText('上次去樂成宮吃了什麼？', '2026-12-14'), { type: 'recall', q: '樂成宮' });
  assertEquals(parseText('樂成宮那天去了哪', '2026-12-14'), { type: 'recall', q: '樂成宮' });
  assertEquals(parseText('一年前的今天', '2026-12-14'), { type: 'year_ago' });
  assertEquals(parseText('國旅優惠', '2026-12-14'), { type: 'travel_news' });
  // 記帳照舊
  assertEquals(parseText('午餐 120', '2026-12-14')?.type, 'draft');
});

Deno.test('judgeHours：公休、已關、要等、待不滿', () => {
  assertEquals(judgeHours('A', 600, 60, { state: 'closed', reason: '公休' }).finding?.severity, 'error');
  assertEquals(judgeHours('A', 1300, 60, { state: 'open', spans: [[660, 1260]] }).finding?.severity, 'error');
  const wait = judgeHours('A', 600, 60, { state: 'open', spans: [[1020, 1440]] });
  assertEquals(wait.wait, 420);
  assertEquals(wait.finding?.severity, 'warn');
  assertEquals(judgeHours('A', 1230, 60, { state: 'open', spans: [[660, 1260]] }).finding?.severity, 'warn');
  assertEquals(judgeHours('A', 700, 60, { state: 'open', spans: [[660, 1260]] }).mark, '✅');
  assertEquals(judgeHours('A', 700, 60, { state: 'unknown' }).finding?.severity, 'unverified');
});

Deno.test('schedule 與 betterOrder：繞路時建議換順序', () => {
  // 士林 → 淡水 → 北投 → 淡水旁：來回繞
  const ps = [
    place(1, '士林夜市', 'food', 25.088, 121.524),
    place(2, '淡水老街', 'walk', 25.170, 121.440),
    place(3, '北投溫泉博物館', 'museum', 25.137, 121.507),
    place(4, '漁人碼頭', 'scenery', 25.183, 121.411),
  ];
  const s = schedule(ps);
  assertEquals(s.rows.length, 4);
  assert(s.rows[1].arrive > s.rows[0].leave);
  const better = betterOrder(ps);
  assert(better);
  assert(better.saveKm >= 2);
});

Deno.test('runCheckup：問題、要注意、沒驗證分開列', () => {
  const ps = [
    place(1, '早午餐店', 'food', 25.05, 121.52),
    place(2, '歇業咖啡', 'cafe', 25.051, 121.521, { stale_reason: 'closed' }),
    place(3, '沒座標的展', 'museum', null, null),
  ];
  const c = runCheckup('2026-12-19', ps, (p) => (p.id === 1 ? { state: 'closed', reason: '公休' } : p.id === 3 ? { state: 'unknown' } : null), null, true);
  const sev = c.findings.map((f) => f.severity);
  assertEquals(sev.filter((s) => s === 'error').length, 2);
  assert(sev.includes('unverified'));
  const text = checkupText(c);
  assertMatch(text, /^🩺 12\/19（六）行程健檢：❌ 2 個問題/);
  assertMatch(text, /❔ 沒驗證/);
});

Deno.test('recall：解析、挑名稱、那天的文字', () => {
  assertEquals(parseRecall('吃了什麼'), null);
  const list = [
    { id: 1, name: '樂成宮旁豆花', visit_date: '2026-10-01' },
    { id: 2, name: '樂成宮', visit_date: '2026-05-01' },
  ];
  assertEquals(bestMatch('樂成宮', list)?.id, 2);
  const lines = dayStory('2026-05-01', [
    { id: 2, name: '樂成宮', category: 'museum', visit_date: '2026-05-01', sort_order: 1, area: null },
    { id: 3, name: '湯棧', category: 'food', visit_date: '2026-05-01', sort_order: 2, area: null },
  ], [{ amount: 980, note: '火鍋', category: 'food', place_id: 3 }, { amount: -50, note: '退款', category: 'food', place_id: null }], 2);
  assertMatch(lines.join('\n'), /樂成宮 ⭐（接著去 湯棧）/);
  assertMatch(lines.join('\n'), /1 筆，共 \$980/);
});

Deno.test('travelnews：解析 RSS、拿掉媒體名、去重、排除出國', () => {
  const now = Date.parse('2026-12-14T00:00:00Z');
  const xml = `<rss><channel>
    <item><title>阿里山小火車&amp;優惠開賣 - 自由時報</title><link>https://news.google.com/a</link><pubDate>Sat, 12 Dec 2026 02:00:00 GMT</pubDate><source url="https://ltn.com.tw">自由時報</source></item>
    <item><title>阿里山小火車 優惠開賣 - 聯合新聞網</title><link>https://news.google.com/b</link><pubDate>Sun, 13 Dec 2026 02:00:00 GMT</pubDate><source url="https://udn.com">聯合新聞網</source></item>
    <item><title>日本機票大促銷 - ETtoday</title><link>https://news.google.com/c</link><pubDate>Sun, 13 Dec 2026 02:00:00 GMT</pubDate><source>ETtoday</source></item>
    <item><title>舊聞 - X</title><link>https://news.google.com/d</link><pubDate>Mon, 01 Dec 2026 02:00:00 GMT</pubDate><source>X</source></item>
  </channel></rss>`;
  const items = parseRss(xml, NEWS_FEEDS[2], now);
  assertEquals(items.length, 2);
  assertEquals(items[0].title, '阿里山小火車&優惠開賣');
  assertEquals(pickNews([items]).length, 1);
  assertEquals(splitTitle('標題 - 媒體', '媒體'), '標題');
  assertEquals(dedupKey('A 1，b！'), 'a1b');
});

Deno.test('sunsetMinutes：台北冬天五點多、夏天六點多日落', () => {
  const winter = sunsetMinutes('2026-12-17', 25.04, 121.56)!;
  const summer = sunsetMinutes('2027-06-21', 25.04, 121.56)!;
  assert(winter >= 17 * 60 && winter <= 17 * 60 + 15, `冬至前後 ${winter}`);
  assert(summer >= 18 * 60 + 40 && summer <= 18 * 60 + 55, `夏至 ${summer}`);
});

Deno.test('holidayOf 與 costEstimate', () => {
  assertEquals(holidayOf('2027-02-06')?.label, '春節連假');
  assertEquals(holidayOf('2027-02-12'), null);
  assertEquals(costEstimate([place(1, '餐廳', 'food', 25, 121), place(2, '步道', 'scenery', 25, 121), place(3, '飯店', 'stay', 25, 121)]), 800);
});

Deno.test('runCheckup：日落、連假、週一博物館、沒排吃的', () => {
  // 2027-02-08 是春節連假的週一；10:00 出發排到傍晚才到觀景台
  const ps = [
    place(1, '美術館', 'museum', 25.04, 121.56, { is_indoor: true }),
    place(2, '老街', 'shop', 25.05, 121.57, { is_indoor: false }),
    place(3, '手作教室', 'diy', 25.05, 121.57, { is_indoor: true }),
    place(4, '咖啡廳', 'cafe', 25.05, 121.57, { is_indoor: true }),
    place(7, '桌遊店', 'diy', 25.05, 121.57, { is_indoor: true }),
    place(5, '山頂觀景台', 'scenery', 25.06, 121.58),
    place(6, '看夜景的平台', 'scenery', 25.06, 121.58),
  ];
  const c = runCheckup('2027-02-08', ps, () => null, null, false);
  const texts = c.findings.map((f) => f.text).join('\n');
  assertMatch(texts, /春節連假.*很多小店過年休息/);
  assertMatch(texts, /週一休館，美術館/);
  assertMatch(texts, /山頂觀景台 預計 .* 日落/);
  assert(!/看夜景的平台 預計/.test(texts), '夜景不提醒日落');
  assertMatch(texts, /中午沒排吃的/);
  assert(c.sunset != null);
  assertMatch(checkupText(c), /🌇 日落 1\d:\d\d・💰 兩人約 2,800 元/);
});

Deno.test('runCheckup：有排吃的就不提醒，短行程不管晚餐', () => {
  const ps = [place(1, '早午餐', 'food', 25.04, 121.56), place(2, '公園', 'walk', 25.041, 121.561)];
  const c = runCheckup('2026-12-22', ps, () => null, null, false);
  assert(!c.findings.some((f) => /沒排吃的/.test(f.text)));
  assert(!c.findings.some((f) => /日落|連假|週一/.test(f.text)));
});

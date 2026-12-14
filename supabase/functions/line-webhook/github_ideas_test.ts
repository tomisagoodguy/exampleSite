import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { betterOrder, checkupText, judgeHours, runCheckup, schedule, type CheckPlace } from './checkup.ts';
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

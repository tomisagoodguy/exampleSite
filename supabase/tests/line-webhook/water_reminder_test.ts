/**
 * 💧 喝水提醒（change: water-reminder）的純邏輯測試，不連網：挑句子、挑貼圖、設定、指令、LINE 剩餘則數。
 * 執行（在 repo 根目錄）：deno test --allow-env --node-modules-dir=none supabase/tests/line-webhook/
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert';
import {
  DAY_LINES,
  DEFAULT_HOURS,
  MORNING_LINES,
  NIGHT_LINES,
  WATER_STICKERS,
  isWaterHour,
  lineRemaining,
  parseWaterCommand,
  parseWaterSettings,
  pickLine,
  pickSticker,
  reminderText,
  statusText,
  taipeiClock,
  waterMessages,
} from '../../functions/line-webhook/water.ts';

const test = (name: string, fn: () => void) => Deno.test(name, fn);

test('一天 13 則句子都不一樣，早上用早安組、晚上用晚安組', () => {
  for (const day of ['2026-12-15', '2026-12-16', '2027-02-28', '2027-03-01']) {
    const lines = DEFAULT_HOURS.map((h) => pickLine(day, h));
    assertEquals(new Set(lines).size, lines.length);
    assert(MORNING_LINES.includes(lines[0]));
    assert(NIGHT_LINES.includes(lines[lines.length - 1]));
    for (const l of lines.slice(1, -1)) assert(DAY_LINES.includes(l));
  }
});

test('隔天同一小時換一句', () => {
  for (const h of DEFAULT_HOURS) assert(pickLine('2026-12-15', h) !== pickLine('2026-12-16', h), `${h} 點`);
});

test('一個禮拜內白天的句子大多都輪得到', () => {
  const used = new Set<string>();
  for (let i = 0; i < 7; i++) {
    const day = new Date(Date.UTC(2026, 11, 15 + i)).toISOString().slice(0, 10);
    for (const h of DEFAULT_HOURS.slice(1, -1)) used.add(pickLine(day, h));
  }
  assert(used.size >= 25, `只用到 ${used.size} 句`);
});

test('貼圖：同一天連續小時不同張，而且都在官方清單裡', () => {
  const stickers = DEFAULT_HOURS.map((h) => pickSticker('2026-12-15', h));
  assertEquals(new Set(stickers.map((s) => s.stickerId)).size, stickers.length);
  for (const s of stickers) assert(WATER_STICKERS.includes(s));
  for (const s of WATER_STICKERS) assert(['11537', '11538', '11539'].includes(s.packageId));
});

test('推播是文字＋貼圖，按鈕掛在貼圖上，喝過會附杯數', () => {
  const text = reminderText('2026-12-15', 14, 3);
  assert(text.includes('今天喝了 3 杯'));
  assert(!reminderText('2026-12-15', 14, 0).includes('杯了'));
  const msgs = waterMessages(text, pickSticker('2026-12-15', 14));
  assertEquals(msgs.map((m) => m.type), ['text', 'sticker']);
  const last = msgs[1];
  assert(last.type === 'sticker' && last.quickReply?.items.length === 2);
  for (const item of last.quickReply!.items) {
    assert(Array.from(item.action.label).length <= 20);
    assert(parseWaterCommand(item.action.text), `按鈕「${item.action.text}」要能被接到`);
  }
});

test('設定：預設誰都不推、10–22 點、保留 40 則；壞資料忽略', () => {
  assertEquals(parseWaterSettings(null), { recipients: [], hours: DEFAULT_HOURS, reserve: 40 });
  assertEquals(parseWaterSettings({ recipients: ['小黃', ' 小黃 ', 3, ''], hours: [22, 10, 25, 10, 1.5], reserve: 10 }), {
    recipients: ['小黃'],
    hours: [10, 22],
    reserve: 10,
  });
  const s = parseWaterSettings({ recipients: ['小黃'] });
  assert(isWaterHour(10, s) && isWaterHour(22, s) && !isWaterHour(9, s) && !isWaterHour(23, s));
});

test('改成少幾個時段時，第一個與最後一個時段仍是早安／晚安', () => {
  const hours = [10, 13, 16, 19];
  assert(MORNING_LINES.includes(pickLine('2026-12-15', 10, hours)));
  assert(NIGHT_LINES.includes(pickLine('2026-12-15', 19, hours)));
  assert(DAY_LINES.includes(pickLine('2026-12-15', 13, hours)));
});

test('台北時間：UTC 02:00 是台北 10 點，UTC 16:30 已經是隔天', () => {
  assertEquals(taipeiClock(new Date('2026-12-15T02:00:05Z')), { day: '2026-12-15', hour: 10 });
  assertEquals(taipeiClock(new Date('2026-12-15T14:00:00Z')), { day: '2026-12-15', hour: 22 });
  assertEquals(taipeiClock(new Date('2026-12-15T16:30:00Z')), { day: '2026-12-16', hour: 0 });
});

test('指令：喝了、先停、開關、查狀態；不相干的字不攔', () => {
  assertEquals(parseWaterCommand('💧 喝了'), { a: 'drank' });
  assertEquals(parseWaterCommand('喝了！'), { a: 'drank' });
  assertEquals(parseWaterCommand('今天先停'), { a: 'snooze' });
  assertEquals(parseWaterCommand('停止喝水提醒'), { a: 'set', on: false, who: 'self' });
  assertEquals(parseWaterCommand('開啟寶寶喝水提醒'), { a: 'set', on: true, who: 'baby' });
  assertEquals(parseWaterCommand('喝水提醒'), { a: 'status' });
  assertEquals(parseWaterCommand('去哪玩'), null);
  assertEquals(parseWaterCommand('喝了一杯珍奶 80'), null);
});

test('LINE 剩餘則數', () => {
  assertEquals(lineRemaining({ type: 'limited', value: 200 }, { totalUsage: 150 }), 50);
  assertEquals(lineRemaining({ type: 'none' }, { totalUsage: 999 }), Infinity);
  assertEquals(lineRemaining(null, { totalUsage: 1 }), null);
  assertEquals(lineRemaining({ type: 'limited', value: 200 }, null), null);
});

test('狀態文字稱寶寶', () => {
  const text = statusText(parseWaterSettings({ recipients: ['小黃'] }), '阿康', 0, false);
  assert(text.includes('寶寶') && !text.includes('小黃'));
  assert(text.includes('10–22 點，共 13 次'));
});

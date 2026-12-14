/**
 * 每日去哪玩推播（change: daily-outing-push）的純邏輯測試，不連資料庫：卡片按鈕、喜歡／收藏步驟、收件人、我的收藏。
 * 執行（在 repo 根目錄）：deno test --allow-env --node-modules-dir=none supabase/tests/line-webhook/
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert';
import { DAILY_WHY, dailyMessage, encodeOutingStep, type Message } from '../../functions/line-webhook/cards.ts';
import { isOutingStep, reactText } from '../../functions/line-webhook/outing.ts';
import { parseRecipients, savedPicks, taipeiDayStart } from '../../functions/line-webhook/daily.ts';
import { parseText } from '../../functions/line-webhook/parse.ts';
import type { Plan } from '../../functions/line-webhook/suggest.ts';

const place = { id: 7, name: '象山步道', category: 'scenery', lat: 25.027, lng: 121.57, is_indoor: false, liked_by: null, status: 'idea' };
const plan = {
  pick: {
    candidate: {
      guide: { id: 42, title: '象山看夕陽', duration: 'half', stops: [{ seq: 1, label: '象山步道', place }] },
      km: 9.3,
      spot: place,
      outdoor: ['象山步道'],
      indoorShare: 0,
      wish: [],
    },
    date: '2026-12-19',
    weather: null,
    notice: null,
  },
  backup: null,
  hours: { on: () => ({ state: 'unknown' }), failure: null },
  originLabel: '士林',
} as unknown as Plan;

/** 卡片 footer 裡所有按鈕的 postback data */
function postbacks(m: Message): string[] {
  const found: string[] = [];
  const walk = (v: unknown) => {
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    const action = o.action as { type?: string; data?: string } | undefined;
    if (action?.type === 'postback' && action.data) found.push(action.data);
    Object.values(o).forEach(walk);
  };
  walk((m as { contents?: unknown }).contents);
  return found;
}

Deno.test('每日推播卡片：喜歡、收藏、就去這條、換一個（看週末）都帶紀錄 id', () => {
  const m = dailyMessage(plan, 99);
  assert(String((m as { altText?: string }).altText).includes('象山看夕陽'));
  const data = postbacks(m);
  const has = (step: Record<string, unknown>) => data.includes(encodeOutingStep(step as never));
  assert(has({ s: 'like', g: 42, d: '2026-12-19', l: 99 }), data.join('\n'));
  assert(has({ s: 'save', g: 42, d: '2026-12-19', l: 99 }));
  assert(has({ s: 'take', g: 42, d: '2026-12-19', l: 99 }));
  assert(JSON.stringify(m).includes(DAILY_WHY));
});

Deno.test('喜歡／收藏步驟：要有懶人包與日期', () => {
  assert(isOutingStep({ s: 'like', g: 42, d: '2026-12-19' }));
  assert(isOutingStep({ s: 'save', g: 42, d: '2026-12-19', l: 3 }));
  assert(!isOutingStep({ s: 'save', g: 42 }));
  assert(!isOutingStep({ s: 'like', g: 0, d: '2026-12-19' }));
  assert(reactText('like', '象山看夕陽').startsWith('❤️'));
  assert(reactText('save', '象山看夕陽').includes('我的收藏'));
});

Deno.test('收件人設定：名字陣列才算，去空白去重', () => {
  assertEquals(parseRecipients(['阿康', ' 小黃 ', '阿康']), ['阿康', '小黃']);
  assertEquals(parseRecipients([]), null);
  assertEquals(parseRecipients('阿康'), null);
  assertEquals(parseRecipients(['阿康', 3]), null);
});

Deno.test('台北今天 00:00', () => {
  assertEquals(taipeiDayStart('2026-12-14'), '2026-12-13T16:00:00.000Z');
});

Deno.test('我的收藏：最多 5 條、排在最近的週末', () => {
  // 2026-12-14（週一）台北中午 → 這週六 12/19
  const now = new Date('2026-12-14T04:15:00Z');
  const picks = savedPicks([1, 2, 2, 3, 4, 5, 6].map((g) => ({ guide_id: g })), now);
  assertEquals(picks.map((p) => p.guide), [1, 2, 3, 4, 5]);
  assert(picks.every((p) => p.date === '2026-12-19'));
  assertEquals(savedPicks([], now), []);
  assertEquals(parseText('我的收藏', '2026-12-14'), { type: 'saved_guides' });
  assertEquals(parseText('收藏的路線', '2026-12-14'), { type: 'saved_guides' });
});

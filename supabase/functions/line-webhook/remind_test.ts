import { assertEquals } from 'jsr:@std/assert@1';
import { buildSummary, parseReminder } from './remind.ts';

const TODAY = '2026-12-11'; // 週五

Deno.test('記 <日期>：以 2026-12-11（週五）為準', () => {
  const due = (text: string) => {
    const c = parseReminder(text, TODAY);
    return c?.type === 'add' ? c.draft.dueOn : c?.type;
  };
  for (const [text, want] of [
    ['記 今天 還書', '2026-12-11'],
    ['記 後天 還書', '2026-12-13'],
    ['記 週五 還書', '2026-12-11'],
    ['記 週一 還書', '2026-12-14'],
    ['記 下週五 還書', '2026-12-18'],
    ['記 12/11 還書', '2026-12-11'],
    ['記 12/10 還書', '2027-12-10'],
    ['記 2/30 還書', 'usage'],
    ['記 還書', 'usage'],
  ]) assertEquals(due(text), want, text);
  assertEquals(parseReminder('記帳', TODAY), null);
});

const summary = (data: Partial<Parameters<typeof buildSummary>[0]>) => {
  const message = buildSummary({ phrase: null, usable_left: 0, reminders: [], ...data }, null, TODAY);
  const contents = message.contents as { body: unknown; footer?: { contents: { action: unknown }[] } };
  return { message, body: JSON.stringify(contents.body), copy: contents.footer?.contents[0].action };
};
const copyOf = (phrase: string) => ({ type: 'clipboard', label: '複製', clipboardText: phrase });

Deno.test('早上那則的句子：有句子、提醒自帶、剩 4 句、用完四種', () => {
  const plenty = summary({ phrase: '早安', usable_left: 5 });
  assertEquals(plenty.copy, copyOf('早安'));
  assertEquals(plenty.body.includes('句庫'), false);

  const own = summary({ phrase: '記得帶書', usable_left: 9, reminders: [{ body: '還書', yearly: false, next_on: TODAY }] });
  assertEquals(own.copy, copyOf('記得帶書'));
  assertEquals(own.body.includes('・還書'), true);

  const low = summary({ phrase: '早安', usable_left: 4 });
  assertEquals(low.copy, copyOf('早安'));
  assertEquals(low.body.includes('句庫剩 4 句'), true);

  const empty = summary({});
  assertEquals(empty.copy, undefined);
  assertEquals(empty.body.includes('句庫用完了'), true);
  assertEquals(empty.message.altText, '早安提醒');
});

Deno.test('早上那則只列今天、明天、逾期 1–7 天、滿 7 天的每年提醒', () => {
  const shown = (next_on: string, yearly = false) => summary({ reminders: [{ body: '還書', yearly, next_on }] }).body.includes('還書');
  assertEquals(['2026-12-11', '2026-12-12', '2026-12-04', '2026-12-03', '2026-12-18'].map((d) => shown(d)), [true, true, true, false, false]);
  assertEquals(['2026-12-18', '2026-12-12', '2027-12-10'].map((d) => shown(d, true)), [true, true, false]);
});

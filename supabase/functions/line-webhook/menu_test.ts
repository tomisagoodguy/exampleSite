// 📋 全部功能選單（change: feature-menu）
import assert from 'node:assert/strict';
import { COMMANDS, parseText } from './parse.ts';
import { MENU_GROUPS, MENU_ITEMS, WEB_ASK_TYPES, fillByKey, fillText, isFillStep } from './menu.ts';
import { menuMessage } from './menu-cards.ts';
import { parseReminder } from './remind.ts';
import { pastePrefix } from './pasteparse.ts';

const TODAY = '2026-12-19';
const LIFF = '1234567890-AbCdEfGh';

/** 選單裡沒有直接放、但從別的按鈕走得到的類型 */
const REACHED_ELSEWHERE: Record<string, string> = {
  menu: '就是選單本身',
  form: '記一筆（LIFF）',
  outing: '去哪玩卡片的按鈕',
  food_kind: '找吃的卡片的按鈕',
  food_list: '專家說好吃的卡片的按鈕',
  pick_help: '幫我選',
  mid_blind: '約中間卡片的盲抽按鈕',
};

const understood = (t: string) => Boolean(parseText(t, TODAY) ?? pastePrefix(t) ?? parseReminder(t, TODAY));

Deno.test('選單：每種指令都有按鈕，加指令忘了加選單會在這裡擋下', () => {
  const inMenu = new Set(
    MENU_ITEMS.flatMap((i) => [i.text, i.fill?.example, ...(i.fill?.ready ?? [])])
      .flatMap((t) => (t ? [parseText(t, TODAY)?.type] : []))
  );
  const missing = [...new Set(Object.values(COMMANDS).map((c) => c.type))].filter((t) => !inMenu.has(t) && !REACHED_ELSEWHERE[t]);
  assert.deepEqual(missing, []);
});

Deno.test('選單：每顆按鈕、範例、現成句子 bot 都看得懂', () => {
  for (const i of MENU_ITEMS) {
    assert.equal([i.text, i.fill, i.liff, i.url].filter((v) => v !== undefined).length, 1, i.label);
    for (const t of [i.text, i.fill?.example, ...(i.fill?.ready ?? [])]) if (t) assert.ok(understood(t), `${i.label}：${t}`);
    if (i.fill) {
      assert.ok(i.fill.key === 'spend' || i.fill.example.startsWith(i.fill.prefix), i.label);
      assert.equal(fillByKey(i.fill.key), i, `代號重複：${i.fill.key}`);
      assert.ok(fillText(i).includes(i.fill.example));
    }
    if (i.fill?.words) assert.ok(understood(i.fill.prefix + i.fill.words.slice(0, 3).join(' ')), i.label);
  }
  // 不要被別的規則搶走
  const type = (t: string) => parseText(t, TODAY)?.type;
  assert.equal(type('排一天 週六 散步 甜點 晚餐'), 'day_plan');
  assert.equal(type('超想去 淡水老街'), 'react');
  assert.equal(type('太貴 某某餐廳'), 'react');
  assert.equal(type('不要 某某餐廳'), 'react');
  assert.equal(type('不想去 淡水老街'), 'wish');
  assert.equal(type('抽 出門 在家'), 'pick');
  assert.equal(type('選單'), 'menu');
});

Deno.test('選單卡片：大小在 LINE 上限內，提醒只給主人，沒設 LIFF 就不放表單', () => {
  const size = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
  const mine = menuMessage({ liffId: LIFF, owner: true });
  assert.ok(mine.type === 'flex');
  const bubbles = mine.contents.contents as unknown[];
  assert.equal(bubbles.length, MENU_GROUPS.length);
  assert.ok(bubbles.length <= 12);
  assert.ok(size(mine.contents) < 50_000, `${size(mine.contents)}`);
  for (const b of bubbles) assert.ok(size(b) < 30_000);
  assert.ok(JSON.stringify(mine).includes('記 明天') === false && JSON.stringify(mine).includes('我的提醒'));
  const hers = JSON.stringify(menuMessage({ liffId: null, owner: false }));
  assert.ok(!hers.includes('提醒、按完成') && !hers.includes('加句子'));
  assert.ok(!hers.includes('liff.line.me'));
  assert.ok(hers.includes('"inputOption":"openKeyboard"'));
  assert.ok(isFillStep({ s: 'fill', k: 'want' }) && !isFillStep({ s: 'wish' }));
});

Deno.test('網頁小幫手的按鈕：/web-ask 都要收', () => {
  for (const i of MENU_ITEMS.filter((m) => m.web)) {
    for (const t of [i.text, i.fill?.example, ...(i.fill?.ready ?? [])]) {
      if (t) assert.ok(WEB_ASK_TYPES.has(parseText(t, TODAY)?.type ?? ''), `${i.label}：${t}`);
    }
  }
});

import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { exploreScore, exploreValue, levelOf, nextStepText, EXPLORE_AXES } from './explore-rules.ts';
import { exploreMessage } from './cards.ts';
import { parseText } from './parse.ts';

Deno.test('explore：剛開始什麼都沒有', () => {
  const r = exploreScore({ doneCategories: [], lit: [], achievementsUnlocked: 0, achievementsTotal: 140 });
  assertEquals(r.axes.length, 10);
  assertEquals(r.points, 0);
  assertEquals(r.level, 1);
  assertEquals(r.style, null);
  assertEquals(r.next?.need, 10);
  assertEquals(r.weakest.key, 'food');
  assert(r.axes.every((a) => a.value === 0));
});

Deno.test('explore：點數、等級、風格、最弱一類', () => {
  const r = exploreScore({
    doneCategories: ['food', 'food', 'food', 'food', 'cafe', 'stay', null],
    lit: ['台北市', '新北市', '屏東縣', '小琉球', '澎湖縣'],
    achievementsUnlocked: 4,
    achievementsTotal: 140,
  });
  // 地點 7×1＋縣市 4×3（小琉球不是縣市）＋離島 2×5（小琉球、澎湖）＋成就 4×2
  assertEquals(r.points, 7 + 12 + 10 + 8);
  assertEquals(r.level, 3);
  assertEquals(r.title, '🚃 城市探險隊');
  assertEquals(r.axes.find((a) => a.key === 'county')?.count, 4);
  assertEquals(r.axes.find((a) => a.key === 'island')?.count, 2);
  assertEquals(r.axes.find((a) => a.key === 'food')?.count, 4);
  // 離島 2／6 √≈0.58 最高
  assertEquals(r.style, '🏝️ 跳島型');
  // 最弱的一類不建議離島；同樣 0 取宣告順序第一個（逛街）
  assertEquals(r.weakest.key, 'shop');
  assertMatch(nextStepText(r), /再 23 點升 Lv4/);
});

Deno.test('explore：開根號、封頂、全能型、最高等級', () => {
  assertEquals(exploreValue(0, 30), 0);
  assertEquals(exploreValue(30, 30), 1);
  assertEquals(exploreValue(99, 30), 1);
  assertEquals(exploreValue(3, 0), 0);
  assertEquals(levelOf(250).level, 7);
  const cats = EXPLORE_AXES.slice(0, 7).flatMap((a) => Array(typeof a.target === 'number' ? a.target : 0).fill(a.key));
  const r = exploreScore({ doneCategories: cats, lit: [], achievementsUnlocked: 0, achievementsTotal: 10 });
  assertEquals(r.style, '🌈 全能型');
  assertEquals(r.points, 125);
  assertEquals(r.level, 5);
  const top = exploreScore({ doneCategories: cats, lit: ['澎湖縣', '金門縣', '連江縣', '小琉球', '綠島', '蘭嶼'], achievementsUnlocked: 50, achievementsTotal: 50 });
  assertEquals(top.points, 125 + 3 * 3 + 6 * 5 + 50 * 2);
  assertEquals(top.level, 7);
  assertEquals(top.next, null);
  assertEquals(top.levelProgress, 1);
});

Deno.test('explore：LINE 指令與卡片', () => {
  assertEquals(parseText('探索', '2026-12-16'), { type: 'explore' });
  assertEquals(parseText('我們幾級？', '2026-12-16'), { type: 'explore' });
  assertEquals(parseText('點亮', '2026-12-16'), { type: 'light_up' });
  const msg = exploreMessage(exploreScore({ doneCategories: ['food'], lit: ['台北市'], achievementsUnlocked: 1, achievementsTotal: 140 }));
  assertEquals(msg.type, 'flex');
  const json = JSON.stringify(msg);
  assertMatch(json, /Lv1 🌱 剛出發的兩個人/);
  assertMatch(json, /\?tab=explore/);
  assert(msg.type === 'flex' && msg.altText.length <= 300);
});

// 表情投票（🔥 超想去、💸 太貴、👎 不要）的單元測試：只測不連網的部分。
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import {
  bothWant,
  guideHasNope,
  isReactionStep,
  nopedStops,
  parseReactionCommand,
  reactionReplyText,
  reactionScore,
  reactionsOf,
  reactionSummary,
  toggleReaction,
  wanters,
  withoutNoped,
  FIRE_BOOST,
  PRICEY_PENALTY,
  PRICEY_THRIFTY_PENALTY,
} from './reactions.ts';
import { parseText } from './parse.ts';
import { candidateScore, toCandidate, type GuideRow, type Place } from './ranking.ts';
import { rainGuideOk, rainPlaceOk } from './rainplan-core.ts';

const TODAY = '2026-12-16';

const place = (id: number, extra: Partial<Place> = {}): Place => ({
  id,
  name: `地點${id}`,
  category: 'scenery',
  lat: 25.03 + id * 0.001,
  lng: 121.56,
  is_indoor: false,
  liked_by: [],
  status: 'idea',
  ...extra,
});

const guide = (places: Place[], extra: Partial<GuideRow> = {}): GuideRow => ({
  id: 1,
  title: '測試路線',
  summary: null,
  duration: 'day',
  region: 'north',
  seasons: null,
  scenes: null,
  trip_key: null,
  occasions: null,
  stops: places.map((p, i) => ({ seq: i + 1, label: p.name, time_text: null, transit: null, tip: null, must_try: null, cost: null, place: p })),
  ...extra,
} as GuideRow);

Deno.test('表情資料：不認得的值丟掉，同一種再按一次取消、換一種覆蓋', () => {
  assert.deepEqual(reactionsOf({ reactions: { 阿康: 'fire', 小黃: 'meh', '': 'nope' } }), { 阿康: 'fire' });
  assert.deepEqual(reactionsOf({ reactions: null }), {});
  assert.deepEqual(reactionsOf({ reactions: ['fire'] }), {});
  assert.deepEqual(toggleReaction({}, '阿康', 'fire'), { 阿康: 'fire' });
  assert.deepEqual(toggleReaction({ 阿康: 'fire' }, '阿康', 'fire'), {});
  assert.deepEqual(toggleReaction({ 阿康: 'fire', 小黃: 'nope' }, '阿康', 'pricey'), { 阿康: 'pricey', 小黃: 'nope' });
});

Deno.test('你們都想去：❤ 或 🔥 都算，按 👎 的人不算', () => {
  const people = ['阿康', '小黃'];
  assert.equal(bothWant({ liked_by: ['阿康'], reactions: { 小黃: 'fire' } }, people), true);
  assert.equal(bothWant({ liked_by: ['阿康', '小黃'], reactions: { 小黃: 'nope' } }, people), false);
  assert.equal(bothWant({ liked_by: ['阿康'] }, people), false);
  assert.deepEqual(wanters({ liked_by: ['阿康'], reactions: { 阿康: 'nope', 小黃: 'fire' } }), ['小黃']);
  assert.equal(reactionSummary({ reactions: { 阿康: 'fire', 小黃: 'nope' } }).includes('🔥 阿康'), true);
  assert.equal(reactionSummary({}), '');
});

Deno.test('LINE 指令：超想去／太貴／不要 XX，聊天句與記帳不算', () => {
  assert.deepEqual(parseReactionCommand('超想去 九份老街'), { r: 'fire', q: '九份老街' });
  assert.deepEqual(parseReactionCommand('🔥九份'), { r: 'fire', q: '九份' });
  assert.deepEqual(parseReactionCommand('太貴 鼎泰豐'), { r: 'pricey', q: '鼎泰豐' });
  assert.deepEqual(parseReactionCommand('💸 台北101'), { r: 'pricey', q: '台北101' });
  assert.deepEqual(parseReactionCommand('不要 貓空纜車'), { r: 'nope', q: '貓空纜車' });
  assert.deepEqual(parseReactionCommand('不要去 貓空'), { r: 'nope', q: '貓空' });
  assert.deepEqual(parseReactionCommand('👎 象山'), { r: 'nope', q: '象山' });
  assert.equal(parseReactionCommand('不要吃辣'), null);
  assert.equal(parseReactionCommand('太貴了吧'), null);
  assert.equal(parseReactionCommand('不要了'), null);
  assert.equal(parseReactionCommand('太貴 300'), null);
  assert.equal(parseReactionCommand('超想去 九份 500'), null);
  assert.equal(parseReactionCommand('超想去 九份\n然後吃芋圓'), null);
  // 整句解析：「想去 XX」還是加想做清單，「超想去 XX」才是表情
  assert.deepEqual(parseText('想去 九份', TODAY), { type: 'wish', a: 'add', q: '九份' });
  assert.deepEqual(parseText('超想去 九份', TODAY), { type: 'react', r: 'fire', q: '九份' });
  assert.deepEqual(parseText('不要 象山', TODAY), { type: 'react', r: 'nope', q: '象山' });
});

Deno.test('LINE 按鈕資料 {s:rx}', () => {
  assert.equal(isReactionStep({ s: 'rx', r: 'nope', id: 3 }), true);
  assert.equal(isReactionStep({ s: 'rx', r: 'meh', id: 3 }), false);
  assert.equal(isReactionStep({ s: 'rx', r: 'fire', id: 0 }), false);
  assert.equal(isReactionStep({ s: 'wish', a: 'add', q: 'x' }), false);
  // 按鈕資料要在 LINE 的 300 字限制內
  assert.ok(JSON.stringify({ s: 'rx', r: 'pricey', id: 123456 }).length < 300);
});

Deno.test('回覆文字：取消、👎 說明、兩人都想去', () => {
  const people = ['阿康', '小黃'];
  assert.equal(reactionReplyText('九份', '阿康', 'fire', { reactions: {} }, people), '已取消 🔥 九份');
  assert.match(reactionReplyText('象山', '小黃', 'nope', { reactions: { 小黃: 'nope' } }, people), /不會再推/);
  assert.match(reactionReplyText('九份', '阿康', 'fire', { liked_by: ['小黃'], reactions: { 阿康: 'fire' } }, people), /你們都想去/);
});

Deno.test('路線推薦：👎 的站整條排除，🔥 加分，💸 扣分（省錢月份多扣）', () => {
  const plain = guide([place(1), place(2)]);
  const fired = guide([place(1, { reactions: { 阿康: 'fire' } }), place(2)]);
  const pricey = guide([place(1, { reactions: { 小黃: 'pricey' } }), place(2)]);
  const noped = guide([place(1), place(2, { name: '貓空纜車', reactions: { 小黃: 'nope' } })]);
  assert.equal(guideHasNope(plain), false);
  assert.equal(guideHasNope(noped), true);
  assert.deepEqual(nopedStops(noped), ['貓空纜車']);
  assert.equal(reactionScore(plain), 0);
  assert.equal(reactionScore(fired), FIRE_BOOST);
  assert.equal(reactionScore(pricey), -PRICEY_PENALTY);
  assert.equal(reactionScore(pricey, true), -(PRICEY_PENALTY + PRICEY_THRIFTY_PENALTY));
  // 🔥 的人又按 👎 不算加分（同一人只能一種，這裡是不同人）
  assert.equal(reactionScore(guide([place(1, { reactions: { 阿康: 'fire', 小黃: 'nope' } })])), 0);

  const base = toCandidate(plain)!;
  const hot = toCandidate(fired)!;
  const cheapMonth = { thrifty: true };
  assert.ok(candidateScore(hot) > candidateScore(base));
  const pc = toCandidate(pricey)!;
  // 省錢月份 💸 比平常多扣（同一條路線跟沒 💸 的比）
  assert.ok(candidateScore(pc, 'any', cheapMonth) - candidateScore(base, 'any', cheapMonth) < candidateScore(pc) - candidateScore(base));
  assert.deepEqual(withoutNoped([place(1), place(2, { reactions: { 小黃: 'nope' } })]).map((p) => p.id), [1]);
});

Deno.test('雨天備案（網頁與 LINE 共用）：👎 的懶人包與地點都不當備案', () => {
  const indoor = (id: number, extra: Partial<Place> = {}) => place(id, { is_indoor: true, category: 'museum', status: 'proposed', ...extra });
  const ok = toCandidate(guide([indoor(1), indoor(2)], { duration: 'half' }))!;
  const bad = toCandidate(guide([indoor(1), indoor(2, { reactions: { 阿康: 'nope' } })], { duration: 'half' }))!;
  assert.equal(rainGuideOk(ok), true);
  assert.equal(rainGuideOk(bad), false);
  assert.equal(rainPlaceOk(indoor(3)), true);
  assert.equal(rainPlaceOk(indoor(3, { reactions: { 小黃: 'nope' } })), false);
});

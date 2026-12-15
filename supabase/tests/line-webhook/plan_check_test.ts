/**
 * 出發前一晚檢查、兩人投票、下雨早上自動換室內版的純邏輯測試，不連資料庫、不打 Google 地圖：
 * 訂位提醒、檢查文字、投票編碼與文字、雨天按鈕編碼、早上要不要自動換。
 * 執行（在 repo 根目錄）：deno test --allow-env --node-modules-dir=none supabase/tests/line-webhook/
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert';
import {
  bookingReason,
  listedBookingReason,
  nightCheckText,
  planHasIssue,
  type NightCheckPlan,
} from '../../functions/line-webhook/nightcheck-core.ts';
import { decodeVote, encodeVote, resultText, ruleText, startFailText, waitingText, type VoteState } from '../../functions/line-webhook/vote-core.ts';
import { decodeKeep, decodeSwap, decodeUndo, encodeKeep, encodeSwap, encodeUndo, planCode, planFromCode, type RainCheck } from '../../functions/line-webhook/rain.ts';
import { morningAction } from '../../functions/line-webhook/rainauto.ts';
import { parseText } from '../../functions/line-webhook/parse.ts';

const same = (x: string) => x;

Deno.test('訂位提醒：關鍵字截一段、DIY 預設要預約、名單店', () => {
  assertEquals(bookingReason([null, '假日人多建議先訂位比較保險'], 'food'), '假日人多建議先訂位比較保險');
  assertEquals(bookingReason(['風景很好'], 'diy'), 'DIY 體驗多半要先預約');
  assertEquals(bookingReason(['風景很好'], 'scenery'), null);
  assertEquals(listedBookingReason(['米其林一星']), '米其林名單，建議先訂位');
  assertEquals(listedBookingReason(['必比登推介']), '熱門名單店，可能要排隊，早點到');
  assertEquals(listedBookingReason(['在地小吃']), null);
});

const plan = (over: Partial<NightCheckPlan> = {}): NightCheckPlan => ({
  key: 'day',
  title: '行程',
  source: 'itinerary',
  weather: { rainChance: 10, rainMm: 0, feelsMin: 18, feelsMax: 24, wet: false, needsB: false, dry: null, pack: null },
  stops: [{ name: '某美術館', state: 'open', note: '10:00–18:00' }],
  food: [],
  bookings: [],
  b: null,
  hoursFailure: null,
  ...over,
});

Deno.test('出發前檢查：沒問題、有站沒開、會下雨要 B 計畫', () => {
  assertEquals(nightCheckText({ date: '2026-12-19', checkedAt: '', plans: [] }), null);
  const ok = nightCheckText({ date: '2026-12-19', checkedAt: '', plans: [plan()] })!;
  assert(ok.startsWith('🌙 12/19（六） 出發前檢查：都沒問題'));
  const closed = plan({ stops: [{ name: '某美術館', state: 'closed', note: '週一公休' }] });
  assert(planHasIssue(closed));
  assert(nightCheckText({ date: '2026-12-19', checkedAt: '', plans: [closed] })!.includes('❌ 某美術館 那天沒開（週一公休）'));
  const wet = plan({
    weather: { rainChance: 80, rainMm: 6, feelsMin: 14, feelsMax: 17, wet: true, needsB: true, dry: null, pack: null },
    b: { title: '室內版路線', swap: null },
  });
  assert(planHasIssue(wet));
  assert(nightCheckText({ date: '2026-12-19', checkedAt: '', plans: [wet] })!.includes('室內版：「室內版路線」'));
});

const vote = (over: Partial<VoteState> = {}): VoteState => ({
  ok: true,
  id: 3,
  target_date: '2026-12-19',
  status: 'open',
  option_a: 11,
  option_b: 12,
  a_title: 'A 路線',
  b_title: 'B 路線',
  a_by: '阿康',
  b_by: '小黃',
  votes: {},
  winner: null,
  winner_title: null,
  decided_how: null,
  turn_person: null,
  next_turn: '小黃',
  people: ['阿康', '小黃'],
  created_by: '阿康',
  created_at: '2026-12-17T12:15:00Z',
  decided_at: null,
  ...over,
});

Deno.test('投票：編碼來回、等誰投、結果文字', () => {
  assertEquals(decodeVote(encodeVote(3, 'b')), { id: 3, choice: 'b' });
  assertEquals(decodeVote('vt:x:a'), null);
  assertEquals(decodeVote('vt:3:c'), null);
  assert(ruleText(vote(), same).includes('這次聽小黃的'));
  assertEquals(waitingText(vote(), same), '等阿康、小黃投');
  assertEquals(waitingText(vote({ votes: { 阿康: 'a' } }), same), '阿康投好了，等小黃投');
  const agree = vote({ status: 'decided', votes: { 阿康: 'a', 小黃: 'a' }, winner: 11, winner_title: 'A 路線', decided_how: 'agree' });
  assertEquals(resultText(agree, same), '🗳️ 12/19（六） 就去「A 路線」\n兩個人選一樣 🎉');
  const turn = vote({ status: 'decided', votes: { 阿康: 'a', 小黃: 'b' }, winner: 12, winner_title: 'B 路線', decided_how: 'turn', turn_person: '小黃' });
  assert(resultText(turn, same).includes('這次聽小黃的，下次換阿康'));
  assert(startFailText({ ok: false, reason: 'need_both', missing: ['小黃'] } as Parameters<typeof startFailText>[0], same).includes('小黃最近 30 天'));
});

Deno.test('雨天按鈕：計畫代號、換 B 計畫帶計畫、照原計畫、換回原計畫', () => {
  assertEquals(planCode('day'), 'd');
  assertEquals(planCode('g:12'), 'g12');
  assertEquals(planFromCode('g12'), 'g:12');
  assertEquals(planCode('xyz'), null);
  const swap = { date: '2026-12-19', guide: 5, reset: [1, 2], plan: 'g:12' };
  assertEquals(decodeSwap(encodeSwap(swap)), swap);
  // 舊卡片沒有計畫代號還是能換
  assertEquals(decodeSwap('rb:s:2026-12-19:p7.8:1'), { date: '2026-12-19', places: [7, 8], reset: [1] });
  assertEquals(decodeKeep(encodeKeep(70, '2026-12-19', 'day')), { chance: 70, date: '2026-12-19', plan: 'day' });
  assertEquals(decodeKeep('rb:k:70'), { chance: 70, date: null, plan: null });
  assertEquals(decodeUndo(encodeUndo(42)), 42);
  assertEquals(decodeUndo('rb:u:abc'), null);
});

const check = (over: Partial<RainCheck> = {}): RainCheck =>
  ({
    plan: { key: 'day', date: '2026-12-19', resetIds: [1] },
    forecast: {},
    wet: true,
    mostlyOutdoor: true,
    dry: null,
    b: { kind: 'guide', candidate: { guide: { id: 5 } } },
    hours: {},
    ...over,
  }) as unknown as RainCheck;

Deno.test('早上自動換：整天雨才換，有空檔、照原計畫、已換過、沒下雨都不換', () => {
  assertEquals(morningAction(check(), { kept: false, swapped: false }), 'swapped');
  assertEquals(morningAction(check(), { kept: false, swapped: true }), 'done');
  assertEquals(morningAction(check(), { kept: true, swapped: false }), 'kept');
  assertEquals(morningAction(check({ dry: { start: 13, end: 16 } as RainCheck['dry'] }), { kept: false, swapped: false }), 'choose');
  assertEquals(morningAction(check({ b: null }), { kept: false, swapped: false }), 'choose');
  assertEquals(morningAction(check({ wet: false }), { kept: false, swapped: false }), 'dry');
  assertEquals(morningAction(check({ mostlyOutdoor: false }), { kept: false, swapped: false }), 'dry');
});

Deno.test('指令：出發前檢查與投票', () => {
  assertEquals(parseText('出發前檢查', '2026-12-15'), { type: 'night_check' });
  assertEquals(parseText('明天檢查', '2026-12-15'), { type: 'night_check' });
  assertEquals(parseText('投票', '2026-12-15'), { type: 'vote' });
  assertEquals(parseText('這週末投票', '2026-12-15'), { type: 'vote' });
});

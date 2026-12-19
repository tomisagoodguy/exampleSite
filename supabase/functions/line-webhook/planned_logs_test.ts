// 哪些出遊紀錄算那天的計畫（旅途中首頁、離線行程、雨天與前一晚檢查共用）：只測不連網的部分。
import assert from 'node:assert/strict';
import { pickOfflineDays, plannedLogs, tripDayStatus, tripSteps, type OfflineLogRow } from './offline-core.ts';

const DATE = '2026-12-16';
const log = (id: number, picked: boolean, replaced: number | null = null): OfflineLogRow => ({
  id, guide_id: id * 10, target_date: DATE, picked_at: picked ? '2026-12-15T06:00:00Z' : null, replaced_log_id: replaced, feedback: null,
});
const ids = (logs: OfflineLogRow[]) => plannedLogs(logs).map((l) => l.id);

Deno.test('只是推薦過、沒按「就去這條」的不算計畫，那天不會變成出遊中', () => {
  assert.deepEqual(ids([log(1, false)]), []);
  const guides = [{ id: 10, title: '路線', summary: null, stops: [] }];
  const days = (logs: OfflineLogRow[]) => pickOfflineDays({ from: DATE, count: 1, places: [], guides, logs: plannedLogs(logs) });
  assert.equal(days([log(1, false)]).length, 0);
  assert.equal(days([log(1, true)]).length, 1);
});

Deno.test('換一個：選定新的那條，舊的不算；沒選定就照原本選的', () => {
  assert.deepEqual(ids([log(1, true), log(2, false, 1)]), [1]);
  assert.deepEqual(ids([log(1, true), log(2, true, 1)]), [2]);
  assert.deepEqual(ids([log(1, true), log(2, false, 1), log(3, true, 2)]), [3]);
});

Deno.test('回答「沒去」的不算計畫；換掉的舊那條也不會因此跑回來', () => {
  assert.deepEqual(ids([{ ...log(1, true), feedback: 'skipped' }]), []);
  assert.deepEqual(ids([{ ...log(1, true), feedback: 'loved' }]), [1]);
  assert.deepEqual(ids([log(1, true), { ...log(2, true, 1), feedback: 'skipped' }]), []);
});

Deno.test('還沒打卡不說出遊中；選好的懶人包帶著紀錄 id 才能按「今天沒去」', () => {
  const stop = { seq: 1, place_id: 5, label: '站', time_text: null, transit: null, tip: null, must_try: null, cost: null };
  const guides = [{ id: 10, title: '路線', summary: null, stops: [stop] }];
  const place = { id: 5, name: '站', category: 'walk', status: 'idea', visit_date: null as string | null, lat: null, lng: null };
  const day = (p: typeof place) => pickOfflineDays({ from: DATE, count: 1, places: [p], guides, logs: plannedLogs([log(1, true)]) })[0];
  assert.equal(day(place).guides[0].logId, 1);
  assert.equal(tripDayStatus(tripSteps(day(place)).steps), '選好的路線');
  assert.equal(tripDayStatus(tripSteps(day({ ...place, status: 'done', visit_date: DATE })).steps), '出遊中');
});

// 哪些出遊紀錄算那天的計畫（旅途中首頁、離線行程、雨天與前一晚檢查共用）：只測不連網的部分。
import assert from 'node:assert/strict';
import { pickOfflineDays, plannedLogs, type OfflineLogRow } from './offline-core.ts';

const DATE = '2026-12-16';
const log = (id: number, picked: boolean, replaced: number | null = null): OfflineLogRow => ({
  id, guide_id: id * 10, target_date: DATE, picked_at: picked ? '2026-12-15T06:00:00Z' : null, replaced_log_id: replaced,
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

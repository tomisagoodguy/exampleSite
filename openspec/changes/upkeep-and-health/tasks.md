## 1. 資料庫（adventure-map）

- [x] 1.1 依「歇業標記放在地點表的兩個欄位」在 `supabase/sql/dating_map_upkeep.sql` 加 `stale_reason`、`stale_checked_at` 與 RPC `dating_map_set_stale`；驗證：帶密碼呼叫後 `select stale_reason from dating_map_places where id = …` 有值，再清回 null
- [x] 1.2 依「排程回報走同一張紀錄表」與「預期頻率放在資料表」建 `dating_map_job_runs`、`dating_map_job_expectations`（Job expectations 的六列，`line-outing-feedback` 先 `enabled = false`）、`dating_map_job_alerts`、RPC `dating_map_job_report`；驗證：`select job, max_age_hours, enabled from dating_map_job_expectations` 回六列
- [x] 1.3 建 RPC `dating_map_job_health`，實作 Daily health check 的 failed／missing／ok 判斷；驗證：以暫存 job 與固定 `p_now` 重現 spec「statuses」五列，驗完刪除 [after: 1.2]
- [x] 1.4 依「健康檢查由 pg_cron 呼叫 webhook」與「歇業檢查每週 15 筆、輪流查」註冊 pg_cron `line-places-freshness`（`0 19 * * 2`）與 `line-health-check`（`30 1 * * *`）；驗證：`select jobname, schedule from cron.job` 看得到兩筆 [after: 2.3, 2.4]

## 2. LINE webhook

- [x] 2.1 Job run reporting（webhook 部分）：`/remind`、`/events-sync`、`/feedback-ask`（若已存在）處理完呼叫 `dating_map_job_report`，失敗只 `console.error`；驗證：手動 curl `/events-sync` 後 `dating_map_job_runs` 有 `line-events-sync` 新列 [after: 1.2]
- [x] 2.2 Weekly freshness check 的展期部分（「展期用備註日期判斷」）：實作備註日期解析並對候選地點標 `ended`；驗證：以 spec「note dates」四列在 Deno 一次性腳本跑解析函式結果一致 [after: 1.1]
- [x] 2.3 Weekly freshness check 的歇業部分：新增 `POST /freshness`（驗 `x-reminder-key`），匯出並重用 `hours.ts` 的 `search`，最多 15 筆、遇額度或每日上限就停、寫 job run；驗證：手動 curl 回傳查詢與標記數，額度 RPC 回 false 時正常結束 [after: 2.2]
- [x] 2.4 Daily health check 的推播：新增 `POST /health-check`，呼叫 `dating_map_job_health`，對未在 72 小時內通知過的異常推一則給 `LINE_REMINDER_OWNER` 並寫 `dating_map_job_alerts` 與 `health-check` job run；驗證：暫時把一列 `max_age_hours` 設 0，curl 兩次只收到一則 LINE，恢復設定 [after: 1.3]
- [x] 2.5 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk` 並以 2.1、2.3、2.4 的步驟在線上再測一次 [after: 2.1, 2.3, 2.4]

## 3. 網頁與雲端排程

- [x] 3.1 Freshness flag display：`PlaceEntry` 加欄位，`fetchPlaces` 讀出，願望清單與行程卡片顯示三種標記與「仍在營業」按鈕（呼叫 `dating_map_set_stale` 清除），顏色用 `--adv-*` token；驗證：`yarn build` 成功、bundle 不引用入口，Playwright 以假資料（一筆 `closed`）在桌面與 390px 寬看到標記，按鈕後標記消失 [after: 1.1]
- [x] 3.2 Job run reporting（雲端部分）與 Weekly schedule skips flagged places：個人卡與銀行對帳單的排程 prompt 結尾加 INSERT `dating_map_job_runs`（job 名稱照 Job expectations，2026-12-24 已完成）；每週去哪玩改由 `/push` 帶 `job` 代寫（2026-12-24 已完成），另加「不推 `stale_reason` 不為 null 的地點」（每週去哪玩不寫資料庫，不需要把 `dating_map_job_runs` 加入允許清單）；驗證：RemoteTrigger get 讀回三份 prompt 確認段落存在 [after: 1.2]
- [x] 3.3 更新 `CLAUDE.md` 索引與 `.claude/rules/`（`adventure-map-data.md`、`adventure-map-schedules.md`）：歇業標記、每週檢查、排程紀錄與健康檢查（含停用指令）；驗證：內容審閱 [after: 1.4, 2.5, 3.1, 3.2]

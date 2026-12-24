## 1. 資料庫

- [x] 1.1 依「用獨立密鑰，不用網頁密碼」用 migration 新增三張表、開 RLS、不建 policy、撤回 `anon` 與 `authenticated` 權限，並在 Vault 建立隨機密鑰 `line_reminder_key`（值不寫進 migration），滿足 Requirement: Reminder data is not reachable with the website passphrase 的資料層。驗證：用 publishable key 加正確的網頁密碼查三張表，都拿不到資料；`get_advisors` 沒有新的 error
- [x] 1.2 新增提醒與句庫的 RPC（add、list、finish、add_phrase、phrase_stats），滿足 Requirement: Owner can save a yearly reminder 的下次日期計算（含 2/29），同一 `line_message_id` 只存一筆，重複句子只存一句，密鑰錯就丟錯。驗證：SQL 在交易內跑上述情況後 rollback，再用網頁密碼當 `p_key` 呼叫確認被拒 [after: 1.1]
- [x] 1.3 新增 `dating_map_reminder_prepare` 與 `dating_map_reminder_mark_sent`，依「句子只從句庫挑」選句：同一天重複 prepare 回同一句與同一個 retry key，mark_sent 才寫使用日期。驗證：SQL 在交易內測沒用過、滿 30 天、29 天、全部用過、提醒自帶句子五種狀況後 rollback [after: 1.2]

## 2. 指令

- [x] 2.1 新增 `supabase/functions/line-webhook/remind.ts` 的解析函式，依「日期用固定規則解析」實作 Requirement: Owner can save a dated reminder 的日期與內容規則，無副作用。驗證：scratchpad 的 deno 腳本跑 spec 日期表全部案例，加上 12/31 記 `1/1`、週日記 `週一` 與 `下週一`、`|` 與 `｜`、101 字內容；`deno check` 通過
- [x] 2.2 依「指令只在主人的私訊有效」在 `index.ts` 的文字與 postback 流程前分流，實作 Requirement: Reminder commands are private to the owner，並讓 `記` 能存提醒、回覆附取消按鈕。驗證：deno 腳本用假 LINE 事件測主人私訊、主人群組、另一人私訊、`LINE_REMINDER_OWNER` 未設定，以及 `記帳`、`午餐 120`、`餘額`、`換一個` 的回覆跟修改前相同 [after: 1.2, 2.1]
- [x] 2.3 依「完成就刪除資料列」實作 Requirement: Owner can list and finish reminders：`提醒` 列出最多 12 件，按鈕只刪它那一件。驗證：deno 腳本測 0、12、13 件、按兩次、非主人按，確認 postback 不超過 300 字、回覆按鈕不超過 13 顆 [after: 2.2]
- [x] 2.4 實作 Requirement: Owner can store phrases：`句子 <內容>` 存句、`句子` 回能用的句數。驗證：deno 腳本測新增、重複、201 字與空句庫 [after: 2.3]

## 3. 早上推播

- [x] 3.1 依「一則早上推播涵蓋今天與明天」與「天氣失敗不擋推播」組出訊息，實作 Requirement: Morning summary lists weather and due reminders。驗證：deno 腳本跑 spec 的 12/11 案例表，並測天氣逾時、沒有任何提醒、`altText` 不含內容 [after: 1.3, 2.4]
- [x] 3.2 依「複製按鈕用 Flex Message」實作 Requirement: Morning summary offers one phrase to copy。驗證：deno 腳本檢查有句子、提醒自帶句子、剩 4 句、句庫用完四種 JSON，再用 LINE 的 validate push API 驗格式 [after: 3.1]（2026-12-24 完成：四種句子版面由 `remind_test.ts` 檢查；LINE 每天實際收下有句子的那種，其他三種沒有另打 validate API）
- [x] 3.3 新增路由 `line-webhook/remind`，依「排程用 pg_cron 並防止重複推播」的送出規則實作 Requirement: Morning summary is sent once per day，只推給主人。驗證：deno 腳本用假 LINE 測 200、409、500 後補送、當天第二次呼叫、錯誤密鑰 403、缺 secret 503，並確認 log 不含內容與密鑰 [after: 3.2]

## 4. 上線

- [x] 4.1 確認 `suggest.ts` 與 `hours.ts` 的未提交修改已由原工作處理完，設定 `LINE_REMINDER_KEY`、`LINE_REMINDER_OWNER` 並部署；使用者到 LINE 後台確認推播額度。驗證：線上函式內容與 repo 一致，`/push` 壞密碼、`/liff` 無 origin、webhook 壞簽章仍是 403 [after: 3.3]
- [x] 4.2 使用者在手機私訊試 `記`、`提醒`、`句子`，再手動觸發一次 `/remind`。驗證：只有主人收到一則、複製後能貼上修改、同一天再觸發回 `already`；測試資料由使用者按按鈕清掉 [after: 4.1]
- [x] 4.3 使用者同意後啟用 `pg_cron`、`pg_net`，建立 UTC 23:50 與 00:00 兩個 job，密鑰從 Vault 讀。驗證：隔天早上查 `cron.job_run_details` 與 `dating_map_reminder_runs`，7:50 送出一則，8:00 那次沒有再送 [after: 4.2]（2026-12-24 完成：12/21–12/24 每天 7:50 送出、8:00 紀錄為「已完成，略過」）
- [x] 4.4 更新 CLAUDE.md：指令、獨立密鑰、排程、停用方式，以及私人內容不進 repo。驗證：內容審閱，Grep repo 沒有密鑰值，例子都是虛構的 [after: 4.3]

## 1. 資料庫（adventure-map）

- [x] 1.1 在 `supabase/sql/dating_map_outing_feedback.sql` 建立 `dating_map_outing_log`（照「推薦紀錄與回饋存在同一張表」的欄位與 CHECK），RLS 只開帶密碼的 SELECT，寫入只走 RPC `dating_map_log_outing` 與 `dating_map_outing_feedback`，滿足 Outing log access；套用 migration 後驗證：不帶 `x-dating-map-pass` 以 anon 查表回 `[]`，帶密碼呼叫 `dating_map_log_outing` 回傳新 id
- [x] 1.2 建立 RPC `dating_map_outing_feedback`：依 Feedback answer 更新同週末同懶人包所有未回饋紀錄、可覆寫、回傳懶人包標題；以兩筆假紀錄呼叫兩次（`loved` 再 `ok`）驗證兩列都變成 `ok` 後刪除假資料 [after: 1.1]
- [x] 1.3 建立 RPC `dating_map_outing_feedback_due(p_passphrase, p_today)`，實作 Weekend feedback question 的選取規則（上週六日、未回饋、排除被換掉的、同懶人包只問一次、每人最多 3 條、weekly 優先）；以 spec「which logs are asked」範例表的四種情況建假資料驗證回傳，驗完刪除 [after: 1.1]
- [x] 1.4 建立 view `dating_map_taste`（照「喜好分數用 view 即時算」，`security_invoker`），實作 Preference score 的四種訊號與 `raw / (abs(raw) + 5)`；驗證回 12 個 key，並以假紀錄重現 spec「weights」範例後刪除 [after: 1.1]
- [x] 1.5 建立 `dating_map_settings` 並寫入 `ledger_monthly_budget = 20000`（「總預算搬進設定表，前端保留備援」的資料端），建立 RPC `dating_map_budget_status`（「本月預算狀態由 RPC 計算」），實作 Thrifty mode；以固定 `p_today` 驗證 spec「thrifty boundaries」四列結果
- [x] 1.6 註冊 pg_cron `line-outing-feedback`（`0 2 * * 1`，照「週一詢問由 pg_cron 呼叫新路由」以 Vault `line_reminder_key` 帶 `x-reminder-key` 呼叫 `line-webhook/feedback-ask`）；`select jobname, schedule from cron.job` 看得到這筆 [after: 1.3]

## 2. LINE webhook（部署在 zvomerdcsxvuymnpuvxk）

- [x] 2.1 Recommendation log：`/push` 正式送出成功後，每個收件人 × 每個 pick 呼叫 `dating_map_log_outing`（kind `weekly`），dryRun 不寫，失敗只 `console.error`；驗證：dryRun 呼叫後表內無新列，正式呼叫後有對應列 [after: 1.1]
- [x] 2.2 Recommendation log＋「卡片按鈕帶推薦紀錄 id」：`outingMessage` 推出路線時寫 `suggest` 紀錄並把 id 放進「換一個」postback，換一個時新紀錄帶 `replaced_log_id`；postback 超過 300 字元就不帶 id；寫紀錄失敗時照常回覆。驗證：LINE 打「去哪玩」再按「換一個」，表內第二列的 `replaced_log_id` 等於第一列 id [after: 1.1]
- [x] 2.3 Weekend feedback question：新增 `POST /feedback-ask`（驗 `x-reminder-key`），呼叫 `dating_map_outing_feedback_due`，每人一則 Flex（`cards.ts` 新卡片，每條懶人包四個按鈕 postback `fb:<id>:<rating>`），沒有待問的人不送，回 `{ sent, people }`；驗證：先寫一筆上週六的假 weekly 紀錄，手動 curl `/feedback-ask` 後 LINE 收到卡片 [after: 1.3, 2.1]
- [x] 2.4 Feedback answer：處理 `fb:` postback 呼叫 `dating_map_outing_feedback` 並回覆一句確認（含標題），RPC 失敗回「沒記到，等一下再按一次」；驗證：按 2.3 卡片上的按鈕後表內 `feedback` 寫入，再按別顆會改掉 [after: 1.2, 2.3]
- [x] 2.5 Preference-aware ranking＋「喜好加權小於願望清單加權」：`suggest` 讀 `dating_map_taste`，`candidateOrder` 加 `TASTE_BOOST`（0.5）× guideTaste，讀取失敗當 0；先確認 change `line-outing-live-origin` 已完成或合併。驗證：以 spec「Liked kind ranks earlier」的數值呼叫 `candidateOrder` 的分數差為 0.3（在 Deno 以一次性腳本計算），`npx tsc` 無錯誤 [after: 1.4]
- [x] 2.6 Cheap route preference＋「省錢路線用站點分類與花費文字判斷」：`suggest` 讀 `dating_map_budget_status`，省錢月份對便宜路線加 `THRIFTY_BOOST`（0.8），`Plan.badges` 加「💸 這個月省一點」，讀取失敗當非省錢；驗證：暫時把設定表預算改成 1 元後 LINE「去哪玩」，便宜路線卡片出現標籤，改回 20000 後消失 [after: 1.5, 2.5]
- [x] 2.8 週一詢問補問（使用者追加：用量用完後要自動補上）：`dating_map_outing_log` 加 `asked_at`，新增 RPC `dating_map_outing_feedback_asked`，`dating_map_outing_feedback_due` 跳過已問過的；`/feedback-ask` 推播成功才標記並寫 `dating_map_job_runs`；pg_cron 改 `0 2 * * 1-4`。驗證：SQL 在交易內以假資料重現週一四種情況、標記後週二只剩沒推出去的人、錯誤密碼被拒，最後回滾；`deno check index.ts` 通過 [after: 2.3]
- [x] 2.7 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`（同時套用 2.8 的 SQL 與 pg_cron），並以 2.2、2.4、2.6 的 LINE 實測確認線上版本行為 [after: 2.2, 2.4, 2.6, 2.8]（2026-12-24 完成：線上 v90；12/21 週一回饋已送給兩人，推薦紀錄有回饋與換一個的資料）

## 3. 網頁與雲端排程

- [x] 3.1 Monthly budget setting＋「總預算搬進設定表，前端保留備援」：`supabase.ts` 讀 `dating_map_settings`，`ledger.ts` 預算框用讀到的 `ledger_monthly_budget`，讀不到沿用 `data.ts` `LEDGER_MONTHLY_BUDGET`；驗證：`yarn build` 成功，Playwright 攔截設定表回 `[{"key":"ledger_monthly_budget","value":25000}]` 時回顧顯示 25,000、回錯誤時顯示 20,000 [after: 1.5]
- [x] 3.2 Weekly schedule reads preferences 與 Weekly schedule respects budget：更新每週去哪玩排程（`trig_01CEc1RgEu8uwQJhb42YuiB8`）prompt，第 2 節先讀 `dating_map_taste` 與 `dating_map_budget_status`，省錢月份至少一條便宜路線並在 LINE 文字提到，信裡寫出用了哪些喜好 key；並把兩者加進允許 SELECT 的清單。驗證：以 RemoteTrigger get 讀回 prompt 確認新段落存在 [after: 1.4, 1.5]（2026-12-24 完成：改放 `scripts/routines/weekly-outing.md` 第 2、5、6 節）
- [x] 3.3 更新 `CLAUDE.md` 破關地圖段落：推薦紀錄、週一回饋、喜好分數、總預算設定表與省錢模式的位置與規則；驗證：內容審閱，與本 change 的 design 一致 [after: 2.7, 3.1, 3.2]

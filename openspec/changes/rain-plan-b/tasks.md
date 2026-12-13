## 1. 資料庫（adventure-map）

- [x] 1.1 在 `supabase/sql/dating_map_rain_check.sql` 寫 `dating_map_rain_checks`（`target_date, plan_key, person` 唯一）、RLS 只開帶密碼的 SELECT、RPC `dating_map_rain_check_record`（驗密碼、`on conflict do nothing`），照「去重與補跑」滿足 Scheduled rain check 的只推一次；驗證：以唯讀 select 確認 `dating_map_guides`、`dating_map_check_passphrase`、`dating_map_request_authorized` 存在且欄位相符
- [x] 1.2 同檔寫入設定 `rain_check_recipients = ["阿康"]`（「收件人可設定」）與排程期望 `line-rain-check`（26 小時）；驗證：`dating_map_settings(key, value jsonb, updated_at)`、`dating_map_job_expectations(job, label, max_age_hours, enabled, since)` 欄位相符 [after: 1.1]
- [x] 1.3 同檔寫 pg_cron `line-rain-check`（`30 12 * * *`）與 `line-rain-check-retry`（`30 13 * * *`，body `{"retry":true}`），照既有 `line-outing-feedback` 以 Vault `line_reminder_key` 帶 `x-reminder-key`，標明使用者說好才套用 [after: 1.1]
- [ ] 1.4 使用者說好後套用 `supabase/sql/dating_map_rain_check.sql`；`select jobname, schedule from cron.job where jobname like 'line-rain-check%'` 看得到兩筆 [after: 1.3]

## 2. LINE webhook（部署在 zvomerdcsxvuymnpuvxk）

- [x] 2.1 `rain.ts` 實作 Tomorrow's plans（「計畫分組」）與 Rain decision（「天氣看戶外站中心的 9–18 點」）；`suggest.ts` 匯出既有函式、`summarizeWeather` 加可選時段且預設不變
- [x] 2.2 `rain.ts` 實作 B plan choice（「B 計畫先找懶人包，再找地點」、「Google 額度：一次檢查最多 8 個地點」），地點備案只挑 idea／proposed [after: 2.1]
- [x] 2.3 `rain.ts` `dryWindow`、`rainPackLine`、`encodeSwap`／`decodeSwap`（「雨停時段與要帶的東西」、「換成 B 計畫只用既有 RPC，資料全在 postback 裡」）；驗證：以一次性 node 腳本確認 13–16 點雨停、單一小時不算、25 個退回 id 時 postback 不超過 300 字元、地點超過 3 個時拒收
- [x] 2.4 `cards.ts` `rainPlanMessage`／`rainStatusText` 實作 Rain card（B 計畫最多列 5 站）[after: 2.3]
- [x] 2.5 `index.ts` `rb:` postback 實作 Swap to B plan，只呼叫 `dating_map_reset_to_idea` 與 `dating_map_update`（與網頁 `applyGuide` 同樣的 idea／proposed 篩選與排序）[after: 2.3]
- [x] 2.6 `index.ts` `POST /rain-check` 實作 Scheduled rain check（驗 `x-reminder-key`、收件人設定、去重、retry、dryRun、天氣查不到算失敗、每次寫 job run）[after: 1.1, 2.4]
- [x] 2.7 `parse.ts` 與 `index.ts` 實作 Manual rain command（整句相符）[after: 2.4]
- [ ] 2.8 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`；以 `dryRun: true` 呼叫 `/rain-check` 確認 `plans` 與 `valid: true`，LINE 打「明天會下雨嗎」確認回覆 [after: 1.4, 2.6, 2.7]

## 3. 網頁

- [x] 3.1 `rainplan.ts`（動態載入、只 `import type`）與 `index.ts` `renderRainPlan`、`styles/list.css` 實作 Web itinerary weather（「網頁：動態載入、只在 7 天內有排行程時載」）；驗證：全域 `tsc` 與 main 相比沒有新錯誤
- [ ] 3.2 `yarn build` 重建 bundle 後，在手機確認 7 天內有排的日子出現天氣列、會下雨的日子能展開「☔ 雨天備案」[after: 3.1]

## 4. 文件

- [x] 4.1 更新 `CLAUDE.md`：雨天 B 計畫的路由、指令、表、設定、排程與網頁天氣列；驗證：內容審閱，與本 change 的 design 一致 [after: 2.6, 3.1]

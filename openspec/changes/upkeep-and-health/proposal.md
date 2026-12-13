## Why

願望清單有一千多個地點，店會倒、展覽會結束，但沒有任何機制回頭檢查，推薦或排行程時才發現白跑一趟。破關地圖另外有六個自動排程（每週去哪玩、個人卡、銀行對帳單、早上提醒、活動同步、週一回饋），沒跑或失敗時沒有人知道，常常要過好幾週才發現。

## What Changes

- 每週自動檢查願望清單裡的店家（Google 地點狀態）與展期（備註裡寫的結束日），標記「可能已歇業／暫停營業／展期已結束」，不刪除地點
- 網頁地點卡片顯示這個標記，並有「仍在營業」按鈕可以清掉；每週推薦排程跳過有標記的地點
- 新增排程執行紀錄：每個排程跑完寫一筆成功或失敗（雲端排程在 prompt 結尾寫，webhook 路由在處理完時寫）
- 每天 09:30 檢查所有排程：太久沒有成功紀錄或最後一次失敗，就 LINE 通知阿康；同一個問題 3 天內只通知一次

## Capabilities

### New Capabilities

- `wishlist-freshness`: 願望清單地點的歇業與展期結束檢查、標記、清除
- `schedule-health`: 排程執行紀錄、預期頻率設定、每日健康檢查與 LINE 通知

### Modified Capabilities

（無）

## Impact

- Affected specs: wishlist-freshness、schedule-health（皆新增）
- Affected code:
  - supabase/functions/line-webhook/index.ts：新增 `/freshness`、`/health-check` 路由；`/remind`、`/events-sync`、`/feedback-ask` 處理完寫執行紀錄
  - supabase/functions/line-webhook/hours.ts：匯出 `search` 供歇業檢查共用
  - src/apps/adventure-map/ui.ts、src/apps/adventure-map/supabase.ts、src/shared/types.ts、static/css/map.css（或 list.css）：地點卡片標記與「仍在營業」按鈕
  - supabase/sql/dating_map_upkeep.sql（新檔）
- 資料庫（adventure-map）：`dating_map_places` 加 `stale_reason`、`stale_checked_at`；新表 `dating_map_job_runs`、`dating_map_job_expectations`、`dating_map_job_alerts`；RPC 與兩個 pg_cron 排程
- 雲端排程：每週去哪玩、個人卡（`trig_01JMQUx7oXVam1qtuQcC4n81`）、銀行對帳單（`trig_01W1LTsqjJM1i4VnHAf8urDw`）的 prompt 結尾加寫執行紀錄；每週去哪玩另外跳過有標記的地點
- Google Places 用量：每週最多 15 次，計入現有每月 800 次上限
- 部署：line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`

## Context

- 地點表 `dating_map_places` 一千多筆（CLAUDE.md：讀取要分頁），沒有任何歇業紀錄。`hours.ts` 已能用 Google Places `searchText`＋`pickMatch`（名稱＋距離）判斷 `CLOSED_PERMANENTLY`／`CLOSED_TEMPORARILY`，額度由 `dating_map_take_maps_quota`（每月 800）控管，Google 專案另有每天 100 次上限（`DailyLimitError`）。
- adventure-map 的 pg_cron 以 Vault `line_reminder_key` 帶 `x-reminder-key` 呼叫 webhook（`line-reminder-morning`、`line-events-sync`）。
- 雲端排程三個（每週去哪玩、個人卡、銀行對帳單）用 Supabase 連接器 `execute_sql` 寫資料，結果只寄信。

## Goals / Non-Goals

**Goals:**

- 不刪資料的前提下，讓過期地點在網頁與推薦中看得出來
- 任何排程沒跑、失敗，隔天早上就在 LINE 知道

**Non-Goals:**

- 不自動把地點改狀態或刪除：誤判（Google 對不上、暫停後重開）比漏判傷害大
- 不檢查懶人包各站：推薦當下 `hours.ts` 已即時查營業
- 不監控 health-check 自己：它是資料庫內的 pg_cron，跟資料庫同生共死；資料庫掛了網頁也會壞，看得出來
- 不做網頁上的排程狀態頁

## Decisions

### 歇業標記放在地點表的兩個欄位

`stale_reason text check (stale_reason in ('closed','paused','ended'))`、`stale_checked_at timestamptz`。替代方案是另開檢查紀錄表，但前端只需要「現在有沒有標記」，放在地點列上不用多一次查詢，Realtime 也照常同步。寫入走新 RPC `dating_map_set_stale(p_passphrase, p_id, p_reason, p_checked)`，不動 `dating_map_update` 簽章。座標變動時 trigger 不清標記（換地址不代表重開），由「仍在營業」手動清。

### 歇業檢查每週 15 筆、輪流查

每週三 03:00（UTC 週二 19:00）跑，避開推薦常用的週四、週五與早上；15 筆約佔每日 100 次的 15%、每月 800 次的 8%（估計值，依每次一個 `searchText` 計，沒有分頁）。依 `stale_checked_at` 由舊到新輪流，90 天內查過的跳過，約 1.5 年輪完一次所有商家類地點（以目前約一千筆估計，實際數量以 `select count(*)` 為準）。重用 `hours.ts` 的搜尋與比對：匯出 `search`，不另寫一份。

### 展期用備註日期判斷

自動找到的地點備註格式是「🕒 營業時間或展期（活動寫到哪天為止）」，只認「到／至／~／～／–」後面緊接的完整年月日，取最後一個。沒有年份的「到 11/30」不判斷，避免跨年誤判。這部分不耗 Google 額度，每次掃全部候選。

### 排程回報走同一張紀錄表

`dating_map_job_runs(id, job, ran_at default now(), ok, detail)`。webhook 路由用 RPC `dating_map_job_report(p_passphrase, p_job, p_ok, p_detail)` 寫；雲端排程用連接器直接 INSERT（它們的 `execute_sql` 本來就能寫，SQL 裡拿不到環境變數裡的密碼）。例外是每週去哪玩：它規定不寫資料庫，改由 `/push` 收到 `job: "weekly-outing"` 時代寫；否決「放寬這支排程的寫入權限」，因為它會讀網頁與社群內容，保持唯讀比較安全。替代方案是讀 `cron.job_run_details`，但那只知道 `http_post` 有沒有排進佇列，不知道 webhook 實際成功沒，雲端排程也查不到。

### 預期頻率放在資料表

`dating_map_job_expectations(job primary key, label, max_age_hours, enabled, since)`。新排程只要加一列，不用改程式；`since` 讓剛上線、還沒跑過的排程不會立刻被當成失聯。

### 健康檢查由 pg_cron 呼叫 webhook

pg_cron `line-health-check`（`30 1 * * *`，UTC＝台灣 09:30）呼叫 `line-webhook/health-check`。判斷邏輯放 RPC `dating_map_job_health(p_passphrase, p_now)`（回傳 job、label、status、detail），72 小時去重用 `dating_map_job_alerts(job, status, alerted_at)`，webhook 只負責推播與寫 alert 紀錄。選 09:30：早上提醒 07:50（補跑 08:00）之後，當天沒送到就能在早上知道。

## Implementation Contract

**行為：** 見兩份 spec；網頁卡片多一個標記與按鈕，其他畫面不變。LINE 通知只給 `LINE_REMINDER_OWNER`，altText「⚠️ 排程異常」。

**介面：**

- 欄位：`dating_map_places.stale_reason`、`stale_checked_at`；`PlaceEntry` 加同名欄位
- RPC：`dating_map_set_stale`、`dating_map_job_report`、`dating_map_job_health`
- 表：`dating_map_job_runs`、`dating_map_job_expectations`、`dating_map_job_alerts`（RLS 只開帶密碼的 SELECT）
- 路由：`POST /freshness`、`POST /health-check`，皆驗 `x-reminder-key`，回 `{ ok, ...統計 }`
- pg_cron：`line-places-freshness`（`0 19 * * 2`）、`line-health-check`（`30 1 * * *`）
- SQL：`supabase/sql/dating_map_upkeep.sql`

**失敗模式：** `/freshness` 中途 Google 失敗就停、保留已查結果並在 job run 寫 `ok = true`、detail 寫停在第幾筆（額度用完不算失敗）；寫 RPC 失敗才算 `ok = false`。`/health-check` 推播失敗回 502 並寫 `ok = false`。網頁「仍在營業」失敗跳 toast。

**驗收：**

- `npx tsc`（`src/apps/adventure-map/index.ts`、`supabase/functions/line-webhook/index.ts`）無錯誤，`yarn build` 成功，`grep -l 'adventure-map.bundle.js' static/assets/*.js` 無輸出
- 手動 curl `/freshness` 一次：回傳查了幾筆、標了幾筆；挑一筆標記後網頁卡片出現對應文字，按「仍在營業」後消失
- SQL 驗算 `dating_map_job_health` 對 spec「statuses」五列（用暫存 job 與固定 `p_now`），驗完刪除
- 手動 curl `/health-check`：暫時把某 expectation 的 `max_age_hours` 設成 0 收到 LINE，隔天同狀態不再送；恢復設定
- 三個雲端排程以 RemoteTrigger get 讀回 prompt，結尾都有寫 job run 的段落

**範圍：** 在內：上列欄位、表、RPC、路由、pg_cron、網頁標記、雲端排程 prompt。不在內：自動改地點狀態、懶人包站點檢查、排程狀態網頁。

## Risks / Trade-offs

- [Google 名稱對不上造成漏判] → 對不上只更新 `stale_checked_at`，90 天後再查；不會誤標
- [Google 誤判歇業] → 只標記不刪除，一鍵清除
- [雲端排程忘了寫紀錄] → 那正是健康檢查會抓到的「missing」，等於也在監控 prompt 本身
- [通知太吵] → 同一問題 72 小時一次；全部正常不送
- [`line-outing-feedback` 在 change `outing-feedback-loop` 部署前不存在] → 那一列先以 `enabled = false` 建立，部署後改 true

## Migration Plan

1. 套用 `supabase/sql/dating_map_upkeep.sql`（只有 add column／create，沒有 drop）
2. 部署 line-webhook
3. `yarn build`、push
4. 更新三個雲端排程 prompt
5. 回滾：`select cron.unschedule('line-places-freshness'), cron.unschedule('line-health-check')`，欄位留著不影響

## Open Questions

（無）

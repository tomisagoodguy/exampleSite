## Context

LINE bot（`supabase/functions/line-webhook/`，部署在舊專案 `zvomerdcsxvuymnpuvxk`，資料在 adventure-map `ugjqncbaaeghujjpkvnv`）有三個推薦入口：`/push`（每週排程呼叫，`weeklyMessage` 排卡片）、文字指令「去哪玩」系列與卡片按鈕（`outing.ts` `outingMessage` 的 `go` 步驟，內部呼叫 `suggest.ts` `suggest`）。推薦排序在 `suggest.ts` `candidateOrder`：隨機值＋`WISH_BOOST`（1）＋`OCCASION_BOOST`（1.5）−`DONE_PENALTY`（0.5）等。目前沒有任何推薦被記下來，webhook 只對記帳、定位、想做清單等寫入資料庫。

公帳每月總預算是前端常數 `data.ts` `LEDGER_MONTHLY_BUDGET`（20000），`ledger.ts` 的預算框直接讀它；分類月預算則已在 `dating_map_ledger_categories.monthly_budget`。

adventure-map 的 pg_cron 已有三個排程以 `net.http_post` 呼叫 webhook，header `x-reminder-key` 取自 Vault `line_reminder_key`（`line-reminder-morning`、`line-events-sync`）。

進行中的 change `line-outing-live-origin` 也在改 `candidateOrder`（加距離扣分）與 `outingMessage` 的參數。

## Goals / Non-Goals

**Goals:**

- 每一次推給人看的懶人包都有紀錄，週一問結果，答案存下來
- 由紀錄與既有資料算出喜好分數，LINE「去哪玩」與每週排程都會用
- 公帳總預算只有一個來源（資料庫），超出進度時推薦偏向省錢路線

**Non-Goals:**

- 照片不納入喜好分數：照片是 repo 裡的靜態檔，資料庫查不到，要納入得另外同步清單
- 公帳花費不直接當喜好訊號：公帳分類（吃飯、玩樂…）跟地點分類對不上，也分不出是否因為喜歡才花
- 不做網頁上的回饋入口或喜好分數畫面：先用 LINE 收資料，累積一段時間再決定要不要顯示
- 不改「找吃的」「隨便吃」的排序：那邊是 Google 即時結果，跟懶人包是不同資料
- 不改每週推薦的 8 週不重複規則與節慶規則

## Decisions

### 推薦紀錄與回饋存在同一張表

`dating_map_outing_log` 一列＝一次推給一個人的一條懶人包；回饋欄位（`feedback`、`feedback_by`、`feedback_at`）直接放在這列。替代方案是另開回饋表，但回饋與推薦一對一，分開只會多一次 join。換一個用 `replaced_log_id` 指向被換掉的那列，喜好分數與週一詢問都靠它判斷「被換掉」。

欄位：`id`、`created_at`、`kind`（`weekly`／`suggest`，CHECK）、`guide_id`（→ `dating_map_guides`，`on delete cascade`）、`target_date`、`person`、`replaced_log_id`（→ 自己，`on delete set null`）、`feedback`（`loved`／`ok`／`meh`／`skipped`，CHECK，可空）、`feedback_by`、`feedback_at`。

### 卡片按鈕帶推薦紀錄 id

推出路線時先寫紀錄拿到 id，再把 id 放進「換一個」與回饋按鈕的 postback data（例如 `fb:<id>:loved`）。LINE postback data 上限 300 字元；現有 outing postback 沒有長度檢查（只有 `pick.ts` 有 280 字元保護），id 只加幾個字，實作時在產生 postback 的地方加上超過 300 字元就丟掉 id 的保護。寫紀錄失敗時 id 為空，按鈕照舊產生，換一個就不帶 `replaced_log_id`。

### 週一詢問由 pg_cron 呼叫新路由

新增 pg_cron `line-outing-feedback`（`0 2 * * 1`，UTC＝台灣週一 10:00），照 `line-reminder-morning` 的寫法以 Vault `line_reminder_key` 帶 `x-reminder-key` 呼叫 `line-webhook/feedback-ask`。選這個而不是雲端排程：只是查表加推播，不需要 Claude，pg_cron 不吃用量、不會因為用完而沒跑。選人、去重、最多 3 條的邏輯放在 RPC `dating_map_outing_feedback_due(p_today date)`，回傳 `person, log_id, guide_id, title, target_date, kind`，webhook 只負責排卡片與推播。

### 週一詢問推不出去時，週二到週四自動補問

使用者要求排程遇到用量用完時，有用量後要自動補上。週一詢問不用 Claude，但 LINE 推播有每月則數上限，也可能暫時故障。`dating_map_outing_log` 加 `asked_at`，推播成功後由 RPC `dating_map_outing_feedback_asked` 標記；`dating_map_outing_feedback_due` 跳過同週末同懶人包已標記的列。pg_cron 改成 `0 2 * * 1-4`，週二到週四只會推出上次沒推出去的；週二到週四 `p_today` 仍在同一週，「上週六日」不變。替代方案是 webhook 自己排隊重送，但 pg_cron 已經每天跑，多三次查詢比較簡單。每次執行都寫 `dating_map_job_runs`，連續失敗時健康檢查會通知。

每週去哪玩雲端排程吃 Claude 用量：cron 改成週四到週六每天 08:07、20:07，開頭先查信（做完就略過），再查 3 天內有沒有 `weekly` 推薦紀錄（有紀錄但沒信＝推播後用量用完，只補寄信，避免重複推播與重複寫入）。

### 喜好分數用 view 即時算

`dating_map_taste` 是 view（`security_invoker = true`，讀取同樣要密碼）。資料量小（推薦紀錄一週幾十筆、地點一千多筆），即時算不需要排程或快取表，也不會有「快取沒更新」的問題。正規化用 `raw / (abs(raw) + 5)`：單一訊號不會讓分數衝太高，訊號越多越接近 ±1。

### 喜好加權小於願望清單加權

`TASTE_BOOST` 定為 0.5，乘上介於 −1 到 1 的 guideTaste，最多影響 ±0.5，比 `WISH_BOOST`（1）和 `OCCASION_BOOST`（1.5）小，也在隨機值範圍內：兩人明確說想去的、節慶限定的仍然優先，喜好只在條件相近時決定先後，也不會讓推薦只剩同一種。`THRIFTY_BOOST` 定為 0.8，同理小於願望清單。這兩個值是估計值，上線一個月後用推薦紀錄看「被換掉」比例再調。

### 總預算搬進設定表，前端保留備援

新增 `dating_map_settings(key text primary key, value jsonb, updated_at)`，先放 `ledger_monthly_budget`。前端照 `applyLedgerCategories` 的模式：讀到就覆蓋，讀不到用 `LEDGER_MONTHLY_BUDGET`。這樣網頁、LINE、雲端排程三邊讀同一個值。修改預算暫時用 SQL，不做網頁表單（現在改常數也要改程式）。

### 本月預算狀態由 RPC 計算

`dating_map_budget_status(p_today date)` 回傳 `budget`、`spent`、`pace_limit`、`thrifty`，規則照 spec。放在資料庫算，webhook 與雲端排程都只讀結果，不各自實作一份。只算 `kind = 'expense'`（退款是負數支出，一起加），不看付款方式，跟前端預算框的 `expensesIn` 定義一致。

### 省錢路線用站點分類與花費文字判斷

懶人包沒有總價欄位。判斷「便宜」：各站地點不是 `stay`／`diy`，且各站 `cost` 為空或含「免費」。`cost` 只填來源原文，空白多半代表沒寫而不是免費，所以這個判斷偏寬鬆；它只影響加權，不會把路線排除。

## Implementation Contract

**行為：**

- 正式 `/push` 成功後，每個收件人 × 每個 pick 一列 `weekly` 紀錄；dryRun 不寫
- 「去哪玩」每推出一條路線寫一列 `suggest`；「換一個」寫新列並填 `replaced_log_id`
- 週一 10:00 台灣時間，有待問推薦的人收到一則 Flex：每條懶人包一個區塊、四個按鈕；沒有就不送
- 按回饋按鈕：同週末同一條懶人包的未回饋紀錄都更新，回覆「記下了：<標題> 😍」這類一句話；再按別的按鈕會改掉
- 「去哪玩」排序多兩項：`0.5 × guideTaste`、省錢月份的 `0.8 × cheap`；省錢月份的便宜路線卡片多一個「💸 這個月省一點」標籤
- 網頁公帳回顧的總預算讀 `dating_map_settings`

**介面：**

- RPC（皆 security definer，檢查 `p_passphrase`）：`dating_map_log_outing(p_passphrase, p_kind, p_guide_id, p_target_date, p_person, p_replaced_log_id) returns bigint`、`dating_map_outing_feedback(p_passphrase, p_log_id, p_rating, p_person) returns text`（回傳懶人包標題）、`dating_map_outing_feedback_due(p_passphrase, p_today) returns table(...)`、`dating_map_budget_status(p_passphrase, p_today) returns table(budget numeric, spent numeric, pace_limit numeric, thrifty boolean)`
- view：`dating_map_taste(key text, kind text /* 'category' | 'scene' */, raw numeric, weight numeric)`
- 設定表：`dating_map_settings(key, value jsonb)`，`ledger_monthly_budget` 的 value 是數字或 JSON null
- webhook 路由：`POST /feedback-ask`，header `x-reminder-key`，回 `{ sent: number, people: string[] }`
- postback：`fb:<logId>:<loved|ok|meh|skipped>`
- SQL 全部寫在 `supabase/sql/dating_map_outing_feedback.sql`，含 RLS、grant、pg_cron 註冊

**失敗模式：**

- 寫紀錄失敗：`console.error`，回覆照常
- 讀喜好或預算失敗：該項當 0／非省錢，推薦照常
- `/feedback-ask` 推播失敗：回 502 並寫明哪個人失敗；不重送（pg_cron 不重試）
- 回饋 RPC 失敗：回覆「沒記到，等一下再按一次」

**驗收：**

- `npx tsc`（CLAUDE.md 指令）對 `supabase/functions/line-webhook/index.ts` 與 `src/apps/adventure-map/index.ts` 無錯誤；`yarn build` 成功
- SQL 套用後：`select * from dating_map_taste` 有 12 個 key（9 分類＋3 場景）；用一筆假紀錄＋`loved` 驗算 weight 與 spec 範例一致後刪除假資料
- `dating_map_budget_status` 對 spec 範例表的四種情況回傳正確（用固定 `p_today` 與暫存資料驗算）
- `/push` 帶 `dryRun: true` 不寫紀錄；`/feedback-ask` 手動呼叫一次，有待問就收到 LINE 訊息並按按鈕寫入
- Playwright：網頁公帳回顧在設定表有值時顯示該值，攔截設定表請求回錯誤時顯示常數值

**範圍：**

- 在內：上列表、view、RPC、pg_cron、webhook 路由與排序、前端總預算來源、每週排程 prompt 加讀喜好與預算
- 不在內：網頁回饋入口、喜好分數視覺化、照片與公帳當喜好訊號、找吃的排序、修改預算的網頁表單

## Risks / Trade-offs

- [回饋太少，分數一直接近 0] → 已去過與寶寶按讚的地點也算訊號，第一天就有分數；週一只問最多 3 條，降低回答負擔
- [喜好讓推薦越來越單一] → 加權上限 0.5 小於隨機範圍，且被換掉會扣分，同一類推太多次被換掉就會降
- [`line-outing-live-origin` 同時改 `candidateOrder`] → 本 change 實作前先完成或合併它，排序項目直接疊加
- [寶寶的身分名稱寫死「小黃」] → 與 `paid_by`、`IDENTITIES` 同一個名字；改名要一起改 view
- [加權常數是估計值] → 上線一個月後查 `dating_map_outing_log` 被換掉的比例與回饋分布再調整

## Migration Plan

1. 套用 `supabase/sql/dating_map_outing_feedback.sql`（只有 create，沒有 drop），`dating_map_settings` 寫入 `ledger_monthly_budget = 20000`（與現有常數相同，畫面不變）
2. 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`
3. `yarn build`、push，網頁改讀設定表
4. 更新每週排程 prompt
5. 回滾：`select cron.unschedule('line-outing-feedback')`，webhook 重新部署舊版；表留著不影響其他功能

## Open Questions

（無）

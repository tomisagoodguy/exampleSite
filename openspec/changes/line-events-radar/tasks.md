## 1. 資料庫與每日同步排程（`adventure-map`）

- [x] 1.1 建立 `supabase/sql/dating_map_events.sql`（含 `dating_map_events` 表、索引、RLS 與 `dating_map_upsert_events`／`dating_map_save_event`／`dating_map_delete_event` RPC），對應 Requirement: 活動資料表與權限控制、Decision 1。驗證：在 `adventure-map` 執行 SQL 並查 `pg_tables` 與 `get_advisors` 確認零安全警告。
- [x] 1.2 在 `adventure-map` 建立 `pg_cron` 排程 `line-events-sync`，對應 Requirement: 雙北／北北基 Open Data 自動同步、Decision 2。驗證：查詢 `cron.job` 確認排程啟用且指向 `/events-sync`。

## 2. LINE Webhook 活動模組與 Open Data 同步

- [x] 2.1 新增 `supabase/functions/line-webhook/events.ts`（實作文化部 Open Data 同步、活動查詢排序、Flex Carousel 卡片與 Quick Reply），對應 Requirement: 雙北／北北基 Open Data 自動同步、Requirement: LINE 活動指令與繪本風卡片查詢、Decision 3、Decision 4。驗證：Deno 型別檢查無錯誤。
- [x] 2.2 更新 `parse.ts`、`cards.ts`、`outing.ts`、`index.ts`（新增活動文字指令、Quick Reply 入口、postback 處理、`/events-sync` 路由與 `/push` `includeEvents` 支援），對應 Requirement: LINE 活動指令與繪本風卡片查詢、Requirement: 每週推播整合近期活動、Decision 2、Decision 4。驗證：部署至 `my-case-tracker`（`verify_jwt: false`）並逐檔比對線上程式碼一致。

## 3. LIFF 入口與破關地圖網頁整合

- [x] 3.1 更新 `static/adventure-map/line-ledger/index.html`，在「🗺️ 去哪玩」分頁新增活動快捷指令按鈕，對應 Requirement: LIFF 入口與破關地圖網頁同步呈現。驗證：核對 `IDEAS` 指令文字與 `parse.ts` `COMMANDS` 完全一致。
- [x] 3.2 新增 `src/apps/adventure-map/events.ts` 並整合進 `supabase.ts`、`index.ts`、`layouts/adventure-map/list.html`、`styles/list.css`（願望清單頂部「🎪 最近雙北活動」折疊區、分類篩選、手動新增／刪除、一鍵收進願望清單），對應 Requirement: LIFF 入口與破關地圖網頁同步呈現、Decision 5。驗證：`yarn build` 與 `npx tsc --noEmit` 通過，並確認 390px 手機／桌面與日夜雙主題樣式使用 `--adv-*` token。

## 4. 實測與文件更新

- [x] 4.1 實測呼叫線上 `POST /events-sync` 寫入真實文化部雙北／北北基活動資料，並以 `POST /push` `dryRun: true` + `includeEvents: true` 驗證 LINE Flex 卡片格式通過 LINE 官方驗證。驗證：查詢 `dating_map_events` 有真實資料且 `validate/push` 回傳 `valid: true`。
- [x] 4.2 更新 `CLAUDE.md` 記錄活動資料表、指令、排程與 `/push` `includeEvents` 用法。驗證：檢查 `git status` 與 `git diff` 確認無敏感資訊或臨時檔。

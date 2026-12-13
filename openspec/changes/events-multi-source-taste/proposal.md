## Why

活動雷達目前只同步文化部 iCulture 6 個分類，資料庫 85 筆全來自同一個來源，市集、節慶、戲劇、電影與親子類活動幾乎看不到；推薦順序也只看快結束、免費與精選，不會知道你們喜歡什麼。這次加更多官方來源並讓排序依你們的反應自動調整，結果都寫進既有的 `dating_map_events` 與願望清單。

## What Changes

- 新增 2 個官方 Open Data 來源：交通部觀光署觀光資訊資料庫「活動」V2.0（每日更新的 JSON zip）與新北市文化局藝文活動 CSV；文化部再多抓戲劇、舞蹈、電影、研習課程 4 類
- 同步改為三個來源平行抓取、各自寫入，並加跨來源去重（同一場活動只留優先序最高的來源）與「整批成功才清掉已下架活動」
- 每筆活動自動標上興趣 tag（藝術、攝影、手作、親子、動漫、燈飾等 20 類）
- LINE 活動卡片新增「💖 想去」「🙅 沒興趣」按鈕；想去會直接進願望清單（proposed）並按讚，沒興趣的活動之後不再推
- 新增 `dating_map_event_signals` 記錄每個人對活動的反應，網頁「➕ 收進願望」也會記一筆
- 新增 `dating_map_event_taste` view，依反應、後來是否「去過」、既有 `dating_map_taste` 分類口味計算活動口味，排序加上口味分並保留一格「換換口味」

## Capabilities

### New Capabilities

（無）

### Modified Capabilities

- `line-events`（規格仍在 `line-events-radar` 變更中、尚未歸檔）：新增多來源同步與去重、活動反應紀錄、活動口味排序三條需求

## Impact

- Affected code:
  - New: `supabase/sql/dating_map_event_sources_taste.sql`, `supabase/functions/line-webhook/event-sources.ts`
  - Modified: `supabase/functions/line-webhook/events.ts`, `supabase/functions/line-webhook/index.ts`, `supabase/functions/line-webhook/wish.ts`, `src/apps/adventure-map/supabase.ts`, `src/apps/adventure-map/index.ts`, `CLAUDE.md`
- Database（`adventure-map`：`ugjqncbaaeghujjpkvnv`）：`dating_map_events` 放寬 `source` 檢查並加 `tags`、`dedup_key` 欄位；重建 `dating_map_upsert_events`（多一個 `p_prune` 參數，預設 false，舊呼叫不受影響）；新增 `dating_map_event_signals` 表、`dating_map_event_signal` RPC、`dating_map_event_taste` view
- Edge Function（`zvomerdcsxvuymnpuvxk`）：重新部署 `line-webhook`，不需新 secret；沿用既有 `line-events-sync` 排程，不新增 `pg_cron`
- 網頁：`src/` 有改，需要 `yarn build` 更新 `static/` 打包檔

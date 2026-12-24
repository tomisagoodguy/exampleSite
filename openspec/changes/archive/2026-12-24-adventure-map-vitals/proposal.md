## Why

破關地圖最近幾次提速（同時讀資料、先顯示上次存的資料、資料沒變就不重抓）都在輸入密碼之後才發生，Lighthouse 只量得到密碼頁，沒有任何數字能說明兩人手機上實際打開要多久。之後再做優化也只能靠猜，所以先在真實使用中把速度記下來。

## What Changes

- 破關地圖解鎖後，在背景量這次打開頁面的速度，離開頁面（切走、關掉）時一次送出：
  - 瀏覽器標準指標：LCP、INP、CLS、FCP、TTFB（用 `web-vitals` 套件量）
  - 兩個自訂指標：從開始載入到「先畫出手機裡存的上次資料」、到「網路讀回的新資料畫好」各花多久；資料庫沒變而跳過重畫時記成「沒變動」
  - 每次附上：手機或桌面、連線類型（瀏覽器有提供時）、bundle 版本、是誰（已選身分時）
- adventure-map Supabase 新增資料表 `dating_map_vitals` 存紀錄，寫入只走驗密碼的 RPC `dating_map_log_vitals`
- 新增 view `dating_map_vitals_weekly`：依週、指標、裝置算筆數與 p75，用 SQL 就能看趨勢
- 前端用 yarn 加 `web-vitals`；量測程式獨立成分包，第一次畫面之後才載入，不拖慢進站

## Non-Goals (optional)

（見 design.md 的 Goals / Non-Goals）

## Capabilities

### New Capabilities

- `adventure-map-vitals`: 破關地圖記錄真實使用者的載入速度（標準指標＋自訂的資料出現時間），存進資料庫並可依週彙總

### Modified Capabilities

（無）

## Impact

- 前端：src/apps/adventure-map/index.ts（在 init 標記資料畫出的時間點、第一次畫面後載入量測分包）、新增 src/apps/adventure-map/vitals.ts、src/apps/adventure-map/supabase.ts（送出紀錄的函式）
- 套件：package.json 加 `web-vitals`（yarn）
- 資料庫（adventure-map 專案 ugjqncbaaeghujjpkvnv）：新增 supabase/sql/dating_map_vitals.sql（表、RLS、RPC、彙總 view）；要先由使用者同意後執行 SQL 再部署前端
- 建置輸出：static/js、static/assets 重新 build
- 不影響 LINE bot、其他頁面、Realtime 同步（這張表不接 dating_map_sync）

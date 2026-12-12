## Context

活動目前由 `src/apps/adventure-map/events.ts` 的 `renderRecentEvents` 畫進願望清單頂部的 `#adv-idea-events`（一個 `<details>` 收合區塊，預設只列幾筆、可展開全部），吃全頁搜尋與「☔ 雨天可去」。`fetchEvents` 只讀 `end_date >= 今天` 的活動，所以已結束的不會顯示。

資料面：2026-12-12 實測 `dating_map_events` 80 筆（全是 `iculture`），51 筆有座標、29 筆沒有；`dating_map_upsert_events` 寫入時 `lat = coalesce(excluded.lat, 舊值)`，所以補上的座標不會被後續同步洗掉。清理只刪 `source = p_source` 且結束超過 7 天的列。

同步程式 `syncEvents` 在 `line-webhook`（部署在舊專案），用 anon key＋`x-dating-map-pass` 連 adventure-map，沒有 service role，不能直接 UPDATE 表，只能走 RPC。

分頁：手機 `#adv-tabbar` 的「🎒 玩」子分頁列目前 6 顆 `.adv-tab`（idea、proposed、itinerary、guides、achievements、trips），桌面 `#adv-deskbar` 是 5 顆按鈕；`setupTabBar` 以 `#adv-app-root[data-active-tab]` 切換，`map.css` 依 `data-active-tab` 決定藏哪些篩選列。

## Goals / Non-Goals

**Goals:**

- 活動有自己的分頁，願望清單只剩自己存的地點
- 可依目前位置由近到遠看活動
- 沒座標的活動在每天同步時盡量補上
- 任何來源的過期活動都會被清掉

**Non-Goals:**

- 不在活動分頁畫地圖（Leaflet）；只排序與標公里數
- 不算路線距離或交通時間，只算直線距離
- 不改 LINE 活動卡片的排序（LINE 仍以士林為原點）
- 不另外排程補座標，也不回補已結束的活動
- 不改 `fetchEvents` 的 200 筆上限

## Decisions

### 活動獨立成第七個「玩」子分頁

新增 `data-tab="events"` 的 `.adv-section--guides` 區塊與手機、桌面各一顆按鈕，按鈕標 `🎪 活動` 與未結束數量。比起「併入懶人包頁用切換鈕」，獨立分頁的入口一眼看得到（符合「放進破關地圖＝介面上有入口」），而且不用動懶人包的篩選列。風險是 390px 放不下七顆：做完先截圖，若標籤被截斷就把手機子分頁標籤縮成兩字（例：「願望清單」→「願望」），不換方案。活動分頁跟懶人包同一組：藏分類、屬性、地區篩選列，吃搜尋框；不再吃「☔ 雨天可去」（那顆在活動分頁看不到），活動自己的「室內」若需要由分類 chip 之外另行處理，不在本次範圍。

### 依距離排序在前端算直線距離

排序按鈕「🗓️ 快結束的」（預設）／「📍 離我近的」放在分類 chip 列上方。按下才呼叫 `navigator.geolocation.getCurrentPosition`（`enableHighAccuracy: false`、`timeout: 8000`、`maximumAge: 300000`），用 haversine 算公里數。位置只存在模組變數，重新整理就消失，不寫 localStorage、不送伺服器。排序選擇本身也只存模組變數。選了「離我近的」時改成全部列出（不套「先列幾筆」的截斷），避免近的被截掉。

### 同步時在寫入前補座標

在 `syncEvents` 呼叫 `dating_map_upsert_events` 之前：先查 `dating_map_events` 中 `source = 'iculture'` 且已有座標的 `external_id`，排除掉；剩下沒座標的依 `end_date` 由近到遠取前 30 筆，逐一（並行 4）查 ArcGIS，先地址、再場地名，分數 ≥ 90、落在北北基框（緯度 24.6–25.35、經度 121.25–122.05），而且 `Addr_type` 不是縣市／鄉鎮／郵遞區這種面的比對（`Locality`、`Region`、`Zone`、`Postal*`、`Country`）才寫進 payload。最後這條是上線後抽查補上的：地址只寫「臺北市」的活動被定位到市中心，會讓距離排序出錯 的 `lat` / `lng`。因為 upsert 用 `coalesce`，查到的座標之後不會被沒座標的來源資料蓋掉，所以不用改 SQL、也不用新 RPC。每筆查詢 5 秒逾時；查詢失敗只記 `console.warn`。回傳統計多一個 `geocoded`。不選「寫入後再用 RPC 更新」，因為那要新開一支寫座標的 RPC，權限面更大。

### 過期清理不分來源

`dating_map_upsert_events` 結尾的 `delete` 拿掉 `source = p_source` 條件。函式是 `create or replace`，不含 DROP，可以直接用 migration 套用；同時更新 `supabase/sql/dating_map_events.sql` 的原始碼與註解。

## Implementation Contract

- **行為**：願望清單不再有活動區塊；「🎪 活動」分頁列出未結束活動、分類 chip、搜尋、新增／刪除／收進願望清單照舊；「📍 離我近的」排序依直線距離，卡片顯示 `0.8 km` 這種一位小數，沒座標顯示「位置未知」並排最後。
- **介面**：`renderRecentEvents` 改掛到新分頁的掛載點（`#adv-events-mount`），參數多一個排序狀態與目前位置（`{ lat: number; lng: number } | null`）及 `onSortChange` 回呼；`index.ts` 持有 `currentEventSort: 'default' | 'nearby'` 與 `eventOrigin`。`syncEvents` 回傳 `{ fetched, upserted, byCategory, geocoded }`。
- **失敗模式**：定位被拒／逾時 → 回預設排序＋toast「讀不到你的位置，先照結束日排」；ArcGIS 失敗 → 該筆維持沒座標、同步照常成功；分頁在 390px 放不下 → 縮短手機子分頁標籤。
- **驗收**：`yarn build` 成功且 `grep -l 'adventure-map.bundle.js' static/assets/*.js` 無輸出；CLAUDE.md 指定的 `tsc` 指令無錯誤；Playwright（假資料）在 390px 與 1280px 截圖確認分頁、排序與「位置未知」；手動呼叫 `events-sync` 後查 `select count(*) filter (where lat is not null) from dating_map_events` 比 51 多；SQL 驗證插入一筆 `manual`、`end_date` 為 8 天前的活動，跑一次 `dating_map_upsert_events('curated','[]')` 後該列消失。
- **範圍**：只動網頁活動顯示、`syncEvents` 補座標與清理 SQL；LINE 卡片、每週推播、`fetchEvents` 查詢條件不動。

## Risks / Trade-offs

- [七顆子分頁在小螢幕擠] → 實測 390px 截圖，放不下就縮短標籤
- [ArcGIS 以場地名查到同名地點] → 北北基框＋分數門檻擋掉；框內同名仍可能錯，接受（只影響排序）
- [並行查詢拉長同步時間] → 上限 30 筆、並行 4、每筆 5 秒逾時，每筆最多查地址、場地名兩次，最壞約 30 × 2 × 5 秒 ÷ 4 ≈ 75 秒，在 Edge Function 時限內（估計值；2026-12-12 手動觸發補 29 筆成功，沒有量耗時）。排程 `line-events-sync` 的 `timeout_milliseconds` 是 45 秒，超過時 `net._http_response` 會記成逾時（函式是否照常跑完未驗證）；之後每天只補新增的少數幾筆，預期不會接近上限，若哪天看到逾時再把排程逾時調高
- [`curated` 寫入 `[]` 也會觸發清理] → 這是預期行為，清理本來就該全表做
- [補座標比例] → 29 筆裡能補多少未知（文化部資料多半有地址，預期過半，以部署後查詢確認）

## Migration Plan

1. 套用 `dating_map_upsert_events` 的 migration 到 adventure-map
2. 部署 `line-webhook`（`project_id` 用 `zvomerdcsxvuymnpuvxk`），手動觸發一次 `events-sync`
3. `yarn build`、確認 `static/assets/` 無 ` D`，commit＋push

回滾：前端 revert commit；SQL 以舊版函式重新 `create or replace`；`line-webhook` 重新部署前一版。

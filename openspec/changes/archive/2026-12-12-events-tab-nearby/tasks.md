## 1. 資料庫與同步

- [x] 1.1 Expired events are removed regardless of source：依「過期清理不分來源」改 `dating_map_upsert_events`，拿掉清理的 `source = p_source` 條件，更新 `supabase/sql/dating_map_events.sql` 原始碼與註解並以 migration 套用到 adventure-map。驗證：插入一筆 `manual`、`end_date` 為 8 天前的測試活動，執行 `select dating_map_upsert_events('curated','[]'::jsonb)` 後該列不存在
- [x] 1.2 Fill missing event coordinates during daily sync：依「同步時在寫入前補座標」在 `supabase/functions/line-webhook/events.ts` 的 `syncEvents` 寫入前，對來源與資料庫都沒座標的活動查 ArcGIS（地址→場地名、分數 ≥ 90、北北基框、最多 30 筆、並行 4、5 秒逾時），結果帶進 upsert payload，回傳多 `geocoded`。驗證：`supabase/functions/line-webhook` 以 `deno check` 通過；部署到舊專案（`zvomerdcsxvuymnpuvxk`）後手動觸發 `events-sync`，回應的 `geocoded` > 0，且有座標的活動數比 51 多

## 2. 活動分頁

- [x] 2.1 Dedicated events tab：依「活動獨立成第七個「玩」子分頁」在 `layouts/adventure-map/list.html` 新增 `data-tab="events"` 區塊（`#adv-events-mount`）、手機 `.adv-tab` 與桌面 `.adv-deskbar__btn` 各一顆「🎪 活動」並帶未結束數量，移除願望清單裡的 `#adv-idea-events`；`events.ts` 改畫到新掛載點、不再用 `<details>` 收合；`index.ts` `setupTabBar` 認得 `events`，`defaultTab()` 不選它；`map.css` 在活動分頁藏分類／屬性／地區篩選列。驗證：Playwright 假資料在 1280px 點「🎪 活動」看到活動清單與分類 chip、篩選列被藏起，願望清單分頁沒有活動區塊
- [x] 2.2 Sort events by distance from the user：依「依距離排序在前端算直線距離」在活動分頁加「🗓️ 快結束的／📍 離我近的」切換，按下才要定位，有座標依距離排並標 `N.N km`、沒座標排最後標「位置未知」，選近的時不截斷清單；定位失敗回預設排序並 toast。驗證：Playwright 以 `context.grant_permissions(['geolocation'])`＋`geolocation` 設定士林站座標，三筆假活動（0.8 km、5.2 km、無座標）依序為 0.8 → 5.2 → 位置未知；不給權限時清單維持結束日排序並出現 toast [after: 2.1]
- [x] 2.3 手機 390px 七顆子分頁都完整顯示（Dedicated events tab 的 390px 情境）：在 390px 截圖確認七顆 `.adv-tab` 沒有被裁切，放不下就縮短手機子分頁標籤。驗證：390px 截圖人工檢查，並用 Playwright 量每顆 `.adv-tab` 的 `getBoundingClientRect().right <= 390` [after: 2.1]

## 3. 建置與收尾

- [x] 3.1 前端建置可部署：`yarn build` 成功，`grep -l 'adventure-map.bundle.js' static/assets/*.js` 沒有輸出，CLAUDE.md 的 `tsc --noEmit` 指令對 `src/apps/adventure-map/index.ts` 沒有錯誤，`git status` 的 `static/assets/` 沒有 ` D`；夜間模式（`color_scheme="dark"`）截圖排序按鈕與距離標籤看得清楚 [after: 2.2, 2.3]
- [x] 3.2 文件同步：更新 CLAUDE.md「🎪 最近雙北活動」段落，寫明活動在獨立分頁、「📍 離我近的」排序、同步會補座標與清理不分來源。驗證：內容審閱，段落不再寫「願望清單頂部」 [after: 1.1, 1.2, 3.1]

## 1. 基準量測

- [x] 1.1 把稽核腳本（改版前版本保存在本 change 的 `audit/` 資料夾：`audit.py`、`scen.py`、`common.py` 等，量測筆記在 `audit/report.md`）整併成 `scripts/mobile-ia-audit.py`，`uv run --with playwright python -I scripts/mobile-ia-audit.py --out <資料夾>` 可重跑，自動起停 hugo server，輸出 design.md「改版前基準」表上的同樣欄位（各分頁首屏第一個可操作元素的 y、頁高、情境 A／B 步驟數、DOM 節點數、小於 44px 觸控目標數）。驗證：重跑一次，數字與 design.md 改版前基準差距在 10% 內

## 2. 熱度與推薦純函式

- [x] 2.1 新增 `src/apps/adventure-map/heat.ts` 的 `placeHeat`、`isBaobaoWant`，滿足 Requirement: Place heat score（依 design 決策「熱度與今天推薦是純函式、放在 src/apps/adventure-map」）。驗證：`npx -y tsx scripts/check-heat.ts` 涵蓋規格 Example 表 5 列與 nope 排除情境，全部通過
- [x] 2.2 新增 `src/apps/adventure-map/today.ts` 的 `todayPicks`，滿足 Requirement: Today picks selection（同區最多 2 筆、季節補位、平手規則）與 Requirement: Rain-aware picks 的室內過濾（`wet: true` 只留 `is_indoor`、`wet: null` 不過濾）。驗證：`npx -y tsx scripts/check-today-picks.ts` 涵蓋 Area variety、In season through a guide、Nothing signalled yet、Rainy day、Weather unavailable 五個情境 [after: 2.1]

## 3. 手機四分頁導覽

- [x] 3.1 在 `index.ts` 加 `TAB_GROUP` 與 `#adv-app-root[data-active-group]`，`list.html` 底部列改成單層 4 顆群組按鈕＋`#adv-subnav` 子畫面切換列，滿足 Requirement: Mobile bottom bar shows four groups 與 Requirement: Each group switches sub-views from a top segmented control（依 design 決策「分頁群組只是 data-active-tab 之上的一層」「子畫面切換列用一個共用元件」）；底部列自動收起照常運作。驗證：tsc 無錯誤；Playwright 390px 白天／夜晚截圖 4 顆不截字、觸控目標 ≥44px，切群組再切回記得子畫面；1280px 截圖 deskbar 與改版前一致 [after: 1.1]
  - spectra-exclude: adventure-map-mobile-nav / Four buttons at 390px | 只有這個畫面的尺寸與位置，改壞在改的地方就看得到（不跨使用處）；以 Playwright 量測驗收（design.md「改版後量測」）
  - spectra-exclude: adventure-map-mobile-nav / Desktop unaffected | 只有這個畫面的尺寸與位置，改壞在改的地方就看得到（不跨使用處）；以 Playwright 量測驗收（design.md「改版後量測」）
  - spectra-exclude: adventure-map-mobile-nav / Switch inside a group | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證
- [x] 3.2 記帳群組隱藏子畫面列，「＋ 記一筆」改為浮動按鈕並沿用原本新增公帳的處理函式。驗證：Playwright 390px 點記帳 → 無子畫面列、點浮動按鈕開出記一筆視窗；白天／夜晚各截一張；1280px 公帳頁與改版前一致 [after: 3.1]
  - spectra-exclude: adventure-map-mobile-nav / Ledger has no segmented control | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證
- [x] 3.3 `defaultTab()` 依 Requirement: Opening group follows current activity 在手機選 `proposed` 或 `today`、桌面維持原邏輯（design 決策「開場分頁在手機與桌面分開判斷」）；`?tab=` 依 Requirement: Legacy tab links resolve to the new groups 對照表處理。驗證：Playwright 對照表 10 列逐一開網址，檢查 `data-active-group` 與 `data-active-tab`；有提案／沒提案各開一次確認開場 [after: 3.1]

- [x] 3.4 手機非推薦子畫面改顯示精簡標題列，滿足 Requirement: Compact header outside the today view（design 決策「非推薦畫面改用精簡標題列」）。驗證：Playwright 390×844 逐一切 8 個子畫面，量第一個可操作元素 y < 200px（推薦除外）、精簡標題列高 ≤ 64px、點「📅 最近行程要去哪？」開出原本的卡片；白天／夜晚截圖；1280px Hero 與改版前一致 [after: 3.1]
  - spectra-exclude: adventure-map-mobile-nav / Trips content visible without scrolling | 只有這個畫面的尺寸與位置，改壞在改的地方就看得到（不跨使用處）；以 Playwright 量測驗收（design.md「改版後量測」）
  - spectra-exclude: adventure-map-mobile-nav / Hero actions still reachable | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證
- [x] 3.5 `groupItineraryByDay` 改成未來先列、過去收進「📒 已去過 N 天」，滿足 Requirement: Itinerary lists upcoming days first（design 決策「行程先列未來」）。驗證：Playwright 假資料 26 筆過去 done＋12/26、12/27 confirmed，390px 首屏內看到 12/26，已去過預設收合；1280px 規劃看板右欄同樣順序；白天／夜晚截圖 [after: 3.1]

## 4. 今天推薦畫面

- [x] 4.1 `rainplan.ts` export `requestWeather` 與 `DayWeather`（design 決策「天氣沿用 rainplan 的請求」），新增 `data-tab="today"` 區塊：查士林今天天氣（5 秒逾時）→ `todayPicks` → 畫最多 5 張卡＋本月懶人包入口卡，下雨顯示 ☔ 橫幅，沒候選顯示空狀態，滿足 Requirement: Today picks selection 與 Requirement: Rain-aware picks。驗證：`yarn build` 後 rainplan 仍是獨立分包；Playwright 390px 白天／夜晚截圖；用 route 把 Open-Meteo 改成下雨、改成 500 各跑一次，確認橫幅與室內過濾、失敗不跳錯誤 [after: 2.2, 3.1]
- [x] 4.2 推薦卡「🗳️ 提案」「👎 不要」接既有提案與表情投票流程，動作後該卡消失，滿足 Requirement: Pick card actions。驗證：Playwright 點提案 → 卡片消失、計畫 › 提案出現該地點；點不要 → 卡片消失且送出的 reaction 為 `nope`（攔截請求檢查 body）；1280px 不顯示推薦區塊 [after: 4.1]
  - spectra-exclude: adventure-map-today-picks / Propose from a pick | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證

## 5. 願望清單瀏覽

- [x] 5.1 願望清單最上面加「💕 我們挑過的」，滿足 Requirement: Signalled places shown first（heat ≥ 2、最多 12 筆、超過顯示看全部、沒有就隱藏）。驗證：Playwright 假資料放 1 筆按讚＋3,458 筆無訊號，390px 確認區塊只有那 1 筆且在區域清單之上；白天／夜晚截圖；1280px 規劃看板左欄同樣出現且版面不跑掉 [after: 2.1, 3.1]
  - spectra-exclude: adventure-map-wishlist-browse / Liked place listed first | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證
- [x] 5.2 搜尋框下加 sticky 快速篩選列（附近、下雨可去、寶寶要去、新加入，含筆數），滿足 Requirement: Quick filter chips（design 決策「快速篩選與既有篩選列並存」，下雨可去直接切 `currentAttr.rainOnly`）。驗證：Playwright 開下雨可去＋搜「咖啡」筆數正確；用 `context.grant_permissions` 給定位與拒絕定位各跑一次，拒絕時出現指定 toast；390px 與 1280px、白天／夜晚截圖 [after: 5.1]
  - spectra-exclude: adventure-map-wishlist-browse / Location denied | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證
- [x] 5.3 手機上分類／屬性／地區篩選收進「⚙️ 篩選」底部面板（chip 顯示啟用數），願望清單列加按讚／🔥 名字小標與 ☔ 室內標，滿足 Requirement: One-row filter area on mobile（design 決策「進階篩選收進底部面板」）。驗證：Playwright 390×844 未篩選時第一組在 y < 320px；開面板選北北基後 chip 顯示「⚙️ 篩選 1」且結果只剩北北基；1280px 篩選列在原位；白天／夜晚截圖 [after: 5.2]
  - spectra-exclude: adventure-map-wishlist-browse / First result near the top | 只有這個畫面的尺寸與位置，改壞在改的地方就看得到（不跨使用處）；以 Playwright 量測驗收（design.md「改版後量測」）
  - spectra-exclude: adventure-map-wishlist-browse / Advanced filters still available | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證
- [x] 5.4 新增分包 `src/apps/adventure-map/placemap.ts`（`openPlaceMap`），願望清單加「清單｜地圖」切換，滿足 Requirement: Clustered wishlist map（design 決策「願望清單地圖是新分包 placemap.ts」）。驗證：`yarn build` 後 `static/assets/placemap-*.js` 存在且 `grep -c markercluster static/js/adventure-map.bundle.js` 為 0；`CHECK_BUNDLE_ALL=1 python .githooks/check-bundle.py` 通過；Playwright 開下雨可去再切地圖，聚合點數與「N 筆沒有座標」符合篩選結果；route 擋掉分包確認切回清單；390px 與 1280px、白天／夜晚截圖 [after: 5.3]
  - spectra-exclude: adventure-map-wishlist-browse / Filters apply to the map | 專案沒有 DOM 測試環境，node 檢查腳本觀察不到點擊與畫面；以 Playwright 實跑驗收（design.md「改版後量測」），屬未自動驗證
  - spectra-exclude: adventure-map-wishlist-browse / Map bundle not in entry | 是 build 產物的性質，node 檢查腳本觀察不到；build 後以 `grep -c markercluster static/js/adventure-map.bundle.js` 為 0 驗收

## 6. 收尾驗證與文件

- [x] 6.1 更新 `.claude/rules/adventure-map-ui.md`（四群組與子畫面對照、`TAB_GROUP`、`data-active-group`、精簡標題列、篩選面板、推薦與熱度規則、新增子畫面要決定群組），再用 `scripts/mobile-ia-audit.py` 重跑改版後量測並把對照表寫進 design.md「改版前基準」下方。驗證：情境 A ≤ 3 下且第一個候選在首屏、情境 B 第一個未來行程在首屏、底部列 4 顆不截字、所有子畫面主控台零程式錯誤；tsc 與 `yarn build` 通過 [after: 3.3, 3.4, 3.5, 4.2, 5.4]
  - 驗證紀錄（2026-12-24 verify 後補）：tsc 用 design.md 驗收條件那行（`--lib es2022 --allowImportingTsExtensions`）為 0 錯誤；CLAUDE.md 那行的 es2020 lib 會報 line-webhook 的 TS2550／TS5097，不是這次的程式。`index.ts` 原本沒傳 `onDismissStale`（`cbb13c6` 起「仍在營業」按了會壞）與 `occasions.ts` 的 `FeastDate.source` 一併修掉

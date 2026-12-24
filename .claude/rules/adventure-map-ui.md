---
paths:
  - "src/apps/adventure-map/**"
  - "layouts/adventure-map/**"
---

# 破關地圖：分頁與版面、測 UI

> **paths-scoped**：只在碰到上面這些檔案時載入；用 Playwright 測破關地圖前也要先 Read。內容自 CLAUDE.md「破關地圖常見錯誤」原文搬來（2026-12-24），沒有改寫。

- **分頁狀態在 `#adv-app-root[data-active-tab]`**（`index.ts` `setupTabBar`，手機底部 `#adv-tabbar` 與桌面 `#adv-deskbar` 共用）：桌面「規劃看板」＝左邊寬的願望清單＋右欄 `.adv-plan-col`（提案在上、行程在下，sticky、整欄一起捲；願望清單跟整頁捲，**畫面上只留右欄一個內捲**），上方流程條 `#adv-flow`（願望 → 提案 → 行程，點了把那段捲進來；數量只顯示在這裡，桌面版區塊標題的數量藏起來）。桌面 Hero 壓成一列、分頁按鈕與搜尋框同一列（`.adv-topbar`）；提案卡只露出按讚＋定案，其他操作收在右上「⋯」（與行程卡共用 `adv-more-actions-<id>`）；手機分頁列前三個也依這個順序。懶人包、成就、旅行、公帳各自獨立一頁。前三頁只吃搜尋，不吃分類／地區／雨天篩選，CSS 會在這三頁藏起 `#adv-filter-mount` / `#adv-attr-mount` / `#adv-region-mount`；公帳連搜尋框和「新增提案」都藏起來。手機底部列是 4 個群組（見下一條），桌面主題列 `#adv-deskbar` 不變、用 `.adv-deskbar__sep` 把記帳隔開。手機往下捲時底部列會收起、往上捲或捲到底再出現（`index.ts` `setupTabbarAutoHide` 切 `html.adv-bar-hidden`，樣式在 `map.css`，FAB 與回到頂部跟著往下移）。行程卡同一天 2 站以上時「⋯」裡有 ⬆️⬇️ 移動站序（拖曳在手機觸控上不一定能用），移完那張卡的操作列保持展開。手機與桌面字級相同（原本手機較小），搜尋框與頁面上的輸入框、下拉選單在觸控裝置至少 16px，避免 iPhone 點下去整頁放大。新增分頁時要決定它屬於哪一組（`tabs.ts` `TAB_GROUP`，再在 `list.html` `#adv-subnav` 加按鈕）、吃不吃這些篩選，並同步 `map.css`；開場分頁由 `defaultTab()` 決定（見下一條）
- **手機四群組**（2026-12-24 起，change `adventure-map-mobile-ia`，`< 900px`）：底部 `#adv-tabbar` 4 顆 `.adv-group[data-group-target]`＝🧭 探索（today／idea／guides／events）、🗳️ 計畫（proposed／itinerary）、📸 回憶（achievements／trips）、💰 記帳（ledger）；群組與子畫面對照只有一份 `tabs.ts` `TAB_GROUP`。子畫面切換列 `#adv-subnav`（sticky，按鈕帶 `data-subnav-group`，CSS 依 `#adv-app-root[data-active-group]` 只顯示目前群組的；記帳沒有子畫面，切換列整個藏起來、「＋ 記一筆」是浮動按鈕 `#adv-tabbar-ledger-new.adv-ledger-fab`）。每個群組記得上次停的子畫面（`setupTabBar` 的 `lastByGroup`）。開場：手機有提案→提案，否則→✨ 推薦；桌面照舊（today 在桌面不存在，會轉成 idea）。`?tab=explore` 轉到成就並展開等級卡；`?tab=` 給 today 或認不得的值時走開場規則
- **精簡標題列**：手機上推薦以外的子畫面，`.adv-hero` 壓成一列 64px 高、可橫捲（插圖、副標藏起來，按鈕 40px），`#adv-feast-remind`、`#adv-intro` 只在推薦頁；`#adv-tripday` 只在推薦與行程
- **✨ 今天推薦**（`today.ts` 純函式，`index.ts` `renderToday`，`#adv-today-mount`；只有手機）：從願望挑最多 5 筆，分數＝熱度（`heat.ts` `placeHeat`：🔥 +3、❤️ +2、備註寫寶寶 +2、14 天內新加入 +1；有人 👎 或標了歇業就不推）＋當季 1；當季＝地點出現在有標這季的懶人包（`placeSeasons`，全年皆宜的不算）。同區最多 2 筆，熱度 ≥1 的不到 3 筆才用當季的補。天氣沿用 `rainplan.ts` `requestWeather` 查士林今天（5 秒逾時、快取 1 小時），`isWet` 時只推室內並出 ☔ 橫幅，查不到就不篩。卡片「🗳️ 提案」走 `goIdea`、「👎 不要」走 `reactPlace(p, 'nope')`、底部「📚 N 月的懶人包精選」切到懶人包那個月。檢查：`npx -y tsx scripts/check-heat.ts`、`scripts/check-today-picks.ts`、`scripts/check-tabs.ts`（`?tab=` 對照與開場）、`scripts/check-quickfilter.ts`、`scripts/check-itinerary-days.ts`（行程未來先列，排序在 `itinerary-days.ts`）
- **願望清單**：最上面「💕 我們挑過的」（`placeHeat` ≥ 2，最多 12 筆，超過有「看全部 N 筆」，沒有就藏）→ 快速篩選列 `#adv-idea-quick`（sticky，手機黏在 `#adv-subnav` 下 58px；📍 附近 10 公里依距離排、☔ 下雨可去＝`currentAttr.rainOnly`、💕 寶寶要去＝備註寫寶寶或小黃 🔥、🆕 14 天內加入，規則在 `quickfilter.ts`；右端筆數黏住）→ 標題列「📋 清單｜🗺️ 地圖」→ 分組。定位被拒 toast「沒拿到位置，先用其他篩選」。清單列小標：🔥／❤️ 誰（小黃顯示「寶寶」，`heat.ts` `showName`）、💸／👎 誰、☔ 室內
- **🗺️ 願望清單地圖**（`placemap.ts` 分包＋`leaflet.markercluster`，切到地圖才載）：篩選後全部有座標的地點畫成聚合點，點地點跳出名字、分類・地區與「🗳️ 提案」，沒座標的寫「N 筆沒有座標，不在地圖上」。地圖模式收起我們挑過的、分組與清單。markercluster 是 UMD、執行時讀全域 `L`，所以 `placemap.ts` 先掛 `window.L` 再 `import('leaflet.markercluster')`。分包載入失敗或 12 秒沒回，toast 後切回清單。build 後入口 bundle 不能有 markercluster（`grep -c markercluster static/js/adventure-map.bundle.js` 應為 0）
- **篩選面板**：分類／地區／雨天兩排包在 `#adv-filter-sheet`，桌面是 `display: contents`（照常攤開），手機是底部面板，由願望清單快速篩選列最後的「⚙️ 篩選 N」或其他頁搜尋框旁的「🎚️ 篩選」打開（願望清單頁藏搜尋框旁那顆）；選一個篩選、按完成、點外面、按 Esc 都會關，焦點回到打開它的按鈕。開著時 `#adv-app-root.adv-filters-open`，`role="dialog"` 只在手機打開時才加
- 有自己 `display` 的區塊（`.adv-guide-seasons` 這類）`hidden` 屬性會被蓋掉，要在 CSS 補 `[hidden] { display: none }`；用 Playwright 驗收看 `getComputedStyle(...).display`，不要只看 `.hidden`
- **成就分頁三段**：儀表板（稱號、進度、已完成／今年／最近解鎖、徽章）→ 🏆 成就牆（已解鎖，依解鎖日新到舊，一筆一列橫放：桌面左標題右內容、手機上下排，描述、地點、心得與取消解鎖直接顯示，不用點開）→ 🎯 挑戰中（只列未解鎖）。已解鎖的**不會**出現在挑戰中清單
- **願望清單區域預設收合**（`<details>`，展開後才產生地點列；組內 12 筆以內自動全開）、**挑戰中全部列出**（依連結地點狀態 confirmed > proposed > idea 再依難度排序）；成就分類篩選就是徽章本身（再點一次回全部），沒有另外的 chip 列。用 Playwright 數卡片時要先展開區域
- **大量匯入資料後要用真實數量看 UI**：願望清單曾因 `.adv-row-list { overflow: hidden }` 蓋掉 `.adv-card-list` 的捲動，300+ 筆時桌面版被裁掉；資料寫入成功 ≠ 畫面可用
- **用 Playwright 測 UI 前先看篩選列**：「☔ 雨天可去」、地區、分類篩選若被開著，行程／清單可能被濾成空的（例如唯一一筆定案地點非室內就消失），別誤判成功能壞掉
- **不知道密碼也能測 UI**：Playwright 用 `add_init_script` 預設 localStorage `dating_map_passphrase`（順便設 `dating_map_identity`、`adv-intro-dismissed`），再 `page.route('**/rest/v1/**')` 回假資料（`rpc/dating_map_check_passphrase` 回 `true`，各表回 JSON 陣列），`**/realtime/**` 直接 abort；用 `uv run --with playwright python -I` 跑獨立腳本。桌面寬切公帳點 `[data-desk-target="ledger"]`，`[data-group-target]` 是手機底部列，桌面上隱藏、點不到。toast（`showToast`）沒有 class，是直接掛在 `body` 下的 `position: fixed` div；要驗 toast 用 MutationObserver 收集（init script 觀察 `document`，那時 `documentElement` 還不存在）

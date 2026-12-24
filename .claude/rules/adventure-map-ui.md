---
paths:
  - "src/apps/adventure-map/**"
  - "layouts/adventure-map/**"
---

# 破關地圖：分頁與版面、測 UI

> **paths-scoped**：只在碰到上面這些檔案時載入；用 Playwright 測破關地圖前也要先 Read。內容自 CLAUDE.md「破關地圖常見錯誤」原文搬來（2026-12-24），沒有改寫。

- **分頁狀態在 `#adv-app-root[data-active-tab]`**（`index.ts` `setupTabBar`，手機底部 `#adv-tabbar` 與桌面 `#adv-deskbar` 共用）：桌面「規劃看板」＝左邊寬的願望清單＋右欄 `.adv-plan-col`（提案在上、行程在下，sticky、整欄一起捲；願望清單跟整頁捲，**畫面上只留右欄一個內捲**），上方流程條 `#adv-flow`（願望 → 提案 → 行程，點了把那段捲進來；數量只顯示在這裡，桌面版區塊標題的數量藏起來）。桌面 Hero 壓成一列、分頁按鈕與搜尋框同一列（`.adv-topbar`）；提案卡只露出按讚＋定案，其他操作收在右上「⋯」（與行程卡共用 `adv-more-actions-<id>`）；手機分頁列前三個也依這個順序。懶人包、成就、旅行、公帳各自獨立一頁。前三頁只吃搜尋，不吃分類／地區／雨天篩選，CSS 會在這三頁藏起 `#adv-filter-mount` / `#adv-attr-mount` / `#adv-region-mount`；公帳連搜尋框和「新增提案」都藏起來。手機底部列分兩層：下層 `.adv-mode`「🎒 玩／💰 記帳」兩顆大按鈕（玩回到上次的子分頁），上層在玩時是六個子分頁 `.adv-tab`、在公帳時換成「＋ 記一筆」（`#adv-tabbar-ledger-new`）；桌面主題列也用 `.adv-deskbar__sep` 把記帳隔開。玩的子分頁再加要先確認 390px 寬放得下（`.adv-tab` 已 `white-space: nowrap`）。手機往下捲時底部列會收起、往上捲或捲到底再出現（`index.ts` `setupTabbarAutoHide` 切 `html.adv-bar-hidden`，樣式在 `map.css`，FAB 與回到頂部跟著往下移）。行程卡同一天 2 站以上時「⋯」裡有 ⬆️⬇️ 移動站序（拖曳在手機觸控上不一定能用），移完那張卡的操作列保持展開。手機與桌面字級相同（原本手機較小），搜尋框與頁面上的輸入框、下拉選單在觸控裝置至少 16px，避免 iPhone 點下去整頁放大。新增分頁時要決定它屬於哪一組、吃不吃這些篩選，並同步 `map.css`；開場分頁由 `defaultTab()` 選第一個有內容的
- **成就分頁三段**：儀表板（稱號、進度、已完成／今年／最近解鎖、徽章）→ 🏆 成就牆（已解鎖，依解鎖日新到舊，一筆一列橫放：桌面左標題右內容、手機上下排，描述、地點、心得與取消解鎖直接顯示，不用點開）→ 🎯 挑戰中（只列未解鎖）。已解鎖的**不會**出現在挑戰中清單
- **願望清單區域預設收合**（`<details>`，展開後才產生地點列；組內 12 筆以內自動全開）、**挑戰中全部列出**（依連結地點狀態 confirmed > proposed > idea 再依難度排序）；成就分類篩選就是徽章本身（再點一次回全部），沒有另外的 chip 列。用 Playwright 數卡片時要先展開區域
- **大量匯入資料後要用真實數量看 UI**：願望清單曾因 `.adv-row-list { overflow: hidden }` 蓋掉 `.adv-card-list` 的捲動，300+ 筆時桌面版被裁掉；資料寫入成功 ≠ 畫面可用
- **用 Playwright 測 UI 前先看篩選列**：「☔ 雨天可去」、地區、分類篩選若被開著，行程／清單可能被濾成空的（例如唯一一筆定案地點非室內就消失），別誤判成功能壞掉
- **不知道密碼也能測 UI**：Playwright 用 `add_init_script` 預設 localStorage `dating_map_passphrase`（順便設 `dating_map_identity`、`adv-intro-dismissed`），再 `page.route('**/rest/v1/**')` 回假資料（`rpc/dating_map_check_passphrase` 回 `true`，各表回 JSON 陣列），`**/realtime/**` 直接 abort；用 `uv run --with playwright python -I` 跑獨立腳本。桌面寬切公帳點 `[data-desk-target="ledger"]`，`[data-mode-target]` 是手機底部列，桌面上隱藏、點不到

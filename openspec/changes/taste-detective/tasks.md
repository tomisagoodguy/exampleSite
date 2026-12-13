## 1. 資料庫（adventure-map）

- [x] 1.1 在 `supabase/sql/dating_map_taste_detective.sql` 建立 `dating_map_taste_votes` 與 RPC `dating_map_taste_vote`（照「投票記在新表，喜好由 view 即時算」），滿足 Vote storage；以唯讀 select 核對引用的欄位與函式存在
- [x] 1.2 建立 view `dating_map_taste_person`（照「線索加權與時間衰減」），實作 Per-person taste；以唯讀 select 把 view 本體換成假投票 CTE 跑過一次，確認回 16 個 key、兩人分開、`evidence` 與 `confidence` 合理 [after: 1.1]
- [ ] 1.3 套用 SQL 到 adventure-map 後驗證：不帶密碼查表回 `[]`、錯誤密碼呼叫 RPC 被拒、同一局同一題呼叫兩次只剩一列 [after: 1.2]

## 2. LINE webhook（部署在 zvomerdcsxvuymnpuvxk）

- [x] 2.1 Two-choice detective game：`taste.ts`（「二選一用懶人包當題目，題目軸寫死六種」、「線索最少的軸先問（主動補盲點）」）、`detective.ts`（「postback 編碼整局狀態，不另存「進行中的局」」）、`cards.ts` `duelMessage`、`parse.ts` 三個指令、`index.ts` 處理 `td:` postback；以 node 一次性腳本用線上 138 條懶人包驗證六個軸都出得了題 [after: 1.1]
- [x] 2.2 Detective report：`寶寶喜歡什麼`／`偏好偵探`／`我喜歡什麼`，照「報告與網頁卡共用同一套摘要規則」；以一次性腳本驗證 spec 範例的特徵、線索文字、升溫與盲點 [after: 1.2]
- [x] 2.3 Personal taste in outing ranking：`suggest.ts` 讀 view、`PERSON_TASTE_BOOST`（0.3）、`Plan.tasteHint` 與卡片一行，照「個人加權比合計小，卡片只在有把握時顯示」 [after: 1.2]
- [ ] 2.4 部署 line-webhook，LINE 實測：打「二選一」玩完一局、按同一題兩次、打「寶寶喜歡什麼」、「去哪玩」看卡片那行 [after: 1.3, 2.1, 2.2, 2.3]

## 3. 網頁

- [x] 3.1 Web detective card：`supabase.ts` `fetchTastePerson`、動態載入的 `taste.ts` `renderTasteCard`、`index.ts` `renderTaste`（切到懶人包分頁才讀、5 分鐘快取、讀不到就藏）、`list.html` `#adv-taste-mount`、`list.css` 樣式（只用 `--adv-*` token）；全域 `tsc` 沒有新錯誤 [after: 1.2]
- [ ] 3.2 `yarn build` 後確認 `static/assets/` 的 taste 分包沒有 import `adventure-map.bundle.js`，Playwright 以假資料截白天／夜晚兩張圖 [after: 3.1]
- [x] 3.3 更新 `CLAUDE.md`：偏好偵探的指令、資料表、view、加權與網頁卡位置 [after: 2.3, 3.1]

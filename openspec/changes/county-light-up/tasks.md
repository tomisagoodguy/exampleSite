## 1. 資料庫（adventure-map）

- [x] 1.1 在 `supabase/sql/dating_map_county_stamps.sql` 建立 `dating_map_county_stamps`（照「手動章一個縣市一列」的欄位與 CHECK），RLS 只開帶密碼的 SELECT，statement trigger `dating_map_touch_sync`，滿足 Manual stamps 的讀取與同步
- [x] 1.2 建立 RPC `dating_map_stamp_county`／`dating_map_unstamp_county`（驗密碼、未來日期拒絕、覆寫、`dating_map_request_actor()` 記蓋章人），滿足 Manual stamps [after: 1.1]
- [ ] 1.3 套用 1.1–1.2 的 SQL 到 adventure-map，帶密碼呼叫兩支 RPC 各一次驗證後撤銷 [after: 1.2]

## 2. 網頁

- [x] 2.1 `lightup.ts` `computeLights`：實作 County evidence 與 Island badges（「點亮由前端即時計算，不存結果」「離島徽章與所屬縣市連動」），以一次性腳本驗證台南旅行、臺中、綠島情境
- [x] 2.2 `supabase.ts` 讀手動章（表不存在回空陣列）與兩支 RPC；`index.ts` 蓋章／撤銷、Realtime 重讀，滿足 Manual stamps [after: 2.1]
- [x] 2.3 Light-up book＋「第三本冊子不進 ACHIEVEMENT_BOOKS」：`ui.ts` 冊子切換多一顆、`#adv-light-mount`、lazy import、燈籠色 token（白天／夜晚）、地圖、離島徽章、集章冊、集章卡（蓋章兩段確認、撤銷確認框） [after: 2.1]
- [x] 2.4 Next puzzle suggestion＋「下一塊拼圖的排序」：`suggestNext` 前 3 名與理由，「📚 看這裡的懶人包」走 `setGuideMapCounty` [after: 2.1]
- [x] 2.5 Travel window＋「連假只用官方日曆表的日期」：`data.ts` `TAIWAN_LONG_WEEKENDS` 填 116 年 9 個連假，`nextWindow` 以 spec「windows」範例驗證
- [x] 2.6 全域 `tsc --noEmit` 與 main 比對無新增錯誤 [after: 2.3, 2.4, 2.5]
- [ ] 2.7 `yarn build` 後在手機實測冊子切換、蓋章、撤銷、看這裡的懶人包 [after: 1.3, 2.6]

## 3. LINE webhook（部署在 zvomerdcsxvuymnpuvxk）

- [x] 3.1 LINE light-up command＋「LINE 端是規則副本」：`line-webhook/lightup.ts` 只讀計算、`parse.ts` 整句指令、`cards.ts` `lightUpMessage`、`index.ts` 讀取失敗回一句
- [ ] 3.2 部署 line-webhook，LINE 打「點亮」「還沒去過哪」確認卡片與「📖」按鈕 [after: 1.3, 3.1]

## 4. 文件

- [x] 4.1 更新 `CLAUDE.md` 成就段落：點亮規則、手動章、下一塊拼圖、連假表每年補、LINE 指令

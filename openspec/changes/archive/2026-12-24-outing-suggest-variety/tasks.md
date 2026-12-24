## 1. 排序

- [x] 1.1 Weighted random sampling＋「偏好分數換成權重做加權隨機」：`suggest.ts` 拆出 `candidateScore`，新增 `weightedKey`，`candidateOrder` 回傳 `u^(e^−分數)`；`pickMultiTrip` 同樣改用 `weightedKey`。驗證：`npx -y tsx scripts/check-outing-variety.ts` 與 `npx -y tsx scripts/check-occasions.ts` 全過
- [x] 1.2 Recently suggested guides are down-weighted＋「最近推過的扣分逐日遞減」：新增 `recentPenalty`、`recentAges`、`fetchRecent`，`SuggestRequest.person` 由 `outing.ts` 傳入，讀取失敗當沒推過。驗證：check-outing-variety 的 recentPenalty／recentAges 範例與「今天推過的節慶路線很少排第一」
- [x] 1.3 Indoor backups drawn at random＋「室內備用照隨機順序挑」：`sampleCandidates` 的 `indoorFirst` 只分室內為主與否。驗證：check-outing-variety「室內備用組合會變」
- [x] 1.4 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`，LINE 連續幾次打「去哪玩」（隔一段時間、不按換一個）第一條不同，`dating_map_outing_log` 照常寫入（2026-12-24 完成：23 次推薦出現 22 條不同路線，`check-outing-variety.ts` 16 項通過）

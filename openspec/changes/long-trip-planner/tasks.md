## 1. 前端模組

- [x] 1.1 Planner entry and inputs＋「規劃邏輯放在前端動態載入的模組」：`list.html` 懶人包標題列加「🧳 長假規劃器」，`index.ts` 按下才 `import('./tripplanner')`；modal 有天數、預算、出發日（預設下一個週六）、交通、優先沒去過；驗證：`tsc --noEmit --strict` 無新錯誤
- [x] 1.2 Candidate assembly＋「候選方案有兩種來源」＋「同交通分區才能接在一起」：`tripDrafts`、`clusterDrafts`、`greedyChain`，排除 `NOT_CASUAL`、全去過、節慶期外、季節不合；驗證：以真實資料跑一次性 node 腳本，宜蘭不接新北、需申請路線不出現
- [x] 1.3 Option scoring＋「分數」：`scoreOption` 與取前 3 名（不同縣市優先）；驗證：同一腳本 2 天勾「優先沒去過」時理由出現「🗺️ 還沒去過」
- [x] 1.4 Day plan details＋「雨天備案」：每天時段、住宿區域與附近 `stay`、雨天備案三段 fallback
- [x] 1.5 Transport and budget estimate＋「住宿、交通、預算用規則表與估算常數」：`data.ts` `TRIP_TRANSPORT_RULES`、`TRIP_STAY_PER_NIGHT`、`TRIP_FOOD_PER_DAY`、`tripTransportRule`；`parseStopCost` 對 spec 範例表五列結果正確
- [x] 1.6 Weather-aware ordering＋「天氣：7 天內才查，自己拼的方案才重排」：`fetchForecasts`（多座標、快取 1 小時）、`bestOrder`、`withWeather`；驗證：`bestOrder([1,0,1], 第一天 80%)` 把室內那條換到第一天
- [x] 1.7 Option actions＋「動作沿用既有寫入」：`index.ts` `scheduleTripDays`、`savePlannedTrip`，模組內確認視窗與複製文字
- [x] 1.8 樣式：`list.css` 規劃器卡片只用 `--adv-*` token，手機標題列按鈕可換行

## 2. 文件與上線

- [x] 2.1 更新 `CLAUDE.md` 懶人包段落與 `src/` 模組說明
- [ ] 2.2 `yarn build`、push 後在手機實測：開規劃器、排 3 天、存旅行卡片、複製文字貼到 LINE
- [ ] 2.3 （另開 change）LINE「連假 N天」指令，見 design Open Questions

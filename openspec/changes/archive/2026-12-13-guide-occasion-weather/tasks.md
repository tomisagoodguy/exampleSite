## 1. 資料庫

- [x] 1.1 依「節慶日期存成資料表 dating_map_occasions」與「推薦期間由 lead_days 決定」寫 supabase/sql/dating_map_occasions.sql 並套用到 adventure-map（`ugjqncbaaeghujjpkvnv`），完成 Requirement: Occasion calendar table：建表、CHECK、唯一鍵、RLS 只開帶密碼的 SELECT，種子資料涵蓋 2026-12 到 2030 年全部 11 個 key；元宵、端午、中秋每年日期先對照人事行政總處行事曆再寫入。驗證：`select key, count(*) from dating_map_occasions group by 1` 每個 key 都有列；不帶 `x-dating-map-pass` 以 anon 查回 `[]`
- [x] 1.2 依「懶人包標記用 occasions text[] 加獨立 RPC」新增 `dating_map_guides.occasions` 與 `dating_map_set_guide_occasions`，完成 Requirement: Guide occasion tags 的資料面：未知 key 拋例外、去重後寫入，並把 13、141、150 與其他明確符合的路線標上（同一份 SQL 檔）。驗證：以錯誤 key 呼叫 RPC 回錯誤且資料不變；`select id, occasions from dating_map_guides where occasions <> '{}'` 含 13、141、150 [after: 1.1]

## 2. 網站

- [x] 2.1 依「網站的節慶＋天氣卡放在獨立模組 occasions.ts」新增 src/apps/adventure-map/occasions.ts，提供 Requirement: Occasion active window 的 `occasionPhase`（推薦期間、upcoming／ongoing、倒數天數）與 `occasionBadge`（節日「限定」、花季「季」），以及 `fetchWeekendWeather`（open-meteo、士林座標、快取 1 小時、失敗回 null）；supabase.ts 新增 `fetchOccasions`、`setGuideOccasions`，`Guide` 加 `occasions`。驗證：CLAUDE.md 的 tsc 指令通過；在瀏覽器 console 以 2026-12-13 與 xmas 2026 列算出 upcoming、倒數 11 [after: 1.2]
- [x] 2.2 完成 Requirement: Occasion and weather card on the guides tab：懶人包列表上方畫節慶＋天氣卡（節慶倒數或進行中、最多 3 條路線或「還沒有路線」、週末每天高低溫與降雨機率、降雨 ≥ 60 時室內為主排前並列「☔ 下雨也能去」、天氣失敗寫「天氣查不到」、兩者都沒有就不畫），點路線會清篩選、捲到並展開該懶人包；index.ts 載入節慶表並傳入。驗證：Playwright 假資料（今天固定 12/13、一條標 xmas、週六降雨 70、另跑一次擋掉 open-meteo）截圖，390px 與 ≥900px、白天與夜晚各一張 [after: 2.1]
- [x] 2.3 完成 Requirement: Occasion filter chips：`GuideFilter` 加 `occasion`，篩選列在天數之後多一組節慶按鈕（只列有路線標的 key，顯示數量，可與季節／場景／天數疊加、再點取消，多日旅行一天符合就整趟留下），沒有任何標記時整組與分隔線不出現。驗證：Playwright 假資料點「🌸 櫻花」再點「山」，只剩標 sakura 且場景含 mountain 的卡片 [after: 2.1]
- [x] 2.4 完成 Requirement: Guide occasion tags 的網頁編輯：懶人包修改表單（`openGuideModal`）多一組節慶勾選框，`saveGuide` 成功後呼叫 `setGuideOccasions`，未知 key 失敗時 toast 顯示錯誤；卡片 meta 顯示已標的節慶標籤。驗證：Playwright 假資料攔截 `rpc/dating_map_set_guide_occasions`，確認勾選聖誕後送出的 `p_occasions` 為 `["xmas"]` [after: 2.1]
- [x] 2.5 `yarn build` 打包網站並確認沒有分包引用入口（`grep -l 'adventure-map.bundle.js' static/assets/*.js` 無輸出）、`static/assets/` 沒有被刪檔；commit 前 `git status` 只含這次的檔案。驗證：build 成功、grep 無輸出 [after: 2.2, 2.3, 2.4]

## 3. LINE

- [x] 3.1 依「LINE 端在 toCandidates 判斷節慶並在排序加權」修改 supabase/functions/line-webhook/suggest.ts，完成 Requirement: Occasion-limited candidates in LINE suggestions 與 Requirement: Occasion boost in ranking：`GUIDE_SELECT` 加 `occasions`、新增 `fetchOccasions(db, dates)`、`toCandidates` 只在目標日期有有效節慶時收有標記的路線並略過季節篩選、讀不到節慶表時排除有標記的路線、`Candidate.occasions`、`sampleCandidates` 排序加 `OCCASION_BOOST = 1.5`，天氣排除照舊。驗證：scratchpad 腳本以 `npx tsx` 呼叫 `toCandidates`（7 月日期時標 xmas 的路線不在結果、2027-02-20 時標 sakura 且 seasons=spring 的路線在結果）與 `sampleCandidates`（random 固定 0，spec 範例 A 節慶 1.5、B 清單 1.0、C 按讚 0.15 排成 A、B、C） [after: 1.2]
- [x] 3.2 完成 Requirement: Occasion badge on suggestion cards：`Plan` 帶出卡片日期有效的節慶，supabase/functions/line-webhook/cards.ts 在標題上方顯示「🎄 聖誕限定」「🌸 櫻花季」，`planFor`（每週推播 picks）同樣生效；以 `deploy_edge_function` 部署到舊專案 `zvomerdcsxvuymnpuvxk` 的 `line-webhook`。驗證：部署成功；`push` 以 `dryRun: true` 帶一條標 xmas 的路線與 2026-12-19，回傳的卡片 JSON 含「🎄 聖誕限定」 [after: 3.1]

## 4. 每週排程與文件

- [x] 4.1 依「每週排程只改 prompt」更新 `trig_01CEc1RgEu8uwQJhb42YuiB8`，完成 Requirement: Weekly schedule curates occasion routes：第 1 節查節慶表（21 天內開始或進行中）、天氣允許時至少推一條該節慶的路線、第 4 節至少試一篇該節慶的文章並寫入 `occasions`、找到的節慶活動以 `dating_map_upsert_events('curated', …)` 寫入、信與報告列出節慶段落。驗證：`RemoteTrigger get` 讀回的 prompt 含上述每一點 [after: 1.2]
- [x] 4.2 更新 CLAUDE.md 懶人包、每週去哪玩、LINE 去哪玩段落：節慶表、`occasions`、RPC、節慶卡、節慶篩選、LINE 加權與標籤、排程行為。驗證：內容核對與本 change 的 design 一致 [after: 2.5, 3.2, 4.1]

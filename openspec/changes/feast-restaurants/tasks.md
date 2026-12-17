## 1. 修正美食名單

- [x] 1.1 讓同一棟飯店或百貨的不同餐廳各自成一家（Requirement: Same address requires a matching name；決策「合併規則改看店名」）：`scripts/food_lists_build.py` 的 `Shops.find` 同地址時只認店名相同、互相包含或 `SAME_SHOP` 別名。驗證：新增 `scripts/test_food_lists_build.py`，涵蓋規格中的飯店與分店兩例，`uv run python -m unittest scripts/test_food_lists_build.py` 通過，且飯店那例在改之前是失敗的
- [x] 1.2 讓缺料理類型的米其林店從對照檔補上（Requirement: Michelin cuisine lookup with sources；決策「料理類型對照檔」）：查米其林指南店頁或官網，寫 `scripts/michelin_cuisine.json`，匯入腳本讀取並在缺來源時停止。驗證：單元測試涵蓋補上、名單優先、缺來源三種情況；列出仍查不到的店名 [after: 1.1]
- [x] 1.3 產生重建結果與刪除清單（決策「修正資料分兩步，刪除要先確認」）：從 `food-lists-raw`、`food-lists-raw-2` 分支重建，和資料庫比對後產生 `supabase/sql/fix_food_list_merge.sql`，並把受影響資料匯出到 repo 外。驗證：清單只含重建後改掛到別家的名單項，同地址不同名的組合逐組看過 [after: 1.2]
- [x] 1.4 使用者確認筆數與樣本後，寫入重建結果並執行刪除（Requirement: Misattached award cleanup preserves valid data）。驗證：SQL 查 Pierre Hermé 與 Old Bridge 沒有米其林名單項，`place_id` 有值的店不少於執行前 [after: 1.3]

## 2. 資料表與候選店

- [x] 2.1 建立精選店表與日期儲存（Requirement: Saved feast dates stay private；決策「精選店獨立一張表」「生日與紀念日只存資料庫」）：`supabase/sql/dating_map_feast.sql` 建 `dating_map_feast_shops`、帶密碼的 SELECT policy 與 `dating_map_save_feast_dates`。驗證：不帶密碼 header 查詢回空陣列，錯密碼與 `13-40` 都被拒絕且原值不變
- [x] 2.2 寫入這次查到的候選店：夏慕尼中山北店、潼至善店、鐵 F.f 西門店與師大店、王品中山北店、橋山壽喜燒、如嬌民權店、Tutto Bello、二階割烹、小法國餐館、立秋、嵩 SUNG。寫入前逐家用店家官網或 Google 核對地址、電話、公休與是否歇業，對不上的不寫；小法國餐館用青島東路地址。內容放 `supabase/sql/seed_feast_shops.sql`。驗證：SQL 查每列都有 https 來源與查證日期，`google_place_id` 不重複 [after: 2.1]

## 3. 共用規則

- [x] 3.1 在 `feast-rules.ts` 完成日期、篩選與排序（Requirement: Feast date selection、Feast restaurant filtering、Regular closing days excluded、Curated restaurants before Michelin restaurants；決策「規則放在純模組 feast-rules」「節日決定用餐日期」「精選在前、米其林名單在後」）。驗證：`feast_test.ts` 涵蓋規格中的日期表、預算表、週一公休與兩邊都有的店，`deno test` 通過
- [x] 3.2 在同一模組完成訂位提醒判斷（Requirement: Feast booking reminder）。驗證：`feast_test.ts` 涵蓋 22、21、0 天與已關閉四種情況 [after: 3.1]

## 4. LINE

- [x] 4.1 打「過節大餐」等五句可依序選節日、類型、預算並看到卡片（Requirement: Same feast results on web and LINE、Feast result details）：`parse.ts` 加指令，`feast.ts` 讀資料，`cards.ts` 排卡片，`index.ts` 接 postback，「找吃的」選單加按鈕。驗證：測試涵蓋五句指令、`生日大餐 3200` 仍是記帳、postback 不超過 300 字元、沒有電話時沒有訂位按鈕；`deno check` 通過 [after: 2.1, 3.1]
- [x] 4.2 其中一份資料讀不到時照樣回另一份並說明，兩份都讀不到才回失敗（Requirement: Partial data failure is visible）。驗證：測試用假的查詢結果涵蓋一份失敗與兩份失敗 [after: 4.1]

## 5. 網頁

- [x] 5.1 hero 的「🥂 過節大餐」開出選擇視窗，結果與 LINE 相同，並能存生日、紀念日（旁邊寫明兩個人都看得到）：`feast.ts` 動態載入，`supabase.ts` 加讀寫，`index.ts` 接按鈕，`list.html` 放入口。驗證：`tsc` 與 `yarn build` 通過，`static/assets` 的分包沒有引用入口 bundle；Playwright 用假資料走完三步，並測一份資料失敗與 0 家時的「不限預算」按鈕 [after: 3.1, 2.1]
- [x] 5.2 節日前 21 天顯示可關閉的訂位提醒，關掉後同一天不再出現。驗證：Playwright 用假資料與固定日期確認出現、關閉、重新整理後仍關閉 [after: 5.1, 3.2]
- [x] 5.3 確認畫面在 390px 手機與 1280px 桌面、白天與夜晚都看得清楚，按鈕不重疊、沒有橫向捲軸。驗證：四張 Playwright 截圖逐張看過 [after: 5.2]

## 6. 上線

- [x] 6.1 在 CLAUDE.md 記下過節大餐的資料表、增店方式與名單合併規則。驗證：內容與實作逐項核對，沒有真實生日或紀念日 [after: 4.2, 5.3, 1.4]
- [x] 6.2 push 後用完整 commit SHA 部署 line-webhook，網頁由 GitHub Actions 部署。驗證：正式站打開「🥂 過節大餐」並從 LINE 打「過節大餐」，同條件的前 5 家相同 [after: 6.1, 2.2]

## 7. 試用後調整

- [ ] 7.1 平常日也能挑、結果一次列完（Requirement: Feast date selection；Requirement: Same feast results on web and LINE）：預設平常日，網頁打開就列全部，LINE 選類型後一次回覆所有店。驗證：`feast_test.ts` 80 家全部出現且每則不超過 LINE 上限；正式站看過 [after: 6.2]
- [ ] 7.2 補 Threads 網友推薦的店（Requirement: Feast result details）：每週的 Threads 抓取只有旅遊關鍵字，先用有整理 Threads 推薦的公開報導，逐家用 Google 地圖核對。驗證：SQL 查 8 家新店都有 https 來源與查證日期 [after: 6.2]

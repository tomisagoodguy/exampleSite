## 1. 存過的地點加分

- [x] 1.1 建立 supabase/sql/dating_map_saved_match.sql，落實「比對在資料庫做，一個 view 回傳對得上的鍵」與「只看「這個地點有沒有存過」，不用收藏的分類比例」，滿足 Requirement: Saved places are matched in the database：view `dating_map_saved_matches` 回傳對得上的地點 id 與吃大餐店鍵、只算自己存且在台灣的收藏、不輸出清單名稱，另有 `dating_map_saved_food_kinds`。驗證：本機 PGlite 跑規格三個情境（對得上、只在匯入名單、沒帶密碼）；寫入正式資料庫前先問使用者
- [x] 1.2 在 ranking.ts 加 `SAVED_BOOST` 與 `RankingContext.saved`，落實「懶人包加分 0.5，低於想做清單」，滿足 Requirement: Guides with saved places rank higher：有存過的站加 0.5、一條只加一次、沒有資料時分數不變。驗證：新增 saved_signal_test.ts 跑規格的加分表，sync_test.ts 與全部 deno test 通過
- [x] 1.3 [after: 1.1, 1.2] LINE suggest.ts 讀 view 並把 `saved` 放進排序情境，網頁 supabase.ts 加 `fetchSavedMatches`、pairtaste.ts 與 tripplanner.ts 一起用，讀不到時照原本排序，滿足 Requirement: Guides with saved places rank higher 的讀取失敗情境。驗證：deno check、yarn build、tsc 沒有新錯誤；Playwright 用假資料確認「💞 適合我們」把有存過站的路線排前，view 回錯誤時順序不變，390px 與桌面、白天與夜晚各截一張
- [x] 1.4 [after: 1.1] feast-rules.ts 的 `learnOrder` 落實「吃大餐把存過的店當「輕的想吃」」，滿足 Requirement: Saved feast restaurants count as a light want：存過的店加 `SAVED_SCORE`、👎 照樣隱藏、沒回饋也沒存過才原樣回傳；LINE feast.ts 與網頁 feast.ts 讀同一個 view。驗證：feast_test.ts 加規格的排序例子與 👎 情境，deno test 全過，yarn build 通過
- [x] 1.5 [after: 1.4] 同步 feast-learning 文件：feast-feedback 規格「No reactions」情境改成沒回饋也沒存過的店才維持原順序；第三階段任務與 taste-guided-collection 規格移除並註明移到 taste-hub。驗證：spectra validate feast-learning 與 spectra validate taste-hub 都通過

## 2. 口味摘要與排程

- [x] 2.1 [after: 1.1] 新增 scripts/taste-brief.ts，落實「口味摘要用 TypeScript 腳本產生，不在 SQL 再算一次」，滿足 Requirement: One taste brief for scheduled tasks：輸出設計裡的 JSON 欄位、讀不到的來源列在 `unavailable`、沒有密碼時結束碼非 0 且不輸出 JSON。驗證：本機 `npx -y tsx scripts/taste-brief.ts` 輸出可被 JSON.parse、`saved.places` 大於 0；不設密碼時結束碼非 0
- [x] 2.2 [after: 2.1] scripts/routines/guide-collect.md、threads-food.md、weekly-outing.md 開頭讀摘要，落實「排程照口味分配名額：八成喜好、至少兩成探索」，滿足 Requirement: Restaurant picks follow feast taste、Requirement: Guide collection follows place taste、Requirement: Weekly outing keeps room to explore、Requirement: Taste never lowers collection standards：寫明怎麼執行、名額分配、回饋少於 5 筆不依大餐喜好、查證規則不變、摘要失敗照原規則並在回報寫明。驗證：逐條對照規格情境做內容檢查，三份指示都有「摘要失敗」的處理
- [x] 2.3 [after: 1.3, 1.4, 2.2] CLAUDE.md 補上存過的地點怎麼加分、口味摘要怎麼跑、排程怎麼分配名額。驗證：內容與實作逐項核對

## 3. 上線

- [x] 3.1 [after: 1.5, 2.3] 經使用者同意後上線：跑 SQL → push → 用新 commit 部署 line-webhook。驗證：正式資料庫 `dating_map_saved_matches` 的 place 筆數在 75–95 之間並抽 10 筆核對名稱，不帶密碼讀取回空陣列；LINE 去哪玩與吃大餐各試一次沒有錯誤紀錄；網頁確認新版已載入
- [ ] 3.2 [after: 3.1] 三個排程下一次執行後用 get_run_log 看紀錄。驗證：每支的回報都寫了用了哪些喜好與探索哪些分類，或寫明摘要沒讀到

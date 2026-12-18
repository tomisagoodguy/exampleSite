## 1. 階段一：吃大餐回饋

- [x] 1.1 建立 supabase/sql/dating_map_feast_feedback.sql，落實「回饋存成獨立的一張表，一人一店一個狀態」與「類型喜好在資料庫算，只算一份」，滿足 Requirement: One feast reaction per person per restaurant：同狀態再按會取消、換狀態會覆蓋、密碼錯誤或格式不合被拒絕，view 算出每人每類型的 weight 與 confidence。驗證：在本機測試資料庫（PGlite）跑規格表的四種狀態變化、錯誤密碼與權限，結果相符；寫入正式資料庫前先問使用者
- [x] 1.2 在 feast-rules.ts 擴充 `pickFeast`，落實「排序只在有回饋時改變」與「每五家留一家給沒試過的類型」，滿足 Requirement: Feast ordering learns from reactions、Requirement: Not wanted restaurants are hidden、Requirement: Room for untried cuisine types：沒有回饋時輸出與原本相同，👎 的店移到另一個清單並可計數，米其林轉精選時認得舊回饋。驗證：feast_test.ts 新增規格裡的排序、隱藏、探索與沒有回饋的例子，deno test 全部通過
- [x] 1.3 [after: 1.1, 1.2] 網頁每家店可以按四種狀態、看到誰按了什麼，按完那張卡立刻更新、換條件或重開時重排，最下面可展開不要的店並取消，滿足 Requirement: Reaction failures never hide restaurants（讀不到就照原順序並提示、存失敗保留原狀）。驗證：yarn build 與 tsc 通過；Playwright 以假資料在 390px 與桌面寬、白天與夜晚各截一張，並測按下、取消、讀取失敗、寫入失敗
- [x] 1.4 [after: 1.1, 1.2] LINE 落實「LINE 卡片放三顆按鈕」，按「吃過了」接著問好吃或普通，兩人都想吃時回覆提一句，不另外推播，滿足 Requirement: Same feast reactions on web and LINE。驗證：feast_test.ts 測 postback 解析、回覆文字，並用 60 家假資料確認每則訊息小於 50 KB 且每家都有列出
- [x] 1.5 [after: 1.3, 1.4] 在 openspec/changes/feast-restaurants/specs/feast-restaurants/spec.md 註明「精選店排在米其林前」是沒有回饋時的順序，並在 CLAUDE.md 的吃大餐段落寫上回饋表、排序與按鈕。驗證：spectra validate feast-restaurants 通過，內容與實際行為逐項核對
- [ ] 1.6 [after: 1.5] 經使用者同意後上線階段一：先跑 SQL、再部署 LINE、再 push 網頁。驗證：正式站與同版 LINE 程式用真資料列出相同順序，使用者在真的 LINE 按過一次並在網頁看到

## 2. 階段二：關鍵字自動汰換

- [ ] 2.1 建立 supabase/sql/dating_map_threads_keywords.sql，落實「關鍵字存進資料庫，設定檔當備援」的資料表，種子是目前使用中的 3 個旅遊與 6 個美食關鍵字，加上旅遊與美食各 6 個候選；成績 view 滿足 Requirement: Keyword results are measured。驗證：SQL 查詢成績 view 的貼文數與直接數貼文表一致，同一篇貼文只算一次
- [ ] 2.2 [after: 2.1] 在同一支 SQL 加入每月函式與排程，落實「汰換由資料庫函式決定，不交給 AI 判斷」，滿足 Requirement: Monthly keyword rotation：照規格表決定換或不換，同月重跑不變，網頁與外部無法呼叫。驗證：以交易加 rollback 造出規格表四種情況與重跑，結果逐列相符；用 publishable key 呼叫被拒絕
- [ ] 2.3 [after: 2.1] 抓取程式改讀資料庫的使用中關鍵字，滿足 Requirement: Fetch volume stays fixed：超過上限會截掉，讀不到或是空的就用設定檔並印出原因，美食前綴照舊。驗證：test_threads_scrape.py 測正常、超量、失敗、空的四種情況並全部通過
- [ ] 2.4 [after: 2.2] scripts/routines/threads-food.md 加上關鍵字成績與汰換紀錄一段，新關鍵字只能當建議，滿足 Requirement: Keyword changes are reported。驗證：逐條對照規格檢查指示內容，並確認允許讀取的清單包含新表與新 view、仍然不准寫入
- [ ] 2.5 [after: 2.3, 2.4] 經使用者同意後上線階段二，CLAUDE.md 寫上關鍵字改在哪裡、怎麼加候選與停用。驗證：手動跑一次美食抓取，Actions 紀錄顯示 6 個資料庫關鍵字，查得到每月排程已建立

## 3. 階段三：找的時候就看喜好

已移到 change `taste-hub`（排程改讀共用的口味摘要，並加上每週去哪玩），這裡不再追蹤。

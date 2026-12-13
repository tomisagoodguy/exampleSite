## 1. 資料庫（adventure-map）

- [x] 1.1 在 `supabase/sql/dating_map_place_stories.sql` 建立 `dating_map_place_stories`、`dating_map_guide_stories`（照「故事掛在地點上，不掛在懶人包的站上」的欄位與長度 CHECK）與 `dating_map_story_sources_ok`，RLS 只開帶密碼的 SELECT，滿足 Place story storage
- [x] 1.2 建立 RPC `dating_map_save_place_story`、`dating_map_save_guide_story`、`dating_map_delete_place_story`（照「沒有出處就寫不進資料庫」），滿足 Stories require sources [after: 1.1]
- [x] 1.3 兩張表掛 `dating_map_touch_sync` statement trigger [after: 1.1]
- [x] 1.4 依 Story writing rules 研究並寫好 `supabase/sql/seed_place_stories.sql`：5 條懶人包（萬華老城散步、北投溫泉一日、大稻埕老屋漫步、淡水八里 115 觀光公車一日、九份金瓜石一日）15 個地點與 5 段開場，可重複執行、不覆寫非 seed 的故事；以唯讀查詢確認地點與懶人包 id 存在 [after: 1.1]
- [ ] 1.5 使用者同意後套用 `dating_map_place_stories.sql` 再套用 `seed_place_stories.sql`；驗證：不帶密碼查表回 `[]`，帶密碼回 15 筆；以空陣列出處呼叫 `dating_map_save_place_story` 回「沒有出處就不寫故事」 [after: 1.2, 1.4]

## 2. LINE webhook（部署在 zvomerdcsxvuymnpuvxk）

- [x] 2.1 新增 `stories.ts` `fetchGuideStories`（照「推播只讀、讀不到就當沒有」），`Plan.stories` 由 `suggest`／`planFor` 平行讀取，滿足 Story fail-soft
- [x] 2.2 `planBubble` 加鉤子行與「📖 聽故事」按鈕（照「卡片只多一行與一顆按鈕」），滿足 Card teaser and story button [after: 2.1]
- [x] 2.3 `story` postback 回 `storyText`（照「故事模式是一則文字，出處用編號」），滿足 Story mode message；以一次性 node 腳本用種子資料確認淡水路線輸出 1391 字、共用網址只列一次 [after: 2.1]
- [x] 2.4 `info` postback 讀故事並在 `detailText` 標「📖」，滿足 Detail marks storied stops [after: 2.1]
- [ ] 2.5 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`，LINE 傳「去哪玩」直到出現有故事的路線，確認鉤子行、「📖 聽故事」與「📖 詳細」標記 [after: 1.5, 2.2, 2.3, 2.4]

## 3. 網頁

- [x] 3.1 `supabase.ts` `fetchStories`、`index.ts` `loadStories`（讀不到當沒有）、`ui.ts` `setStories`，滿足 Story fail-soft
- [x] 3.2 時間軸有故事的站加可收合「📖 故事」、上方加開場（照「網頁故事預設收起，朗讀接在該站之後」），滿足 Web stories in the guide timeline [after: 3.1]
- [x] 3.3 `guideSpeechSegments` 把故事接在該站段落後，`voice.ts` 長段落切句朗讀，滿足 Read-aloud includes stories；`tsc` 與未修改的 main 相比沒有新錯誤 [after: 3.1]
- [ ] 3.4 合併時重建 bundle，手機開懶人包分頁確認「📖 故事」展開、出處可點、「🔊 聽導覽」念到故事 [after: 1.5, 3.2, 3.3]

## 4. 文件與排程

- [x] 4.1 在 design.md 寫「寫作規則」與「每週排程的建議補充（未套用）」
- [ ] 4.2 使用者同意後，把「每週排程的建議補充」加進每週去哪玩排程 prompt [after: 4.1]
- [x] 4.3 更新 `CLAUDE.md` 破關地圖段落：景點故事的資料表、寫作規則、LINE 與網頁位置 [after: 2.3, 3.2]

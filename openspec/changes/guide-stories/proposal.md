## Why

使用者說：LINE bot 推播行程懶人包時，只知道去哪走不夠有趣，希望也能介紹景點背景，有點像在說故事。目前懶人包只有站名、時間、交通、必點與花費，沒有任何「這裡為什麼值得來」的內容；而且故事一旦在推播當下臨時生成，很容易寫錯年代或捏造典故。

## What Changes

- 新增景點故事：每個地點只寫一次的背景故事（一句鉤子 teaser、敘事口吻的 story、選填的 fun_fact），一定附出處，所有懶人包共用；另有選填的懶人包開場 intro
- 故事只能從實際讀過的官方觀光、文化資產、博物館或維基百科頁面改寫，沒有出處就不寫；資料庫拒收沒有出處的故事，推播當下只讀不寫
- LINE 推薦卡片（去哪玩、換一個、每週推播）：有故事的路線多一行「💬 你知道嗎？…」與一顆「📖 聽故事」按鈕；按下回一則「故事模式」文字：開場＋依路線順序每站一段故事，每段標出處編號，網址統一列在最後
- 「📖 詳細」在有故事的站標「📖」
- 網頁懶人包時間軸：有故事的站多一個可收合的「📖 故事」（含出處連結），路線上方可收合的「📖 這條路線的故事」；「🔊 聽導覽」念完該站資訊後接著念故事
- 種子資料：從 5 條台北／新北熱門懶人包挑 15 個地點寫好故事（`seed_place_stories.sql`）
- 每週去哪玩雲端排程的故事撰寫補充說明寫在 design.md，本 change 不套用

## Capabilities

### New Capabilities

- `guide-stories`: 地點故事與懶人包開場的資料、寫作規則、LINE 與網頁的呈現

### Modified Capabilities

（無）

## Impact

- Affected specs: guide-stories（新增）
- Affected code:
  - supabase/functions/line-webhook/stories.ts（新檔）：讀故事，讀不到回 null
  - supabase/functions/line-webhook/suggest.ts：`Plan.stories`，`suggest`／`planFor` 讀故事
  - supabase/functions/line-webhook/cards.ts：卡片鉤子行與「📖 聽故事」按鈕、`storyText`、`detailText` 標記
  - supabase/functions/line-webhook/outing.ts：`story` postback、`info` 標記有故事的站
  - src/apps/adventure-map/supabase.ts、ui.ts、index.ts、voice.ts、styles/list.css：網頁故事與朗讀
  - supabase/sql/dating_map_place_stories.sql（新檔）：資料表、RLS、RPC、同步 trigger
  - supabase/sql/seed_place_stories.sql（新檔）：種子故事
- 資料庫（adventure-map `ugjqncbaaeghujjpkvnv`）：新表 `dating_map_place_stories`、`dating_map_guide_stories`，函式 `dating_map_story_sources_ok`，RPC `dating_map_save_place_story`、`dating_map_save_guide_story`、`dating_map_delete_place_story`
- 部署：line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`；網頁 bundle 合併時重建
- 雲端排程：不修改；建議的 prompt 補充見 design.md

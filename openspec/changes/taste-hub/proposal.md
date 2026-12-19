## Why

破關地圖已經存了很多看得出口味的資料，但大多只在自己那個功能裡用：
- Google 地圖收藏 2,049 筆（扣掉匯入的米其林、500 碗等名單，自己存的約 1,125 筆）只拿來找吃的，沒有算進喜好。
- 按鈕線索累積很慢：週一問卷 34 次只回 3 次，吃大餐回饋上線後還是 0 筆。所以「去哪玩」和「吃大餐」剛開始等於沒有方向。
- 三個雲端排程（每日收集懶人包、每週美食挑店、每週去哪玩）只有每週去哪玩讀了喜好，而且各自讀不同的表，沒有一份共同的「我們的口味」。

## What Changes

- **存過的地點算加分**：破關地圖的地點或吃大餐的店，只要對得上自己存的 Google 收藏（150 公尺內、名稱開頭相同），就當成「本來就想去」。懶人包有這種站，排序加分（約 1.6 倍機率），比想做清單低；吃大餐的店排在沒人按過的前面、在按過「🔥 想吃」的後面。實測 85 個地點、31 條懶人包對得上；吃大餐目前 0 家，之後存了就會算。
- **不用收藏的分類比例**：Google 收藏本來就約 85% 是餐廳和咖啡，拿比例算會把展覽、景點誤判成不喜歡，所以只看「這個地點有沒有存過」。
- **網頁與 LINE 一起套用**：去哪玩、網頁「💞 適合我們」、長假規劃器、吃大餐用同一份加分規則，放在 LINE 的共用模組，網頁直接 import。
- **一份「我們的口味」摘要**：新增腳本 `scripts/taste-brief.ts`，輸出地點分類、場景、大餐類型的分數、線索最少的類型（探索用）、存過的地點、常存的料理種類（只描述，不算分），以及按過 👎 的地點和餐廳。
- **排程照口味挑、留兩成探索**：每日收集懶人包、每週美食挑店、每週去哪玩開頭先讀摘要，約八成名額給喜歡的類型、至少兩成給線索最少的類型；查證標準不變，讀不到摘要就照原本規則並在信裡寫明。這部分取代 `feast-learning` 第三階段。

## Non-Goals

- 不使用阿康個人卡、銀行對帳單等私人帳務資料。
- 不依收藏的分類比例推測喜好。
- 卡片不另外加「收藏過」標籤，只影響排序與摘要。
- 偏好偵探報告、推薦準不準的數字不變，只顯示實際線索。
- 不寫進 `dating_map_taste_signals`：起始分數不是行為，混進去會讓收藏多的分類永遠拿高分。
- 不依準確度自動調整比重，等推薦紀錄夠多再另外提案。
- 公帳記帳連到地點（把花錢當成「真的去了」）另外做。

## Capabilities

### New Capabilities

- `saved-places-signal`: 對得上自己存的 Google 收藏的地點與餐廳，在懶人包與吃大餐排序加分，網頁與 LINE 同一套
- `taste-guided-collection`: 雲端排程讀同一份口味摘要，八成照口味、兩成探索，標準不因口味放寬（從 feast-learning 移過來，並加上每週去哪玩）

### Modified Capabilities

(none)

## Impact

- Affected specs: saved-places-signal（新）、taste-guided-collection（新，從 feast-learning 移來）
- Affected code:
  - New: supabase/sql/dating_map_saved_match.sql
  - Modified: supabase/functions/line-webhook/ranking.ts
  - New: supabase/functions/line-webhook/saved_signal_test.ts
  - New: scripts/taste-brief.ts
  - Modified: supabase/functions/line-webhook/suggest.ts
  - Modified: src/apps/adventure-map/tripplanner.ts
  - Modified: supabase/functions/line-webhook/feast.ts
  - Modified: supabase/functions/line-webhook/feast-rules.ts
  - Modified: supabase/functions/line-webhook/feast_test.ts
  - Modified: src/apps/adventure-map/pairtaste.ts
  - Modified: src/apps/adventure-map/supabase.ts
  - Modified: src/apps/adventure-map/feast.ts
  - Modified: src/apps/adventure-map/index.ts
  - Modified: scripts/routines/guide-collect.md
  - Modified: scripts/routines/threads-food.md
  - Modified: scripts/routines/weekly-outing.md
  - Modified: openspec/changes/feast-learning/tasks.md
  - Modified: openspec/changes/feast-learning/proposal.md
  - Modified: openspec/changes/feast-learning/specs/feast-feedback/spec.md
  - Removed: openspec/changes/feast-learning/specs/taste-guided-collection/spec.md
  - Modified: CLAUDE.md
- Database: 新增兩個只讀 view（對得上收藏的地點與餐廳、收藏的料理種類統計），讀取要密碼；不新增表、不改既有表與函式

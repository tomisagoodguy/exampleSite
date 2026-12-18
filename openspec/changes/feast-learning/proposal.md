## Why

「去哪玩」已經會從兩人的 262 筆線索學喜好，但「🥂 吃大餐」的順序是固定的，也沒有地方留下想吃、吃過或不要；Threads 關鍵字寫死在設定檔，沒效果也不會換；收集懶人包和挑店時沒有看兩人的喜好。資料庫裡的紀錄沒有回頭影響「找什麼」和「先推什麼」。

## What Changes

分三個階段，各自可以單獨上線。

**階段一：吃大餐回饋**

- 每家店每個人可以按一個狀態：🔥 想吃、😋 吃過好吃、😐 吃過普通、👎 不要；再按一次取消。網頁與 LINE 都有，存在同一張表
- 任一人按 👎 的店不再列出；網頁可以展開「不要的店」改回來
- 有回饋後，想吃的、吃過好吃的和同類型的排前面，每 5 家留 1 家給兩人還沒試過的類型；完全沒有回饋時順序跟現在一模一樣

**階段二：Threads 關鍵字自動汰換**

- 關鍵字從設定檔搬到資料庫，分「使用中、候選、已停用」；抓取程式讀不到資料庫時照舊用設定檔
- 每月 1 日計算每個關鍵字帶來幾家收進精選的店、幾條懶人包；28 天都沒收穫的，每個主題每月最多換掉 1 個，從候選補上，總數不變
- 換了什麼、每個關鍵字的成績寫進每週二的美食挑店信

**階段三：找的時候就看喜好**

- 每週美食挑店先讀吃大餐的類型喜好，每日收集懶人包先讀地點喜好：約八成找兩人喜歡的，至少兩成留給沒試過的
- 喜好只決定先後，不放寬查證與收錄標準

## Capabilities

### New Capabilities

- `feast-feedback`: 吃大餐的每人回饋、👎 排除、依回饋排序與探索名額
- `threads-keyword-rotation`: Threads 關鍵字的成效計算、每月自動汰換與回報
- `taste-guided-collection`: 雲端排程挑店與收集懶人包時，依喜好分配名額並保留探索

### Modified Capabilities

(none)

## Impact

- Affected specs: 新增 `feast-feedback`、`threads-keyword-rotation`、`taste-guided-collection`；尚未封存的 change `feast-restaurants` 裡「精選店排在米其林前」要註明只在沒有回饋時成立
- Affected code:
  - New:
    - supabase/sql/dating_map_feast_feedback.sql
    - supabase/sql/dating_map_threads_keywords.sql
  - Modified:
    - supabase/functions/line-webhook/feast-rules.ts
    - supabase/functions/line-webhook/feast.ts
    - supabase/functions/line-webhook/cards.ts
    - supabase/functions/line-webhook/index.ts
    - supabase/functions/line-webhook/feast_test.ts
    - src/apps/adventure-map/feast.ts
    - src/apps/adventure-map/supabase.ts
    - src/apps/adventure-map/index.ts
    - scripts/threads_scrape.py
    - scripts/test_threads_scrape.py
    - scripts/threads_sources.json
    - scripts/threads_sources_food.json
    - scripts/routines/threads-food.md
    - scripts/routines/guide-collect.md
    - openspec/changes/feast-restaurants/specs/feast-restaurants/spec.md
    - CLAUDE.md
  - Removed: (none)
- 資料庫：新增 2 張表、2 個 view、2 個 RPC、1 個每月 pg_cron；不改、不刪現有資料表
- 不增加 LINE 推播、不增加 Threads 抓取量、不多用 Google 地圖額度

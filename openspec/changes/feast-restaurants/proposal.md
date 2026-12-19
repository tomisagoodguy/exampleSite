## Why

兩人過生日、紀念日、聖誕、情人節時想吃大餐，但現有「🍴 去哪吃」只回答「現在附近有什麼開著」，沒有節日、鐵板燒／法式／無菜單這類類型，也沒有每人預算。現有米其林名單本來可以補上這塊，但雙北 145 家裡有 68 家沒有料理類型，且同一棟飯店或百貨的不同餐廳被併成一家（例如甜點店 Pierre Hermé 帶著別家餐廳的一星），不能直接拿來推薦。

## What Changes

- 新增「🥂 過節大餐」：選節日（日期）→ 類型 → 每人預算，列出推薦原因、價位、訂位電話、地圖與來源
- 網頁入口放在「🍴 現在去哪吃？」旁邊；LINE 私訊與群組打「過節大餐」走同一套規則
- 新增精選餐廳資料表，先放這次查到的候選店；米其林名單中有料理類型的店接在後面
- 生日、紀念日可以在網頁存成每年固定日期，只存在資料庫
- 節日前 21 天在網頁顯示訂位提醒，可以關掉；不推 LINE
- 修正美食名單合併規則：同地址但店名不同的不再併成一家，並重新產生受影響的店與名單項
- 補上米其林店家的料理類型，存成匯入時會讀的對照檔，重新匯入不會遺失

## Capabilities

### New Capabilities

- `feast-restaurants`: 依節日、類型、每人預算推薦過節餐廳，網頁與 LINE 共用規則，並在網頁提醒訂位
- `food-list-shop-identity`: 美食名單匯入時判斷兩筆資料是不是同一家店，以及米其林料理類型的補齊

### Modified Capabilities

(none)

## Impact

- Affected specs: feast-restaurants、food-list-shop-identity（皆為新增）
- Affected code:
  - New:
    - supabase/functions/line-webhook/feast-rules.ts
    - supabase/functions/line-webhook/feast.ts
    - supabase/functions/line-webhook/feast_test.ts
    - src/apps/adventure-map/feast.ts
    - supabase/sql/dating_map_feast.sql
    - supabase/sql/seed_feast_shops.sql
    - supabase/sql/fix_food_list_merge.sql
    - scripts/michelin_cuisine.json
    - scripts/test_food_lists_build.py
  - Modified:
    - scripts/food_lists_build.py
    - supabase/functions/line-webhook/parse.ts
    - supabase/functions/line-webhook/index.ts
    - supabase/functions/line-webhook/cards.ts
    - src/apps/adventure-map/supabase.ts
    - src/apps/adventure-map/index.ts
    - src/apps/adventure-map/styles/map.css
    - layouts/adventure-map/list.html
    - CLAUDE.md
  - Removed: (none)
- Database: adventure-map 專案新增一張表、一個設定值與一支 RPC；修正名單時會刪除掛錯店的名單項，執行前要使用者確認
- Deployment: line-webhook 重新部署到舊專案，網頁由 GitHub Actions 部署

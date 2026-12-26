## Why

阿康存過的「台灣好味島」和「SlowMate」有幾個做法，正好補破關地圖的缺口：立體小島點了縣市只剩地點清單，看不出那裡有什麼名產；長假規劃器不管步調與排隊，也不知道第一天幾點出門、最後一天幾點要到家，排出來的頭尾兩天常常走不完。

## What Changes

- 立體小島的視角從一顆切換按鈕，改成「鳥瞰／斜看／平視」三段按鈕，看得出目前是哪一種
- 縣市地圖（立體與平面都有）選了縣市後，多一列「當地名產」，點一下用 Google 地圖搜尋那個縣市的那樣名產
- 長假規劃器多兩個開關：「🐢 慢步調」優先排一天 4 站以內的路線、「🚫 避開排隊」優先排沒有排隊提醒的路線；避不掉時在方案裡寫明是哪一天、哪一站
- 長假規劃器多兩個可留空的時間：「第一天幾點出門」「最後一天幾點前到家」。來不及的站會標出來，「📅 排進行程」時跳過
- 都不選、都留空時，規劃結果與現在相同；LINE「連假 N天」不變

## Capabilities

### New Capabilities

- `county-map-picker`: 縣市地圖的三段視角與選縣市後的當地名產
- `trip-planner-pace`: 長假規劃器的慢步調、避開排隊、頭尾兩天的時間限制

### Modified Capabilities

(none)

## Impact

- Affected specs: county-map-picker（新增）、trip-planner-pace（新增）
- Affected code:
  - New: src/apps/adventure-map/specialties.ts, supabase/functions/line-webhook/tripplan_pace_test.ts, scripts/check-specialties.ts
  - Modified: src/apps/adventure-map/island3d.ts, src/apps/adventure-map/countymap.ts, src/apps/adventure-map/tripplanner.ts, src/apps/adventure-map/index.ts, src/apps/adventure-map/styles/list.css, supabase/functions/line-webhook/tripplan-core.ts, .claude/rules/adventure-map-data.md, .claude/rules/src-modules.md
  - Removed: (none)
- 資料庫：不改資料表與 RPC
- 部署：只有網頁。規劃核心與 LINE 共用，但新欄位都可省略，不用重新部署 line-webhook

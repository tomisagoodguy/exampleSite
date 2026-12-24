## Why

懶人包分頁已有月份時間軸，但它只把路線分成「節慶／當季／全年皆宜」三組，沒有替每個月挑出「先去這幾條」。2026-12-24 實測資料庫 880 條懶人包裡有 706 條是全年皆宜（沒標節慶也沒標季節），所以每個月點開都是同一大串，真正跟月份有關的 174 條（節慶 109、當季 65）被淹沒。需要一塊每個月固定的首選，讓兩人一眼看到「這個月最值得先去的 3 條」，LINE 也能問到同一份答案。

## What Changes

- 新增純模組 `supabase/functions/line-webhook/month-picks.ts`：給定月份、今天日期、懶人包、節慶表與喜好情境，回傳最多 3 條首選（多日旅行整趟算一條），每條附所屬層級（節慶／當季／全年）與理由標籤。網頁與 LINE 都 import 這一支，不各寫一份。
- 月份歸屬規則（節慶實際日期與月份重疊、季節對照表）從 `src/apps/adventure-map/guide-timeline.ts` 搬到 line-webhook 底下的純模組，網頁原檔改成轉出，月份分組與首選用同一套判斷。
- 首選排序：先依層級（節慶 > 當季 > 全年皆宜），同層用 `ranking.ts` `candidateScore`（兩人口味、想做清單、收藏、🔥、去過比例、距離）由高到低；結果是確定的（不加權隨機），同分以懶人包 id 排，網頁與 LINE 同一天看到的一樣。
- 排除：任一站被 👎 的路線、每站都去過的路線（節慶路線沿用 `revisit.ts` `seasonalRevisit`，上次去是更早那輪節慶的不算去過）、沒有任何座標的路線。
- 網頁：懶人包分頁選了某個月份時，在月份摘要下方顯示「🌟 這個月先去」卡片列（3 條，點了捲到該路線並展開）；選「全年」、開「📌 我的收藏」或搜尋中不顯示。
- LINE：新增整句指令 `這個月去哪`／`本月首選`／`每月首選`，以及 `N月去哪玩`／`N月去哪`（N 為 1–12），回同一份 3 條的路線卡片；`這個月` 仍是記帳月報，不改。同時在 `menu.ts` 加一項。

## Non-Goals

（寫在 design.md 的 Goals / Non-Goals。）

## Capabilities

### New Capabilities

- `guide-month-picks`: 依月份從懶人包挑出最多 3 條首選的規則、網頁「🌟 這個月先去」區塊與 LINE 指令

### Modified Capabilities

(none)

## Impact

- 新增：supabase/functions/line-webhook/month-picks.ts、supabase/functions/line-webhook/month-rules.ts、supabase/functions/line-webhook/month_picks_test.ts
- 修改：src/apps/adventure-map/guide-timeline.ts（改成轉出 line-webhook 的月份規則）、src/apps/adventure-map/ui.ts（renderGuideFilterBar 加首選區塊）、src/apps/adventure-map/pairtaste.ts（提供首選需要的排序情境）、src/apps/adventure-map/styles/list.css、supabase/functions/line-webhook/parse.ts、supabase/functions/line-webhook/index.ts、supabase/functions/line-webhook/menu.ts、supabase/functions/line-webhook/cards.ts
- 資料庫：不改資料表、不加 RPC；只讀現有 `dating_map_guides`、`dating_map_occasions`、喜好 view
- 部署：line-webhook 要重新部署（依 CLAUDE.md 一行 import＋完整 commit SHA 的方式）；不新增推播、不新增排程

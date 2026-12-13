## Why

LINE 的「去哪玩」已經會依兩人的喜好（偵探、回饋、二選一、按讚）排序，但網頁的懶人包分頁只按新加入與篩選排，長假規劃器也不看這套分數，兩邊對不上。另外整條路線的站都標成去過就永久消失，賞櫻、楓葉、聖誕這類每年一次的路線明年不會再被推薦。

## What Changes

- 網頁懶人包分頁新增「💞 適合我們」排序（預設開啟、可關），用跟 LINE 同一套「兩人都喜歡」分數（含季節、平假日情境）；分數夠高的卡片標「💞 合你們口味」。多日旅行整趟一起排，天數順序不動。還沒有任何線索或讀不到時維持原排序
- 長假規劃器的方案分數加上兩人喜好（各天平均），理由列出現「💞 合你們口味」；讀不到時不影響原本的分數
- 季節性回訪：標了節慶的路線，所有站都去過、但最近一次都早於這次節慶推薦期間開始日時，LINE 去哪玩、每週推播、雨天備案與長假規劃器都視為還沒去過，並且不吃「去過」扣分；沒標節慶的路線維持整條去過就不推
- 偵探卡與排序共用同一次讀取（`dating_map_taste_person` 全部人＋`dating_map_taste_context`），取代只讀小黃的 `fetchTastePerson`

## Capabilities

### New Capabilities

- `taste-everywhere`: 網頁懶人包「適合我們」排序與標籤、長假規劃器的喜好加分、標節慶的路線隔年期間可以再推薦

### Modified Capabilities

(none)

## Impact

- 網頁：`src/apps/adventure-map/{pairtaste.ts（新）,supabase.ts,ui.ts,index.ts,tripplanner.ts}`、`src/shared/types.ts`，重新打包 `static/`
- LINE：`supabase/functions/line-webhook/{revisit.ts（新）,suggest.ts}`，需重新部署
- 資料庫：不改（只讀既有 view，地點多讀 `visit_date`、`updated_at` 兩欄）
- 網頁直接 import `supabase/functions/line-webhook/taste.ts`、`revisit.ts`，兩邊算分同一份程式
- 文件：`CLAUDE.md` 懶人包與去哪玩段落

## Why

懶人包現在只會依季節（春夏秋冬）篩選，網站完全不看天氣，也沒有節慶的概念。聖誕、跨年、元宵、櫻花季這些「只有這幾天才有」的出遊機會，網站、LINE 和每週推薦都不會主動提醒，資料庫裡也還沒有任何節慶路線。12 月正值聖誕與跨年，現在加上去還趕得上用。

## What Changes

- 新增節慶時令表（資料表 `dating_map_occasions`）：國曆節日（跨年、情人節、聖誕）、農曆節日（元宵、端午、中秋，直接寫入 2026–2030 年的實際日期）、花季（櫻花、桐花、螢火蟲、芒花、楓葉），每列有開始日、結束日與提前幾天開始推薦。網站、LINE、每週排程都讀這一張表
- `dating_map_guides` 新增 `occasions text[]`（適合的節慶），並把現有明確符合的路線標上；網頁的懶人包修改表單可以勾選節慶，寫入走新的 RPC
- 網站懶人包分頁頂部新增「節慶＋天氣」卡：列出推薦期間內的節慶（倒數天數與最多 3 條路線），以及這週末台北天氣（open-meteo，免金鑰）；週末會下雨時，推薦路線改成室內為主的排前面，並另列「下雨也能去」的室內路線
- 懶人包篩選列新增一組節慶按鈕，可與季節、場景、天數疊加
- LINE「去哪玩」（`line-webhook/suggest.ts`）：推薦日落在某節慶的推薦期間時，標了該節慶的路線加權優先；標了節慶但不在期間內的路線不推；卡片標出「🎄 聖誕限定」「🌸 櫻花季」這類標籤。每週推播走同一套卡片，所以一起生效
- 每週排程 `trig_01CEc1RgEu8uwQJhb42YuiB8` 的 prompt：讀節慶表，三週內有節慶時優先推薦該節慶的路線，並主動找該節慶的路線文章（聖誕市集、跨年煙火、元宵燈會等），照現有自動懶人包規則整理、寫入 `occasions`，同時把找到的節慶活動寫進 🎪 活動（`dating_map_upsert_events('curated', …)`）

## Capabilities

### New Capabilities

- `guide-occasions`: 節慶時令表、懶人包的節慶標記與網頁編輯、網站懶人包分頁的節慶＋天氣卡與節慶篩選
- `occasion-suggest`: LINE 去哪玩與每週推薦依節慶加權、限定期間與卡片標籤，以及每週排程主動整理節慶路線

### Modified Capabilities

(none)

## Impact

- 資料庫（adventure-map 專案 `ugjqncbaaeghujjpkvnv`）：新表 `dating_map_occasions`（RLS 與其他 `dating_map_*` 表相同，讀取要密碼）、`dating_map_guides.occasions` 欄位、RPC `dating_map_set_guide_occasions`；SQL 存成 supabase/sql/dating_map_occasions.sql
- 網站：src/apps/adventure-map/supabase.ts、src/apps/adventure-map/ui.ts、src/apps/adventure-map/index.ts、src/apps/adventure-map/data.ts、新檔 src/apps/adventure-map/occasions.ts、src/apps/adventure-map/styles/list.css，重新打包 static/
- LINE：supabase/functions/line-webhook/suggest.ts、supabase/functions/line-webhook/cards.ts，部署在舊專案 `zvomerdcsxvuymnpuvxk` 的 `line-webhook`
- 雲端排程 `trig_01CEc1RgEu8uwQJhb42YuiB8` 的 prompt
- 外部服務：瀏覽器直接呼叫 api.open-meteo.com（免金鑰、有 CORS）
- 文件：CLAUDE.md 的懶人包與每週去哪玩段落

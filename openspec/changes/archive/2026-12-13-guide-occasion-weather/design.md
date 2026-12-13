## Context

懶人包（`dating_map_guides`）目前只有 `seasons`（春夏秋冬）可以表達時效。網站的懶人包分頁不看天氣；LINE 的 `line-webhook/suggest.ts` 會看天氣，但季節是依月份推算（`MONTH_SEASON` 把 2 月算成冬天），所以 2 月的賞櫻路線如果標了春天，反而會被排除。每週排程 `trig_01CEc1RgEu8uwQJhb42YuiB8` 依 prompt 挑路線，同樣不知道節慶。資料庫裡還沒有聖誕、跨年、燈會路線。

這次的改動同時落在三個執行環境：網站前端（Vite 打包，瀏覽器跑）、LINE webhook（Deno edge function，部署在舊專案 `zvomerdcsxvuymnpuvxk`，資料直連 adventure-map）、雲端排程（只能改 prompt）。三者都需要知道「現在有哪些節慶」。

## Goals / Non-Goals

**Goals:**

- 節慶日期只有一份來源，三個執行環境都讀同一份
- 網站懶人包分頁打開就看得到「最近有什麼節慶、該走哪條、這週末天氣」
- LINE 和每週推薦在節慶期間優先推節慶路線，節慶過了就不推
- 每週排程在節慶前 3 週主動補節慶路線與活動

**Non-Goals:**

- 不在程式裡換算農曆：農曆節日直接寫入每年日期
- 不推多日旅行的節慶加權（`trip_key` 路線本來就不進一日推薦）
- 節慶表不做網頁編輯介面，新增年份或調整花季用 SQL
- 節慶表不接 Realtime（`dating_map_sync` trigger 不加），一年改幾次，重新整理頁面即可
- 網站天氣只查士林一個點，不逐條路線查
- 不改 🎪 活動分頁的介面

## Decisions

### 節慶日期存成資料表 dating_map_occasions

一張表，每個節慶每年一列（`key`, `label`, `emoji`, `kind`, `start_date`, `end_date`, `lead_days`），唯一鍵 (`key`, `start_date`)。網站用 Supabase client 讀、LINE 用同一個 client 讀、排程用 Supabase connector 查。

替代方案：寫死在 `data.ts` 與 `suggest.ts` 各一份。被否決：兩份常數一定會不同步，而且排程讀不到程式常數。

### 推薦期間由 lead_days 決定

`start_date - lead_days <= 今天 <= end_date` 算在推薦期間。節日 `lead_days = 21`（配合「前 3 週」），花季 `lead_days = 7`（花季區間本身就長）。花季日期是北部的大致花期，標成估計值：櫻花 1/20–3/20、螢火蟲 4/1–5/15、桐花 4/15–5/15、芒花 10/15–11/30、楓葉 11/20–隔年 1/10。日後有實際花況再用 SQL 改。

### 懶人包標記用 occasions text[] 加獨立 RPC

`dating_map_guides.occasions text[] not null default '{}'`。寫入走新的 `dating_map_set_guide_occasions(p_passphrase text, p_id bigint, p_occasions text[])`，先用 `dating_map_check_passphrase` 驗密碼（與 `dating_map_set_attrs` 相同），不在節慶表裡的 key 拋例外，去重後寫入。不改 `dating_map_save_guide` 的簽章，前端在 `saveGuide` 成功之後才呼叫（跟 `setPlaceArea` 接在 `updatePlace` 之後一樣）。

替代方案：用外鍵關聯表 `guide_occasions`。被否決：一條路線最多一兩個節慶，陣列查詢簡單，前端也能直接 `select *` 取得。

### 網站的節慶＋天氣卡放在獨立模組 occasions.ts

新檔 `src/apps/adventure-map/occasions.ts` 負責：推薦期間判斷（`occasionPhase`）、標籤文字（`occasionBadge`）、open-meteo 週末天氣（`fetchWeekendWeather`，結果在模組變數裡快取 1 小時）、卡片 HTML 與點擊處理（`renderOccasionCard`）。`ui.ts` 只負責把卡片掛在懶人包列表上方，並在篩選列加節慶那一組。天氣用 `api.open-meteo.com/v1/forecast?latitude=25.0936&longitude=121.5262&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia/Taipei`，下雨門檻 60（與 LINE `isWet` 的 `rainChance >= 60` 一致）。

替代方案：卡片直接寫進 `ui.ts`。被否決：`ui.ts` 已經很大，而且天氣 fetch 與節慶計算可以單獨驗證。

### LINE 端在 toCandidates 判斷節慶並在排序加權

`suggest.ts` 新增 `fetchOccasions(db, dates)`，讀與目標日期有交集的節慶列。`toCandidates` 多收一個「目標日期內有效的節慶 key 集合」：有標節慶的路線只有在集合有交集時才進候選，而且這時略過季節篩選；沒標的照舊。`Candidate` 新增 `occasions: string[]`（目標日期內有效的那幾個），`sampleCandidates` 的排序值加上 `OCCASION_BOOST = 1.5`（大於 `WISH_BOOST = 1`）。卡片標籤由 `cards.ts` 依 `Plan` 帶的節慶列與卡片日期計算，`planFor`（每週推播的 `picks`）走同一條路，所以推播卡片自動有標籤。讀節慶表失敗時有標節慶的路線全部排除，其他照常。

### 每週排程只改 prompt

排程第 1 節多查節慶表（`start_date` 在 21 天內或進行中的列）；挑週末推薦時天氣允許就至少放一條有標該節慶的路線；第 4 節至少有一篇試的文章是該節慶的路線，寫入的懶人包用 `dating_map_set_guide_occasions` 或 SQL 補 `occasions`；搜尋時找到有日期與場地的節慶活動，以 `dating_map_upsert_events('curated', …)` 寫入。信件與最終報告列出考慮了哪些節慶、各自寫了什麼。

## Implementation Contract

**行為**

- 網站懶人包分頁：列表上方出現一張卡，列出今天在推薦期間的每個節慶（標籤、倒數「還有 N 天」或「進行中，到 M/D」、最多 3 條標了該節慶的路線，沒有就寫「還沒有路線，每週四排程會幫忙找」），以及這週末每天的高低溫與降雨機率；任一天降雨機率 ≥ 60 時，節慶路線室內為主的排前面，另列「☔ 下雨也能去」最多 3 條室內為主的半日／一日路線。點卡片上的路線會清除篩選、捲到那張懶人包並展開
- 懶人包篩選列：季節｜場景｜天數之後多一組節慶按鈕（只顯示至少一條路線有標的節慶），可疊加、再點取消
- 懶人包修改表單：多一組節慶勾選框（節慶表裡所有 key），存檔後寫入 `occasions`
- LINE 去哪玩與每週推播：節慶期間標了該節慶的路線優先；節慶外不推；卡片標題上方出現「🎄 聖誕限定」「🌸 櫻花季」
- 每週排程：節慶前 3 週起會找節慶路線並寫入，信裡有節慶段落

**資料形狀**

- `dating_map_occasions`：`id bigint identity`, `key text`, `label text`, `emoji text`, `kind text check (kind in ('festival','bloom'))`, `start_date date`, `end_date date check (end_date >= start_date)`, `lead_days int check (lead_days >= 0)`, unique (`key`, `start_date`)；RLS 只開 SELECT，條件 `(select dating_map_request_authorized())`
- `dating_map_guides.occasions text[] not null default '{}'`
- RPC `dating_map_set_guide_occasions(p_passphrase text, p_id bigint, p_occasions text[]) returns dating_map_guides`
- 前端型別：`Occasion { key; label; emoji; kind: 'festival' | 'bloom'; start_date; end_date; lead_days }`；`Guide.occasions: string[]`；`GuideFilter.occasion: 'all' | string`
- 標籤文字：`festival` →「<emoji> <label>限定」，`bloom` →「<emoji> <label>季」

**失敗模式**

- 節慶表讀不到（網站）：卡片只顯示天氣；節慶篩選與表單勾選框不顯示；不跳錯誤
- 天氣查不到：天氣列寫「天氣查不到」，節慶照常；兩者都沒有就不畫卡片
- 節慶表讀不到（LINE）：有標節慶的路線排除，其他照常推薦
- RPC 給了未知 key：拋例外，前端 toast 顯示錯誤，路線其他欄位已存的不回滾

**驗收**

- SQL：`select key, count(*) from dating_map_occasions group by 1` 每個 key 都有資料；元宵、端午、中秋每年一列且日期與人事行政總處行事曆相符；`select id, occasions from dating_map_guides where occasions <> '{}'` 至少含 13、141、150
- 型別檢查（CLAUDE.md 的 tsc 指令）通過、`yarn build` 成功且沒有分包引用入口
- Playwright 假資料：今天 12/13、一條標 `xmas` 的路線 → 卡片顯示「🎄 聖誕限定・還有 11 天」；週六降雨 70 → 出現「☔ 下雨也能去」；open-meteo 被擋 →「天氣查不到」；390px 與 ≥900px、白天與夜晚各截一張
- LINE：本機沒有 Deno，以 Supabase `deploy_edge_function` 部署成功（部署時會打包並檢查）為準；`push` 的 `dryRun` 帶一條標 `xmas` 的路線與 12 月日期，回傳卡片 JSON 含「🎄 聖誕限定」
- 排程：`RemoteTrigger get` 讀回的 prompt 含節慶段落

**範圍**

- 範圍內：上述資料表、欄位、RPC、網站卡片／篩選／表單、`suggest.ts` 與 `cards.ts`、排程 prompt、CLAUDE.md
- 範圍外：多日旅行加權、節慶表網頁編輯、Realtime、活動分頁介面、旅行介紹頁

## Risks / Trade-offs

- [花季日期是估計值，實際花期每年差一兩週] → 標成估計，用 SQL 隨時調整；推薦期間只影響排序與顯示，不會刪資料
- [農曆日期寫錯] → 寫入前逐筆對照人事行政總處公告的行事曆，驗收列出每年日期
- [網站多一個外部請求] → open-meteo 免金鑰、有 CORS；模組內快取 1 小時，失敗只影響天氣列
- [節慶外完全不推標了節慶的路線，例如楓葉步道平常也能走] → 只標「這條路線的重點就是這個節慶」的路線；平常也值得走的不標，或只標在 `seasons`
- [LINE 部署在舊專案，要記得用 `zvomerdcsxvuymnpuvxk` 部署] → 任務裡明寫 project_id

## Migration Plan

1. 套用 supabase/sql/dating_map_occasions.sql（建表、欄位、RPC、種子資料）到 adventure-map，並標記現有路線
2. 部署網站（push 到 main）；舊版前端不讀 `occasions`，新欄位不影響
3. 部署 `line-webhook`（舊專案）
4. 更新排程 prompt

回滾：前端與 webhook 回到前一版即可；`occasions` 欄位與節慶表留著不影響舊版。真的要拿掉時，DROP 的 SQL 存成檔案請使用者到 SQL Editor 執行。

## Open Questions

（無）

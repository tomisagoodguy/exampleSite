## Context

LINE bot（`supabase/functions/line-webhook/`，部署在舊專案 `zvomerdcsxvuymnpuvxk`，資料在 adventure-map `ugjqncbaaeghujjpkvnv`）已有：`suggest.ts` 的 Open-Meteo 天氣（`summarizeWeather`、`isWet`＝降雨機率 ≥ 60 或雨量 > 2 mm）、室內比例、`fetchBackup`（戶外路線 2 公里內最近的室內地點）、候選排序（`sampleCandidates`、`candidateOrder`）；`hours.ts` 查 Google 營業時間（每天只有 100 次）；`cards.ts` 的 `planBubble`。排程推播 `/feedback-ask`、`/remind` 由 adventure-map 的 pg_cron 以 Vault `line_reminder_key` 帶 `x-reminder-key` 呼叫，並寫 `dating_map_job_runs`。

「明天的出遊」有三種來源：行程裡 `status = 'confirmed'`、`visit_date` 是明天的地點；`dating_map_outing_log` 裡 `target_date` 是明天、沒被「換一個」換掉的推薦；懶人包按「📅 照這個排行程」排進去的（寫入方式跟第一種一樣，就是第一種）。

網頁「↩️ 退回」呼叫 `dating_map_reset_to_idea(p_passphrase, p_ids)`（只動 proposed／confirmed，改回 idea 並清掉日期與排序）；「📅 照這個排行程」（`index.ts` `applyGuide`）對懶人包各站中狀態是 idea／proposed 的地點依序呼叫 `dating_map_update`，`status = confirmed`、`visit_date`、`sort_order` 接在那天最後。

## Goals / Non-Goals

**Goals:**

- 前一晚就知道明天會不會下雨，會的話 B 計畫已經在 LINE 裡，按一下就換好
- 不重複推、不燒 Google 每日額度
- 網頁行程也看得到近幾天的天氣與雨天備案

**Non-Goals:**

- 不做「雨停了」的解除通知：前一晚只有 20:30 一次正式檢查，補跑只在失敗時推，沒有「前一次說會下雨、這次說不會」的情境
- 不改寫入規則：換成 B 計畫只用既有 RPC，不新增改地點的 RPC
- 不查多日行程與當天的即時雨況（那是另一回事，雷達回波另議）
- 網頁不查營業時間（Google 金鑰只在 webhook）

## Decisions

### 計畫分組

一天的行程（定案到明天的地點）算一個計畫，`plan_key = day`；標題用最多站重疊的懶人包（重疊至少一半）或前三站站名。每週推薦／去哪玩的推薦以懶人包分組，`plan_key = g:<懶人包 id>`；懶人包一半以上的地點已排進明天的行程，就併在行程那筆，不另算。被 `replaced_log_id` 指到的推薦不算。

### 天氣看戶外站中心的 9–18 點

每個計畫以有座標的戶外站平均座標查 Open-Meteo 逐時預報（沒有戶外站用全部有座標的站，都沒有用士林）。`summarizeWeather` 加可選的時段參數，雨天檢查用 9–18 點，其他呼叫維持 8–18 點不變。會不會下雨沿用 `isWet`。只有室內比例 < 0.5（跟 `score` 判斷戶外為主相同）的計畫才找 B 計畫；懶人包的室內比例照 `toCandidate`（山上海邊沒對到地點的站也算戶外）。

### B 計畫先找懶人包，再找地點

懶人包：`toCandidates` 以計畫中心為起點（季節、節慶、`NOT_CASUAL`、整條去過的排除都沿用），留半日／一日、最遠一站 ≤ 15 公里、室內比例 ≥ 0.5、不是原計畫的，交給 `sampleCandidates` 的 `in` 排序（含想做清單、喜好分數、去過扣分）。前兩條依序查營業時間，第一條全開就用，否則用公休站最少的。找不到就延伸 `fetchBackup`：戶外站附近 3 公里內、室內、狀態是 idea／proposed（去過的與已排在別天的都不挑）的 museum／cafe／shop／diy／food，想做清單的先、再看距離，分類盡量不重複，取 3 個，公休的跳過。

### Google 額度：一次檢查最多 8 個地點

`HoursBudget` 包住 `HoursLookup`，整次檢查（含多個計畫）最多查 8 個地點，超過就不查，卡片寫「營業時間沒查到」。一條懶人包約 3–6 站，所以通常只查得到一到兩條。

### 雨停時段與要帶的東西

逐時資料中降雨機率 < 40% 且雨量 < 0.3 mm 算「幾乎不下」，取最長、至少 2 小時的連續一段（同長取早的），寫「⛅ 13:00–16:00 雨可能會停，戶外的○○可以挪到這段」；沒有就寫「9 點到 6 點都有雨，戶外站建議整個換掉」。帶的東西一行：雨傘（陣風 ≥ 50 改雨衣）、防水鞋（雨量 ≥ 5 mm 寫「防水鞋或涼鞋」）、雨量 ≥ 10 mm 加換洗襪子、體感 ≤ 18°C 加外套。

### 換成 B 計畫只用既有 RPC，資料全在 postback 裡

postback `rb:s:<日期>:g<懶人包 id>:<要退回的地點 id.id…>`（地點版是 `p<id.id>`），不另存狀態，按鈕不依賴資料表；最多退回 20 個，超過 300 字元就少帶幾個。按下時重新讀資料：要退回的只取那天仍是 confirmed 的，用 `dating_map_reset_to_idea`；B 計畫的站只排 idea／proposed 的，用 `dating_map_update`，排序接在那天最後。重按一次什麼都不會再改，回「已經換好了」。只有行程那種計畫有要退回的站；推薦來的計畫只把 B 計畫排進行程。日期已過就不換。「☀️ 照原計畫」是 `rb:k:<降雨機率>`，只回一句。

### 去重與補跑

新表 `dating_map_rain_checks(target_date, plan_key, person)` 唯一，推播成功後以 `dating_map_rain_check_record` 記一筆；排程開頭讀不到這張表就整次不推（避免重複）。pg_cron `line-rain-check`（`30 12 * * *`，台北 20:30）與 `line-rain-check-retry`（`30 13 * * *`，台北 21:30，body `{"retry":true}`）；補跑先看今天的 `dating_map_job_runs`，最後一筆 `line-rain-check` 是成功就直接結束。每次都寫 job run，`dating_map_job_expectations` 加 `line-rain-check`（26 小時）。手動指令不記也不受去重限制。

### 收件人可設定

`dating_map_settings` 的 `rain_check_recipients`（名字陣列，要在 `LINE_USER_MAP` 裡），讀不到或沒設就 `["阿康"]`，跟其他推播目前只推阿康一致。名字不在 `LINE_USER_MAP` 算失敗並寫進 job run。

### 網頁：動態載入、只在 7 天內有排行程時載

`rainplan.ts` 由 `index.ts` `renderRainPlan` 在 `renderSections` 之後呼叫；7 天內沒有排定的日子就不載模組、不查天氣。模組自己找 `.adv-day-cards[data-day]`，在每天的標題下方插一列天氣，查完天氣只重畫這幾列。天氣一次查完所有日子（Open-Meteo 多座標），以「日期＋中心座標」當快取 key，快取 1 小時，跟 `occasions.ts` 同樣做法。雨天備案用同樣的距離門檻（懶人包 15 公里、地點 3 公里），點懶人包切到懶人包分頁並展開。模組只 `import type`。

## Implementation Contract

**行為：**

- 20:30 檢查明天；會下雨又戶外為主的計畫，每個收件人收到一則 Flex（多個計畫左右滑），標題「☔ 明天 N% 會下雨，B 計畫在這」
- 沒有計畫、不會下雨或室內為主：不推，job run 寫明原因
- 同一天同一個計畫同一個人只推一次；21:30 只有 20:30 失敗才補
- 「明天會下雨嗎」「B計畫」：有需要 B 計畫的回卡片，否則回每個計畫一行天氣，沒有計畫回士林一帶的天氣

**介面：**

- webhook：`POST /rain-check`，header `x-reminder-key`，body `{ retry?: boolean, dryRun?: boolean }`，回 `{ date, plans: [...], sent, failed }`；`dryRun` 不推不記，只請 LINE 驗卡片
- postback：`rb:s:<YYYY-MM-DD>:g<id>:<id.id>`、`rb:s:<YYYY-MM-DD>:p<id.id>:<id.id>`、`rb:k:<0–100>`
- 表：`dating_map_rain_checks(id, created_at, target_date, plan_key, person, rain_chance, b_guide_id)`，RLS 驗密碼只開 SELECT
- RPC：`dating_map_rain_check_record(p_passphrase, p_target_date, p_plan_key, p_person, p_rain_chance, p_b_guide_id) returns boolean`
- 設定：`dating_map_settings.rain_check_recipients`（jsonb 字串陣列）

**失敗模式：**

- 天氣查不到：那個計畫不推，job run 記失敗讓 21:30 補跑再查一次；手動指令回「天氣查不到」
- 營業時間沒額度或故障：照常推，卡片寫沒確認
- 推播紀錄寫失敗：只記 log（最壞是之後手動或隔天不受影響；當晚補跑不會跑，因為第一次算成功）
- 換成 B 計畫失敗：回「沒換成功，等一下再按一次」，已完成的部分重按不會重做

**驗收：**

- 以 `dryRun: true` 呼叫 `/rain-check`，回傳的 `plans` 正確、`valid: true`
- 測試日把一個戶外地點定案到明天、預報降雨 ≥ 60% 時收到卡片，按「換成 B 計畫」後網頁行程那天換成室內站、原地點回到願望清單
- 第二次呼叫不再推；把 job run 改成失敗後補跑才推

**範圍：**

- 在內：上列路由、指令、卡片、表、RPC、設定、pg_cron、網頁天氣列與雨天備案
- 不在內：雨停通知、當天即時雨況、多日行程、網頁營業時間

## Risks / Trade-offs

- [預報變動：20:30 說會下、隔天沒下] → 卡片只是備案，換不換由人決定，「照原計畫」也只回一句
- [B 計畫懶人包離原行程太遠] → 以最遠一站算 15 公里，比去哪玩的 50 公里嚴格
- [Google 每日 100 次被雨天檢查吃掉] → 每次最多 8 個地點
- [postback 帶的地點 id 被改] → LINE 簽章驗過才收；按下時重讀狀態，只動那天仍定案的站

## Migration Plan

1. 使用者說好後套用 `supabase/sql/dating_map_rain_check.sql`（表、RPC、設定、排程期望、pg_cron）
2. 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`
3. `yarn build`、push，網頁出現天氣列
4. 回滾：`select cron.unschedule('line-rain-check'), cron.unschedule('line-rain-check-retry')`，webhook 重新部署舊版；表留著不影響其他功能

## Open Questions

- 寶寶也要收嗎？目前預設只推阿康，要的話改 `rain_check_recipients`

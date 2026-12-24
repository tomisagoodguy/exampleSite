---
paths:
  - "supabase/functions/line-webhook/suggest.ts"
  - "supabase/functions/line-webhook/outing.ts"
  - "supabase/functions/line-webhook/daily.ts"
  - "supabase/functions/line-webhook/feedback*.ts"
  - "supabase/functions/line-webhook/accuracy.ts"
  - "supabase/functions/line-webhook/revisit.ts"
  - "supabase/functions/line-webhook/taste.ts"
  - "supabase/functions/line-webhook/detective.ts"
  - "supabase/functions/line-webhook/saved*.ts"
  - "supabase/functions/line-webhook/wish.ts"
  - "supabase/functions/line-webhook/hours.ts"
  - "supabase/functions/line-webhook/cards.ts"
  - "supabase/functions/line-webhook/explore*.ts"
  - "supabase/functions/line-webhook/planned_logs_test.ts"
  - "src/apps/adventure-map/taste.ts"
  - "src/apps/adventure-map/pairtaste.ts"
  - "src/apps/adventure-map/feedback.ts"
  - "src/apps/adventure-map/explore.ts"
  - "supabase/sql/dating_map_outing*"
  - "supabase/sql/dating_map_taste*"
  - "supabase/sql/dating_map_daily*"
  - "supabase/sql/dating_map_saved*"
  - "supabase/sql/dating_map_both_want.sql"
---

# 破關地圖：去哪玩推薦、推播、喜好與偏好偵探

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 `adventure-map-line-schedules.md` 依主題拆出（2026-12-24），原文沒有改寫。

- **推薦紀錄、週一回饋、喜好分數與省錢模式**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_outing_feedback.sql`）：
  - **推薦紀錄**（`dating_map_outing_log`，RLS 驗密碼只開 SELECT，寫入走 `dating_map_log_outing`／`dating_map_outing_feedback`）：正式 `/push` 成功後每個收件人 × 每個 pick 記一列 `weekly`（`dryRun` 不寫）；LINE「去哪玩」每推一條記 `suggest`，按「換一個」記新列並以 `replaced_log_id` 連回被換掉的那列（`cards.ts` `encodeOutingStep` 在 postback 超過 300 字元時自動省略紀錄 id `l`）。寫紀錄失敗只記 `console.error`，不影響回覆
  - **週一回饋**：adventure-map 的 `pg_cron` `line-outing-feedback`（`0 2 * * 1-4`，台北週一 10:00，週二到週四同時間補問，Vault `line_reminder_key` 帶 `x-reminder-key`）呼叫 `line-webhook/feedback-ask`；由 `dating_map_outing_feedback_due` 選上週六日未回饋、未問過（`asked_at` 為空）、未換掉、去重後每人最多 3 條（`weekly` 優先）；推出成功才以 `dating_map_outing_feedback_asked` 標 `asked_at`，所以 LINE 用量用完或推播失敗的，隔天有用量時自動補問，已推出的不重複問。每次都寫 `dating_map_job_runs`（job `line-outing-feedback`），每人推一則 Flex（`cards.ts` `feedbackAskMessage`，四顆按鈕 `fb:<logId>:<loved|ok|meh|skipped>`），沒待問的人不送。按下按鈕呼叫 `dating_map_outing_feedback` 更新同週末同懶人包未回饋與同批次列（可覆寫），回覆「記下了：<標題> 😍」；失敗回「沒記到，等一下再按一次」
  - **喜好分數**（`dating_map_taste` view，`security_invoker = true`，12 個 key＝9 地點分類＋3 場景）：彙總四種訊號（`loved +2 / ok +1 / meh -1 / skipped 0`、被換掉 `-0.5`、小黃按讚 `+0.5`、已去過 `+0.5`）並算 `weight = raw / (abs(raw) + 5)`。`suggest.ts` `candidateOrder` 加 `TASTE_BOOST`（0.5）× `guideTaste`（各站去重分類與場景平均 weight），讀不到當 0；每週排程亦讀取它
  - **喜好學習**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_taste_learning.sql`，規格在 `openspec/changes/taste-learning/`；要先執行 SQL 再部署 line-webhook）：
    - **加分線索**：去哪玩、換一個、每週推播的卡片都有「👍 就去這條」（postback `{s:'take', g, d, l?}`，`outing.ts` `takeGuide` → RPC `dating_map_outing_pick`，在推薦紀錄標 `picked_at`／`picked_by`，沒有那列就補一列 `suggest`，重按不覆寫）；選了 +1、真的出門 +0.5（view `dating_map_outing_went`：回饋不是「沒去」，或那條的站在出遊日前後一天被標「去過」）
    - **換一個只扣特點**：每個特徵扣 0.5 ×（值 − 全部懶人包平均），換掉後同一人又選了或去了同一條就不扣
    - **所有線索**都在 `dating_map_taste_signals`（person、src、key、delta、ctx_date、weather），乘半衰期 75 天衰減；懶人包特徵在 view `dating_map_guide_features`（門檻同 `taste.ts` `guideFeatures`）。這個檔把 `dating_map_taste_person` 改寫成從它算（欄位不變），`dating_map_taste` 也改寫：12 列與 key／kind／raw／weight 欄位不變，但 **`weight` 改成「兩人都喜歡」**（`pairScore`：trust＝線索少那人 ÷ 多那人的 confidence，trust × 最低 + (1 − trust) × 加權平均），原本合計放 `weight_total`，各人 `[weight, confidence]` 在 `by_person`
    - **排序**：`suggest.ts` 讀全部人的 `dating_map_taste_person`，有個人線索時 `tasteScore` 用 `pairGuideTaste` × `PAIR_TASTE_BOOST`（0.7），沒有才退回原本的 `TASTE_BOOST` ＋ `PERSON_TASTE_BOOST`
    - **情境**：推薦紀錄多記 `weather`（wet／dry，`dating_map_log_outing` 的 `p_weather`；函式還沒更新時 bot 自動不帶天氣重寫）；view `dating_map_taste_context` 依季節（spring…winter）、平假日（weekday／weekend）、天氣分開學，`weight`＝(n × 情境 + 4 × 整體) / (n + 4)。抽樣用出遊日的季節＋平假日，`rank` 查到天氣後再加 `WEATHER_TASTE_BOOST`（0.5）×（這種天氣的分數 − 不分天氣的分數）
    - **接到網頁與季節回訪**（2026-12-13，`openspec/changes/taste-everywhere/`）：網頁 `pairtaste.ts` 直接 import LINE 的 `taste.ts` 算「兩人都喜歡」，懶人包分頁預設依「💞 適合我們」排序（分數 ≥ 0.15 標「合你們口味」，多日旅行整趟排、可關），長假規劃器加 `0.8 ×` 各天平均；`revisit.ts` `seasonalRevisit`：標節慶的路線整條去過，只要最近一次都早於這次推薦期間開始日就當沒去過（沒日期的保守不推），LINE 與規劃器共用。檢查：`npx -y tsx scripts/check-taste-everywhere.ts`
    - **準確度**：view `dating_map_outing_accuracy` 依出遊日的週（週一開始）算推了、換掉、選了、出門、喜歡幾條與比例；LINE 整句打 `推薦準不準`／`推薦準確度` 回最近 6 週（`accuracy.ts`）
  - **📌 存過的地點與口味摘要**（2026-12-18 起，change `taste-hub`，SQL 在 `supabase/sql/dating_map_saved_match.sql`）：view `dating_map_saved_matches(kind, ref)` 列出對得上自己 Google 收藏（不含只在米其林、500 碗等匯入名單的，150 公尺內＋名稱前 4 字互相包含）的地點（`place`，ref＝地點 id）與吃大餐的店（`feast`，ref＝`g:`／`m:` 店鍵）；`dating_map_saved_food_kinds` 是收藏的料理種類統計。兩個 view 都不輸出清單名稱（有私人內容），要密碼。**不用收藏的分類比例推喜好**：收藏約 85% 是餐廳咖啡，比例會把展覽誤判成不喜歡。懶人包有一站存過就加 `ranking.ts` `SAVED_BOOST`（0.5，比想做清單的 1 低，一條只加一次），去哪玩、網頁「💞 適合我們」、長假規劃器都用（`RankingContext.saved`）；吃大餐存過的店加 `feast-rules.ts` `SAVED_SCORE`（1，想吃 3、好吃 2），👎 照樣不列。讀不到 view 時排序照舊。卡片不另外標「收藏過」。**口味摘要** `npx -y tsx scripts/taste-brief.ts`（要 `DATING_MAP_PASSPHRASE`，失敗 exit 1、不輸出）印一份 JSON：`place`／`scene` 分數（來自 `dating_map_taste`）、`feast`（回饋數、`use_taste`＝滿 5 筆、各類型 pairScore）、`explore`（線索最少的 3 個分類，不含分數最高的兩類；沒回饋的大餐類型）、`saved`、`avoid`（👎 的地點與店）、`unavailable`。每日收集懶人包每 5 篇至少 1 篇找 `explore`、每週美食挑店回饋滿 5 筆才照口味且至少 1 家探索、每週去哪玩 3 個推薦最多 2 個照口味；查證標準不變，摘要讀不到就照原本規則並在回報寫明
  - **預算感知與省錢模式**：`dating_map_budget_status(p_passphrase, p_today)` 讀 `dating_map_settings.ledger_monthly_budget` 與本月所有 `kind = 'expense'` 支出（不限付款方式）；有設預算且達 90% 或超過 `budget × dayOfMonth / daysInMonth × 1.1` 即為省錢月份（`thrifty = true`）。省錢月份時，`suggest.ts` 對便宜路線（不含 `stay`／`diy` 且各站 `cost` 為空或含「免費」）加 `THRIFTY_BOOST`（0.8）並在卡片標「💸 這個月省一點」，讀不到當非省錢；每週排程在省錢月份亦至少選一條便宜路線並於 LINE 文字提到
- **☀️ 每日去哪玩推播**（2026-12-14 起，SQL 在 `supabase/sql/dating_map_daily_outing.sql`，規格在 `openspec/changes/daily-outing-push/`；要先執行 SQL 再部署 line-webhook，最後才建 cron）：
  - **推播**：adventure-map 的 `pg_cron` `line-daily-outing`（`15 4 * * *`，台北 12:15）以 Vault `line_reminder_key` 帶 `x-reminder-key` 呼叫 `line-webhook/daily-outing`；`line-daily-outing-retry`（`15 5 * * *`，body `{"retry":true}`）補推。收件人是 `dating_map_settings.daily_outing_recipients`（jsonb 名字陣列，沒設＝`["阿康"]`），今天（台北）已有 `kind = 'daily'` 紀錄的人跳過，所以補推只補沒推到的。每人用 `suggest`（`kind: 'any'`、`when: 'wknd'`）挑一條，先寫 `daily` 紀錄再推 `cards.ts` `dailyMessage`，推出失敗用 `dating_map_outing_log_discard` 刪掉。每次寫 `dating_map_job_runs`（job `line-daily-outing`）；`dryRun: true` 不寫不推，只請 LINE 驗卡片。排程 SQL 在檔尾註解
  - **按鈕**：「❤️ 喜歡」「📌 收藏」（postback `{s:'like'|'save', g, d, l?}`，`outing.ts` `reactGuide` → RPC `dating_map_outing_react`，標 `liked_at`／`liked_by` 或 `saved_at`／`saved_by`，重按不覆寫，沒那列就補一列 `suggest`）、「👍 就去這條」、「換一個」、「📖 詳細」
  - **回饋到喜好**：`dating_map_taste_signals` 來源 `react`，喜歡 +0.7、收藏 +1（兩個都按算 +1）；喜歡或收藏過的被換掉不扣。`daily` 沒互動的不算線索，週一回饋也不問
  - **我的收藏**：LINE 整句打 `我的收藏`／`收藏的路線`，讀 view `dating_map_outing_saved` 回最近 5 條（卡片同每週推播）；`推薦準不準` 有喜歡或收藏時多 ❤️／📌（`dating_map_outing_accuracy` 的 `daily`／`hearted`／`saved`）
  - **💞 你們都想去**（`openspec/changes/both-want-match/`，SQL 在 `supabase/sql/dating_map_both_want.sql`）：按 ❤️／📌 後 `index.ts` `notifyMatches` 呼叫 RPC `dating_map_outing_match`，另一個人 30 天內也對同一條按過 ❤️ 或 📌、而且這對人這條還沒通知過（表 `dating_map_outing_matches`），才各推一則 `cards.ts` `matchMessage`（「👍 這週末就去」＝ `take` 最近的週六、「📖 詳細」）；不是每按一次就通知。「我的收藏」自己的在前、對方的接在後面（各最多 5 條，稱呼用 `displayName`），兩人都收藏的標「💞 你們都收藏了」
  - **兩個人都收**（2026-12-14 起已設成 `["阿康","小黃"]`）：`insert into dating_map_settings(key, value) values ('daily_outing_recipients', '["阿康","小黃"]'::jsonb) on conflict (key) do update set value = excluded.value`；LINE 免費方案額度有限，兩人每月約多 60 則

- **🕵️ 寶寶的偏好偵探**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_taste_detective.sql`，規格在 `openspec/changes/taste-detective/`；為解決冷啟動：線上資料少時靠小遊戲主動蒐集線索）：
  - **二選一偵探**（`line-webhook/detective.ts`＋純邏輯 `taste.ts`＋`cards.ts` `duelMessage`）：LINE 打 `二選一`／`偵探遊戲`／`猜猜我喜歡`，一次給兩條對比的懶人包（六個軸寫死：山／城市、室內／戶外、安靜／熱鬧、吃／逛、近／遠、免費／花錢；題庫 `suggest.ts` `fetchGamePool`＝一日／半日、非多日、非離島、非申請或危險路線，除了近／遠盡量出 60 公里內），各一顆「選這個」、底下「都不太想」跳過；5 題一局，線索最少的軸先問（`axisOrder`）。整局狀態編在 postback `td:<局號>:<題號>:<軸佇列>:<贏>:<輸>:<出現過的 id>`（< 300 字元，超過就少記出現過的），不另存進行中的局。按下呼叫 `dating_map_taste_vote`（驗密碼，`person` 取 `LINE_USER_MAP` 身分，同局同題重按覆寫），最後回一段偵探結論（這局選了什麼＋「山系 × 安靜派」人設＋整體最明顯兩項）
  - **每人喜好**（`dating_map_taste_person` view，`security_invoker = true`）：每人 × 16 個 key（9 分類＋3 場景＋`indoor`／`cheap`／`near`／`quiet` 四個正負軸）。合併二選一（贏的特徵 − 輸的，這題的軸 ×1、順帶不同的 ×0.3）、按讚 `liked_by`（想做清單 ×0.8、其他 ×0.5，自己提案的不重複算）、提案 `proposed_by`（×0.7）、回饋 `feedback_by`（`loved +2 / ok +1 / meh -1`）、換一個（×−0.5），再乘半衰期 75 天的衰減；`weight = raw / (abs(raw) + 3)`、`recent`＝30 天內未衰減加總、`evidence`＝各來源 [正向, 負向] 筆數、`person_events`／`confidence = least(1, events / 12)`。懶人包特徵門檻在 SQL 與 `taste.ts` `guideFeatures` 各一份（近＜15 公里、遠＞30 公里，從士林算），改一邊要兩邊一起改
  - **偵探報告**：LINE 打 `寶寶喜歡什麼`／`偏好偵探`（看小黃）或 `我喜歡什麼`（看自己）：前三名特徵附白話線索、📈 最近升溫、🙅 比較不愛、🙈 一個盲點（六軸裡完全沒線索的）、可信度 ★☆☆～★★★；線索未滿 4 條就直說「偵探還不敢下結論」並附「🕵️ 玩二選一」按鈕
  - **推薦加權**：`suggest.ts` 讀小黃的 view（`DETECTIVE_PERSON`），`candidateOrder` 另加 `PERSON_TASTE_BOOST`（0.3，比兩人合計的 `TASTE_BOOST` 小）× `personGuideTaste`，讀不到當 0；線索夠時 `Plan.tasteHint` 在去哪玩卡片多一行「🕵️ 寶寶最近偏好：…（這條有…）」
  - **網頁小卡**：📚 懶人包分頁頂部 `#adv-taste-mount`，只在切到懶人包分頁才讀 view（`supabase.ts` `fetchTastePerson`，5 分鐘內不重讀）並動態載入 `src/apps/adventure-map/taste.ts` `renderTasteCard`；直接 import LINE `taste.ts` 的 `summarize`／`traitLabel`／`evidenceText`／`SOURCE_SHORT`（同一份程式），線索少時提示到 LINE 玩二選一；view 還沒建或讀不到就整張不畫

- **「換一個」**：LINE 打 `去哪玩`／`明天去哪玩`／`週末去哪玩`／`這週末去哪玩`／`這週去哪玩`／`換一個`／`室內的`／`週末室內的`／`近一點`／`遠一點`／`動態的`／`靜態的`（整句相符才算），或按卡片按鈕，由 `line-webhook/suggest.ts` 即時從懶人包挑一條（預設看明天白天天氣與營業時間；週末指令、推播卡片或在「挑類型」切換則看這週末），`cards.ts` 排成 LINE 卡片（Flex），`outing.ts` 串流程。**起點**：一日推薦以 30 分鐘內 LINE 定位（沿用找吃的存的定位，不另存）為起點，卡片顯示「離目前位置約 N 公里」；沒有定位用士林，附近 50 公里（`DAY_TRIP_KM`）沒有路線也退回士林並加註說明；距離輕微影響抽樣順序（`DISTANCE_PENALTY` 0.3，50 公里扣 0.3，`far` 不扣）；**抽樣是加權隨機**（`candidateScore` 加總各項加減分，`weightedKey` 以權重 e^分數 抽，加分只提高機率、不保證第一，規格在 `openspec/changes/outing-suggest-variety/`）；**最近推過的降權**：讀發話者 7 天內的 `dating_map_outing_log`（去哪玩、換一個、每週推播），今天推過扣 2.5、逐日遞減到 7 天不扣，讀不到照常推；下雨備用的室內路線從室內為主的裡隨機挑；每週推播與多日行程固定從士林。動態＝山、步道、`diy`；靜態＝逛展、咖啡、散步。不推薦的路線用 `NOT_CASUAL` 關鍵字排除（申請入山、攀岩、拉繩、溯溪），新寫懶人包時這類字眼要寫進摘要或站點說明。**節慶**：`suggest.ts` 讀 `dating_map_occasions`，標了節慶的路線只在目標日期落在推薦期間才進候選（這時不看季節，2 月賞櫻才推得出來），排序加 `OCCASION_BOOST`（1.5，大於想做清單的 1）；卡片標題上方標「🎄 聖誕限定」「🌸 櫻花季」（`Plan.badges`，每週推播的 `planFor` 也有）；讀不到節慶表時有標節慶的路線全部不推

- **📝 一起想做清單**（`line-webhook/wish.ts`）：就是網站的「提案中」（`proposed`）＋已排進行程的（`confirmed`），**沒有另開資料表**，寫入走網頁同一組 RPC。LINE 打 `想去 XX`／`想做 XX` → 名稱比對 `dating_map_places`：對到一筆就改成 `proposed`、按讚的人記成傳訊息的人（`LINE_USER_MAP` 的名字要跟網頁 `IDENTITIES` 一樣）；對到多筆給候選按鈕；網站上沒有的先問一聲再用 `dating_map_propose` 新增（無座標、依名稱猜分類、`note` 標「📱 從 LINE 加的」）。`去過 XX`／`打卡 XX` → `done`＋`visit_date` 今天，連結的成就跟網頁同規則自動解鎖並回報；`不想去 XX` → `dating_map_reset_to_idea`。`想做清單`／`清單` 列出清單。結尾是金額的（`想去 淡水 300`）照舊當記帳
  - **去哪玩跟清單連動**：`suggest.ts` 讀各站 `status`，有清單地點的路線排序加 `WISH_BOOST`（一定先查天氣、同樣適合先推），卡片標「📝 想做清單」；每站都 `done` 的路線不推、部分去過的往後放並標「🏁 去過」；雨天備案也跳過去過的。第一次推薦時卡片底下列出清單裡這次沒排到的（沒有現成路線或天氣不合）

- **營業時間**：`line-webhook/hours.ts` 回覆前即時查 Google Places（secret `GOOGLE_MAPS_API_KEY`，存在舊專案），歇業或公休就換一條。名稱＋距離都對得上才採用，對不上寫沒查到。每月上限 800 次由 RPC `dating_map_take_maps_quota` 計（表 `dating_map_maps_usage`，免費額度 1,000）；**Google 專案另外設了每天 100 次**（台灣時間下午 4 點重置，夏令時間 3 點），一次推薦約用 3–10 次，拿真金鑰連續測試會把當天的用光，測試請用假回應。沒金鑰或額度用完照常推薦，但會寫明沒確認

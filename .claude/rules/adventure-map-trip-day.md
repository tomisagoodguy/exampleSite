---
paths:
  - "supabase/functions/line-webhook/rain*.ts"
  - "supabase/functions/line-webhook/nightcheck*.ts"
  - "supabase/functions/line-webhook/closures*.ts"
  - "supabase/functions/line-webhook/vote*.ts"
  - "supabase/functions/line-webhook/offline*.ts"
  - "src/apps/adventure-map/rainplan.ts"
  - "src/apps/adventure-map/plancheck.ts"
  - "src/apps/adventure-map/offline.ts"
  - "static/adventure-map/sw.js"
  - "supabase/sql/dating_map_rain*"
  - "supabase/sql/dating_map_night*"
  - "supabase/sql/dating_map_vote*"
---

# 破關地圖：出發前與旅途中（雨天 B 計畫、前一晚檢查、投票、離線、旅途中首頁）

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 `adventure-map-line-schedules.md` 依主題拆出（2026-12-24），原文沒有改寫。

- **☔ 雨天 B 計畫**（規格在 `openspec/changes/rain-plan-b/`，SQL 在 `supabase/sql/dating_map_rain_check.sql`，邏輯在 `line-webhook/rain.ts`）：
  - **前一晚檢查**：adventure-map 的 `pg_cron` `line-rain-check`（`30 12 * * *`，台北 20:30）以 Vault `line_reminder_key` 帶 `x-reminder-key` 呼叫 `line-webhook/rain-check`；`line-rain-check-retry`（`30 13 * * *`，台北 21:30，body `{"retry":true}`）只在今天最後一筆 `dating_map_job_runs`（job `line-rain-check`）不是成功時才再跑。每次都寫 job run；天氣查不到、收件人不在 `LINE_USER_MAP` 或 LINE 拒收都算失敗。`dryRun: true` 不推不記，只請 LINE 驗卡片
  - **明天的計畫**（台北日期）：行程裡 `status='confirmed'`、`visit_date`＝明天的地點算一個（`plan_key = day`）；`dating_map_outing_log` `target_date`＝明天、**按過「👍 就去這條」**（`picked_at`）的，每條懶人包一個（`g:<id>`），一半以上的站已排進明天就併入 `day`
  - **判斷**：戶外站平均座標查 Open-Meteo 9–18 點逐時（`summarizeWeather` 可指定時段，其他呼叫維持 8–18），`isWet` 且室內比例 < 0.5 才找 B 計畫：15 公里內室內為主的半日／一日懶人包（`sampleCandidates` kind `in`，前兩條查營業時間挑全開的），沒有就找戶外站 3 公里內 idea／proposed 的室內地點最多 3 個。一次檢查最多查 8 個地點的 Google 營業時間
  - **卡片**（`cards.ts` `rainPlanMessage`，多個計畫左右滑）：「☔ 明天 N% 會下雨，B 計畫在這」、原計畫名稱、雨停時段（降雨 < 40% 且 < 0.3 mm 連續 ≥ 2 小時）、一行要帶的東西、B 計畫最多 5 站。按鈕 `rb:s:<日期>:g<id>|p<id.id>:<退回 id.id>`（≤ 300 字元）「📅 換成 B 計畫」只用既有 RPC：原本那天仍定案的戶外站 `dating_map_reset_to_idea`（同網頁 ↩️ 退回），B 計畫 idea／proposed 的站依序 `dating_map_update` 排到那天最後（同網頁「📅 照這個排行程」）；推薦來的計畫沒有要退回的站。`rb:k:<N>`「☀️ 照原計畫」只回一句
  - **去重與收件人**：`dating_map_rain_checks`（`target_date, plan_key, person` 唯一，寫入走 `dating_map_rain_check_record`）同一天同計畫同人只推一次；收件人是 `dating_map_settings.rain_check_recipients`（jsonb 名字陣列，讀不到或沒設＝`["阿康"]`），兩個人都要收：`update dating_map_settings set value = '["阿康","小黃"]'::jsonb where key = 'rain_check_recipients'`
  - **手動**：LINE 整句打 `明天會下雨嗎`（可帶問號）／`B計畫`／`B 計畫`／`雨天備案` 當場跑同一套，只回給問的人、不記去重；不用換的每個計畫回一行天氣，明天沒排就回士林一帶的天氣
  - **網頁**：🧭 行程 7 天內有排的日子（confirmed／done）才動態載入 `rainplan.ts`，每天標題下方一列 9–18 點降雨與氣溫（Open-Meteo 多座標一次查，快取 1 小時，同 `occasions.ts`）；會下雨的多「☔ 雨天備案」，列 15 公里內室內為主的懶人包與 3 公里內的室內地點各最多 3 個，點懶人包跳到懶人包分頁展開
  - **☔ 下雨早上自動換**（SQL 在 `supabase/sql/dating_map_rain_auto.sql`，邏輯在 `line-webhook/rainauto.ts`）：`pg_cron` `line-rain-morning`（`30 23 * * *`，台北 07:30，retry `15 0 * * *`）呼叫 `line-webhook/rain-morning`，看今天的計畫（同 `checkRain`）。`morningAction`：要 B 計畫、9–18 點沒有 2 小時雨停空檔、有 B 計畫、前一晚沒按「☀️ 照原計畫」才自動換（`swapToPlanB`，記到 `dating_map_rain_swaps` how `auto`），卡片按鈕「↩️ 換回原計畫」`rb:u:<id>`；有空檔或沒 B 計畫只推卡片讓兩人選；按過照原計畫只提醒帶傘。換回走 `dating_map_rain_swap_undo`：只把還排在那天的 B 站改回原狀態、還在願望清單的原站排回原順序，並記一筆 `dating_map_rain_keeps` 讓之後不再自動換。LINE「📅 換成 B 計畫」與網頁換的也都記進同一張表（how `line`／`web`），按鈕編碼多帶計畫代號 `:d`／`:g12`（舊卡片沒有也能換）。收件人 `dating_map_settings.rain_auto_recipients`，同人同天同計畫只推一次（`dating_map_rain_checks` `plan_key` 前綴 `am:`）
- **🌙 出發前一晚檢查**（SQL 在 `supabase/sql/dating_map_night_check.sql`，邏輯 `line-webhook/nightcheck.ts`＋純文字 `nightcheck-core.ts`，LINE 與網頁共用）：`pg_cron` `line-night-check`（`0 12 * * *`，台北 20:00，retry 21:00）呼叫 `line-webhook/night-check`，隔天沒排就不推。每個計畫（同 `checkRain`）列天氣與要不要 B 計畫、每站那天有沒有開（Google 營業時間，一次最多 10 個，沿用 `checkRain` 查過的）、`stale_reason`、800 公尺內最多 3 家名單美食、建議先訂位的站（`bookingReason`：備註／懶人包小提醒出現訂位、預約、排隊等字，或 DIY；米其林名單建議訂位）。結果存 `dating_map_night_checks`（`dating_map_night_check_save`，`pushed_to` 去重），收件人 `night_check_recipients`。LINE 打 `出發前檢查`／`行前檢查`／`明天檢查` 當場跑（明天沒排就看這週末）
  - **特報與封閉**（2026-12-16，`closures.ts` 抓資料、`closures-core.ts` 純邏輯，測試 `supabase/tests/line-webhook/night_closures_test.ts`）：每次檢查抓一次、全部計畫共用，結果多 `alerts`／`closures`／`closureFailure` 三欄（舊結果沒有也照常顯示），併在同一則推播，不多用 LINE 額度。⚠️ 氣象署特報＝各站 `area` 的縣市那天白天有效的 `W-C0033-001`（`CWA_API_KEY`）。🚧 步道＝林業保育署 `recreation.forest.gov.tw/mis/api/OpenStatus/Trail`（只列有狀況的步道，`closedate` 是開始封閉、`opendate` 是預計開放），站名含步道全名或去掉「步道／古道」字尾後至少 3 個字才算同一條；森林遊樂區＝同站 `OpenStatus/RA`（公告休園或那天不在 `WEEK_DAYS`），站名含園區地名且有森林／遊樂區字樣或是風景、散步、住宿類。省道＝TDX `v1/Traffic/RoadEvent/LiveEvent/Highway`，只列封閉、阻斷、坍方、管制類，離站 5 公里內最多 3 筆；**沒設 TDX 金鑰就不查也不提**。來源讀失敗會多一行「…這次沒讀到」。2026-12-16 實測從 Supabase 連得到林業保育署兩支；農業部 `data.moa.gov.tw`、警廣 `rtr.pbs.gov.tw` 連線逾時，公路局舊的 `bobe168.tw` 已查不到網域、`168.thb.gov.tw` 有機器人防護，所以省道只能走 TDX
- **🗳️ 兩人投票**（SQL 在 `supabase/sql/dating_map_vote.sql`，`line-webhook/vote.ts`＋`vote-core.ts`＋`cards.ts` `voteMessage`）：兩人各拿 30 天內最想去的一條（`dating_map_vote_wants`：📌 收藏先、再 ❤️，排除 60 天內選過與投過的），兩人有同一條就不投直接說。兩人都投才開票：一樣就去那條；不一樣聽 `vote_turn` 那個人的，之後換人（設定 `vote_turn`）。決定後對兩人都記 `dating_map_outing_pick`。`pg_cron` `line-weekend-vote`（`15 12 * * 4`，週四 20:15）呼叫 `line-webhook/vote-start`，這週末已有選好或排好的就不開。LINE 打 `投票`／`週末投票`，按鈕 `vt:<id>:<a|b>`，開票與結果都推給另一人
- **網頁同步**（`src/apps/adventure-map/plancheck.ts`，`renderAll` 每次都重畫在 🧭 行程最上面）：讀 `dating_map_rain_swaps`、`dating_map_night_checks`、`dating_map_vote_current`，文字用 `nightcheck-core.ts`／`vote-core.ts`；按鈕都打 `line-webhook/web`（body 帶密碼、身分與 `action`：`night-check`、`vote-start`、`vote-cast`、`vote-cancel`、`rain-swap`、`rain-undo`、`rain-keep`，限 `FORM_ORIGIN`），跟 LINE 走同一支 RPC。這四張表有變動只重讀面板
- **📴 離線看行程**（2026-12-16 起，純邏輯 `line-webhook/offline-core.ts`，網頁 `src/apps/adventure-map/offline.ts`，LINE `line-webhook/offline.ts`，挑法同 `rain.ts` `loadPlans`：confirmed／done 有 `visit_date` 的地點＋按過「👍 就去這條」的懶人包（`offline-core.ts` `plannedLogs`，網頁、LINE、雨天與前一晚檢查共用；只是推薦過、喜歡、收藏的不算，選定「換一個」換來的那條後原本那條不算），排行程那天另挑重疊最多的懶人包）：
  - **網頁**：每次讀完資料（`init`、`refresh`）用 `saveOfflineSnapshot` 把今天起 7 天有計畫的日子存進 `localStorage` `adv-offline-snapshot`（含各站地址、座標、時段、交通、小提醒；地點或懶人包沒讀到就不存，留上一份）。有存一份時：`navigator.onLine === false`、驗密碼超過 `OFFLINE_WAIT_MS`（8 秒）或連不上、`fetchPlaces` 失敗都直接開整頁離線版（`showOfflineView`，可切日子、📋 複製文字、🔄 再連一次）。密碼錯會清掉這份。🧭 行程最上面一行「📴 沒訊號也打得開」可以「👀 看離線版」預覽
  - **Service Worker**（`static/adventure-map/sw.js`，scope `/adventure-map/`，`registerOfflineWorker` 註冊後把頁面與已載入的 js／css／字型網址傳給它預先存）：頁面先開手機裡存的、背景抓新版留給下次（所以部署後第一次打開是舊版），`/assets/`、`?v=`、Google 字型存了就用，舊 `?v=` 版本自動清。不存 Supabase、LINE、`/adventure-map/photos/`。資料要密碼，所以只存在 app 這邊，不靠 SW
  - **🎉 有新版提示**（2026-12-26 起，`update-check.ts`）：進站 4 秒後與切回 App 時（間隔 5 分鐘以上）抓線上頁面，比對 `list.html` 的 `<meta name="adv-build">`（`<建置秒數>-<樣板、樣式、程式的 md5>`），指紋不同且較晚建置、而且新版的程式與樣式都抓齊存好才提示（CDN 不看 `?v=`，剛部署完可能給舊檔，所以用 meta 的 `data-js`／`data-css` sha256 核對），只發文章不會跳。點下去不用網路，會先把 `adv-offline-*` 裡存的頁面換成新的再重新整理。查詢用 `cache: 'no-store'`，`sw.js` 看到就不攔，**這行拿掉就永遠查不到新版**。檢查：`npx -y tsx scripts/check-update.ts`、verify-map 的 `update_prompt_*`；verify-map 關掉了 Service Worker，改 `sw.js` 要另外用真的 Service Worker 測
  - **旅行頁**（`static/adventure-map/tainan-2026/index.html`）：讀到的 html 存一份 `adv-offline-doc-<slug>`，下次連不上或 8 秒沒回就拿出來，上方加一條「現在連不上網」
  - **LINE**：打 `離線行程`／`存行程`／`離線看行程`／`行程文字`（或 `離線行程 12/20` 指定那天）回一則純文字留在聊天室；`出發前檢查` 回覆多一顆「📴 離線行程」
  - 地圖連結要手機先下載 Google 離線地圖；照片、天氣、記帳要網路；第一次要有網路時打開過一次
- **🎒 旅途中首頁**（2026-12-16 起，同一份資料，`offline-core.ts` `tripSteps`／`nextStepIndex`／`arriveChoices`／`tripDayText`）：今天有排行程時照行程站序（補上懶人包同地點的時段、交通、小提醒），只有選好的懶人包就照懶人包站序。下一站＝最後一個今天打過卡的站的下一站；以前就打過卡的地點不能再打（`doneBefore`）
  - **網頁**：`#adv-tripday`（`list.html` hero 下方），`renderAll` 與重存離線版後都重畫（打過卡的狀態以剛讀到的地點為準），「🏁 到了，打卡」走 `markDone(place, today)`，寫的心得就留在 🧭 行程「去過了」＝回憶；過了這天就不顯示。任一人按過「👍 就去這條」就會出現，所以還沒打卡時標題是「今天選好的路線」，打過一站才寫「今天出遊中」（`tripDayStatus`）；「❌ 今天沒去」記成出遊回饋 `skipped`，`plannedLogs` 就不再算那天的計畫。離線版當天也有「👉 下一站」那塊（不能打卡）
  - **LINE**：打 `下一站`／`今天行程`／`今天走到哪`／`走到哪`，按鈕「🏁 到了 某某」＝`{s:'wish',a:'done',id}`（同「去過」打卡）。任何「去過」打卡完的回覆都多一顆「🎒 下一站」

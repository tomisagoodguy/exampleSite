---
paths:
  - "supabase/functions/line-webhook/events.ts"
  - "supabase/functions/line-webhook/event-sources.ts"
  - "supabase/functions/line-webhook/remind.ts"
  - "supabase/functions/line-webhook/checkup*.ts"
  - "supabase/functions/line-webhook/recall.ts"
  - "supabase/functions/line-webhook/travelnews.ts"
  - "supabase/functions/line-webhook/honest*.ts"
  - "src/apps/adventure-map/events.ts"
  - "scripts/threads_sources_events.json"
  - "supabase/sql/dating_map_event*"
  - "supabase/sql/line_reminders_rpc.sql"
---

# 破關地圖：活動、LINE 個人提醒、健檢／回憶／旅遊快訊

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 `adventure-map-line-schedules.md` 依主題拆出（2026-12-24），原文沒有改寫。

**🎪 最近雙北活動**（`line-webhook/events.ts`、`src/apps/adventure-map/events.ts`，規格在 `openspec/changes/line-events-radar/`、`openspec/specs/events-browse/`）：雙北／北北基近期展覽快閃（`exhibition`）、文創市集（`market`）、花季限定（`season`）、演出講座（`music`）統一存於 `adventure-map` 的 `dating_map_events`（RLS 驗密碼，批次寫入走 `dating_map_upsert_events`，手動編輯刪除走 `dating_map_save_event`／`dating_map_delete_event`，SQL 在 `supabase/sql/dating_map_events.sql`）。
- **混合資料來源**：
  - 官方 Open Data：adventure-map 的 `pg_cron` 排程 `line-events-sync` 每天 04:00（UTC 20:00）呼叫 `line-webhook/events-sync`（驗 `x-reminder-key` 或 `x-dating-map-pass`），同步文化部 iCulture（`cloud.culture.tw` `category=6,5,17,7,15,1`）雙北／北北基實體活動。來源沒附座標的活動，同步時先用 ArcGIS 以地址、再以場地名補（`fillMissingCoords`：分數 ≥ 90 且落在北北基框內才採用，每次最多 30 筆；已有座標的不重查，`upsert` 以 `coalesce` 保留舊座標），回應的 `geocoded` 是這次補到幾筆。每次 `dating_map_upsert_events` 都會刪掉**所有來源**（含 `manual`、`curated`）結束超過 7 天的活動；網頁本來就只讀還沒結束的。（註：臺北旅遊網 `travel.taipei/open-api` 有 Cloudflare challenge，不抓）
  - 多來源（2026-12-13 起，規格在 `openspec/changes/events-multi-source-taste/`，抓取在 `line-webhook/event-sources.ts`）：同一個 `/events-sync` 平行抓三個來源，每個來源各自 `dating_map_upsert_events(source, items, today, p_prune)`：
    - `iculture` 文化部：`category=6,5,17,7,15,1,2,3,8,19`（2 戲劇、3 舞蹈、8 電影、19 研習課程為新增），每類有上限，短期類只收 21 天內
    - `tourism` 觀光署觀光資訊資料庫「活動」V2.0（`media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Event-json.zip`，每日更新，用 `npm:fflate` 解壓），只收北北基、60 天內、最多 60 筆
    - `ntpc` 新北市文化局藝文活動 CSV（`data.ntpc.gov.tw/api/datasets/781b822e-…/csv/file`），只收「活動、表演與節慶」類、45 天內
    - `p_prune=true` 只在該來源**整批抓成功且有資料**時才帶，會刪掉同來源這次沒出現的列（下架的活動）；抓失敗就只 upsert 不刪。`curated`／`manual` 不能 prune（RPC 會擋）
    - **跨來源去重**：`dedupKey`（NFKC、臺→台、去年份括號標點、取前 24 字）相同視為同一場，優先序 `manual` > `curated` > `iculture` > `tourism` > `ntpc`，低優先的那筆不寫入；`/events-sync` 回應有 `bySource`、`duplicates`
    - 每筆活動多了 `tags text[]`（`art`、`photo`、`design`、`handmade`、`food`、`film`、`theatre`、`dance`、`concert`、`lecture`、`kids`、`popculture`、`history`、`nature`、`lights`、`market`、`pet`、`sports`、`tech`、`books`，由標題／說明關鍵字推）與 `dedup_key`
    - 試過不採用：臺北旅遊網 blob 鏡像（每月才更新）、KKTIX、Accupass（無公開 API）、華山／松菸官網（要爬站，留給每週去哪玩排程用 `curated` 補）
  - 熱門市集／快閃／花季：每週排程可呼叫 `dating_map_upsert_events('curated', [...])` 寫入（`featured=true` 自動排最前），或在破關地圖網頁的「🎪 活動」分頁手動新增／一鍵收進願望清單
- **網頁「🎪 活動」分頁**（`#adv-events-mount`，手機「🎒 玩」第七顆子分頁、桌面主題列「旅行」與「記帳」之間）：跟懶人包一樣只吃搜尋框，不吃分類／地區／雨天篩選。分類 chip 旁有票價篩選「不限／🆓 免費／🎫 需購票」（依 `is_free`，false 一律算需購票，選擇只存在 `events.ts` 模組變數）。「🗓️ 快結束的」（預設，精選在前再依結束日）／「📍 離我近的」切換；按下「離我近的」才向瀏覽器要定位，有座標的依直線距離排並標 `N.N km`、沒座標排最後標「位置未知」，此時全部列出不截斷；拒絕定位就退回預設排序並跳 toast。位置只存在 `index.ts` `eventOrigin`（這次開著的頁面），不寫 localStorage、不送伺服器
- **自動學喜好**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_event_sources_taste.sql`）：
  - 每張 LINE 活動卡片底部有「💖 想去」「🙅 沒興趣」（postback `evr:<id>:w|k`，`index.ts` `onPostback` 交給 `events.ts` `reactToEvent`）。想去＝找同名地點或 `dating_map_propose` 建一筆 proposed 願望（note 帶活動期間與連結）並按讚；沒興趣＝之後不再推這場
  - 反應存在 `dating_map_event_signals`（一人一場一筆，`person` 來自 `x-dating-map-who`，寫入只走 `dating_map_event_signal` RPC）；網頁「➕ 收進願望」也會記一筆 `want`（`via='web'`）
  - `dating_map_event_taste` view 算口味：想去 +2、沒興趣 -2、收進的地點後來標「去過」再 +3，半年衰減；特徵是分類、tag、地區、場地、免費／付費、室內／戶外，另外把既有 `dating_map_taste` 的分類口味當先驗（museum→exhibition、shop→market、scenery/walk→season、diy→music）。這張 view 沒改 `dating_map_taste`，偏好偵探要用可以直接讀
  - 排序：原本的快結束／免費／精選分數再加口味分（最多 +80）與「有人想去」（+40），按過沒興趣的不出現；有反應資料後第一頁最後一格固定放一張沒推過的類型（🧭 換換口味），避免只推同一類。卡片上會標 💖 誰想去／✨ 你們最近常選「…」
- **LINE 指令與卡片**：打 `最近活動`／`有什麼活動`／`活動`／`週末活動`／`展覽`／`看展`／`快閃店`／`市集`／`週末市集`／`花季`／`音樂祭`／`演出`／`講座`／`室內活動`／`免費活動`，或從 Quick Reply／LIFF「🗺️ 去哪玩」分頁觸發，回覆最多 5 張繪本風 Flex Carousel（含倒數結束徽章、詳情、地圖與直接連動既有「🍴 找吃的」），底部附 Quick Reply 切換分類／這週末／室內／免費／分頁

**📌 LINE 個人提醒**（`line-webhook/remind.ts`，規格在 `openspec/changes/line-reminder-helper/`）：只給 secret `LINE_REMINDER_OWNER` 指定的人，而且只在他與 bot 的私訊有效；群組與其他人照原本流程走。

- 指令：`記 12/15 還書`、`記 明天 還書｜記得帶書`（`｜` 後面是當天優先用的句子）、`記 每年 3/1 繳年費`、`提醒`（列出並按按鈕完成，完成＝刪除資料列）、`句子 <內容>`（存進句庫）、`句子`（剩幾句可用）。`記` 後面要有空白，不會跟 `記帳` 衝突
- 每天 7:50 推播一則，內容有天氣、今天與明天的事、過期 7 天內沒做的、7 天後的年度日子，加一句話和「複製」按鈕；**只傳給主人，不會自動傳給別人**。句子用過 30 天內不重複，一天用一句，所以句庫至少要 30 句
- 資料在 adventure-map 的 `dating_map_reminders`／`dating_map_reminder_phrases`／`dating_map_reminder_runs`，**網頁密碼讀不到**：沒有 policy、撤回 anon 權限，只能用 `dating_map_reminder_*` RPC 加獨立密鑰。密鑰在 Vault `line_reminder_key`，同值設在舊專案 secret `LINE_REMINDER_KEY`，換密鑰兩邊要一起改。RPC 原始碼在 `supabase/sql/line_reminders_rpc.sql`
- 排程是 adventure-map 的 `pg_cron`：`line-reminder-morning`（UTC 23:50）與 `line-reminder-morning-retry`（UTC 00:00，沒送成才補）。停用：`select cron.unschedule('line-reminder-morning'), cron.unschedule('line-reminder-morning-retry');`。查結果看 `net._http_response` 與 `dating_map_reminder_runs`
- **提醒與句子是私人內容**：repo 公開，不要寫進程式、migration、`openspec/`、文件或 commit 訊息，舉例一律用「還書」這類虛構內容；批次加句子直接用 SQL 寫進資料庫

**🩺 行程健檢／📔 回憶／📰 旅遊快訊**（2026-12-14 起，LINE 文字指令，都只讀不寫；想法來自 ai-travel-planner、TravelMemo、travel-radar 三個 repo）：
- `健檢`／`行程健檢`（最近一個有排的日子）、`健檢 12/20`／`健檢 週六`（`line-webhook/checkup.ts`）：行程裡那天 `confirmed` 的地點照 `sort_order` 從 10:00 排時間（停留分鐘沿用 `dayplan-parse.ts` `ACT_RULE`、路程用 `route.ts`），對 Google 營業時間（只查 food／cafe／shop／museum／diy，最多 8 站）、`stale_reason`、單段車程、站數與總路程、換順序能省幾公里、天氣。結果分 ❌ 問題／⚠️ 要注意／💡 建議／❔ 沒驗證；**查不到的一律列沒驗證，不當作沒問題**。2026-12-17 起另外照 trip-review skill 的審查清單補：日落（`sunsetMinutes`，scenery／walk 戶外站離日落不到 15 分才到就提醒，名字有夜景／夜市等不算）、國定連假（`holidayOf` 讀 `lightup-rules.ts` `LONG_WEEKENDS`，春節多一句小店休息）、週一博物館沒查到營業時間、中午／晚上整段跨過卻沒排 food、標題下一行「🌇 日落・💰 兩人約 N 元（照 `ACT_RULE` 估）」。都是純計算，不多叫 API、不推播；網頁 🤖 小幫手打同一支 `checkupReply`，不用另外改前端
- **🧭 誠實提醒**（2026-12-17 起，`line-webhook/honest.ts`，想法來自 `travel-guide-html` skill 的 Honest Calibration）：主動點出實際跟想的不一樣的地方。只看手上的文字：地點名稱與分類、地點 `note`、懶人包 `tip`／`must_try`／`cost`、美食名單徽章（`foodlists.ts` `badgesByPlace`，用名單店的 `place_id`）。規則：要預約／免費但要預約（同一句才算）／DIY 多半要預約／米其林要訂位；排隊（文字或必比登、黃仁勳、500 徽章）假日多抓 30 分、平日 15 分，「不接受訂位」改成現場排；老街夜市花季樂園等假日多抓 20 分、平日不提；scenery／walk 名字有步道古道瀑布等多抓 5 成（上限 45 分）；一站合計最多 60 分。`dayKind`＝週六日或 `LONG_WEEKENDS` 算假日。寫了「不用預約」「免預約」就不提預約。用在：🩺 健檢（排時間時加上、多一段「🧭 誠實提醒」，`note` 已加進讀取欄位）、一句話排一天（`applyHonest`，停留時間加上、卡片每站多一行 🧭；備註只讀排進去的站）、懶人包每站（網頁 `ui.ts` `guideStopHTML` 與 LINE「📖 詳細」`detailText` 都用 `guideStopHonest`，沒有日期所以不多抓）。純計算、不推播、不寫資料庫；關鍵字判斷，偶爾會誤判（例如「等湯屋候位時來散步」）
- `回憶 樂成宮`／`上次去樂成宮`／`樂成宮那天去了哪`、`一年前的今天`（`line-webhook/recall.ts`）：用 `done` 地點的 `visit_date` 找那天還去了哪（照 `sort_order`）與公帳那天的支出。地點沒有多次造訪紀錄，只能回答最近一次
- `旅遊快訊`／`國旅優惠`（`line-webhook/travelnews.ts`）：當場抓 4 組 Google 新聞 RSS 查詢（國旅優惠、新景點、交通、訂票平台），只收近 7 天、排除出國新聞、跨媒體去重，每組最多 3 則；沒有資料表、沒有排程

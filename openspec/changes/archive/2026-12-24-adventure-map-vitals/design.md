## Context

- 破關地圖進站流程在 `index.ts` `init`：有記住的密碼時先從手機裡存的資料（IndexedDB）畫一次（`renderAll`），同時讀網路；`unlock` 驗過密碼後用網路那批再畫一次，資料庫沒變（`places.unchanged`）就跳過重畫
- 2026-12-24 的本機 Lighthouse 只量到密碼頁（手機模擬 FCP 4.16s、LCP 5.56s），進站後的速度沒有任何紀錄
- 使用者只有兩人（`IDENTITIES`：小黃、阿康），每天開幾次，紀錄量很小（估計每天 < 100 列；上線一週後用 `select count(*)` 確認）
- 所有 `dating_map_*` 表讀取靠 header `x-dating-map-pass`（`dating_map_request_authorized()`），寫入走 `dating_map_check_passphrase` 驗密碼的 SECURITY DEFINER RPC；表有變動時 `dating_map_touch_sync` 會讓開著的頁面重讀
- 專案沒有測試框架，驗證靠 `yarn build`、tsc、Playwright 實跑、SQL 查詢

## Goals / Non-Goals

**Goals:**

- 記下兩人實際打開破關地圖（輸入密碼後）的 LCP、INP、CLS、FCP、TTFB
- 記下「先畫出上次資料」與「網路新資料畫好」的時間，以及資料沒變而跳過重畫的次數
- 能依週、裝置看 p75 趨勢，比較每次優化前後
- 量測本身不拖慢進站、送不出去也不影響使用

**Non-Goals:**

- 不做網頁上的圖表或儀表板，先用 SQL 查 view（之後要看再另開 change）
- 不量密碼頁、離線版、LINE LIFF 記帳頁、部落格其他頁
- 不記任何地點、搜尋字、帳本內容，也不記網址參數
- 不做抽樣：只有兩個使用者，全部記
- 不改 Realtime、bootstrap（`dating_map_bootstrap`）與既有 RPC 簽章

## Decisions

### 量測程式獨立成分包，第一次畫面之後才載入

`vitals.ts` 由 `index.ts` 在第一次 `renderAll` 之後用 `import('./vitals')` 載入（同 `ledger`、`tripmap` 的做法，只用 `import type`）。`web-vitals` 的觀察器用 `buffered: true`，晚一點註冊仍拿得到 LCP、FCP、TTFB 與已發生的互動。
替代方案：放進主程式一開始就註冊。否決：多一個進站要下載、執行的模組，正好跟這次想量的東西衝突。

### 自訂時間點用 performance.mark 標記

`index.ts` 在 `init` 裡標兩個 mark：先用手機存的資料畫完時 `adv-cached-render`、網路資料處理完（畫好或確定沒變）時 `adv-fresh-render`，後者另記是否「沒變動」。`vitals.ts` 從 `performance.getEntriesByName` 讀出時間（相對頁面開始載入的毫秒）。mark 名稱與「沒變動」旗標只定義一次，放在新的小模組 `vitals-marks.ts`（只有常數與一個 `markFreshRender(unchanged)` 函式，不 import 任何東西），`index.ts` 與 `vitals.ts` 都靜態 import 它；做法同 `dates.ts` 由主程式與公帳分包共用，不會讓分包引用入口檔。
替代方案：在 `vitals.ts` 裡 hook `renderAll`。否決：要改 `renderAll` 的呼叫者，牽動 26 處。

### 離開頁面時一次送出

收集到的指標先放在記憶體，`visibilitychange` 變成 hidden（含切 App、關分頁）時把**還沒送過**的一次送出；值沒變就不再送；INP、CLS 在回到頁面後可能變大，變了就在下次離開時再送，由資料庫以 `(page_id, metric)` 更新同一列（2026-12-24 改；否決「每種只送一次」，因為手機切 App 很頻繁，第一次離開時的 INP、CLS 會偏低）。送出用 `fetch(..., { keepalive: true })` 打 PostgREST `rpc/dating_map_log_vitals`（header 帶 `apikey`；`navigator.sendBeacon` 不能帶 header 所以不用）。失敗只 `console.warn`，不重試、不跳 toast。
替代方案：每個指標一出來就送。否決：一頁多送好幾個請求，而且 INP／CLS 當下還不是最終值。

### 資料表不接 Realtime 同步

`dating_map_vitals` 不建 `dating_map_touch_sync` trigger、不加進 `dating_map_bootstrap`。否則每次離開頁面寫一筆，另一個人開著的頁面就會重讀全部資料。

### 寫入走驗密碼 RPC 並檢查每筆內容

`dating_map_log_vitals(p_passphrase text, p_rows jsonb)`：密碼不對 `raise exception '密碼錯誤'`；一次最多 20 筆；指標只收 `LCP`、`INP`、`CLS`、`FCP`、`TTFB`、`adv_cached_render`、`adv_fresh_render`；`value` 必須 ≥ 0，CLS ≤ 10、其他 ≤ 120000（毫秒）；`device` 只收 `mobile`／`desktop`；字串欄位都有長度上限；`who` 由 `dating_map_request_actor()` 取（header `x-dating-map-who`）。不合格的那一筆整次拒絕，回傳寫入筆數。
替代方案：開放 anon 直接 INSERT。否決：跟其他 `dating_map_*` 表的寫入方式不一致，也擋不住亂寫。

### 只保留 180 天

RPC 每次寫入後刪掉 180 天前的紀錄（`delete ... where created_at < now() - interval '180 days'`，有 WHERE，REST 的 `safeupdate` 不會擋）。

## Implementation Contract

**行為**

- 輸入正確密碼進站後，使用者看不出任何差別；離開頁面（切走、關分頁、手機切 App）時送出一次紀錄
- 一次進站（一個 `page_id`）最多每種指標一列；`adv_cached_render` 只在手機裡有存資料、且真的先畫了上次資料時才有；`adv_fresh_render` 在資料沒變時 `note` 為 `unchanged`
- 開離線版、停在密碼框、密碼錯誤的那次進站不送任何紀錄

**資料形狀**

- 表 `dating_map_vitals`：`id`（identity）、`created_at timestamptz default now()`、`page_id uuid`（同一次進站共用）、`metric text`、`value double precision`、`rating text`（`good`／`needs-improvement`／`poor`，自訂指標為 null）、`device text`、`conn text`（如 `4g`，瀏覽器沒提供為 null）、`version text`（bundle 網址的 `?v=`）、`note text`、`who text`
- RPC 參數 `p_rows` 每筆：`{ "page_id": "uuid", "metric": "LCP", "value": 1234.5, "rating": "good", "device": "mobile", "conn": "4g", "version": "1798077226", "note": null }`，回傳 integer（寫入筆數）
- View `dating_map_vitals_weekly`（`security_invoker = true`）：`week`（台北時間該週週一的日期）、`metric`、`device`、`n`、`p75`、`unchanged`（`adv_fresh_render` 中 note = `unchanged` 的筆數，其他指標為 0）
- 讀取：表與 view 都只開 SELECT，policy 同其他表 `(select dating_map_request_authorized())`

**失敗模式**

- RPC 不存在（SQL 還沒跑）或回錯誤：前端 `console.warn` 一次，畫面不變、不重試
- 瀏覽器不支援 `PerformanceObserver` 或某項指標：該項不送，其他照送
- 密碼錯：RPC 拒絕，前端同上

**驗收**

- `yarn build` 成功；`grep -l 'adventure-map.bundle.js' static/assets/*.js` 沒有輸出（分包沒引用入口）
- tsc（CLAUDE.md 的指令）對 `src/apps/adventure-map/index.ts` 沒有錯誤
- Playwright（用 CLAUDE.md「不知道密碼也能測 UI」的做法）：進站後切 `visibilitychange` 為 hidden，攔到一次 `rpc/dating_map_log_vitals` 請求，body 含 `LCP`、`FCP`、`TTFB`、`adv_fresh_render`，且 `page_id` 相同；第二次 hidden 不再送已送過的指標；首屏網路請求在第一次 `renderAll` 前不含 vitals 分包
- SQL：用錯密碼呼叫 RPC 回「密碼錯誤」；超過 20 筆、未知 metric、負值都被拒；正確呼叫後 `select * from dating_map_vitals_weekly` 看得到那週的列；寫入不會觸發 `dating_map_sync` 變動

**範圍**

- 在範圍內：`supabase/sql/dating_map_vitals.sql`、`src/apps/adventure-map/vitals.ts`、`src/apps/adventure-map/vitals-marks.ts`、`index.ts` 的兩個 mark 與載入分包、`supabase.ts` 的送出函式、`package.json` 的 `web-vitals`、CLAUDE.md 或 `.claude/rules/adventure-map-data.md` 的載入速度段落補一行
- 不在範圍內：圖表介面、其他頁面、LINE、改動既有 RPC 與 Realtime

## Risks / Trade-offs

- [離開頁面時 iOS Safari 可能不觸發或來不及送] → 用 `visibilitychange`（Safari 比 `pagehide` 可靠）＋ `keepalive`；少數掉資料可接受，紀錄只拿來看趨勢
- [`web-vitals` 多一點下載量（估計 gzip 約 2 KB，build 後看分包大小確認）] → 放在第一次畫面之後才載的分包
- [p75 在兩個人、每週幾十筆時波動大] → view 一起給 `n`，筆數少的週不下結論
- [密碼存在 localStorage，送紀錄要帶它] → 跟其他寫入 RPC 相同做法，不新增暴露面

## Migration Plan

1. 使用者同意後，在 adventure-map 專案執行 `supabase/sql/dating_map_vitals.sql`（只有 create，沒有 DROP），用 SQL 驗收
2. 再 build、push 前端（SQL 沒跑時前端只會 warn，不影響使用，所以順序反了也不會壞）
3. 回復：前端拿掉 `import('./vitals')` 即停止送出；資料表可留著或由使用者手動 drop

## Open Questions

（無）

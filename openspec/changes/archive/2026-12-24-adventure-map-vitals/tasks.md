## 1. 資料庫

- [x] 1.1 寫好 `supabase/sql/dating_map_vitals.sql`，滿足「Store metrics through a passphrase-checked RPC」與「Weekly percentile summary」：建表 `dating_map_vitals`（欄位照 design 的資料形狀）、只開 SELECT 的 RLS policy `(select dating_map_request_authorized())`；依「資料表不接 Realtime 同步」不建 `dating_map_touch_sync` trigger；依「寫入走驗密碼 RPC 並檢查每筆內容」建 `dating_map_log_vitals`（SECURITY DEFINER、20 筆上限、metric 白名單、值域、device、字串長度、`who` 取 `dating_map_request_actor()`、回傳寫入筆數）；依「只保留 180 天」在 RPC 內刪舊列（DELETE 帶 WHERE）；建 view `dating_map_vitals_weekly`（`security_invoker = true`，台北時間週一為 week，n、p75 用 `percentile_cont(0.75)`、unchanged）。驗證：人工核對檔案沒有 DROP、每個 DELETE 有 WHERE、grant 只給 RPC execute 與 SELECT
- [x] 1.2 先問使用者同意，再在 adventure-map（`ugjqncbaaeghujjpkvnv`）執行 1.1 的 SQL，並用 SQL 驗收「Store metrics through a passphrase-checked RPC」與「Weekly percentile summary」：錯密碼回「密碼錯誤」、21 筆／metric `FID`／LCP -1／CLS 12／device `tablet` 各自被拒且沒寫入；5 筆合法回傳 5；寫入前後 `dating_map_sync` 沒變；四筆 LCP 1000–4000 在 view 得到 n = 4、p75 = 3250；驗收完用 `delete ... where page_id = <測試用 uuid>` 刪掉測試列 [after: 1.1]

## 2. 前端

- [x] 2.1 用 `yarn add web-vitals` 加入套件，`package.json` 與 `yarn.lock` 都有 `web-vitals`；驗證：`yarn build` 成功
- [x] 2.2 依「自訂時間點用 performance.mark 標記」新增 `src/apps/adventure-map/vitals-marks.ts`（mark 名稱常數、`markCachedRender()`、`markFreshRender(unchanged)`，不 import 任何模組），`index.ts` `init` 在先畫出手機存的資料後標 `adv-cached-render`、網路資料畫好或確定沒變時標 `adv-fresh-render`（沒變記 unchanged），滿足「Collect load metrics after unlock」的自訂指標部分；驗證：CLAUDE.md 的 tsc 指令對 `index.ts` 沒有錯誤
- [x] 2.3 依「離開頁面時一次送出」新增 `src/apps/adventure-map/vitals.ts`：用 `web-vitals` 收 LCP、INP、CLS、FCP、TTFB（含 rating），讀 2.2 的 mark 成 `adv_cached_render`／`adv_fresh_render`，每列帶同一個 `page_id`（`crypto.randomUUID()`）、device（`(pointer: coarse)` 或寬度 < 900 為 mobile）、conn（`navigator.connection.effectiveType`，用型別守衛不用 any）、version（主 bundle 網址的 `?v=`）；`visibilitychange` 變 hidden 時把還沒送過的用 `supabase.ts` 新增的送出函式（`fetch` + `keepalive`，打 `rpc/dating_map_log_vitals`）一次送出，失敗只 `console.warn`，滿足「Send metrics once when the page is hidden」；驗證：tsc 沒有錯誤 [after: 2.1, 2.2]
- [x] 2.4 依「量測程式獨立成分包，第一次畫面之後才載入」在 `index.ts` 只有密碼驗過、第一次 `renderAll` 之後才 `import('./vitals')`（`index.ts` 對 vitals 只用 `import type`），離線版與停在密碼框時不載入，滿足「Collect load metrics after unlock」；驗證：`yarn build` 成功、`static/assets/` 有獨立的 vitals 分包、`grep -l 'adventure-map.bundle.js' static/assets/*.js` 沒有輸出、`git status` 確認 `static/assets/` 沒有被刪掉的舊檔 [after: 2.3]

## 3. 驗證與文件

- [x] 3.1 用 Playwright（CLAUDE.md「不知道密碼也能測 UI」的假資料做法，`rpc/dating_map_log_vitals` 也攔下記錄 body）驗證「Collect load metrics after unlock」與「Send metrics once when the page is hidden」：解鎖後觸發 hidden 收到一次請求、body 含 `FCP`、`TTFB`、`LCP`、`adv_fresh_render` 且 `page_id` 相同；再 hidden 一次只送新的指標；停在密碼框或開離線版時沒有 vitals 分包請求也沒有 RPC 請求；vitals 分包在第一次畫面之後才被請求 [after: 2.4]
- [x] 3.2 在 `.claude/rules/adventure-map-data.md` 的「破關地圖載入速度」段落補一行：速度紀錄存在 `dating_map_vitals`、看 `dating_map_vitals_weekly`、SQL 檔位置、表不接 Realtime；部署後請使用者用手機開一次破關地圖，再查 `select * from dating_map_vitals_weekly` 確認有那週的列 [after: 1.2, 3.1]
- [x] 3.3 `dating_map_vitals` 加唯一索引 `(page_id, metric)`，`dating_map_log_vitals` 改成重複時更新，滿足「Store metrics through a passphrase-checked RPC」；驗證：同一 `page_id` 送 INP 200 再送 350，只有一列且值是 350，錯密碼與不合法輸入照樣被拒

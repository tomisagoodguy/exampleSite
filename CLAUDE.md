<!-- SPECTRA:START v1.3.0 -->

# Spectra Instructions

This project uses Spectra for Spec-Driven Development(SDD). Specs live in `openspec/specs/`, change proposals in `openspec/changes/`.

## Skills

Each `/spectra-*` skill carries its own trigger description; these are the groups:

- Shape and plan → `/spectra-discuss`, `/spectra-propose`
- Continue tasks for an identified change → `/spectra-apply`
- Update requirements or plans for an identified change → `/spectra-ingest`
- Quality gate → `/spectra-verify`, `/spectra-review`, `/spectra-analyze`, `/spectra-audit`, `/spectra-drift`, `/spectra-debug`
- Finish → `/spectra-archive`, `/spectra-commit`

Explicit skill invocation takes precedence. Apply existing authorization within its unchanged scope.

## Workflow

discuss? → propose → apply ⇄ ingest → verify / review → archive

- `discuss` is optional — skip if requirements are clear
- Requirements change mid-work? Plan mode → `ingest` → resume `apply`

## Parked Changes

Changes can be parked（暫存）— temporarily moved out of `openspec/changes/`. Parked changes won't appear in `spectra list` but can be found with `spectra list --parked`. To restore: `spectra unpark <name>`. The `/spectra-apply` and `/spectra-ingest` skills disclose parking and restore when the named operation is already explicitly requested; respect a known refusal, otherwise ask for missing authorization.

<!-- SPECTRA:END -->

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案本質

**定康筆記（Tom's Note）** 是以 Hugo 為核心的個人知識庫，涵蓋法式料理筆記、不動產分析、自動化開發記錄等主題，同時掛載破關地圖（約會／旅遊地點清單看板，Supabase 即時後端）與純工具頁（房地稅務試算）。

---

## 技術堆疊

| 技術 | 版本 | 用途 |
| --- | --- | --- |
| **Hugo Extended** | `v0.127.0` | 靜態網站產生器（本地執行用 `./hugo.exe`） |
| **Theme: liva-hugo** | — | 基礎佈局主題，覆寫於 `layouts/` |
| **TypeScript** | — | 互動功能腳本，原始碼在 `src/` |
| **Vite** | `^8` | TypeScript 打包，設定於 `vite.config.ts` |
| **Yarn** | — | 套件管理（**禁止使用 npm install**） |
| **Supabase** | `@supabase/supabase-js` | 破關地圖的即時資料後端（地點、分類皆存於此，非靜態檔） |
| **Netlify** | Hugo `0.87.0` | 主部署平台 |
| **GitHub Pages** | Hugo `0.127.0` | push 到 main 由 GitHub Actions 自動 build 並部署至 `tomisagoodguy.github.io` |

> ⚠️ **Hugo 版本不一致**：本地與 GitHub Actions 都用 `0.127.0`，只有 **Netlify** 是 `0.87.0`。為保 Netlify 相容，避免使用 0.87.0 之後才加入的 Hugo 功能。

---

## 常用指令

### 本地開發

```bash
./hugo.exe server -D          # 啟動本地預覽（含草稿）
./hugo.exe --minify --gc      # 建置輸出至 public/
./hugo.exe server -D --port 1314 --baseURL http://localhost:1314/   # 1313 被占用時
```

> `hugo server` 開著時跑 `yarn build`，livereload 會重新整理頁面，Playwright 先前抓到的 DOM 元素全部失效；rebuild 後要重新 navigate 再測。
>
> `hugo server` 是 Fast Render 模式：改了 `layouts/` 或 `yarn build` 換掉 bundle 後，**已開過的頁面不會重新產生**（curl 拿到的還是舊 HTML）。`touch` 該頁的內容檔（破關地圖是 `content/adventure-map/_index.md`）再看，或起 server 時加 `--disableFastRender`。`hugo server` 開著時 `yarn build` 偶爾會因檔案被鎖而失敗，再跑一次即可；但失敗過一次後 `hugo server` 常會卡在 sync，bundle 一直回 500（頁面像舊版或空白），要重開 server。**失敗時 `static/assets/` 可能已被刪掉、新檔沒搬進來**（bundle 仍引用 `island3d-*.js`，推上去立體小島會 404）：commit 前先 `git status` 確認 `static/assets/` 沒有 ` D`，有就關掉 `hugo server` 再 build 一次。
>
> 換 port 一定要同時給 `--baseURL`：`list.html` 用 `absURL` 載 bundle，會指向 `localhost:1313`，跨 port 被 CORS 擋下，地圖整頁空白、沒有任何卡片。
>
> 1313 已在跑**不代表 baseURL 是 1313**（可能是別的 session 用其他 baseURL 起的，曾指向 1414 導致整頁無樣式）。測試前先 `curl -s http://localhost:1313/adventure-map/ | grep -o 'href="[^"]*css[^"]*"'` 看 bundle 指向哪個 port，不對就自己開另一個 port＋`--baseURL`。

### TypeScript 建置

```bash
yarn                          # 安裝套件
yarn dev                      # Vite 開發模式
yarn build                    # 打包（輸出至 static/，見下方說明）
yarn build:log                # 打包並存 log → logs/vite-build.log
yarn hugo:log                 # Hugo 建置 log → logs/hugo-build.log
```

> `logs/` 已被 `.gitignore` 排除。遇到 build 錯誤時，先執行對應指令產生 log，再讓 Claude 讀取 `logs/` 下的檔案。

**分包（2026-12-11 起）**：入口是 `src/apps/adventure-map/main.ts`（只有兩支 CSS 和 `import('./index')`），主程式、公帳 `ledger.ts`、行程地圖 `tripmap.ts`（含 Leaflet）、立體小島各自是 `static/assets/` 裡帶 hash 的分包。公帳在第一次 `renderAll` 後背景載入（`index.ts` `renderLedgerPanel`），行程地圖按下才載。

- **不要把主程式改回直接當入口**：`list.html` 用 `js/adventure-map.bundle.js?v=…` 載入口，分包若從入口拿共用模組會用不帶 `?v=` 的網址，瀏覽器當成另一個模組，整個 App 初始化兩次。`vite.config.ts` 的 `codeSplitting.groups` 把 Vite 的 preload-helper 拆出來也是同一個原因。改完 build 後用 `grep -l 'adventure-map.bundle.js' static/assets/*.js` 確認沒有分包引用入口（應該沒有輸出）
- `index.ts` 只能用 `import type` 引用 `ledger` / `tripmap`；要呼叫裡面的函式走 `loadLedgerModule()` 或 `await import('./tripmap')`，靜態 import 會把它們拉回首屏
- `localDate` / `currentMonth` 搬到 `dates.ts`（`ledger.ts` 仍轉出），主程式用這兩個不必先載公帳

### 型別檢查

專案**沒有 `tsconfig.json`**，`npx tsc --noEmit -p .` 會直接報 TS5057 失敗（不是「沒錯誤」）。要指定入口檔：

```bash
npx tsc --noEmit --strict --target es2020 --module esnext --moduleResolution bundler --lib es2020,dom,dom.iterable --skipLibCheck src/apps/adventure-map/index.ts
```

> 在 **PowerShell** 執行時 `--lib` 要加引號：`--lib "es2020,dom,dom.iterable"`，否則逗號會被拆成陣列，報 TS6046。

### 發布至 GitHub Pages

push 到 `main` 即由 GitHub Actions（`.github/workflows/deploy.yml`）自動以 Hugo 0.127.0 build 並部署到 `tomisagoodguy.github.io`，**無需手動操作**。

```bat
deploy.bat                    # 便利包裝：git add → commit → push（最後仍由 GHA 自動部署）
```

---

## 架構概覽

### 破關地圖的資料流（關鍵，已改為 Supabase 即時後端）

地點與分類資料**不再**存於 `data/places.json`（此檔已移除），改由 Supabase 提供：

> **CRITICAL：破關地圖有自己的 Supabase 專案 `adventure-map`（`ugjqncbaaeghujjpkvnv`）**，2026-11-29 從 `my-case-tracker`（`zvomerdcsxvuymnpuvxk`）搬出：舊專案與 scrivener-flow 的 ETF 程式共用，容量用到 491／500 MB、IO 被耗盡，破關地圖整個停擺。SQL、RPC、資料一律對新專案下。
> - **例外：LINE 記帳 webhook `line-webhook` 仍部署在舊專案**（LINE 的 webhook 網址與 secrets 都在那，搬了要到 LINE 後台重設），程式裡寫死 `DB_URL` 直連新專案，不用自動提供的 `SUPABASE_URL`。部署這支函式時 `project_id` 要用 `zvomerdcsxvuymnpuvxk`；`static/adventure-map/line-ledger/` 的 `API_URL` 也保持舊專案網址
> - **沒有 Supabase CLI 時的部署方式**（2026-12-13 起，v47）：Supabase MCP 的 `deploy_edge_function` 只上傳一支 `index.ts`，內容是一行 `import "https://raw.githubusercontent.com/tomisagoodguy/exampleSite/<完整 commit SHA>/supabase/functions/line-webhook/index.ts";`（repo 公開，部署時由 Supabase 抓檔打包）。一定要用完整 SHA 釘版本，不要用 `main`；改完程式要先 push，再用新的 SHA 重新部署。部署前可在本機對這支一行的檔案跑 `deno check`，確認各檔都抓得到。有 CLI 時照常 `supabase functions deploy line-webhook --project-ref zvomerdcsxvuymnpuvxk --no-verify-jwt`
> - 舊專案裡的 `dating_map_*` 表與函式已於 2026-11-29 刪除
> - 搬家暫存表 `tmp_migrate` 與 `http` 擴充已於 2026-11-29 刪除，搬家沒有留下任何暫存物件

1. `layouts/adventure-map/list.html` — 在 `<head>` 注入 `window.DATING_MAP_SUPABASE_URL` / `window.DATING_MAP_SUPABASE_KEY`（anon/publishable key，設計上可公開，非機密）
2. `src/apps/adventure-map/supabase.ts` — 建立 Supabase client，提供 `fetchPlaces` / `proposePlace` / `updatePlace` / `deletePlace` / `toggleLike` / `fetchCategories` / `upsertCategory` / `deleteCategory`，並用 `subscribeToPlaces` / `subscribeToCategories` 做即時同步（Realtime）
3. `src/apps/adventure-map/index.ts` — 組合資料存取與 `ui.ts` 的面板渲染

**進站要密碼（讀取也鎖）**：`dating_map_*` 六張表的 SELECT policy 都是 `(select dating_map_request_authorized())`，只認 header `x-dating-map-pass`（與寫入 RPC 同一組密碼，`dating_map_check_passphrase` 比對）。前端 `index.ts` `unlock()` 先驗密碼、`setReadPassphrase` 後由 `supabase.ts` 的自訂 `fetch` 每次帶上；沒帶 header 的查詢回 `[]` 而不是錯誤。用 curl／SQL 以外的方式驗資料時記得加這個 header。Realtime 收不到被鎖的表，改訂閱只記表名與時間的 `dating_map_sync`（statement trigger `dating_map_touch_sync` 寫入），收到後再重新讀取；新增要即時同步的表要補 trigger。

新增/修改地點是**資料庫操作**（透過破關地圖頁面上的表單），不是改 JSON 檔。

**地點分類與屬性**（`dating_map_places`，2026-10-18 由 19 類整併）：

| 欄位 | 合法值 | 說明 |
| --- | --- | --- |
| `category` | `food` 吃、`cafe` 咖啡甜點、`shop` 逛街、`walk` 城市散步、`museum` 展覽文化、`diy` 體驗玩樂、`scenery` 自然風景、`stay` 住宿、`quest` 破關任務（目前 0 筆，分類保留） | 只回答「去那裡做什麼」；定義在 `data.ts` 的 `CATEGORY_CONFIG`，宣告順序＝篩選列順序 |
| `region` | `north` 北北基、`tzm` 桃竹苗、`taichung` 台中、`central_south` 中南部、`east` 宜花東、`islands` 離島（澎金馬、小琉球、綠島、蘭嶼） | 無座標時為 `null` |
| `is_indoor` | `true` / `false` | 「☔ 雨天可去」篩選 |
| `area` | 縣市＋鄉鎮區，例如 `新北市瑞芳區`（`臺` 一律寫 `台`） | 願望清單分組用；無座標時為 `null` |

- 夜市→`food`、老店/商圈→`shop`、廟宇→`museum`、公園→`walk`、步道→`scenery`、室內運動→`diy`；距離遠近用 `region` 表示，不另設「一日遊」分類
- 地區篩選按鈕只顯示**有地點**的地區；新增地區（例如 `islands`）要先有地點標上該 `region`，按鈕與介紹卡才會出現
- 選了地區篩選時頂部會出現地區介紹卡（一句話、代表美食、交通、去過幾個），文字寫死在 `data.ts` 的 `REGION_INFO`；新增地區要同時補這裡與 `REGION_LABEL`
- 新增時若沒給 `region` / `is_indoor`，trigger `dating_map_places_fill_attrs` 會依座標（`dating_map_guess_region` 矩形框，邊界附近不準）與分類補預設值；大批匯入應自行用 ArcGIS `reverseGeocode` 反查縣市後寫入
- 前端修改這兩個欄位走獨立 RPC `dating_map_set_attrs`（`setPlaceAttrs`），沒有改 `dating_map_update` 的參數簽章
- `area` 走 RPC `dating_map_set_area`（`setPlaceArea`）。座標一變，trigger `dating_map_places_clear_area` 會把它清空，所以前端在 `updatePlace` **之後**才寫回；`geocode.ts` `lookupArea` 先取地址開頭的「縣市＋鄉鎮區」，沒有再用 ArcGIS `reverseGeocode`（`featureTypes=Postal`，預設的 POI 會回「九份」這種聚落名；Postal 只給到縣時改用 `Locality`）。市中心有些點 ArcGIS 只回縣市，大批補資料時改用 Nominatim reverse（`zoom=14`）
- **🗺️ 地圖選**（願望清單分組列最前面、懶人包篩選列「全部」右邊）：`countymap.ts` `renderCountyMap` 畫台灣縣市 SVG，依數量深淺上色，點縣市（或下方縣市按鈕列）選取、再點取消；縣市取 `area` 前三字。願望清單切到地圖選時取代出門成本分組，組內依鄉鎮區分；懶人包依各站地點的縣市篩，可與季節／場景／天數疊加，多日旅行一天命中就整趟留下。縣市形狀在 `taiwan-shape.ts`（`scripts/build-taiwan-shape.py` 由 taiwan-atlas 產生，勿手改；金門、馬祖平移放大到左上插圖框）
  - **預設是 🏝️ 立體小島**（`island3d.ts`，Three.js 由 `countymap.ts` 動態 `import()`，打開地圖選才下載約 140 KB gzip）：縣市拉高成積木，高度＝數量（開根號），`MeshBasicMaterial` 平塗＋`LineMaterial` 墨線，顏色每次從 `--adv-*` token 讀，所以日夜跟著主題切換。名牌是 HTML 按鈕（疊在一起時留數量多的），右下角按鈕可以旋轉、鳥瞰／斜看、縮放；滾輪不縮放，手機觸控不轉島，都是為了讓整頁照常捲動。「🗺️ 換平面」切回 SVG，選擇存在 localStorage `adv-cmap-mode`；沒有 WebGL2 或載入失敗會自動用平面
  - 同一個 mount 只建一次 WebGL：rerender 時把原本的 canvas 搬進新容器（`attachIsland`）
  - **🚩 去過的地點**（`status = 'done'`、有座標與 `area`）插在所屬縣市積木頂端，滑過或點旗子顯示地名（有照片加 📷）；**🎀 旅行路線**＝每趟旅行對應的懶人包各天（同行程地圖：`source_url` 等於 `/adventure-map/<slug>/`），每天一段，顏色依旅行輪替。資料由 `index.ts` `islandExtras()` 每次 renderAll 前經 `ui.ts` `setIslandExtras` 傳入；右下角「🚩 N／🎀 N」可各自隱藏
  - 經緯度換算用 `island3d.ts` `project()`，常數與 `scripts/build-taiwan-shape.py` 相同（含金門、馬祖插圖框的平移放大），改其中一邊要兩邊一起改
  - `taiwan-shape.ts` 產生時丟掉了內環，台北市在新北市「裡面」、嘉義市在嘉義縣裡面；立體版在 `ringsToShapes` 把被包住的縣市挖成洞，否則外圍縣市的積木會整塊蓋住它們
- **願望清單分組**（`data.ts` `IDEA_TIER` / `ideaTier()`，以台北為起點）：🚇 下班就能去＝北北基有填捷運站，或在台北市／新北捷運沿線區且不是 `scenery`；🚗 週末一日＝北北基其他＋桃竹苗；🧳 排趟旅行＝其餘地區；💡 活動點子＝`region` 為 `null`。組內再依 `area` 收合（`ui.ts` `groupIdeas`）：🧳 依縣市分，超過 30 筆的縣市（台中）改依鄉鎮區；💡 依分類分

**行程懶人包**（「📚 懶人包」分頁，別人分享的一日路線）存在兩張表：

| 資料表 | 內容 |
| --- | --- |
| `dating_map_guides` | 一條路線：標題、摘要、地區、來源（`source` / `source_url`）、標籤、`seasons`、`scenes`、`duration`、`trip_key`、`sort_order` |
| `dating_map_guide_stops` | 路線的每一站：`seq` 站序、`place_id` → `dating_map_places`（單一座標）、`time_text`、`transit`（到這站的交通）、`tip`、`must_try`（必點／必做）、`cost`（大約花費，文字） |

- 每一站**只對應一個地點**；「台北花市、建國花市」這種多地點寫法要拆成多筆 `dating_map_places` 再連結
- `place_id` 為 `null` 代表沒有固定地點的步驟（例如「約在捷運站」）
- `seasons text[]` 只接受 `spring` / `summer` / `autumn` / `winter`（CHECK 約束），**空陣列代表全年皆宜**；前端季節篩選列選某季只顯示有標該季的路線，「全年皆宜」另成一顆。只標季節性明顯的路線（芒花、玩水、泡湯），不要每條都標
- **新增懶人包必填 `scenes` 與 `duration`**，否則篩選時永遠不會出現：`scenes text[]` 只接受 `mountain` 山／`sea` 海／`city` 城鎮（可複選，農遊這類都不算就留空）；`duration` 只接受 `half` 半日／`day` 一日／`multi` 多日
- **多日旅行拆成每天一條**，各天填同一個 `trip_key`（例如 `hualien-3d`），`sort_order` 要連號；篩選時同趟只要一天符合就整趟顯示，卡片自動標「第 n／m 天」（依 `sort_order` 排）
- **同一天給兩條路線挑**：拆成兩條懶人包，標題寫「Day 3 路線 A：…」「Day 3 路線 B：…」（`data.ts` `guideDay()` 解析），卡片標「第 3／3 天・路線 A」，行程地圖各畫一條線、按鈕是「Day 3 A／B」；標題沒寫 `Day N` 的照 `sort_order` 第幾條算
- **節慶時令表 `dating_map_occasions`**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_occasions.sql`）：一個節慶每年一列（`key`、`label`、`emoji`、`kind` = `festival` 節日／`bloom` 花季、`start_date`、`end_date`、`lead_days`），推薦期間＝`start_date − lead_days` 到 `end_date`。目前有 `newyear`／`valentine`／`xmas`／`lantern`／`dragonboat`／`midautumn`（節日提前 21 天）與 `sakura`／`tung`／`firefly`／`silvergrass`／`maple`（花季提前 7 天，日期是北部估計值），資料寫到 2030 年；農曆節日直接寫每年日期，**2031 年起要用 SQL 補新的一年**。讀取要密碼，沒接 Realtime
  - 懶人包 `occasions text[]`（元素是節慶 `key`）：**有標的只在節慶推薦期間推**（LINE 與每週推薦），所以只標「路線重點就是這個節慶」的，平常也能走的別標。網頁修改表單可勾選，寫入走 `dating_map_set_guide_occasions`（未知 key 拒絕），沒改 `dating_map_save_guide` 的簽章
  - 懶人包分頁頂部「節慶＋天氣卡」（`occasions.ts` `renderOccasionCard`，`#adv-occasion-mount`）：推薦期間的節慶倒數＋最多 3 條路線、這週末士林的 open-meteo 天氣（模組內快取 1 小時）；降雨機率 ≥ 60 時室內為主的排前，另列「☔ 下雨也能去」。點路線會清篩選、捲到並展開。篩選列最後一組是節慶按鈕（只列有路線標的）；另有「☔ 雨天也能走」（`GuideFilter.rain`），只留室內為主的路線（`occasions.ts` `isIndoorMajority`：有連地點的站至少一半 `is_indoor`）
  - LINE 推播指定的路線（`planFor`）不在節慶推薦期間時直接丟錯，`push` 回 422 並在 `detail` 寫明哪條、哪天；即時推薦也只把節慶路線排在期間內的那天（`occasionDateOk`），加權和卡片標籤才一致
- **📖 景點故事**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_place_stories.sql`、種子在 `supabase/sql/seed_place_stories.sql`，規格在 `openspec/changes/guide-stories/`）：故事掛在地點上（`dating_map_place_stories`，`place_id` 主鍵，所有懶人包共用）：`teaser` ≤60 字（「你知道嗎？」開頭）、`story` ≤350 字（對兩個人說的敘事口吻）、`fun_fact` 選填、`sources` 1–5 筆 `{title, url}`（https）、`written_by`、`checked_at`；懶人包開場另存 `dating_map_guide_stories`（`intro` ≤200 字）。**沒有出處寫不進去**（CHECK `dating_map_story_sources_ok`＋RPC `dating_map_save_place_story`／`dating_map_save_guide_story` 拒收空出處，`dating_map_delete_place_story` 下架）。寫作規則：只依實際讀過的觀光署／縣市觀光網／文化部與文化局／博物館／維基百科頁面改寫，找不到就不寫，不捏造引號、人名、年份、數字，不寫票價營業時間；推播當下只讀不生成。LINE：有故事的路線卡片多一行「💬 你知道嗎？」＋「📖 聽故事」（postback `{"s":"story","g":id}`，`cards.ts` `storyText` 回故事模式文字，出處以〔編號〕標、網址列在最後），「📖 詳細」在有故事的站標 📖；網頁懶人包時間軸有可收合「📖 故事」，「🔊 聽導覽」念完該站接著念故事（`voice.ts` 長段落切 120 字一句）。表不存在或讀不到時兩邊都當沒有故事（`line-webhook/stories.ts` 回 null、`index.ts` `loadStories` 吞錯）
- 加入 14 天內的懶人包卡片標「🆕 新的・M/D 加入」並排到最前面（`ui.ts` `GUIDE_NEW_DAYS`，依 `created_at`）
- 懶人包篩選列是季節｜場景｜天數放在同一列（`ui.ts` `renderGuideFilterBar`），三組可疊加，再點一次已選的按鈕即取消。手機橫捲；桌面 ≥900px 改換行（`list.css` 與 `#adv-idea-tiers` 同一條 media query），橫捲會把頭尾按鈕截一半、看起來像跑版
- 圖卡上「N 條步道各自獨立」這種清單不是一日路線，依區域拆成幾條、摘要註明「挑 1–2 條走」，避免「照這個排行程」把全部排進同一天
- 兩張表只開放 `SELECT`（RLS），寫入走 RPC：`dating_map_save_guide`（`saveGuide`，`p_id` 為 `null` 時新增，各站以 `p_stops` jsonb 陣列**整組換掉**，陣列順序＝`seq`）、`dating_map_delete_guide`（`deleteGuide`，各站 CASCADE）。入口是懶人包標題列「＋ 提案懶人包」與卡片展開後的「✏️ 修改／🗑️ 刪除」（`ui.ts` `openGuideModal`）；網頁提案會記 `proposed_by`（卡片顯示「🙋 誰 提案」）。表單沒有 `tags` / `trip_key` / `sort_order`，修改時 RPC 保留原值，多日旅行仍要用 SQL 補 `trip_key`
- `must_try` / `cost` **只填來源原文有寫的**，不要自己估價；填了就別在 `tip` 重複同一句
- **📤 傳給朋友**（2026-12-17 起，SQL 在 `supabase/sql/dating_map_guide_share.sql`；要先跑 SQL 再部署，沒跑時兩邊照樣傳文字、只是沒有連結）：朋友沒有密碼，所以每條懶人包可開一個隨機連結 `/adventure-map/share/?t=<32 碼 token>`（表 `dating_map_guide_shares`，RLS 開著且沒有 policy，只能走 RPC）。`dating_map_share_guide`（要密碼，開過就回原本的）／`dating_map_unshare_guide`（要密碼，刪掉那列＝舊網址立刻失效）／`dating_map_shared_guide(p_token)`（給 anon，只回標題、摘要、天數季節場景、各站時間交通說明必點花費與座標；**不回提案人、讚、收藏、去過、帳本，`stay` 的站不列**，旅行介紹頁的 `source_url` 也不回）。文字一份在 `line-webhook/share-core.ts`（`shareText`：住宿站拿掉、每站 Google 地圖連結、太長先拿說明再拿地圖），LINE「📖 詳細」／「📖 聽故事」的 Quick Reply「📤 傳給朋友」（postback `{s:'share',g}`，先回一則說明、再回只有路線的那則讓人長按轉傳，Quick Reply 有「🔒 關掉分享連結」`{s:'unshare',g}`）和網頁懶人包卡片「📤 傳給朋友」（`ui.ts` `openShareModal`：系統分享／複製文字／只複製連結／關掉連結）都用它。朋友看的頁是 `static/adventure-map/share/index.html`（純 HTML＋JS、不經 bundle、不碰 localStorage），地圖連結規則跟 `shareMapUrl` 一樣，改一邊要兩邊一起改。不推播
- 「🔊 聽導覽」用瀏覽器 Web Speech API（`voice.ts`）逐站朗讀，朗讀稿由 `ui.ts` 的 `guideSpeechSegments` 組出；emoji 會先濾掉、`→` 念成「到」
- 「🎨 海報」的時程甘特由 `poster.ts` 的 `parseGanttRows` 解析 `time_text`：`10:00–12:30` 直接用、`09:00` 結束取下一站開始、`30–45 分`／`1.5 小時` 接在上一站後；「午餐」這類文字不畫長條。至少兩站解析得出時間才開放甘特，所以新寫入的 `time_text` 盡量用 `HH:MM` 或 `HH:MM–HH:MM`
- 「📅 照這個排行程」會把各站地點依 `seq` 定案到同一天（寫入 `visit_date` + `sort_order`），已在行程中的地點跳過
- **🧳 長假規劃器**（2026-12-13 起，懶人包標題列按鈕，`tripplanner.ts` 按下才動態載入，規格在 `openspec/changes/long-trip-planner/`）：輸入天數 2–5、兩人總預算、出發日（預設下一個週六）、大眾運輸／開車、「優先沒去過的縣市」，組出最多 3 個方案。候選＝同 `trip_key` 多日旅行裁成／延長到 N 天（不足接同交通分區 40 公里內的一日懶人包），加上每個非北北基縣市把一日懶人包從離士林最近的一路接最近的（同交通分區才能接，避免宜蘭接到三峽、小琉球接到東港）；排除 `NOT_CASUAL`（比 LINE 多「需申請／線上申請／山屋／紮營」）、全去過、節慶期外、季節不合。分數看季節、節慶、預算、單程時數、沒去過的縣市（`done` 地點的縣市以外）、想做清單
  - 每天列懶人包、站數、`time_text` 時段、住哪一區（當天地點最多的 `area`，附近 5 公里 `stay` 最多 2 個）、雨天備案（室內過半免備案 → 同縣市室內為主的一日懶人包 → 5 公里內 2 個室內地點）
  - 交通與金額是**估算**：`data.ts` `TRIP_TRANSPORT_RULES`（依整趟最多的 `area` 比對，小琉球／綠島蘭嶼要寫在縣市規則前面）、`TRIP_STAY_PER_NIGHT`、`TRIP_FOOD_PER_DAY`；門票取各站 `cost` 第一個「N 元」×2，停車只在開車時算一次。改行情只改這幾個常數
  - 出發日 7 天內才查 Open-Meteo（多座標一次查、快取 1 小時）；自己拼的方案依天氣把戶外為主的天換到較乾的日子並註明，現成多日旅行只顯示不重排
  - 「📅 排進行程」（`index.ts` `scheduleTripDays`，跨天重複的地點只排第一次）、「✈️ 存成旅行卡片」（`savePlannedTrip` → `saveTrip`，標籤 `🧳長假規劃器`、`area_prefix`＝主要縣市；不會連到懶人包，行程地圖只顯示那個縣市存過的地點）都先跳確認；「📋 複製文字」給 LINE
  - 沒做連假快捷鍵（人事行政總處辦公日曆表擋自動讀取，無法核對）與 LINE「連假 N天」指令（做法寫在 design 的 Open Questions）

**🗺️ 每週去哪玩**（雲端排程 `trig_01CEc1RgEu8uwQJhb42YuiB8`，`CRON_TZ=Asia/Taipei 7 8,20 * * 4-6`：週四到週六每天 08:07、20:07，第一次跑成的做完整流程、其餘是補跑檢查，Gmail＋Supabase）：依目的地天氣從懶人包與願望清單挑 3 個週末推薦，**逐站上網查證**（歇業、封閉、那天星期幾有沒有開）後推播 LINE 並寄 Gmail 留底。**完整指示在 `scripts/routines/weekly-outing.md`**（2026-12-17 起），排程只寫「讀這個檔並照做」和收件信箱，改檔 push 到 main 就生效；repo 公開，信箱不要寫進檔案。這支不寫資料庫，新地點與懶人包都由下面的「每日收集懶人包」寫入（以下「只准 INSERT」「自動懶人包」「全台收藏」「來源記憶」各條的寫入都指每日收集，規則以 `scripts/routines/guide-collect.md` 為準）。

- **補跑**（2026-12-13 起，三個排程都一樣）：用量用完時排程不會自動重跑，所以 cron 多排幾次，prompt 開頭先檢查做過沒（每週推薦與銀行對帳單看 Gmail 有沒有那封信，個人卡看上個月有沒有資料），做過就直接結束。改這幾個 prompt 時保留開頭那段檢查
  - 每週去哪玩另外查 3 天內有沒有 `weekly` 推薦紀錄：有紀錄但沒信＝上次推播完、寄信前用量用完，這次只補寄信，不再推播、不再寫地點與懶人包。週六補跑時「這個週末」＝當天與隔天（下午 2 點後只推週日）
  - 第 2 節讀 `dating_map_taste`（execute_sql）與 `dating_map_budget_status`（用 python 組 body、curl 打 REST RPC，密碼取自環境變數不印出）；省錢月份至少一條便宜路線並在 LINE 文字提一行，信裡寫用了哪些喜好 key 與預算狀態
- 只准 INSERT，座標過 `scripts/check-places.py` 才寫；自動新增的地點 `note` 結尾有「🤖 自動找到」
- **節慶**（2026-12-13 起）：第 0 節查 21 天內開始或進行中的節慶；推薦時節慶路線只在推薦期間推、天氣允許就至少放一條；整理懶人包時每個近期節慶（已標路線少於 2 條）至少試一篇節慶文章，寫入時填 `occasions`；核對到日期與場地的節慶活動用 `dating_map_upsert_events('curated', …)` 寫進 🎪 活動（最多 5 筆）。信裡有「🎄 節慶」段落
- **自動懶人包**：每週最多 6 條（2026-12-13 起，只收有主題、有特色的路線，制式「老街＋夜市」不收），一篇讀過全文的行程文章整理成一條，離士林 50 公里內的半日／一日路線；缺的站另計，每條最多新增 4 筆地點、整次合計 20 筆，有一站不合格就整條不寫，最多試 12 篇。
- **🧳 全台收藏**（2026-12-13 起）：近郊懶人包做完後，每週另外收 1–2 趟北北基以外縣市或離島的旅行路線（一日或最多 3 天，多日每天一條、同一個 `trip_key` 用 `auto-縣市英文-YYMMDD`，標題寫「Day N：…」），`tags` 是 `🤖自動整理`＋`🧳全台收藏`。只收進懶人包，**不當週末推薦**（第 2 節只挑 50 公里內的半日／一日）。上限另計：最多 6 筆懶人包、12 筆地點、試 4 篇文章；時間不夠就略過，近郊優先
- **來源記憶**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_guide_articles.sql`）：排程每次試過的文章（收／不收＋原因）寫進 `dating_map_guide_articles`（`url` 唯一），view `dating_map_guide_source_stats` 依網域＋作者算收錄率。下次開頭先讀：收錄率 ≥0.3 的來源約佔一半、每週至少 2 篇新來源、試 3 篇都沒收的來源跳過、試過的網址不再試；也會把舊信「第 4 節試過的文章」補進表。只由排程寫入，網頁不讀`tags` 第一個是「🤖自動整理」，用它查哪些是自動寫的：`select id, title from dating_map_guides where '🤖自動整理' = any(tags)`
- **每日收集懶人包的防呆**（2026-12-16 起，排程 `trig_01G9V6gvguv8GZYV7STLA4bH`，每天 03:17、補跑 13:17，Opus；SQL 在 `supabase/sql/dating_map_guide_collect_check.sql`）：要不要略過由 `dating_map_guide_collect_gate()` 判斷（只有 13:10–13:40 且今天試滿 12 篇才略過，手動執行一律照跑）。`pg_cron` `guide-collect-check`（`0 7 * * *`，台北 15:00）把結果寫進 `dating_map_job_runs`：`guide-collect`（今天試不到 12 篇）、`guide-collect-empty`（連續 3 天收 0 條），再呼叫 `/health-check`，異常才推 LINE 給主人，同一個異常 72 小時只通知一次。週四到週六 08:00–13:00 的來源記憶是每週去哪玩寫的，不算進篇數。店家查證：兩個來源店名地址一致、沒有歇業消息就收，營業時間沒確認要標示。少做白工：view `dating_map_guide_blocked_domains`（30 天內 2 次以上打不開、沒有一篇讀到過）的網站直接跳過，標題一看就是制式路線的不打開，查證從最可能查不到的那一站開始、剩不到 3 站才停。手動重跑後先用 `get_run_log` 看它真的開始收，再回報**完整指示在 `scripts/routines/guide-collect.md`**，排程只寫「讀這個檔並照做」，改檔 push 到 main 就生效，不用改排程。收錄規則（2026-12-16 放寬）：每次讀 12–30 篇；不合格的站拿掉、剩 3 站以上就收並在摘要寫明；門牌只對到附近的標「位置是大概」；一篇清單最多拆 3 條；外縣市接受作者的建議順序。歇業、地址對不上的店仍不放。**導遊標準**（2026-12-17）：每站 `tip` 要寫看什麼、為什麼（補的資料註明來源），第 2 站起 `transit` 沒寫就用座標估步行時間並標「（估計）」，每條至少一站有「📖 景點故事」（排程直接 INSERT `dating_map_place_stories`，`written_by` 是 `routine:guide-collect`），每站 `time_text` 原文沒寫就排 `HH:MM–HH:MM（估計）`（時間要在最前面，海報甘特、吃飯站、`timeConflict` 才解析得到），看什麼／交通／時間做不到就不收；找不到故事出處的照收，`tags` 最後標「📖沒有故事」
- **🧵 Threads 點子**（規格在 `openspec/changes/threads-travel-ideas/`，SQL 在 `supabase/sql/dating_map_threads_posts.sql`）：排程連不到 threads.com，所以由 GitHub Actions `threads-scrape.yml`（三個排程：旅遊每週三、美食每週一都是台北 23:00，活動每週四 18:37，手動跑可選 `topic`；要 repo secret `DATING_MAP_PASSPHRASE`）跑 `uv run scripts/threads_scrape.py`，不登入、從頁面內嵌 JSON 抓關鍵字搜尋與指定帳號的貼文（做法搬自 Kang-Core 的 `services/threads-scraper`），讚數高的另外展開作者自己的串文存進 `thread_text`，經 RPC `dating_map_save_threads_posts` 寫進 `dating_map_threads_posts`（以 `post_id` upsert，90 天沒再抓到就刪）。關鍵字、帳號、門檻在 `scripts/threads_sources.json`（旅遊）與 `threads_sources_food.json`（美食，`--topic food`：`query` 加前綴 `美食:`、展開留言最多的 5 篇，把頁面下方別人的貼文文字接進 `thread_text` 標【相關貼文】（沒登入看不到留言；2026-12-17 的舊資料標成【留言】，其實也是相關貼文），不存帳號；懶人包排程會略過），**關鍵字不能有空格**（未登入搜「台北 一日遊」回 No results，要寫「台北一日遊」），量刻意開小（關鍵字＋帳號每份合計 6 頁、頁與頁隨機等 15–30 秒），**不要調大**：Meta 條款不允許自動抓取，每頁都抓不到時腳本結束碼 2、不寫入。排程第 4 節讀 view `dating_map_threads_ideas`（45 天內、還沒在 `dating_map_guide_articles` 試過的），每次最多試 3 篇，text＋thread_text 當全文，每站仍要第二個來源核對；試過的照來源記憶寫一列（`domain = 'threads.com'`、`author` 是帳號），view 就不再列出。排程段落在 change 的 `schedule-prompt.md`。測試：`uv run python -m unittest scripts/test_threads_scrape.py`
- **🎪 Threads 活動**（2026-12-19 起）：同一個 workflow 每週四 18:37 跑 `--topic events`（`threads_sources_events.json`，`query` 前綴 `活動:`），追蹤 `taipei_gan_ma`、`ocean_magazine_10`、`taipei.selected` 的每週清單。每日收集排程週五、週六照 `guide-collect.md` 4.0c 到官網核對日期場地，最多 8 筆寫進 🎪 活動（`curated`，`external_id` 開頭 `threads-`），不用貼文當出處。要追蹤新帳號就加進 `accounts`（合計最多 6 頁），先用 workflow 的 `dry_run=true` 看內容是不是寫在文字裡：`taipeinet_itaipei` 只有圖片所以沒收。這些活動在網頁與 LINE 卡片標「🧵 Threads 推薦」，網頁活動分頁有同名按鈕只看這些（可疊加類型、票價），LINE 打 `Threads`／`Threads推薦`；判斷只有一份在 `event-rank.ts` `isThreadsPick`（`curated`＋`external_id` 開頭 `threads-`），**前綴不要改**。推薦排序第一頁最多 3 場 Threads（`capThreads`，網頁與 LINE 共用），免得擠掉其他來源。寫活動要用 curl 帶 `x-dating-map-pass`，execute_sql 會回「密碼錯誤」。本機開帳號頁也會 429，只在 Actions 試
- **🍴 Threads 美食挑店**（2026-12-18 起，排程 `trig_016GF13Dc4soLdJdDap3HKWP`，每週二 09:07、補跑 21:07）：讀前一晚抓的 `美食:` 貼文，挑出有寫店名、適合約會慶祝的店，上網查證後寄信給使用者挑，**不寫資料庫、不推 LINE**。完整指示在 `scripts/routines/threads-food.md`，改檔 push 到 main 就生效。使用者說「Threads 美食信，收 1、3」時：讀那封信 → 用 Google 地圖核對地址、電話、公休、歇業 → 照 `supabase/sql/seed_feast_shops.sql` 加列並寫入 `dating_map_feast_shops`
- 雲端環境的網路設定要放行 `api.open-meteo.com`（天氣）、`geocode.arcgis.com`（座標）、`*.supabase.co`（檢查腳本與 LINE 推播）與各來源網站，否則推薦只剩室內、也不會新增地點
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
  - **Service Worker**（`static/adventure-map/sw.js`，scope `/adventure-map/`，`registerOfflineWorker` 註冊後把頁面與已載入的 js／css／字型網址傳給它預先存）：頁面網路優先（5 秒沒回就用存的），`/assets/`、`?v=`、Google 字型存了就用，舊 `?v=` 版本自動清。不存 Supabase、LINE、`/adventure-map/photos/`。資料要密碼，所以只存在 app 這邊，不靠 SW
  - **旅行頁**（`static/adventure-map/tainan-2026/index.html`）：讀到的 html 存一份 `adv-offline-doc-<slug>`，下次連不上或 8 秒沒回就拿出來，上方加一條「現在連不上網」
  - **LINE**：打 `離線行程`／`存行程`／`離線看行程`／`行程文字`（或 `離線行程 12/20` 指定那天）回一則純文字留在聊天室；`出發前檢查` 回覆多一顆「📴 離線行程」
  - 地圖連結要手機先下載 Google 離線地圖；照片、天氣、記帳要網路；第一次要有網路時打開過一次
- **🎒 旅途中首頁**（2026-12-16 起，同一份資料，`offline-core.ts` `tripSteps`／`nextStepIndex`／`arriveChoices`／`tripDayText`）：今天有排行程時照行程站序（補上懶人包同地點的時段、交通、小提醒），只有選好的懶人包就照懶人包站序。下一站＝最後一個今天打過卡的站的下一站；以前就打過卡的地點不能再打（`doneBefore`）
  - **網頁**：`#adv-tripday`（`list.html` hero 下方），`renderAll` 與重存離線版後都重畫（打過卡的狀態以剛讀到的地點為準），「🏁 到了，打卡」走 `markDone(place, today)`，寫的心得就留在 🧭 行程「去過了」＝回憶；過了這天就不顯示。任一人按過「👍 就去這條」就會出現，所以還沒打卡時標題是「今天選好的路線」，打過一站才寫「今天出遊中」（`tripDayStatus`）；「❌ 今天沒去」記成出遊回饋 `skipped`，`plannedLogs` 就不再算那天的計畫。離線版當天也有「👉 下一站」那塊（不能打卡）
  - **LINE**：打 `下一站`／`今天行程`／`今天走到哪`／`走到哪`，按鈕「🏁 到了 某某」＝`{s:'wish',a:'done',id}`（同「去過」打卡）。任何「去過」打卡完的回覆都多一顆「🎒 下一站」
- **🕵️ 寶寶的偏好偵探**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_taste_detective.sql`，規格在 `openspec/changes/taste-detective/`；為解決冷啟動：線上資料少時靠小遊戲主動蒐集線索）：
  - **二選一偵探**（`line-webhook/detective.ts`＋純邏輯 `taste.ts`＋`cards.ts` `duelMessage`）：LINE 打 `二選一`／`偵探遊戲`／`猜猜我喜歡`，一次給兩條對比的懶人包（六個軸寫死：山／城市、室內／戶外、安靜／熱鬧、吃／逛、近／遠、免費／花錢；題庫 `suggest.ts` `fetchGamePool`＝一日／半日、非多日、非離島、非申請或危險路線，除了近／遠盡量出 60 公里內），各一顆「選這個」、底下「都不太想」跳過；5 題一局，線索最少的軸先問（`axisOrder`）。整局狀態編在 postback `td:<局號>:<題號>:<軸佇列>:<贏>:<輸>:<出現過的 id>`（< 300 字元，超過就少記出現過的），不另存進行中的局。按下呼叫 `dating_map_taste_vote`（驗密碼，`person` 取 `LINE_USER_MAP` 身分，同局同題重按覆寫），最後回一段偵探結論（這局選了什麼＋「山系 × 安靜派」人設＋整體最明顯兩項）
  - **每人喜好**（`dating_map_taste_person` view，`security_invoker = true`）：每人 × 16 個 key（9 分類＋3 場景＋`indoor`／`cheap`／`near`／`quiet` 四個正負軸）。合併二選一（贏的特徵 − 輸的，這題的軸 ×1、順帶不同的 ×0.3）、按讚 `liked_by`（想做清單 ×0.8、其他 ×0.5，自己提案的不重複算）、提案 `proposed_by`（×0.7）、回饋 `feedback_by`（`loved +2 / ok +1 / meh -1`）、換一個（×−0.5），再乘半衰期 75 天的衰減；`weight = raw / (abs(raw) + 3)`、`recent`＝30 天內未衰減加總、`evidence`＝各來源 [正向, 負向] 筆數、`person_events`／`confidence = least(1, events / 12)`。懶人包特徵門檻在 SQL 與 `taste.ts` `guideFeatures` 各一份（近＜15 公里、遠＞30 公里，從士林算），改一邊要兩邊一起改
  - **偵探報告**：LINE 打 `寶寶喜歡什麼`／`偏好偵探`（看小黃）或 `我喜歡什麼`（看自己）：前三名特徵附白話線索、📈 最近升溫、🙅 比較不愛、🙈 一個盲點（六軸裡完全沒線索的）、可信度 ★☆☆～★★★；線索未滿 4 條就直說「偵探還不敢下結論」並附「🕵️ 玩二選一」按鈕
  - **推薦加權**：`suggest.ts` 讀小黃的 view（`DETECTIVE_PERSON`），`candidateOrder` 另加 `PERSON_TASTE_BOOST`（0.3，比兩人合計的 `TASTE_BOOST` 小）× `personGuideTaste`，讀不到當 0；線索夠時 `Plan.tasteHint` 在去哪玩卡片多一行「🕵️ 寶寶最近偏好：…（這條有…）」
  - **網頁小卡**：📚 懶人包分頁頂部 `#adv-taste-mount`，只在切到懶人包分頁才讀 view（`supabase.ts` `fetchTastePerson`，5 分鐘內不重讀）並動態載入 `src/apps/adventure-map/taste.ts` `renderTasteCard`；直接 import LINE `taste.ts` 的 `summarize`／`traitLabel`／`evidenceText`／`SOURCE_SHORT`（同一份程式），線索少時提示到 LINE 玩二選一；view 還沒建或讀不到就整張不畫
- **網頁與 LINE 同步**（2026-12-14 起，使用者要求：網頁和 LINE bot 的資訊與演算法都要同步，新功能兩邊都要有）：共用邏輯放 `line-webhook` 底下的純模組（不用 Deno 全域、不用 `npm:`），網頁直接 import，不再各寫一份
  - `ranking.ts`：懶人包排序（`toCandidate`／`candidateScore`／`candidateOrder`、紀念日徽章、想做清單、省錢模式 `THRIFTY_*`、`weekendDates`），LINE `suggest.ts` 與網頁 `pairtaste.ts` `rankGuides`（💞 適合我們排序與卡片徽章）共用
  - `lightup-rules.ts`：點亮台灣縣市、離島徽章、連假、`rankNextCounties`
  - `event-rank.ts`：近期活動分類、標籤規則、`buildEventTaste`／`sortEvents`／`placeExplore`／`eventTasteLine`；網頁活動預設排序 ✨ 推薦與 🙅 沒興趣（`dating_map_event_signal` skip）跟 LINE 一樣
  - 懶人包 ❤️ 喜歡／📌 收藏／👍 就去這條：網頁呼叫跟 LINE 同一組 RPC（`dating_map_outing_react`／`dating_map_outing_pick`），卡片顯示 `dating_map_outing_saved` 誰收藏了；按完打 `line-webhook/web-match`（驗 `x-dating-map-pass`、`x-dating-map-who`，Origin 限 `FORM_ORIGIN`）發「💞 你們都想去」，所以 line-webhook 要部署到含 `/web-match` 的版本網頁才會通知
  - `saved.ts`：「我的收藏」排序 `savedPicks`（自己收藏的在前、各最多 5 條），LINE `daily.ts` re-export，網頁懶人包篩選列「📌 我的收藏」用同一支
  - 🤖 小幫手（2026-12-15 起，`helper.ts`，懶人包分頁 `#adv-helper-mount`，用到才載入）：🏅 附近名店、🩺 行程健檢、📰 旅遊快訊、📔 一年前的今天、🎯 推薦準不準、🔎 回憶。網頁不另算，打 `line-webhook/web-text`（`webAuth` 跟 `/web-match` 同一套檢查），伺服器跑 LINE 同名指令同一支函式回同一段文字；附近名店網頁有給定位就用，否則用 LINE 存的近期位置或士林站（`foodListsText`）。旅遊快訊的 RSS、健檢的 Google 營業時間在瀏覽器拿不到，所以不搬到網頁
  - `ledger-rules.ts`（2026-12-15）：公帳金額規則只有一份：`signedAmount`、`isSelfPaid`（自己付沒核對不算公帳）、`potEffect`、`balanceThrough`、`expensesIn`、`spendByCategory`。LINE `餘額`／`這個月` 與網頁 💰 公帳都 import 它，改規則只改這裡
  - `weather-rules.ts`（2026-12-15）：`RAIN_CHANCE` 60、`RAIN_MM` 2、`isWet`（含大雨／豪雨／颱風特報）、`isWindy`、`AQI_BAD`／`AQI_POOR`。LINE `suggest.ts` re-export、`cwa.ts` 的特報判斷也來自這裡；網頁週末天氣（`occasions.ts`）與行程 ☔ 雨天備案（`rainplan.ts`）用同一支。網頁的氣象署特報打 `line-webhook/web-weather`（`{ spots: [{ date, area }] }` → `{ alerts }`，金鑰只在伺服器），還沒登入就只看降雨機率與雨量
  - 節慶推薦期間只有 `ranking.ts` `occasionActiveOn`（開始前 `lead_days` 天到結束日），標籤字樣 `occasionBadgeText`；網頁 `occasions.ts` `occasionPhase`／`occasionBadge` 直接用它們
  - 🤖 小幫手第二排（2026-12-15）：🗺️ 去哪玩、📅 明天排一天、🧭 順路排路線、🚌 附近交通、🤝 約中間、🎲 幫我選、🕵️ 二選一，加一個跟 LINE 打字一樣的輸入框。打 `line-webhook/web-ask`：`{ text }` 等於在 LINE 打這句、`{ data }` 等於按卡片按鈕、`lat`／`lng` 是網頁定位（先存成近期定位）。伺服器直接呼叫 `onText`／`onPostback`，`replyMessage` 看到 `web:` 開頭的假 replyToken 就把回覆收起來（`webCaptures`），`webview.ts` `toWebReply` 把 Flex 卡片轉成文字＋按鈕，所以網頁的去哪玩一樣看天氣、空品、營業時間。只收 `WEB_ASK_TYPES` 列的指令（記帳、群組、想做清單等不收），卡片按鈕只收二選一、去哪玩／找吃的、抽籤那幾種（`webDataOk`）
  - 檢查：`supabase/functions/line-webhook/sync_test.ts`
- **LINE 五個新功能**（2026-12-15，照片打卡同天依使用者要求拿掉，「打卡 地點」文字指令照舊；change: line-five，檢查 `line-webhook/line_five_test.ts`；網頁兩顆在 Hero 的 `#adv-link-save-btn`／`#adv-nearby-btn`，動態載入 `src/apps/adventure-map/linetools.ts`）
  - **🔗 轉傳就收藏**：文字裡有連結先走 `index.ts` `onLink`（在 `parseText` 之前）。純解析在 `linkparse.ts`（網址分類、Google 地圖網址讀店名與座標 `!3d!4d` 優先、文章／IG 標題轉搜尋字、`decide` 判斷有沒有把握）；`linkshare.ts` 跟隨短網址、讀 og:title（只抓公開網址、400KB 內）、用 Google Places 搜尋（`mapsAccess` 配額）、`withBadges` 配對美食名單徽章、`saveCandidate` 存法：網站已有同一地點（150 公尺內名稱像）就按 ❤️、idea 升成 proposed，沒有就 `dating_map_propose`（status proposed、note 記來源連結）＋❤️＋`dating_map_set_area`。不確定列最多 3 個候選（postback `{"s":"lk",…}`）。網頁打 `line-webhook/link`（`resolve`／`save`，驗證同 `/web-match`），解析與存法只有 LINE 那一份
  - **📋 貼文字變行程**（2026-12-16）：部落格內文、IG 說明、ChatGPT 排的行程整段貼上，拆成地點讓人勾選收藏，不用新的 API。純拆名稱在 `pasteparse.ts`（`extractPlaceNames` 去掉時間、Day、餐別、編號、說明與括號，📍 標的行優先、「」引號優先，箭頭／頓號拆多個，最多 `PASTE_MAX` 12 個；`cleanName` 擋記帳、聊天、縣市名、標題；`looksLikePastedPost` 判斷是不是貼文）；`paste.ts` `resolvePaste` 對網站已有的地點（不查 Google），`savePasted` 存法：已有的走 `linkshare.ts` `keepExisting`（按 ❤️、idea 升 proposed），沒有的用既有 Google Places 配額查（`searchPlaces` ＋ `decideLink` 有把握才存地址，配額用完就停查），查不到只記名稱（note `📋 從貼文拆出來的`）。LINE：打 `拆行程`／`拆地點`／`貼文收藏` 開頭一定走這條；私訊裡沒被其他指令接走、看起來像貼文的多行文字也走這條（群組只認開頭字）；回清單＋quick reply（✅ 全部收藏、📌 一個一個，postback `{"s":"ps",n,r}`），只回覆不推播。網頁 🔗 貼連結／貼文（`linetools.ts` `openLinkSave`）：一個網址走原本連結解析，其他文字打 `/link` 的 `paste`（拆＋對網站）與 `paste-save`（存），勾選清單一列 48px
  - **🔥💸👎 表情投票**（2026-12-16，SQL 在 `supabase/sql/dating_map_place_reactions.sql`：`dating_map_places.reactions` jsonb `{人: fire|pricey|nope}`、RPC `dating_map_set_reaction` 同一個再按一次取消、`dating_map_taste_signals` 加 `emoji` 來源）：❤️ 之外多三個。共用邏輯在 `reactions.ts`（網頁 import）：`reactionScore` 進 `ranking.ts` `candidateScore`（🔥 +0.6、💸 -0.3，省錢模式 -0.5）；👎 的地點不進盲選、去哪玩、一日行程、雨天備案（`rainplan-core.ts`）、附近、找吃的（`food.ts`）、連假規劃（`tripplan-core.ts` 當 risky）、多日懶人包；使用者自己點名的（`findPlace`）照樣找得到。網頁卡片展開有三個 44px 按鈕、行程地圖泡泡也有；💞 適合我們把 👎 排最後並標出來。LINE：`超想去 XX`／`🔥XX`、`太貴 XX`／`💸XX`、`不要 XX`（要空白）／`👎XX`（`parse.ts` 的 `react`），加進清單後也附三顆按鈕（postback `{"s":"rx",r,id}`）。兩人都 🔥（或 ❤️＋🔥）回覆會說「💞 你們都想去」，不另外推播。偏好偵探的 `taste.ts` 把 `emoji` 叫「投表情」
  - **📍 附近有什麼**：LINE 傳位置且沒有待找的吃的時，先回 `nearby.ts` `nearbyText`（3 公里內想做清單、名單美食 2→6 公里、經過的懶人包、附近去過幾個），再附原本的找吃的選單（一次回兩則）；打 `附近有什麼` 用 30 分鐘內定位或請對方分享。網頁用瀏覽器定位＋同一支 `nearbyPicks`
  - **👫 兩人群組**：`group.ts` ＋ `supabase/sql/dating_map_line_group.sql`（RPC `dating_map_set_line_group`，存在 `dating_map_settings` 的 `line_group`）。bot 被拉進群組回說明；群組裡打 `綁定群組`／`解除群組`／`群組狀態`；被踢出自動解除。綁了之後「💞 你們都想去」推一則到群組（`matchMessage` 的 `pair`），推失敗改回私訊。群組和多人聊天室裡所有原本的指令（記帳、`記帳`表單、`餘額`、`這個月`、`復原` 等）照舊回，跟私訊一樣，不要另外擋；只有新加的連結和照片認不出時不出聲。每日推播、雨天照舊私訊
  - **📋 全部功能**（2026-12-19，change `feature-menu`）：所有功能的按鈕清單只有一份 `line-webhook/menu.ts`（純模組，網頁 🤖 小幫手也 import）。**在 `parse.ts` 加新指令時要一起加一項**，`menu_test.ts` 會擋漏掉的。LINE 打 `全部功能`／`選單`／`說明`／`怎麼用`，或按每則回覆下方的「📋 全部功能」，回左右滑的分組卡片（`menu-cards.ts`，carousel 上限 50 KB）；黃底的要補內容（`fill`）：手機用 `fillInText` 打開鍵盤帶好開頭，電腦版 LINE 不支援，所以同時回範例與可直接按的句子（🔎 回憶列最近去過的地點）。私訊看不懂會回一句話加按鈕，群組與多人聊天室不出聲。提醒那幾顆只有主人私訊看得到。網頁只放標 `web`（類型要在 `WEB_ASK_TYPES`）或 `webText` 的，`words` 是可點著接進輸入框的詞
  - **圖文選單**：`richmenu.ts` 十二格 4 欄×3 列（2026-12-19 起）：原本 OA Manager 的記帳選單六格（記一筆、帳本開 LIFF，餘額、復原、去哪玩、找吃的）加附近有什麼、最近活動、我的收藏、今天行程、開破關地圖、全部功能；圖在 `static/adventure-map/line/richmenu.png`（2500×1686，用 `uv run scripts/build-richmenu.py` 產生，格子順序要跟 `cells()` 一致）。**用 API 設的預設選單會蓋掉 OA Manager 手動設的選單**，所以原本的按鈕一定要放進 `cells()`，改按鈕時兩邊都要想到。`POST line-webhook/richmenu`（`x-reminder-key`）預設只驗證；`{"apply":true,"ref":"<commit>"}` 建立、上傳、設成預設並刪掉其他 `poguan-main-*` 舊選單；`{"remove":true}` 拿掉 API 預設，退回 OA Manager 那個。圖文選單只出現在私訊
- **「換一個」**：LINE 打 `去哪玩`／`明天去哪玩`／`週末去哪玩`／`這週末去哪玩`／`這週去哪玩`／`換一個`／`室內的`／`週末室內的`／`近一點`／`遠一點`／`動態的`／`靜態的`（整句相符才算），或按卡片按鈕，由 `line-webhook/suggest.ts` 即時從懶人包挑一條（預設看明天白天天氣與營業時間；週末指令、推播卡片或在「挑類型」切換則看這週末），`cards.ts` 排成 LINE 卡片（Flex），`outing.ts` 串流程。**起點**：一日推薦以 30 分鐘內 LINE 定位（沿用找吃的存的定位，不另存）為起點，卡片顯示「離目前位置約 N 公里」；沒有定位用士林，附近 50 公里（`DAY_TRIP_KM`）沒有路線也退回士林並加註說明；距離輕微影響抽樣順序（`DISTANCE_PENALTY` 0.3，50 公里扣 0.3，`far` 不扣）；**抽樣是加權隨機**（`candidateScore` 加總各項加減分，`weightedKey` 以權重 e^分數 抽，加分只提高機率、不保證第一，規格在 `openspec/changes/outing-suggest-variety/`）；**最近推過的降權**：讀發話者 7 天內的 `dating_map_outing_log`（去哪玩、換一個、每週推播），今天推過扣 2.5、逐日遞減到 7 天不扣，讀不到照常推；下雨備用的室內路線從室內為主的裡隨機挑；每週推播與多日行程固定從士林。動態＝山、步道、`diy`；靜態＝逛展、咖啡、散步。不推薦的路線用 `NOT_CASUAL` 關鍵字排除（申請入山、攀岩、拉繩、溯溪），新寫懶人包時這類字眼要寫進摘要或站點說明。**節慶**：`suggest.ts` 讀 `dating_map_occasions`，標了節慶的路線只在目標日期落在推薦期間才進候選（這時不看季節，2 月賞櫻才推得出來），排序加 `OCCASION_BOOST`（1.5，大於想做清單的 1）；卡片標題上方標「🎄 聖誕限定」「🌸 櫻花季」（`Plan.badges`，每週推播的 `planFor` 也有）；讀不到節慶表時有標節慶的路線全部不推
- **「找吃的」**：卡片 🍴 按鈕找行程最後一站附近；日常改以 LINE 當下定位為中心（`food.ts`，不限台灣座標，出國也能用）。定位暫存於 `dating_map_line_food_state`（RLS 開啟，走 `dating_map_line_set_location`／`dating_map_line_get_location`／`dating_map_line_get_all_locations`／`dating_map_line_set_pending_food`，SQL 在 `supabase/sql/dating_map_line_food_state.sql`）：打 `找吃的` 會附原生 `📍 分享目前位置` Quick Reply（30 分鐘內有定位會一併提供沿用選項、`🤝 兩人中間`、`🎲 隨便盲抽` 與 `🏠 士林站附近` 備援）；直接傳 LINE 位置訊息就回「想吃什麼？」選單或直接接續 5 分鐘內待找意圖（找吃的／兩人中間／美食盲抽）；直接打 `咖啡廳`／`火鍋`／`中式`／`西式`／`日式`／`燒肉`／`甜點`（可加前綴或後綴價位如 `平價火鍋`、`中價咖啡廳`、`偏高燒肉`）時，30 分鐘內有定位直接查，否則先問定位（待找意圖以精簡編碼暫存於 `pending_kind`，最長 16 字）。Google 即時找、一次 5 家，每家顯示 Google 人均價位（`priceRange` 優先，否則 `priceLevel`），結果卡片附 `💰 價位` 按鈕切換不限／平價／中價／偏高（走 Google `priceLevels`，不增計費等級）；同時融合 `dating_map_places`（標 `⭐ 你們存過的`）與 Google Maps 個人收藏表 `dating_map_google_saved`（SQL 在 `supabase/sql/dating_map_google_saved.sql`，標 `📌 Google 收藏・清單名`；沒進 Google 前 20 名的近距離同類收藏最多主動補查 3 家營業時間納入候選，用 `uv run scripts/import-google-saved.py` 匯入／同步）；只推薦，不寫進願望清單
- **美食名單（米其林、必比登、黃仁勳吃過、500碗／500盤／500甜）**：一家店一列 `dating_map_food_shops`、每份名單每一屆一列 `dating_map_food_awards`（SQL 在 `supabase/sql/dating_map_food_lists.sql`），不寫進 `dating_map_places`（幾千家會塞爆願望清單）。讀取用 view `dating_map_food_list_spots`（徽章、名單、最新招牌菜、`rank` 越有名越高）與 `dating_map_food_list_near(lat, lng, 公尺, 筆數)`；寫入只走 `dating_map_save_food_lists(密碼, 店家陣列)`（以 `shop_key` 更新，舊屆不刪），匯入後跑 `dating_map_food_link_places(密碼)` 把就是願望清單地點的店連上 `place_id`。**更新資料**：Actions「美食名單抓取」把 jacksu.tw 六份名單原始 JSON 存到 `food-lists-raw` 分支，「美食名單補抓」補黃仁勳名單（只在地圖資訊框裡）與米其林反查地址到 `food-lists-raw-2`，再 `python3 scripts/food_lists_build.py --raw … --raw2 … --kh … --out …` 合併去重成匯入檔（店名去括號與分店字後相同或互相包含，且 300 公尺內或地址相同算同一家）。**LINE**：`foodlists.ts` 讀 view；「找吃的」把同類名單店併進候選並排前面（`listBoost`，卡片標 🏅 徽章，最多補 2 家 Google 沒列到的）；Google 查詢失敗時改回附近名單店；打 `附近名店`／`名店`／`名單美食`／`米其林`／`必比登`／`500碗` 等（`parse.ts` 的 `food_lists`）直接列定位附近的名單店；懶人包 📖 詳細與一日行程每站附 800 公尺內最有名的一家（`🍜 附近名單`）
- **名單合併規則**（`scripts/food_lists_build.py`，2026-12-17 起）：同地址**還要店名對得上**（相同、互相包含或列在 `SAME_SHOP` 別名）才算同一家；以前只看地址，飯店裡的餐廳會併在一起、星級掛錯店。名單沒寫料理類型的米其林店從 `scripts/michelin_cuisine.json` 補（每筆要有 https 來源，沒有就停；米其林官網 robots.txt 禁止自動讀取，不爬）。匯入 RPC 不會用空值蓋掉舊值、也不刪舊名單項，改合併規則後要另外比對清理（做法見 `supabase/sql/fix_food_list_merge.sql`）。測試 `uv run python -m unittest scripts/test_food_lists_build.py`
- **🥂 吃大餐**（原名過節大餐，2026-12-17 起，規格在 `openspec/changes/feast-restaurants/`，SQL 在 `supabase/sql/dating_map_feast.sql`）：預設平常日（不看公休、每家寫固定公休日），過節再挑日子；類型 10 種、每人預算可換，**符合的店一次列完，不分頁**（LINE 回兩則：前 11 家卡片＋其他清單）。規則只有一份 `line-webhook/feast-rules.ts`，網頁 `feast.ts`（hero `#adv-feast-btn`，動態載入）與 LINE `feast.ts`（整句 `吃大餐`／`平日大餐`／`約會餐廳`／`過節大餐`／`節日大餐`／`慶生餐廳`／`生日大餐`／`約會大餐`，「找吃的」選單也有一顆；postback `{"s":"ft",o,k,b}`，`o:"-"`＝平常日）都 import。不用 Google 配額、不推播 LINE
  - **精選店** `dating_map_feast_shops`（只有帶密碼的 SELECT，網頁不能寫）：加店照 `supabase/sql/seed_feast_shops.sql` 加一列，先用 Google 地圖核對地址、電話、公休、歇業；`google_place_id` 唯一、`sources` 1–5 筆 https、`reason` 80 字內只寫來源有的；**價格來源沒寫就兩欄都 null，不估**；`closed_weekdays` 0 是週日，null＝沒確認、空陣列＝沒有固定公休。歇業設 `hidden = true`。Threads 貼文由 `threads-scrape.yml` 每週抓，美食那份存成 `query` 開頭 `美食:`，店名要先用 Google 地圖核對再加；本機直接開搜尋頁會回 429，不要硬試。現有的 Threads 口碑來自有整理的公開報導，`buzz` 寫「Threads 網友大推，○○整理」
  - 精選在前，後面接雙北基隆的米其林名單店（`feastKindsOf` 依店名與 `cuisine` 分類，2026-12-18 起多 `chinese` 中餐・粵菜、`taiwanese` 台菜；對不到類型的只在「✨ 都可以」列，`kinds` 是空陣列，小吃、麵食不列；SQL `supabase/sql/dating_map_feast_kinds_more.sql`）；兩邊都有的只留精選那筆加徽章。那天固定公休的拿掉並寫出店名
  - **回饋與排序**（2026-12-18 起，change `feast-learning`，SQL 在 `supabase/sql/dating_map_feast_feedback.sql`，要先跑 SQL 再部署）：每人每家一個狀態 🔥 想吃／😋 好吃／😐 普通／👎 不要，再按一次取消，存 `dating_map_feast_reactions`（`shop_key` 是 `g:<google_place_id>` 或 `m:<名單店 id>`，寫入走 RPC `dating_map_feast_react`）。類型喜好只在 view `dating_map_feast_taste` 算；排序是 `feast-rules.ts` `learnOrder`：直接按過的優先、再看類型，每 5 家留 1 家「🧭 換換口味」，任一人 👎 就不列（`hidden`，網頁最下面可改回）。沒有回饋或讀不到時就是原本順序。**刻意不寫進 `dating_map_taste_signals`**，免得去哪玩一直推吃的。網頁按完順序不動，換條件或重開才重排；LINE 按鈕 `{"s":"fr",k,r}`，第一則卡片超過 48 KB 會自動少放幾張、移到清單
  - **生日、紀念日**存 `dating_map_settings` 的 `feast_dates`（`[{key,label,md}]`，RPC `dating_map_save_feast_dates`），兩個人都看得到；**真實日期不要寫進 repo**。節日只取 `dating_map_occasions` 的 `xmas`／`newyear`／`valentine`
  - 前 21 天首頁顯示可關閉的訂位提醒 `#adv-feast-remind`（`bookingReminder`），關掉的記在 localStorage `adv-feast-dismissed`（`鍵:日期`，明年會再出現）。測試 `line-webhook/feast_test.ts`
- **找吃的看時間、分餐別、點名單（網頁與 LINE 同一套）**：共用規則在 `line-webhook/foodrules.ts`（不能 import 任何東西，網頁 `foodfinder.ts` 直接相對路徑 import；網頁 tsc 是 es2020，別用 `Object.hasOwn`）。`resolveWhen` 決定拿哪個時間比（沒選餐別＝現在；選了晚一點的餐別看那一餐代表時間，已過就看明天；凌晨算前一晚宵夜），`openFit` 判斷那個時間有沒有開：還沒開、剩不到 30 分鐘打烊、公休都不推，剩不到 75 分鐘標快打烊排後面，Google 沒營業時間的排最後。餐別按鈕（早餐／午餐／下午茶／晚餐／宵夜）在選單第一列，料理種類照餐別排序；文字 `早餐`／`晚餐去哪吃`／`去哪吃` → `food_ask`（帶餐別），`午餐吃什麼` → 該餐盲抽；`米其林`／`必比登`／`500碗`／`500盤`／`500甜`／`黃仁勳` → `food_list`，只列那份名單在那個時間有開的店（名單店的 Google 地點與營業時間快取在 `dating_map_food_shop_google`，SQL 在 `supabase/sql/dating_map_food_shop_google.sql`，找到的 30 天、找不到的 14 天重查，每次最多補查 6 家）。`附近名店` 仍是不看營業時間的總表。`pending_kind` 餐別用一碼 `@b/@l/@t/@d/@n`（`breakfast`、`night` 跟料理種類撞名）。網頁 hero「🍴 現在去哪吃？」呼叫 `line-webhook/web-food`（驗證同 `/web-match`），每家店名直接連 Google 地圖，名單附整理頁連結
  - **🏅 專家說好吃的**（2026-12-16 起）：找吃的選單的名單只剩一顆 `🏅 專家說好吃的`，代號 `expert`（`foodrules.ts` `ListPick`／`EXPERT`／`listInfo`，`fetchListed` 遇到 `expert` 不篩名單），六份名單一起找那個時間有開的；結果卡片「🏅 只看一份名單」開原本的 `listMenu`（最上面多一顆六份一起）。文字 `專家推薦`／`專家說好吃的`／`專家名單`／`名單推薦` 同 `food_list`，`米其林` 等原本指令照舊。網頁 🍴 一樣只有一顆專家 chip，六份收在「只看一份名單」裡
  - **🏅 附近也有專家說好吃的**：一般找吃的（`findFood`）結果多 `nearListed`：已查到的名單店裡 1 公里內（`NEAR_LIST_KM`）、這頁沒列到的最多 3 家（`NEAR_LIST_MAX`），同類先、名氣高先（`pickNearListed`）。只讀 `dating_map_food_shop_google` 快取，不另外花 Google 額度：快取說沒開的不列，沒查過的照列但不寫營業時間。LINE 卡片最下面一段、盲抽卡片一行、網頁 `/web-food` 回 `nearListed` 同一份。只放在回覆裡，不主動推播
  - **📍 找兩人中間點吃飯**（`food.ts` `getRecentLocations`／`computeMidpoint`，規格在 `openspec/changes/line-mid-and-picker/`）：打 `約中間`／`找中間`／`中間點`／`中間吃什麼` 或帶分類／價位（如 `中間吃火鍋`、`中間平價火鍋`、`中間隨便吃`），查詢 60 分鐘內雙方最新定位（`dating_map_line_get_all_locations`）；兩人皆有定位且相距 <= 100 公里時算地理中點，顯示雙方位置、各自距離與中點 Google 地圖連結，直接複用 `findFood()`；缺誰定位就明確提示並暫存 `pending_kind`（`m`/`mr` 前綴），第二人傳定位後自動接續
  - **🎲 選擇困難終結者**（`line-webhook/pick.ts`）：① **自訂選項轉盤**：`抽 拉麵 咖哩 壽司`、`抽 火鍋、燒肉`、`幫我選 A / B` 或 `A 還是 B`（結尾是金額的空白句如 `抽 扭蛋 100` 留給記帳），無狀態 Postback（強制 <= 280 字元保護）支援不重複「不想這個，重抽」與抽完重轉，抽中食物關鍵字附「🍴 找附近…」彩蛋按鈕；② **附近美食單家盲抽**：`隨便吃`／`吃什麼`／`午餐吃什麼`／`晚餐吃什麼`（支援價位／分類／中間點組合如 `平價隨便吃`、`隨便吃火鍋`、`中間隨便吃`），依台北時段加權挑類並從前 5 強隨機抽 1 家以大卡片呈現，附「📍 導航去這家」、「🔄 換一家」、「📋 看附近 5 家」、「🎲 換種料理」／「💰 換價位」
- **📝 一起想做清單**（`line-webhook/wish.ts`）：就是網站的「提案中」（`proposed`）＋已排進行程的（`confirmed`），**沒有另開資料表**，寫入走網頁同一組 RPC。LINE 打 `想去 XX`／`想做 XX` → 名稱比對 `dating_map_places`：對到一筆就改成 `proposed`、按讚的人記成傳訊息的人（`LINE_USER_MAP` 的名字要跟網頁 `IDENTITIES` 一樣）；對到多筆給候選按鈕；網站上沒有的先問一聲再用 `dating_map_propose` 新增（無座標、依名稱猜分類、`note` 標「📱 從 LINE 加的」）。`去過 XX`／`打卡 XX` → `done`＋`visit_date` 今天，連結的成就跟網頁同規則自動解鎖並回報；`不想去 XX` → `dating_map_reset_to_idea`。`想做清單`／`清單` 列出清單。結尾是金額的（`想去 淡水 300`）照舊當記帳
  - **去哪玩跟清單連動**：`suggest.ts` 讀各站 `status`，有清單地點的路線排序加 `WISH_BOOST`（一定先查天氣、同樣適合先推），卡片標「📝 想做清單」；每站都 `done` 的路線不推、部分去過的往後放並標「🏁 去過」；雨天備案也跳過去過的。第一次推薦時卡片底下列出清單裡這次沒排到的（沒有現成路線或天氣不合）
- **入口跟「記一筆」放在一起**：記一筆頁面（`static/adventure-map/line-ledger/`）上方有「💰 記帳／🗺️ 去哪玩／🍴 找吃的」三個分頁，「🍴 找吃的」可切換 `📍 目前位置`（僅切到此分頁才向瀏覽器要定位）、`🤝 兩人中間` 或 `🏠 士林站`，並可選價位（`✨ 不限`／`💵 平價`／`💰 中價`／`🥂 偏高`），食物清單包含 7 類與 `🎲 隨便盲抽`；選食物時先呼叫 `/liff` `action: "location"` 暫存座標再用 `liff.sendMessages` 送文字指令觸發 bot 回卡片；文字回覆下方另有「🗺️ 去哪玩」「🍴 找吃的」兩顆 Quick Reply（`index.ts` `withEntryButtons`，卡片與選單不加）。頁面 `IDEAS` 的 `text` 要與 `parse.ts` 的 `COMMANDS` 一字不差，否則 bot 不會回應
  - 私訊底部的圖文選單：原本在 LINE Official Account Manager 手動設定（記一筆／去哪玩／找吃的／帳本／餘額／復原）；2026-12-15 起改用 `richmenu.ts` 的 API 選單（含這六格），API 預設會蓋過 OA Manager 那個。改指令文字時選單也要一起改
- **營業時間**：`line-webhook/hours.ts` 回覆前即時查 Google Places（secret `GOOGLE_MAPS_API_KEY`，存在舊專案），歇業或公休就換一條。名稱＋距離都對得上才採用，對不上寫沒查到。每月上限 800 次由 RPC `dating_map_take_maps_quota` 計（表 `dating_map_maps_usage`，免費額度 1,000）；**Google 專案另外設了每天 100 次**（台灣時間下午 4 點重置，夏令時間 3 點），一次推薦約用 3–10 次，拿真金鑰連續測試會把當天的用光，測試請用假回應。沒金鑰或額度用完照常推薦，但會寫明沒確認
- 網頁入口：願望清單最上面「🤖 最近幫你找到的」（`ui.ts` `renderAutoFound`，`#adv-idea-recent`），靠 `note` 裡的「🤖 自動找到」辨認，最新 6 筆、標加入日期，跟著搜尋與篩選；改排程的標記文字要同步改 `AUTO_FOUND_MARK`
- LINE 推播走 `line-webhook/push`：`POST {"to":["阿康"],"text":"…","picks":[{"guide":48,"date":"YYYY-MM-DD","why":"80 字內，可省略"}],"includeEvents":true,"dryRun":true}`，header `x-dating-map-pass`；收件人只能是 `LINE_USER_MAP` 裡的名字，目前只傳阿康。`picks`（1–5 個，沒有就整欄省略）在文字後面接可左右滑的卡片；`includeEvents: true` 會另附一則本週末精選與即將結束的活動 Carousel；`dryRun` 不送出，只請 LINE 驗格式並回報哪幾站沒開與附帶活動。**LINE 那則自己就要讀得完整**，不叫人去看 Gmail 或網頁：站序、營業時間、地圖在卡片，交通與花費在「📖 詳細」，文字只寫結論、天氣、非懶人包的推薦與新地點

**🍴 吃飯站**（2026-12-16 起，規格在 `openspec/changes/guide-meal-stops/`）：懶人包沒排吃的時，推薦或展開當下在適合的兩站之間插一家自己美食資料庫裡的店，不改懶人包資料、不寫進行程。
- 規則與文字只有一份在 `line-webhook/mealstop.ts`（純模組，網頁直接 import）：`planMealSlots` 決定插在哪，有 2 站以上 `HH:MM` 就看 12:00／18:00（走到 16:30 以後才有晚餐），沒寫時間就放正中間的空檔，那裡沒店改看離中間兩格內的；有 `food` 站或文字提到午餐、晚餐、夜市等就不插
- 選店在 `mealdb.ts`：前後兩站 800 公尺內，確定那餐有開的先，同樣條件下存過的（`dating_map_places` food、Google 收藏）先於名單；👎、咖啡甜點、確定沒開的不要。**Google 收藏裡只在「500碗／米其林…」匯入清單的算名單，不是自己存的**；收藏只有 `any_food` 沒有料理種類的不算餐廳（旅行清單混有景點）
- LINE 在 `planBubble`（去哪玩、每日與每週推播），每張卡最多多查 3 次 Google（`MEAL_LOOKUPS`）；網頁展開懶人包才打 `line-webhook/web-meal`，只用營業時間快取、不查 Google。多日行程卡與 📖 詳細沒有。測試 `mealstop_test.ts`
- 本機沒有 deno，用 `npx -y deno test --no-lock --node-modules-dir=none --allow-env .`（在 `supabase/functions/line-webhook/` 下）跑測試，`deno check` 也加同樣參數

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

**旅行成就**（「🏆 成就」分頁，清單改編自 [ivanusto/taiwan-travel-achievement-list](https://github.com/ivanusto/taiwan-travel-achievement-list)，MIT）：

| 資料表 | 內容 |
| --- | --- |
| `dating_map_achievements` | 一項成就：`category`（`nature` 自然／`photo` 攝影／`festival` 祭典／`island` 離島）、`title`、`emoji`、`difficulty` 1–5、`when_text`（何時去）、手動解鎖紀錄 `done_date` / `done_by` / `done_note` |
| `dating_map_achievement_places` | 成就 ↔ 地點多對多連結（`achievement_id`, `place_id`） |

- **解鎖規則（前端 `achievementUnlock` 判斷）**：`done_date` 有值（手動打勾），**或**任一連結地點 `status = 'done'`；所以地點標記「已去過」會自動解鎖成就，祭典這類沒有固定地點的只能手動
- 前端寫入走三支 RPC：`dating_map_set_achievement` 手動解鎖（`p_done=false` 清除手動紀錄）；`dating_map_save_achievement`（`saveAchievement`，`p_id` 為 `null` 時新增）存名稱、分類、emoji、難度、何時去、說明，並把連結地點**整組換成** `p_place_ids`；`dating_map_delete_achievement`（`deleteAchievement`）刪除成就，連結由 `ON DELETE CASCADE` 跟著刪，地點不動
- 入口：「🎯 挑戰中」標題右側「＋ 新增成就」，以及每張成就卡片的「✏️ 修改／🗑️ 刪除」（成就牆也有）；表單是 `ui.ts` `openAchievementModal`，連結地點用名稱搜尋挑選
- 分類徽章門檻定義在 `data.ts` 的 `ACHIEVEMENT_CATEGORY`，稱號在 `ACHIEVEMENT_BOOKS`；新增成就分類要同時改這裡與資料表的 CHECK 約束
- **兩本冊子**（成就分頁頂部切換鈕，上次看的記在 localStorage `adv-ach-book`）：🧭 旅行成就＝`nature` / `photo` / `festival` / `island`；💑 一起的 100 件事＝`outing` 出走、`eat` 吃吃喝喝、`words` 書與文字、`music` 音樂、`play` 玩樂體驗、`talk` 心裡話、`quirky` 小怪點子（2026-10-26 匯入，`sort_order` ＝清單編號 1–100）。同一張表、同一套解鎖／成就牆／照片，分類的 `book` 欄位決定放哪本；稱號、進度、徽章各冊各算，分頁按鈕的數字是兩冊合計。100 件事的待完成清單照 `sort_order` 排，不比難度
- 100 件事只連結能一對一對上的地點（陽明山、擎天崗、九份老街、國家圖書館、美術館、花市、桌遊店、保齡球館…），「淡水看夕陽」這種去了不等於做到的不連結，靠手動打勾
- **🏮 點亮台灣**（2026-12-13 起，成就分頁第三本冊子，`lightup.ts` 用到才載入；規則與常數只有一份，在 `line-webhook/lightup-rules.ts`（純模組，網頁 `lightup.ts` 與 LINE `lightup.ts` 都 import）；規格在 `openspec/changes/county-light-up/`）：22 縣市＋離島徽章（小琉球＝`屏東縣琉球鄉`、綠島、蘭嶼，依 `area` 開頭判斷，亮了所屬縣市也亮）。**亮不亮不存結果**，每次由五種證據算：`done` 地點、出發日已到的旅行（`dating_map_docs.area_prefix`＋`date_text` 開頭的 `YYYY/M/D`）、連到地點或旅行的支出（旅行出發前先訂的不算）、已解鎖成就的連結地點、手動章；縣市取 `area` 前三字、臺→台。手動章存 `dating_map_county_stamps`（`county` 主鍵，SQL 在 `supabase/sql/dating_map_county_stamps.sql`，寫入走 `dating_map_stamp_county`／`dating_map_unstamp_county`，蓋章人由 `x-dating-map-who` 記），**表不存在時前端與 LINE 當沒有手動章照常計算**。畫面：燈籠色（`--adv-lantern`／`--adv-lantern-l`）縣市地圖、「已點亮 N／22」、離島徽章、集章冊；點縣市開集章卡（第一次點亮日、怎麼亮的、蓋章需按兩下確認、撤銷手動章走確認框）。台北市是住的地方，不進建議但可直接蓋章
- **🧩 下一塊拼圖**（`suggestNext`）：未點亮縣市（台北市除外）排前 3，分數＝`2×log2(1+懶人包數)`（同 `trip_key` 算一個）＋`1.2×`當季比例＋相鄰已點亮 1＋天數配得上連假 0.8／配不上 −1.5＋東北季風季（10–3 月）澎湖、馬祖 −1.5−離士林每 250 公里 1；「📚 看這裡的懶人包」打開懶人包地圖選並選好縣市。時間：當天來回／兩天一夜配最近週末（若國定連假更早就配連假），三天以上配下一個國定連假；連假表是 `data.ts` `TAIWAN_LONG_WEEKENDS` 與 LINE `LONG_WEEKENDS`（人事行政總處 116 年辦公日曆表的 9 個連假，官網檔案拒絕自動讀取，取自引述公告的新聞並核對星期；**每年公告新日曆表後兩處一起補**，用完就只配週末）
- **LINE `點亮`**／`點亮地圖`／`點亮台灣`／`還沒去過哪`（整句相符）：回進度條、已點亮／還沒去的縣市、離島徽章與第一名建議，按鈕是那裡 1–2 條懶人包的「📖 詳細」（當季優先、多日只放第一天）；只讀不寫
- **📊 探索雷達與等級卡**（2026-12-16 起，成就分頁最上面 `#adv-explore-mount`，三本冊子都看得到；`explore.ts` 由 `lightup.ts` 轉出、跟點亮台灣同一個分包）：規則只有一份在 `line-webhook/explore-rules.ts`（網頁與 LINE `explore.ts` 都 import）。10 類＝7 種地點分類（`food`／`cafe`／`shop`／`walk`／`museum`／`diy`／`scenery`，只算 `status = 'done'`，滿分 30／15／15／15／15／15／20）＋縣市足跡（點亮的縣市／22）＋離島（澎湖、金門、馬祖、小琉球、綠島、蘭嶼／6）＋成就挑戰（兩本冊子已解鎖／全部）；探索度＝√(數量÷滿分) 封頂 100%。點數＝去過地點 1、縣市 3、離島 5（澎金馬另外也算縣市）、成就 2；等級門檻 `EXPLORE_LEVELS`（0／10／30／60／100／160／250）。風格＝探索度最高那類（7 類以上 ≥50% 是 🌈 全能型），最快補強＝最低那類（離島只在其他都滿時建議）。縣市與離島用點亮台灣的證據：網頁 `computeLights` → `litKeys`，LINE `lightup.ts` `lightEvidence`（`lightUpView` 也改用它）。「🖼️ 存成分享圖」畫 1080×1350 canvas，走 `poster.ts` `exportPng`。LINE `探索`／`探索等級`／`探索雷達`／`雷達圖`／`等級卡`／`我們幾級`：Flex 卡片用長條顯示同樣的 10 類數字，按鈕「📊 看雷達圖・存成圖」開 `?tab=explore`（網頁切到成就分頁、展開等級卡並捲過去）。檢查：`line-webhook/explore_test.ts`

**旅行介紹頁**（「✈️ 旅行」分頁，一趟一張卡片）存在 `dating_map_docs`：

| 欄位 | 內容 |
| --- | --- |
| `slug` | 主鍵，也是網址 `/adventure-map/<slug>/` |
| `title` / `date_text` / `summary` / `emoji` / `tags` / `sort_order` | 卡片顯示用 |
| `area_prefix` | 行程地圖顯示 `dating_map_places.area` 以此開頭的地點（例如 `台南市`）；`null` 就不出現地圖按鈕 |
| `html` | 完整介紹頁 HTML（含自己的 `<style>`／`<script>`），只在 slug 頁讀取，卡片不讀 |

- **讀取要密碼**：RLS 與其他 `dating_map_*` 表相同。`static/adventure-map/<slug>/index.html` 只是載入頁，**本身不含行程資料**；它沿用 localStorage `dating_map_passphrase`，以 `x-dating-map-pass` 讀出 `html` 後用 `document.write` 換掉整頁。**不要把行程 HTML 直接放進 `static/`**：那是公開檔，密碼擋不到，裡面有飯店和日期
- **網頁可新增／修改旅行卡片**（「✈️ 旅行」標題列「＋ 新增旅行」、卡片「✏️ 修改」，`ui.ts` `openTripModal`）：走 RPC `dating_map_save_doc`（`saveTrip`，`p_slug` 為 `null` 時新增，slug 自動產生成 `trip-YYMMDD-xxxx`），只存卡片欄位與 `area_prefix`，`html` 存空字串。`has_html`（generated 欄位）為 false 時卡片顯示「📝 介紹頁還沒寫」、沒有「📖 完整行程」，才有「🗑️ 刪除」（`dating_map_delete_doc` 會拒絕刪已有 `html` 的旅行）
- 補介紹頁：用 SQL 寫入該列的 `html`（沿用網頁產生的 slug），再把 `static/adventure-map/tainan-2026/` 複製成同名 slug 資料夾（載入頁從網址最後一段取 slug，不用改內容）；沒複製資料夾，「📖 完整行程」會 404
- **每趟旅行都有「📄 存 PDF／📝 文字檔」**（方便傳給別人或其他 AI）：`static/adventure-map/trip-export.js`，由載入頁在 `html` 後面引入，所以複製載入頁就自動有，**不用改資料庫的 `html`**。按鈕插在 `.topbar` 的夜間按鈕前（沒有 `.topbar` 就浮在右下角）；PDF 走瀏覽器列印，列印前自動切淺色、示意地圖切「全部」並跳過繪製動畫，每天換頁；文字檔是從 `.wrap` 轉出的 Markdown（含 Google 地圖連結與附近清單）。新旅行的 `html` 沿用 `.topbar` / `.seg button[data-day="0"]` / `#trip-map .route` 這些 class，匯出才會完整
- 行程地圖（卡片「🗺️ 行程地圖」，`tripmap.ts`）以這趟懶人包各站為中心：行程站＝`source_url` 等於 `/adventure-map/<slug>/` 的懶人包（依 `sort_order` 第幾條＝Day 幾），每天一色、依站序編號並畫有箭頭的路線，「▶ 播放路線」逐段畫出並跳出各站資訊卡；點行程站看 500 公尺內的「🍴 吃的／👀 可以逛的」；圖層分 ⭐ 行程站（含住宿）／🍴 food・cafe／👀 museum・walk・shop・diy・scenery；「📍 我在哪」用瀏覽器定位。時段取懶人包 `time_text`，沒寫就沿用前一站。老城區靠太近的編號會在畫面上自動左右攤開（改 marker 的 `margin-left`，不是內層 transform，否則點擊範圍不跟著移）。所以這趟的懶人包要填這個 `source_url`（卡片上會顯示成「🔗 原文」），沒填就只剩全區地點、沒有距離
- 地圖上按「❤️ 想去」走原本的 `dating_map_toggle_like`，跟清單卡片的按讚是同一個欄位 `liked_by`
- **介紹頁每一站的「🍴 附近吃的／👀 附近可以逛的」**：`html` 裡每站 `<h3>` 後面放 `<div class="near" data-near="地點id,…">`（沒有地點的站，例如飯店，用 `data-near-latlng="lat,lng"`），頁尾 `<script src="/adventure-map/trip-near.js" defer>`。`static/adventure-map/trip-near.js` 用同一組密碼即時讀 `dating_map_places`，分兩組列出 500 公尺內的 `food` / `cafe`，以及 `museum` / `walk` / `shop` / `diy` / `scenery`（排除行程站與帶 `data-place-id` 的備案）；吃的沒有就提示最近一家（3 公里內），逛的沒有就不顯示。改 `html` 時別把這些 placeholder 弄掉；用 SQL `replace()` 前先確認目標字串只出現一次
- **備案框**（每站的 `<div class="alt">`）：手寫推薦的店／景點，每個 `<li data-place-id="地點id">`。**只要在當天行程附近就列，不要因營業時間跟行程對不上就移到「下次再去」**，在說明裡標清楚幾點關、晚上是否已關，讓兩人當天自己換
- **新增旅行、排行程、寫介紹頁一律先調用 `trip-planner-picturebook` skill**（2026-11-15 起，`~/.claude/skills/trip-planner-picturebook/`；整段流程與其他旅遊 skill 的分工見下方「旅遊 skill 怎麼選」）：收資料清單、防歇業查證、今天模式＋天氣（每趟必做）、桌面／手機截圖閘門都在裡面；放進破關地圖時仍守本節的 `dating_map_docs`／密碼／class 規則，版面以下方台南為底
- **台南這趟的版面＝之後每趟旅行的預設風格**（2026-10-24 改成日系繪本風，**只用淺色、沒有夜間按鈕**；Huninn 字型、和紙白 `#FFFCF6`、3px 墨灰 `#3E3A39` 框、大圓角、珊瑚粉／山吹黃／水色／若竹綠四色平塗，插圖是 `html` 內的 SVG，題材換成該目的地的地標、交通、風景）。新增旅行時複製台南的頭尾改內容即可；女友想去的點標 `💕 寶寶要去的`，文字裡也稱「寶寶」，不要寫「女友」：頂端固定 `<header class="topbar">`（匯出按鈕會插進來）→ 首頁插圖＋出發倒數 → `.datetabs` 日期切換 → 「路線示意圖」`<details id="mapbox">` → 三個 `section.day`。這些都在 `<!-- Day 1 -->` 前面的頁首與 `<footer>` 之後的腳本裡，**中間的行程內容沒動**，之後改版也照這樣只換頭尾，用 `replace()` 補細節
  - 日期切換只是對 `section.day` 加 `.is-off`（`display:none`），**不要改用 `hidden` 屬性**：`trip-export.js` 轉 Markdown 會跳過 `hidden` 元素，那幾天就不會出現在文字檔；列印時 CSS 會把三天全部攤開
  - 「必去」徽章由頁尾腳本自動加在 `.stop.key` 的 `<h3>` 前；交通標籤直接寫在 `html`：`<p class="rides"><span class="ride ride--moto">🛵 機車 1.2 公里</span></p>`（`moto`／`walk`／`taxi`／`bike`／`boat`／`train`），移動列寫在 `.stop.move` 的 `<h3>` 裡
  - **預約、訂位、要先問的事寫在對應的站裡**：`<p class="todo"><b>📞 出發前</b>訂位 11/7 17:45　<a class="tel" href="tel:062999199">06-299-9199</a></p>`（放在 `.rides` 後面）；寫在備案 `<li>` 裡的店就直接接在說明後面。「出發前待辦」**只放機車駕照、現金、回程車次**這種整趟共用的事
  - 出發前待辦是 `#check .checks > li > span`，腳本執行時才包成可打勾的 checkbox，勾選狀態存 localStorage `trip-checks-tainan-2026`（只存在各自的裝置上）；`span.tel` 會轉成 `tel:` 連結
  - 示意圖用 `PTS`（等距投影座標）／`ROUTES`（每天的點順序）畫，墨灰粗線上疊當天顏色，用 `getTotalLength()` 設 `--len` 做逐段畫出的動畫；`prefers-reduced-motion` 時所有動畫關掉，路線直接畫完
- **改 `html` 不要用 `regexp_replace` 搭 `.*?`**：Postgres 的正規表示式由第一個量詞決定整條的貪婪性，`'\s*<div class="notice">.*?</div>'` 因為開頭的 `\s*` 變成貪婪，一路刪到最後一個 `</div>`，曾把整頁行程刪光（`dating_map_docs` 沒有歷史版本）。改用完整字串的 `replace()`，改完用 `<li class="stop` 數量等指標核對

**💰 公帳**（「💰 公帳」分頁，`ledger.ts`）：兩人的共同帳（**沒有規定每次入金多少**，主要記消費習慣，程式裡也沒有每月入金金額的設定），日常吃飯、生活用品、交通、約會、旅行都算；**送對方的禮物不記**。資料是一張流水表 `dating_map_ledger`：

| 欄位 | 合法值 | 說明 |
| --- | --- | --- |
| `kind` | `expense` 支出／`deposit` 入金／`adjust` 對帳調整 | 退款＝負數支出；調整可正可負 |
| `category` | 外鍵 → `dating_map_ledger_categories.key`（內建 `food` 吃飯、`cafe` 咖啡甜點、`fun` 玩樂、`transport` 交通、`stay` 住宿、`daily` 生活用品、`gift` 一起送人（預設隱藏）、`other` 其他；網頁新增的代號是 `c` + 8 碼） | 只有支出有 |
| `method` | `card` 公帳卡／`account` 公帳帳戶／`own` 自己付 | 入金與調整固定 `account`。**自己付＝付款人自己出的錢**：算進花費，但不扣公帳餘額，不轉回、不抵扣 |
| `paid_by` | `阿康`／`小黃` | 誰刷卡、誰入金（入金必填） |
| `place_id` / `trip_slug` | → `dating_map_places` / `dating_map_docs` | 可空，刪地點或旅行時 `SET NULL`，帳不會消失 |
| `checked` | boolean | `card`＝已跟信用卡帳單核對；`own` 支出的 `true` 是舊規則「已從公帳轉回」，那筆照樣扣公帳餘額（前端已無此勾選）。RPC 改了日期、金額或付款方式會自動變回 `false` |

- **「旅行」不是分類**：旅行中的吃住交通照樣歸 `food`／`stay`／`transport`，用 `trip_slug` 連到旅行，回顧才能同時回答「這月吃多少」和「這趟花多少」
- **旅行裡直接記帳**：旅行卡片「💰 記一筆」（預帶 `trip_slug`）、行程地圖站點資訊卡與地點彈窗「💰 記一筆」（預帶 `trip_slug` + `place_id`）；卡片顯示「這趟花了 $X（N 筆）・今天 $Y」（`index.ts` `tripSpend`，只算 `expense`，退款負數一起加）。表單選了地點、還沒選分類時依地點分類帶預設（`data.ts` `ledgerCategoryForPlace`：food／cafe／stay 同名，museum／diy／scenery／walk → `fun`，shop 不帶）
- **分類在網頁管理**（公帳標題列「⚙️ 分類」，`ledger.ts` `openLedgerCategoryModal`）：新增、改名、換 emoji／顏色、隱藏、排序。代號建立後不變，改名後舊帳自動顯示新名稱；**用過的分類只能隱藏**（`dating_map_delete_ledger_category` 會拒絕）。RPC：`dating_map_save_ledger_category`（`p_key` 為 `null` 時新增）、`dating_map_reorder_ledger_categories`、`dating_map_delete_ledger_category`。`data.ts` 的 `LEDGER_CATEGORY` 只是讀不到分類表時的備援，讀到後由 `applyLedgerCategories` 整組換掉；查分類一律用 `ledgerCategory(key)`（不認得的代號也有預設樣子）
- `is_special` ✨ 特別的日子已建欄位，由 `data.ts` `LEDGER_SHOW_SPECIAL` 控制是否顯示；藏起來時修改舊帳會保留原值
- **🤝 誰出了多少**（`ledger.ts` `contributions`）：每人出資＝入金＋未勾的自己付，核對頁算到今天、回顧算到該月底，顯示「X 多出 $N，Y 想打平可以存 $N 進公帳」，只是參考不提醒。補錢就是記一筆入金；入金只記實際轉帳一列
- 「✅ 核對」分兩段：🤝 誰出了多少 → 💳 對信用卡帳單
- 公帳餘額＝入金＋調整−支出（**不含未勾的自己付**，`potEffect`；流水的 +／− 仍用 `signed`）＝銀行帳戶＋信用卡未繳合計，所以**繳卡費不記**，那只是帳戶轉到信用卡
- 核對不分月份：列出所有 `method = 'card'` 且未核對的支出，依日期由舊到新，對著帳單勾；勾選時顯示已選合計
- 待核對再**依帳單期分組**（`ledger.ts` `statementsHTML`）：結帳日是 `data.ts` `LEDGER_CARD_CLOSING_DAY`（大於當月天數算月底），已過結帳日的一期標「📄 M/D 結帳的帳單」，還沒到的標「🕒 未出帳」；以消費日分期，結帳日前一兩天刷的可能實際入帳在下一期
- **流水搜尋**（`searchQuery` 模組變數）：跨所有月份，比對備註、分類、地點、旅行、誰付、付款方式；純數字詞比金額（台幣或原幣）要**完全相等**，`1,280` 不會找到 128；空白分開＝AND。打字只重畫 `[data-ledger-results]`，輸入框不失焦；最多列 200 筆
- **流水只展開最近 `LIST_OPEN_DAYS`（7）個有記帳的日子**，較早的每天收成一行 `<details>`（日期・筆數・小計）；手動點開的日子記在模組變數 `unfoldedDays`，改完帳重畫仍保持展開。一天超過 `BUSY_DAY_ROWS`（6）筆（旅行日）由 `dayRowsHTML` 改成分類小計＋金額最大的 6 筆，其餘收進「其餘 N 筆」（展開狀態記成 `more:日期`），流水與月曆共用。跨月搜尋結果不收合也不摘要
- **📅 月曆**（`ledger.ts` `calendarHTML`）：每格是當天支出、底部珊瑚色條（滿格＝有花錢日子平均的兩倍；**不要改回以最多那天為基準**，一晚住宿會把其他天全壓成最短）、📍＝那天去了哪（地點 `visit_date` 等於那天，或當天記帳連到的 `place_id`）、✈️＝當天有帳連到旅行。點某天列出那天的地點與流水（手機在月曆下方、桌面 ≥900px 在右欄），「＋ 記這天的帳」預帶日期；點開的日子存在模組變數 `calendarDay`
- **📊 回顧**全在前端由流水算出（`ledger.ts`）：分類組成條＋橫條、🔮 本月預估（`forecastMonth`：已花＋剩餘天數 × 每天速度，速度＝本月與前 3 個月平常花費依已過天數加權，**大額不拿來推速度**；月底餘額只扣公帳付的花費速度、不猜還沒記的入金）、📈 每月花費長條圖（近 12 個月，可切分類，點長條跳月）、🐷 餘額折線、⬇️ CSV（本月／全部，含 BOM 給 Excel，文字欄開頭 `=+-@` 加 `'`）、📄 存 PDF（`printReview` 把 `.adv-ledger-review` 複製到 body 最外層 `#adv-ledger-print`，`html.adv-printing` 時列印只留這塊，token 跟 `.adv-tripmap` 同一組固定淺色，`afterprint` 拿掉）。圖是手刻 SVG，文字與線條用 CSS class 吃 `--adv-*`，沒有圖表套件。桌面兩欄由 `ledger.ts` `packReview` 排成瀑布流（每張卡放進較矮那欄的 `.adv-ledger-review__col`），**不要改回 grid 逐列對齊**：短卡（這個月、預算）旁邊是高卡時下方會空一大塊
- 大額門檻 `data.ts` `LEDGER_BIG_EXPENSE`（3,000）：流水左邊珊瑚色條＋「🔺 大額」，回顧另列合計
- 寫入走 RPC：`dating_map_save_expense`（`saveExpense`，`p_id` 為 `null` 時新增）、`dating_map_delete_expense`、`dating_map_set_expense_checked`（一次多筆）。`fetchLedger` 會分頁讀完，一個月約百筆，幾年就超過 PostgREST 單次 1000 筆上限
- **流水多選刪除**：流水最下方「☑️ 一次選幾筆刪除」切到 `pickHTML`（重用核對的 `checklistHTML`，action `delete`），模式存在 `ledger.ts` 模組變數 `picking`，換月／換畫面／刪完會關掉。刪除是 `index.ts` `deleteExpenses` 逐筆呼叫 `dating_map_delete_expense`（沒有批次 RPC），每筆都進改帳紀錄、可各自復原
- 結餘一律留在公帳累積；不夠時要不要補、補多少由兩人決定（可參考 🤝 誰出了多少），系統不提醒
- **改帳紀錄**（`dating_map_ledger_history`）：row trigger `dating_map_ledger_log` 在每次 UPDATE／DELETE 寫入 `old_row` / `new_row`（jsonb），只動 `updated_at` 的不記。**誰改的不靠 RPC 參數**：`supabase.ts` 的自訂 `fetch` 每次帶 header `x-dating-map-who`（身分名稱 UTF-8 的 base64，header 不能放中文），`dating_map_request_actor()` 解出來。刪掉的帳用 `dating_map_restore_expense(p_history_id)`（`restoreExpense`）以原 id 復原，地點／旅行已不在就清空、分類不在改 `other`。入口：流水最下方連結、回顧下方按鈕（`ledger.ts` `openLedgerHistoryModal`），單筆紀錄在修改表單底部
- **對銀行餘額**（「✅ 核對」最下方，`dating_map_ledger_balances`）：實際＝銀行 − 信用卡未繳（自己付不在帳上餘額裡；`own_pending` 是舊核對點的先墊待還，新的存 0），差額＝實際 − 帳上餘額（`checkpointDiff`）。`dating_map_save_balance` 存的當下由資料庫算好 `book_balance` / `own_pending`，之後改到那天以前的帳，列表會顯示「現在」與「記錄時」不同；修改表單對「現在仍對得上」的最近核對日以前的帳顯示警告。差額可一鍵記成 `adjust`
- **分類月預算**：`dating_map_ledger_categories.monthly_budget`（null＝不設），在「⚙️ 分類」表單填，走獨立 RPC `dating_map_set_ledger_budget`（沒改 `dating_map_save_ledger_category` 簽章）。回顧有「🎯 預算」框（本月畫照天數的刻度線），流水頂端提醒用到 90% 以上的分類。**每月總預算**存於設定表 `dating_map_settings`（key `ledger_monthly_budget`，目前 20,000，`null`＝不設，RLS 驗密碼只開 SELECT，暫用 SQL 修改），前端由 `supabase.ts` `fetchLedgerSettings` 讀回後經 `data.ts` `applyLedgerSettings` 套用，讀不到時沿用備援常數 `data.ts` `LEDGER_MONTHLY_BUDGET`，算全部支出，排在預算框最上面並附 🔮 月底預估；LINE 去哪玩與每週排程共用同一個設定值判斷省錢模式
- **外幣**：`orig_amount` / `orig_currency`（ISO 代碼，兩欄同時有值或同時 null），`amount` 仍是台幣，**先用參考匯率估、核對帳單時改成實際扣款**。表單選幣別後主金額欄改填原幣，匯率查 `open.er-api.com`（免金鑰、有 CORS，localStorage `adv-fx-<幣別>` 每天快取一次），改台幣會反算匯率；幣別清單在 `data.ts` `LEDGER_CURRENCY`。`dating_map_save_expense` 有 15 參數舊版與 16 參數新版（多 `p_is_drink`）兩個 overload，前端只呼叫新版；15 參數版修改時不動 `is_drink`
- **🧋 寶寶的飲料**（寶寶想戒糖，約定一週 2 次，上限是 `data.ts` `LEDGER_DRINK_WEEKLY_LIMIT`）：支出的 `is_drink` 標記，一筆算一次，退款（負數）不算；週一到週日算一週，由 `ledger.ts` `drinkWeeks` 跨全部流水計算。目前飲料幾乎都是寶寶喝的，所以新增時選到 `cafe` 自動勾選，手動動過就不再跟分類，修改舊帳不自動變動；**不要直接用 `cafe` 分類計次**，裡面有甜點。流水頂端（只有當月）是杯子進度，回顧有 8 週長條圖與上限線。超過只用珊瑚色呈現，不跳提醒、不寫責備文字；沒有糖度資料，不估含糖量
- **備份**：`uv run scripts/backup-ledger.py [--out <資料夾>]` 把四張公帳表存成 JSON＋CSV 到 `ledger-backups/`（gitignore；repo 公開，備份絕不能 commit）
- **核對中信帳單**：中信卡每一筆都是公帳。Gmail「中國信託信用卡電子帳單」附件下載後跑 `uv run scripts/reconcile-ctbc.py <pdf…> [--png] [--apply [--add-missing]]`（`.env` 要 `CTBC_PDF_PASSWORD`）；PDF 抽不出中文店名，要店名用 `--png` 看圖（存在 `ledger-backups/statements/`）。中信結帳日是每月 6 號左右
- **💳 阿康個人卡（`dating_map_personal_spend`）**：阿康國泰、富邦卡的每一筆消費（**不是公帳，中信卡不寫進來**），欄位 `spent_on`、`auth_time`（`HH:MM`）、`card`（`cathay`／`fubon`）、`merchant`、`category`（`food` 吃／`transport` 交通／`daily` 日用採買／`clothes` 衣服／`sport` 運動休閒／`bills` 繳費／`subscription` 娛樂訂閱／`other` 其他，CHECK 約束；中文與顏色在 `data.ts` `PERSONAL_SPEND_CATEGORY`）、`amount`（刷退為負）。唯一鍵 `(card, spent_on, auth_time, amount)`，所以 `auth_time` 一定要用通知信上的真實時間，否則重跑會重複
  - **只由雲端排程寫入**：`trig_01JMQUx7oXVam1qtuQcC4n81`（每月 1 號 09:00、2 號補跑，連接器 Gmail＋Supabase）讀上個月的國泰「消費彙整通知」、富邦「即時消費通知」，用 `ON CONFLICT DO NOTHING` 一次 INSERT，同時更新 claude.ai 月報網頁（兩邊互不影響）。RLS 只有帶密碼的 SELECT，沒有 RPC、網頁不能寫；補資料用 SQL 照同一個唯一鍵 `ON CONFLICT DO NOTHING`
  - 獨立一張表而不是公帳流水的新 `kind`／`method`：公帳的餘額、核對、預算、飲料、CSV、改帳紀錄全假設每列是共同的錢，混進去每個計算都要加排除
  - 前端 `fetchPersonalSpend`（分頁讀完，失敗時 `index.ts` 存成 `null`，💳 卡標示「個人卡沒讀到」、公帳其他照常）；`dating_map_sync` 收到這張表只重讀它
  - **回顧「💳 阿康這個月流出多少」**（`ledger.ts` `monthOutflow`／`outflowBoxHTML`，排在 🤝 誰出了多少之前）：總流出＝個人卡合計＋掏進公帳（當月阿康的入金＋阿康未勾的自己付，與 `contributions` 同定義、限單月），另列個人卡分類橫條與「公帳這個月兩人共花」（當月全部支出，含自己付）。**公帳支出不對半分給阿康**，只算實際掏出的錢；個人卡與阿康流出都沒有的月份不顯示，公帳沒紀錄、只有個人卡的月份也會顯示
- **🏦 阿康的錢（銀行對帳單，`dating_map_bank_tx`／`dating_map_bank_balances`）**：兆豐（薪轉）、台北富邦、樂天、將來、玉山、中信存款、富邦證券的月對帳單。`dating_map_bank_tx` 一列一筆存款交易（`amount` 存入正、支出負；唯一鍵 `institution, account, statement_month, seq`，`seq`＝對帳單列序）；`dating_map_bank_balances` 一列是某帳戶某月底的 `deposit`／`securities`／`loan`（貸款存正數）
  - **只由雲端排程寫入**：`trig_01W1LTsqjJM1i4VnHAf8urDw`（每月 10 號 10:00、11 號補跑，Gmail＋Supabase，掛 repo），寄報告到阿康 Gmail。RLS 只有帶密碼的 SELECT、沒有 RPC。流程：`scripts/bank-statements.py extract` 解密 → Claude 整理成 JSON → `check` 驗算「期初＋存入−支出＝期末」，不過的帳戶不寫 → 執行產生的 INSERT。格式與分類規則以腳本檔頭為準
  - **`account` 字串要沿用資料庫現有的，一字不差**，改名會被當成新帳戶而重複寫入、淨值多算一次
  - 密碼：`CTBC_PDF_PASSWORD`（身分證字號，各家共用）、`FUBON_SEC_PDF_PASSWORD`（身分證字號＋生日月日），本機 `.env` 與雲端環境都要設
  - `flow` 只有 `income`／`expense` 算收支；`transfer`＝自己帳戶互轉（連加儲值、LINE Bank／國泰轉入）與繳卡費，避免跟個人卡、公帳重複；`unknown`＝待確認，不算收支。阿康說明後用 SQL 改：`update dating_map_bank_tx set flow='income', kind='other_income' where id=…`（合法 `kind` 見 `data.ts` `BANK_TX_KIND`）
  - **沒有對帳單的餘額用推算**（`check` 的 JSON 多兩個欄位，算完寫進同一張餘額表）：
    - `holdings`：玉山證券月對帳單沒寄時，用「交易明細通知」信的庫存股數×月底收盤價，加上未交割款 `unsettled`（買進為負，不扣會和存款重複算）。存成 `esun`／`證券`／`securities`。收盤價用 `bank-statements.py price --date <月底> <代號…>` 查；雲端環境的網路設定要放行 `www.twse.com.tw`、`www.tpex.org.tw`，否則回 403。**出借中的股票不在庫存表上**：股數變少卻沒有賣出紀錄，就沿用前一封信的股數
    - `loans`：中信信貸沒有每月餘額通知，照本息平均攤還推算，存成 `ctbc`／`信貸`。貸款條件只寫在排程 prompt，不進 repo
    - 玉山存款＝最近一筆餘額＋每日帳務通知的進出；通知可能漏，拿到對帳單或使用者給的實際餘額就以那個為準
  - **中信台幣活存是兩人的公帳，不要匯入**（2026-11-01 才改當公帳，之前是阿康自己的錢：9 月餘額保留、11/30 記 0，不要刪）；中信外幣活存照舊
  - 家裡伙食費從薪轉戶以固定金額「連加儲值」轉出，摘要和一般儲值相同，由排程 prompt 指定金額覆寫成 `expense`／`other_expense`
  - 富邦證券月對帳單沒有庫存市值，只記分戶帳現金（`deposit`）
  - 回顧卡片 `ledger.ts` `bankBoxHTML`（💳 之後）：淨值＝存款＋證券−貸款，某帳戶當月沒對帳單就沿用最近一期並標「沿用 N 月」。CSS class 用 `adv-ledger-money`，`adv-ledger-bank` 是核對頁「對銀行餘額」的
  - 不處理：元大證券（別人的帳戶，**不要打開**）；LINE Bank、國泰綜合對帳單沒附件
  - **repo 公開**：真實金額、帳號、對方名稱不能寫進程式註解、`openspec/` 或 commit 訊息，舉例一律用虛構數字；PDF、圖、JSON、SQL 放 repo 外面
- 清單框（`.adv-ledger-checklist`）**不能加 `overflow: hidden`**：會變成 sticky 的參考框，底部勾選列就浮在清單中間蓋住項目
- **記一筆表單**（`ledger.ts` `openExpenseModal`，`.adv-lf`）：Enter 記下來、Shift+Enter 記下來再開一張（沿用日期／誰付／付款方式／旅行，對帳單補記用）、Esc 取消；各組是 `role="radiogroup"`，Tab 在組間移動、方向鍵在組內選；金額可寫 `60+55`。鍵盤監聽掛在 `document` 捕獲階段，任何關閉路徑都要走 `finish()` 才會拿掉；`isComposing` 的 Enter（注音選字）不送出。底部按鈕列 `.adv-lf-foot` 是 sticky，手機不用捲到底
  - 可橫捲的容器（「最近記過」）Chrome 會把它當成 Tab 停點，要 `tabindex="-1"`；手機全螢幕 modal 是 flex 直排，可捲動的子元素會被壓扁，`.adv-lf > *` 要 `flex-shrink: 0`
  - Bootstrap 的 `kbd` 是白字黑底，自訂淺色 `kbd` 要一併指定 `color`
  - Playwright 測表單時選擇器要加 `.adv-lf` 前綴：篩選列的地點分類 chip 也有 `data-cat`，`[data-cat='food']` 會同時命中而違反 strict mode

**回憶照片**（地點卡片＋成就牆的縮圖列，點開是燈箱）：照片**不走 Supabase**，是 repo 裡的公開檔，push 後跟網站一起部署。

1. 原圖放進收件匣 `photos-inbox/<地點名稱>/`（說明寫同資料夾 `說明.txt`，每行「原檔名 說明」），照常 commit：pre-commit hook `.githooks/pre-commit`（需 `git config core.hooksPath .githooks`）會跑 `scripts/add-photos.py`，把壓縮版加進這次 commit、`git reset` 掉收件匣原圖，原圖移到 `photos-inbox/_done/`（gitignore）。收件匣**刻意不 gitignore**：新照片要顯示成變更，只放照片時才 commit 得出去（git 在 hook 之前就判斷有無變更）。名稱查 id 要 `.env` 有 `DATING_MAP_PASSPHRASE`，同名多筆時資料夾改「`361 小油坑`」，失敗原因寫在該資料夾 `處理失敗.txt`。也可直接 `uv run scripts/add-photos.py <地點 id> <照片…> --caption "說明"`。兩種都會縮成長邊 1600px＋400px 縮圖 `NN.thumb.jpg`、**去掉 EXIF（含 GPS）**，放進 `static/adventure-map/photos/<地點 id>/`；支援 HEIC。地點 id 用 SQL 查 `dating_map_places`
   - **直接掛在成就上**：資料夾用 `ach-<成就 id>`（收件匣「`ach-18 奇美博物館`」、指令 `add-photos.py ach-18 …`），成就牆先列這個資料夾再列連結地點的。使用者點名「某成就放照片」而成就沒連地點時用這個，不要為了放照片去連或新增地點：地點從網頁刪掉，照片就跟著從成就牆消失（奇美博物館發生過）
2. 說明寫在同資料夾 `captions.txt`，每行「`01.jpg 說明`」，可直接改
3. `layouts/adventure-map/list.html` 建置時用 `readDir` 掃資料夾注入 `window.DATING_MAP_PHOTOS`，`photos.ts` 負責顯示；沒有清單檔要維護，加檔案就會出現

- **不要直接放手機原圖**：檔案 3–5 MB 會撐大 git 歷史（刪了也還在），且 EXIF 有 GPS
- **照片掛在使用者放的那個地點資料夾**，不要依照片內容改掛別處：通常是為了讓連結該地點的成就在成就牆出現照片
- 地點卡片的照片只在「🧭 行程」分頁出現（已去過的地點都在那裡）；成就牆收集該成就所有連結地點的照片，只有已解鎖才顯示

**一鍵退回**：「提案中」與「行程」清單**最下方**的小字連結（2 筆以上才出現），以及行程每天標題的「↩️ 退回」，走 RPC `dating_map_reset_to_idea(p_passphrase, p_ids)`（`resetToIdea`）：把 `proposed` / `confirmed` 改回 `idea` 並清掉 `visit_date`、`sort_order`，**`done` 不動、地點不刪**。按鈕只作用於目前篩選後看得到的地點。

**自動補座標**：頁面上「新增提案」與「修改地點」（原本無座標或地址有改）送出前，`geocode.ts` 會先用地址、再用店名查 ArcGIS `findAddressCandidates`，**分數 ≥ 90 且落在台灣範圍內**才寫入 `lat` / `lng`（`region` 由 trigger 跟著重算）；查不到照常存檔，toast 會提示「找不到座標」。門牌、公園、商圈命中率高，小店名與「捷運○○站」多半查不到，需事後用下方「補座標」方式處理。

### Vite 打包輸出路徑（`yarn build` 後的結果）

| 入口 | 輸出位置 |
| --- | --- |
| `src/apps/adventure-map/index.html` | `static/js/adventure-map.bundle.js` + `static/css/adventure-map.bundle.css` |
| 共用 JS chunks | `static/assets/` |

⚠️ **動態載入的 chunk 不能 import 主 bundle 裡的模組**：chunk 匯入 `../js/adventure-map.bundle.js` 時網址沒有 `?v=`，瀏覽器會把整個 app 再執行一次，產生第二份狀態（曾讓「地圖選」一打開就被關掉）。需要的資料由呼叫端當參數傳進去，只用 `import type`；build 後用 `grep adventure-map.bundle static/assets/*.js` 確認沒有命中。

> 破關地圖主畫面是純清單看板，**唯一的地圖是「✈️ 旅行」卡片的「🗺️ 行程地圖」**（`tripmap.ts`，Leaflet `circleMarker`＋編號 `divIcon`，沒用 MarkerCluster）；`lat` / `lng` 另用於 `region` 判定。底圖用 Esri `World_Light_Gray_Base`（免金鑰；行程地圖浮層 `.adv-tripmap` 固定用白天 token，系統深色時也不切深色底圖）：OSM 預設圖磚滿是廟宇、店家圖示會蓋過標記，CARTO 已改成要 API key（顯示「API KEY REQUIRED」），也不要疊 `World_Light_Gray_Reference`（大比例尺時區名會放大成整片模糊字）。

### layouts/ 覆寫規則

`layouts/` 下的檔案優先於 `themes/liva-hugo/` 中的同名檔案，**永遠不要直接修改 `themes/`**。

| 檔案 | 用途 |
| --- | --- |
| `layouts/partials/head.html` | 全站 `<head>`，注入自訂 CSS/JS |
| `layouts/partials/home-*.html` | 首頁各區塊（hero、slider、categories） |
| `layouts/partials/sidebar.html` | 側欄 |
| `layouts/adventure-map/list.html` | 破關地圖完整頁面模板 |
| `layouts/index.html` | 首頁主模板 |

### data/ 資料檔

| 檔案 | 用途 |
| --- | --- |
| `data/gallery.yml` | 圖庫資料 |
| `data/links.yml` | 相關連結頁資料 |

> 破關地圖地點**不在**這裡，已改存 Supabase（見上方資料流說明）。

### src/ 模組說明

```text
src/
├── apps/adventure-map/     # 破關地圖（清單看板 + Supabase）
│   ├── data.ts             # 分類設定（CATEGORY_CONFIG）、地區名稱與介紹（REGION_LABEL / REGION_INFO）
│   ├── supabase.ts         # Supabase client、CRUD、Realtime 訂閱、懶人包（fetchGuides）與成就（fetchAchievements）讀取
│   ├── geocode.ts          # 提案／編輯時以 ArcGIS 自動補座標
│   ├── voice.ts            # 懶人包語音導覽（Web Speech API，逐段朗讀＋目前站狀態）
│   ├── poster.ts           # 行程海報：Canvas 繪卷海報／時程甘特＋匯出 PNG（不畫地圖圖磚，避免 canvas tainted）
│   ├── tripplanner.ts      # 🧳 長假規劃器：從懶人包組多日方案（純函式＋modal，動態載入）
│   ├── tripmap.ts          # 旅行行程地圖：分天編號路線＋箭頭、播放動畫、吃的／逛的圖層、站點附近資訊卡、定位
│   ├── countymap.ts        # 台灣縣市地圖選擇器（願望清單、懶人包的「🗺️ 地圖選」）
│   ├── island3d.ts         # 地圖選的 🏝️ 立體小島（Three.js，動態載入）
│   ├── taiwan-shape.ts     # 縣市 SVG 路徑（scripts/build-taiwan-shape.py 產生）
│   ├── photos.ts           # 回憶照片：讀 window.DATING_MAP_PHOTOS、卡片縮圖列、燈箱
│   ├── ledger.ts           # 💰 公帳分頁：流水、核對信用卡帳單、月度回顧、記一筆表單
│   ├── fly.ts              # 換階段動畫：重畫前 captureCard、refresh 後 flyCard，卡片飛到新位置（看不到就飛進分頁按鈕／流程條），靠卡片上的 data-place 找新卡片
│   ├── ui.ts               # 面板 UI 邏輯（面板、懶人包時間軸、成就徽章、Modal、Toast）
│   └── index.ts            # 入口，組合各模組
└── shared/
    └── types.ts            # PlaceEntry 等共用型別
```

---

## Spectra（SDD）流程

- **新功能、跨多個模組或動到資料表／RPC 的改動走 Spectra**（`/spectra-propose` → `/spectra-apply` → `/spectra-archive`，見頂部 Spectra Instructions）；修小 bug、調樣式、匯入資料、寫文章直接做
- `openspec/` 目錄名沿用，但指令一律用 `/spectra-*`；`openspec-*` skill 與 `/opsx:*` 是舊流程遺留
- 專案 context 在 `openspec/config.yaml`，`spectra init --force` 會把它清回範本，重跑後要補回
- 專案沒有測試框架，`.spectra.yaml` 不開 `tdd`；也不開 `worktree`（junction 共用 `node_modules`，拆 worktree 曾連主目錄的一起刪）
- CLI 陷阱（實測於 scrivener-flow）：
  - 沒有 `spectra sync`；`spectra archive <name>`（不加 `--skip-specs`）就會把 delta specs 併入 `openspec/specs/`
  - `spectra task done <change> <id>` 的 `<id>` 是數字流水號，不是 `tasks.md` 的 `1.1`；先用 `spectra instructions apply --change <name> --json` 查
  - 長 artifact 不要用 heredoc 餵 `--stdin`（會被靜默截斷但仍顯示驗證通過），先 Write 成檔再 `< <file>`，寫完數 `#### Scenario` 核對
  - `spectra analyze` 逐字比對：`tasks.md` 每條要引用 spec 的 `Requirement: <名稱>` 與 design 決策標題原文，否則報 Warning

---

## 內容撰寫規範

### 交稿前潤稿

- 新寫或整理 `content/` 下的文章（含消化 `notes-inbox`），交稿前先調用 `humanizer-zh-tw` skill 潤一次
- 使用者自己手寫的段落**不改**，只給建議

### Lifestyle 文章結構

每篇文章放在 `content/lifestyle/<文章名稱>/`，圖片與 `index.md` 同層：

```yaml
---
title: "文章標題"
date: 2026-03-28T00:00:00+08:00
description: "一句話摘要"
type: "lifestyle"
image: "成品.jpg"       # 封面圖（同資料夾檔名）
categories:
  - "法式料理"
tags:
  - "主菜"
---
```

### 圖片嵌入

```markdown
![圖片說明](檔案名稱.jpg)          # ✅ 正確：相對路徑
{{< figure src="..." >}}           # ❌ 禁止：此主題不支援
```

- **照片說明一律放在照片外面（下方說明列），不要疊在照片上**，也不要刪掉說明。遊記 `day` / `stop` shortcode 的 `imgs="檔名|說明"` 會輸出成照片下方的 `figcaption`；新增照片版型時，`figcaption` 不用 `position:absolute` 疊在圖上，參考 `layouts/travel/single.html` 的 `.travel-day__gallery figcaption`

### Markdown 表格

pipe 左右必須有空格，separator 使用 `---`：

```markdown
| 食材 | 數量 |
| --- | --- |
| 鴨胸 | 3 塊 |
```

### Obsidian 筆記庫（repo 根目錄＝vault）

- 設定在 `.obsidian/app.json`（進版控）：Markdown 連結（非 `[[wikilink]]`）、相對路徑、附件放同資料夾，對齊 Hugo page bundle；`layouts/`、`src/`、`static/`、`themes/` 等程式目錄已從 Obsidian 排除
- **收件匣 `notes-inbox/`**：剪藏、草稿先放這裡，不在 `content/` 底下所以 Hugo 不發布（repo 公開，GitHub 上看得到）；模板在 `notes-inbox/_templates/`
- 使用者說「消化 notes-inbox」：整理成 `content/<分區>/<文章名稱>/index.md`，前置欄位照上方 Lifestyle 格式並加 `draft: true`，圖片搬進同資料夾，刪掉處理完的原稿；剪藏只留摘要與來源連結，不貼別人全文
- ❌ 不要寫 `[[...]]` 或 `![[...]]`：Hugo 不轉換，會原樣顯示在頁面上

---

## 開發限制

| ❌ 禁止 | ✅ 正確 |
| --- | --- |
| 修改 `themes/liva-hugo/` | 在 `layouts/` 建立同名檔案覆寫 |
| `npm install` | `yarn` |
| 把圖片放 `static/` 再用相對路徑引用 | 圖片與 `index.md` 放同一資料夾 |
| 建立備份檔（`_old.md`、`.bak`） | 直接修改原檔，版控用 git |
| 使用 Hugo 0.88+ 新功能 | 確認 Netlify 上 0.87.0 相容 |
| 移除 `list.html` 裡 bundle 網址的 `?v={{ $assetVersion }}` | 保留：GitHub Pages 對 CSS/JS 設 `max-age=600` 且 bundle 檔名固定，拿掉後部署完瀏覽器會吃舊版 |

### 全站樣式（2026-10-24 統一為日系繪本風，有白天／夜晚兩套）

- 主站覆寫層在 `static/css/custom.css` **最後一段**「日系繪本風（全站）」，token 是 `--pb-*`（色值與破關地圖 `--adv-*` 相同）；靠 cascade 蓋掉上方舊的玻璃／3D／漸層樣式，新元件直接用 `--pb-*`，不要再引用 `--accent-*`
- Huninn 由 `layouts/partials/head.html` 的 Google Fonts 載入，Huninn 只有一種字重，標題不要靠 `font-weight: 700` 做層次
- **夜晚繪本**：預設跟系統深淺色；導覽列日夜開關（主題 header 的 `#checkbox`）選過就寫 `<html data-theme>` 與 localStorage `pb-theme`，`head.html` 開頭先套用避免閃色。夜晚 token 寫兩份：`@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` 與 `:root[data-theme="dark"]`（`custom.css`、`map.css`、`travel/single.html` 都是），改色要兩處一起改；元件不另寫深色規則，主題 liva-hugo 的 `--primary-text-color` 等變數也接到 `--pb-*`
  - 平塗底（黃、珊瑚、水色、若竹）上的字用 `--pb-on-flat`（兩種主題都是墨灰），不要用 `--pb-ink`（夜晚是米白）；按鈕改 `--pb-btn-fg`；偏移實色陰影用 `--pb-drop`；標題螢光筆底線用 `--pb-mark*`
  - 新寫的樣式**不要寫死顏色**（`#fff` 底、`#333` 字），一律用 token，否則深色時會變成深字配深底；`custom.css` 上方舊規則的寫死色已換成 token
  - 舊的 `dark-mode` class 已停用：主題 `initTheme()` 會在系統深色時加上它（配的是舊玻璃風深色樣式，半套），`assets/js/index.ts` 覆寫主題同名入口，呼叫前把 `localStorage.theme` 設成 `light`，再把 `#checkbox` 換成複本拿掉主題綁的事件、改綁 `data-theme`。`static/js/theme-switch.js` 沒有任何頁面載入
  - 驗證用 Playwright `color_scheme="dark"` 截圖；**新增 `assets/` 下的檔案要重開 `hugo server`**，否則還是用主題的版本
- 旅遊筆記版型 `layouts/travel/single.html` 的 `<style>` 自帶同一組色（`.tv` 內的變數，含夜晚值與 `--on-flat` / `--drop`），圖表文字與格線在執行時讀 `.tv` 的 token

### 破關地圖樣式（2026-10-24 改為日系繪本風）

- 與台南旅行介紹頁同一套：Huninn 字型（`list.html` 由 Google Fonts 載入）、和紙白 `--adv-paper`、墨灰 `--adv-ink` 2–3px 框、大圓角、珊瑚／山吹黃／水色／若竹綠平塗；token 全在 `map.css` 的 `:root`
- **夜晚繪本**：`map.css` 的 `@media (prefers-color-scheme: dark)` 只換 `--adv-*` token；行程地圖浮層 `.adv-tripmap` 重新宣告白天 token（底圖是淺灰）。海報、旅行介紹頁（`dating_map_docs.html`）仍只有淺色
- 平塗色太淺不能當文字色，小字強調用 `--adv-coral-deep` / `--adv-green` / `--adv-yellow-deep`；**平塗底（黃、珊瑚、水色、若竹）上的文字一律 `--adv-on-flat`**（夜晚 `--adv-ink` 是米白，放在黃底上看不見），不要 `#fff`；偏移實色陰影用 `--adv-drop`
- 卡片的分類色是右下平塗陰影（`color-mix` 把 `--cat-color` 混入 `--adv-cat-lift` 比例的墨色，夜晚提亮深色分類），桌面 `.adv-card-list` 右下留了內距避免被捲動容器裁掉
- `list.html` 的 Hero SVG 插圖用 `style="fill:var(--adv-…)"` 上色（SVG 屬性不吃 `var()`）

### 破關地圖載入速度（2026-12-19，PR #50）

- **進站讀資料**（`index.ts` `init`／`loadAllData`）：記住的密碼跟所有讀取同時送出，不再「驗完 → 分類 → 地點 → 其他」一輪等一輪；密碼第一次就驗過（`verifiedFirstTry`）才用那批，否則等那批讀完丟掉、輸入正確密碼後重讀。地點前兩頁同時讀（`fetchPlaces`）。公帳那 5 種（流水、分類、設定、個人卡、銀行）不擋第一次畫面，`this.ledgerLoad` 讀完再補畫
- **先顯示上次的資料**：`supabase.ts` 的 `appFetch` 把進站那批 GET 回應存在 IndexedDB `adv-data-cache`（localStorage `adv-data-cache-at` 記有沒有存過）。下次進站先 `beginDataCacheRead` 整批讀存的並畫一次，再 `beginDataCacheWrite` 讀網路、重畫；兩批不能交錯（模式是模組共用的）。存的沒有那筆時丟 `AbortError`（其他錯誤 postgrest-js 會隔 1、2、4 秒重試）。`clearStoredPassphrase` 會一起清掉
- **Supabase client**：網頁用 `@supabase/postgrest-js`＋`@supabase/realtime-js`，不載整包 supabase-js；`supabase` 物件仍有 `from`／`rpc`／`channel`／`removeChannel`。要用 auth、storage、functions 才需要換回 supabase-js
- **活動喜好**：`dating_map_event_taste` 讀 `dating_map_event_taste_cache`（SQL 在 `supabase/sql/dating_map_event_taste_cache.sql`），按想去／沒興趣當下重算、`pg_cron` `event-taste-refresh` 每 10 分鐘重算；現算版本是 `dating_map_event_taste_live`，改喜好規則改這個 view
- **進站一次讀完**：`loadAllData` 先呼叫 RPC `dating_map_bootstrap`（SQL 在 `supabase/sql/dating_map_bootstrap.sql`，security invoker、照原本 RLS），一個請求拿回進站要的 19 個查詢；各 fetch 函式開頭 `takePreloaded` 拿走自己那份，全部開始後 `clearPreloaded`。RPC 不存在（PGRST202）一天內不再試，讀不到就照原本一個一個讀。**改了進站那些 fetch 的欄位、排序或篩選，SQL 那段要一起改**
- **版型**：破關地圖頁 DOMContentLoaded 就收起主題的轉圈圈（`layouts/adventure-map/baseof.html`）；`head.html` 在這頁不載 slick、themify、venobox，部落格 Google 字體加 `media="(min-width: 900px)"`（手機導覽列本來就藏起來）

### 破關地圖常見錯誤

- **地點已超過 1000 筆，讀 `dating_map_places` 一定要分頁**（PostgREST 單次上限 1000，超過不報錯，直接漏掉最新的）：曾讓 134 筆新地點在網頁上看不到。`fetchPlaces`、`trip-near.js` 都已分頁，新寫的查詢照做
- **大量匯入資料後要用真實數量看 UI**：願望清單曾因 `.adv-row-list { overflow: hidden }` 蓋掉 `.adv-card-list` 的捲動，300+ 筆時桌面版被裁掉；資料寫入成功 ≠ 畫面可用
- **用 Playwright 測 UI 前先看篩選列**：「☔ 雨天可去」、地區、分類篩選若被開著，行程／清單可能被濾成空的（例如唯一一筆定案地點非室內就消失），別誤判成功能壞掉
- **分頁狀態在 `#adv-app-root[data-active-tab]`**（`index.ts` `setupTabBar`，手機底部 `#adv-tabbar` 與桌面 `#adv-deskbar` 共用）：桌面「規劃看板」＝左邊寬的願望清單＋右欄 `.adv-plan-col`（提案在上、行程在下，sticky、整欄一起捲；願望清單跟整頁捲，**畫面上只留右欄一個內捲**），上方流程條 `#adv-flow`（願望 → 提案 → 行程，點了把那段捲進來；數量只顯示在這裡，桌面版區塊標題的數量藏起來）。桌面 Hero 壓成一列、分頁按鈕與搜尋框同一列（`.adv-topbar`）；提案卡只露出按讚＋定案，其他操作收在右上「⋯」（與行程卡共用 `adv-more-actions-<id>`）；手機分頁列前三個也依這個順序。懶人包、成就、旅行、公帳各自獨立一頁。前三頁只吃搜尋，不吃分類／地區／雨天篩選，CSS 會在這三頁藏起 `#adv-filter-mount` / `#adv-attr-mount` / `#adv-region-mount`；公帳連搜尋框和「新增提案」都藏起來。手機底部列分兩層：下層 `.adv-mode`「🎒 玩／💰 記帳」兩顆大按鈕（玩回到上次的子分頁），上層在玩時是六個子分頁 `.adv-tab`、在公帳時換成「＋ 記一筆」（`#adv-tabbar-ledger-new`）；桌面主題列也用 `.adv-deskbar__sep` 把記帳隔開。玩的子分頁再加要先確認 390px 寬放得下（`.adv-tab` 已 `white-space: nowrap`）。手機往下捲時底部列會收起、往上捲或捲到底再出現（`index.ts` `setupTabbarAutoHide` 切 `html.adv-bar-hidden`，樣式在 `map.css`，FAB 與回到頂部跟著往下移）。行程卡同一天 2 站以上時「⋯」裡有 ⬆️⬇️ 移動站序（拖曳在手機觸控上不一定能用），移完那張卡的操作列保持展開。手機與桌面字級相同（原本手機較小），搜尋框與頁面上的輸入框、下拉選單在觸控裝置至少 16px，避免 iPhone 點下去整頁放大。新增分頁時要決定它屬於哪一組、吃不吃這些篩選，並同步 `map.css`；開場分頁由 `defaultTab()` 選第一個有內容的
- **成就分頁三段**：儀表板（稱號、進度、已完成／今年／最近解鎖、徽章）→ 🏆 成就牆（已解鎖，依解鎖日新到舊，一筆一列橫放：桌面左標題右內容、手機上下排，描述、地點、心得與取消解鎖直接顯示，不用點開）→ 🎯 挑戰中（只列未解鎖）。已解鎖的**不會**出現在挑戰中清單
- **願望清單區域預設收合**（`<details>`，展開後才產生地點列；組內 12 筆以內自動全開）、**挑戰中全部列出**（依連結地點狀態 confirmed > proposed > idea 再依難度排序）；成就分類篩選就是徽章本身（再點一次回全部），沒有另外的 chip 列。用 Playwright 數卡片時要先展開區域
- **驗證正式站要繞過快取**：HTML 本身也快取 10 分鐘；用 `curl` 看 `Age` / `X-Cache` 標頭，瀏覽器測試前先清快取（Ctrl + Shift + R）
- **補座標**：用**店名**查 → Google Maps MCP `maps_search_places`（Places 可用，小店命中率高）；已有**門牌地址** → ArcGIS `findAddressCandidates`（`Addr_type=PointAddress` 很準）。Google Maps MCP 的 Geocoding 未啟用；ArcGIS／Nominatim 拿店名查多半查不到或落點錯，結果都要用台北／台中經緯度框與行政區核對
- **大批景點補座標（全台、上百筆）**：Google Maps MCP 連續大量查詢會把配額用盡（回 `API quota exceeded`），後續改 ArcGIS（`countryCode=TWN`、`langCode=zh`，景點／山／瀑布命中率高）→ 查不到再用 Nominatim（`countrycodes=tw`，每秒 1 次）。**要用 Python `urllib` 呼叫**，Git Bash 的 `curl --data-urlencode` 會把中文編碼成 cp950 而查無結果。同名景點很多（火炎山、北回歸線標誌、金剛大道、白沙灣），每筆都要核對縣市／鄉鎮。**ArcGIS 分數 100 也會錯**：曾把傳藝中心定位到高雄、莒光樓到高雄同名地、Xpark 偏 4 公里；`Addr_type=Locality`（只命中鄉鎮）的結果一律改用 Google Places 重查
- **大批匯入前先跑檢查**：把待匯入地點整理成 JSON 陣列（每筆必填 `source`，說不出來源＝推測），`uv run scripts/check-places.py places.json --reverse --db --out ok.json`。BLOCK（無來源、舊分類、指定 id、座標出界、`Locality`、area 格式／臺字、region 與 area 不符、反查縣市不符）就修正後重跑，只把 `ok.json` 用 SQL 寫入；WARN 是疑似重複或缺 area／region，人看過再決定。腳本只檢查不寫入，欄位格式寫在檔頭 docstring
- **資料庫函式裡的 `DELETE`／`UPDATE` 一定要有 `WHERE`**（整表清空寫 `where true`）：從 REST（網頁、LINE、腳本）進來的連線有開 `safeupdate`，沒條件會報 `DELETE requires a WHERE clause`；用 SQL Editor／MCP 測不出來，要實際打一次 RPC
- **SQL 寫入新資料列不要指定 `id`**：`id` 是 `GENERATED ALWAYS` identity；曾因手動指定 id 匯入導致序列落後 200 號、前端提案撞 PK。若又不同步，用 `select setval(pg_get_serial_sequence('<表>','id'), (select max(id) from <表>))` 校正
- **匯入地點不要用舊分類 key**：`outdoor`、`indoor`、`night_market`、`park`、`temple`、`oldshop`、`shopping`、`hiking`、`daytrip`、`indoor_sport` 已廢除，寫入後篩選列會直接顯示英文 key。匯入後用 `select category, count(*) from dating_map_places group by 1` 確認只剩上表的合法值
- **Google Maps 短網址**：`maps.app.goo.gl` 轉址後的 `q=` 參數帶完整地址（如「永康街6巷5號」），取出地址查門牌比直接解析座標可靠
- **不知道密碼也能測 UI**：Playwright 用 `add_init_script` 預設 localStorage `dating_map_passphrase`（順便設 `dating_map_identity`、`adv-intro-dismissed`），再 `page.route('**/rest/v1/**')` 回假資料（`rpc/dating_map_check_passphrase` 回 `true`，各表回 JSON 陣列），`**/realtime/**` 直接 abort；用 `uv run --with playwright python -I` 跑獨立腳本。桌面寬切公帳點 `[data-desk-target="ledger"]`，`[data-mode-target]` 是手機底部列，桌面上隱藏、點不到

---

## 旅遊 skill 怎麼選（2026-12-17）

`.claude/skills/` 裡的旅遊 skill 觸發詞大量重疊（說「行程」「排行程」會同時命中好幾個），在這個 repo 照下表挑，不讓它們自己搶：

| 情境 | 用哪個 | 注意 |
| --- | --- | --- |
| 新目的地查資料（景點、吃、交通住宿、在地情報、預算） | `travel-planner`（含 5 個子 skill） | `trip-research` 做同樣的事，預設用 travel-planner |
| 出國、比飯店機票、查當地語言資料 | `travel-agent` | 它開的 trip 資料夾不要 commit |
| 查證營業時間、公休、票價、有沒有歇業 | `travel-itinerary-book` 的 `research-and-factcheck.md` 查證流程 | 它的 Interests 段是原作者的口味（歷史、風土、美術），換成兩人的（`taste.ts`、❤️／🔥 紀錄）；它產的 HTML 手冊不用 |
| 排好後審查 | 🩺 行程健檢（`checkup.ts`），`trip-review` 的 22 項清單補人工看 | 健檢已涵蓋營業時間、順路、太滿、天氣、日落、國定連假、週一博物館、沒排吃的、花費估算、🧭 誠實提醒（預約、排隊、假日人多、步道多抓時間） |
| 寫旅行介紹頁 | `trip-planner-picturebook`（本機 `~/.claude/skills/`） | 照「旅行介紹頁」那段的規則 |
| 行前清單 | 介紹頁的「出發前待辦」，內容可參考 `trip-pack` | 不另外產檔 |
| 要很多次對話才排得完的長途旅行 | `trip-planner` | 它的 CLAUDE.md／memory 檔放在 repo 外 |

使用時注意：
- `trip-review`、`trip-pack`、`trip-research` 只當參考清單讀，不要照它們的流程跑：它們要讀 `current-trip` 和 `1-目的地-日期/` 資料夾，會叫你先打 `/trip`、`/trip-plan`、`/trip-go`（都已移除），產出的檔案也進不了破關地圖和公帳。`.gitignore` 仍擋這兩種路徑

2026-12-17 已移除，不要再裝回來（使用者要求時除外）：
- `trip`、`trip-plan`、`trip-go`：行程寫成本機檔案、另建記帳檔，網頁和 LINE 都讀不到
- `travel-guide-html`、`travel-guidebook`、`build-personalized-travel-guide-open-source`：做獨立的 HTML／PDF 旅遊手冊，跟旅行介紹頁＋`trip-export.js`（存 PDF／文字檔）重疊
- `itinerary-optimizer`：只是一段通用提示；順路交給 `route.ts` `orderStops` 與健檢
- 與這個專案無關的 `weekend-city-trip`（中國城市）、`travel-operations`（航空公司系統）、`tour-guiding-service-plan`（導遊服務計畫）、`travel-health`（健康紀錄）

### 新旅行一條龍（使用者說「要去 OO」「排 OO 的旅行」時照這個跑）

1. 先看破關地圖已有的：同縣市懶人包（`dating_map_guides`，含 `🧳全台收藏`）、願望清單地點、`done` 地點、👎 的地點，以及長假規劃器／LINE「連假 N天」的方案；有現成的先拿來改
2. 研究：`travel-planner` 平行跑五個子 skill，只補現成資料沒有的
3. 查證：照 `travel-itinerary-book` 的查證流程，每站至少兩個來源核對營業時間、公休、票價、歇業
4. 排程：寫成懶人包（每天一條、同一個 `trip_key`、`sort_order` 連號、`source_url` 填 `/adventure-map/<slug>/`），排進行程後跑 🩺 健檢，有 ❌ 先改
5. 介紹頁：`trip-planner-picturebook` 寫 `dating_map_docs.html`（日系繪本風、稱「寶寶」、`.near`／`.alt`／`trip-export.js` 照上面的規則），複製載入頁資料夾
6. 結果只進資料庫（懶人包、地點、旅行卡片），網頁與 LINE 讀同一份，不另寫一套演算法；不新增推播；版面先看手機
7. 寫資料庫（SQL、RPC）與部署前先問使用者

## 架構圖（archify skill）

[archify](https://github.com/tt-a1i/archify) 是 Claude Code 的 skill，能把程式碼畫成可互動的單檔 HTML 架構圖（架構、流程、時序、資料流、ERD 等），也能做相依性與耦合分析。

- **什麼時候用**：要看懂某塊功能的架構（例如破關地圖網頁和 LINE bot 共用的資料流）、改大功能前先畫現況、寫 PR 說明需要一張圖時，直接說「用 archify 畫…」。一般小修改不用。
- **安裝（本機一次，只裝在這個專案）**：在 repo 根目錄執行下面這行，會裝到 `.claude/skills/archify/`。skill 本身約 26 MB，已列入 `.gitignore`，不進版控，換電腦要重裝。需要 Node 18 以上；這是 `npx`，不違反「禁止 npm install」。

  ```bash
  npx -y skills@latest add tt-a1i/archify --skill archify --agent claude-code --copy --yes
  ```

- **輸出位置**：產生的圖放在 `.archify/<類型>-<名稱>-<時間>/`，已列入 `.gitignore`。要放進文章或 PR 的圖再自己複製出來。
- **網路**：archify 交付圖時會到 `archify.si` 抓一次更新清單（只是提醒有新版，不會上傳程式碼）。不想連網就設 `ARCHIFY_UPDATE_CHECK_DISABLED=1`。瀏覽器檢查用本機 Chrome。
- **不要做**：不要把 explainer 模式寫進全域 `~/.claude/CLAUDE.md`，也不要讓它自動更新；要更新時重跑上面的安裝指令。

---

## Active Status

- **最後更新**：2026-12-14（每日去哪玩推播：喜歡／收藏回饋喜好、我的收藏）
- **已知問題**：每週去哪玩的雲端環境還連不上 `sldo.gov.taipei`（士林官邸）與 `www.bella.tw`，這兩處的活動與店家無法核對

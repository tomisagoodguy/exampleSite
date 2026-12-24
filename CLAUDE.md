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

### 查程式碼（CodeGraph）

repo 已建 CodeGraph 索引（`.codegraph/`，背景 daemon 在改檔約 1 秒後更新）。**查或改 `src/`、`supabase/functions/`、`scripts/` 的程式前，先用 `codegraph_explore`**（MCP 工具，延遲載入時用 ToolSearch 依名稱載入；沒有 MCP 時跑 `codegraph explore "<符號或問題>"`）：一次拿到帶行號的原始碼、呼叫者與影響範圍，不必 Grep → Read → 再找呼叫者。`index.ts`、`ui.ts`、`supabase.ts` 都上千行，用它省最多。

- 查詢放符號名最準（如 `renderLedgerPanel loadLedgerModule`）；問流程就把頭尾的符號一起放進去
- 回傳的原始碼就是磁碟上的現況，可以直接拿來 Edit，不用再 Read 一次
- **它不索引的照舊用 Grep / Read**：`layouts/*.html`、`content/`、`.claude/rules/*.md`、`hugo.toml`、CSS、`openspec/`，以及 Supabase 上的 SQL 函式與資料（用 Supabase MCP 查）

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

**其餘細節已拆到 `.claude/rules/`**，碰到對應檔案時自動載入；做不碰檔案的事（例如直接下 SQL、改雲端排程 prompt）前，先 Read 對應的檔：

| 規則檔 | 什麼時候載入／該讀 | 內容 |
| --- | --- | --- |
| `adventure-map-data.md` | 改破關地圖前端、Supabase、地點與懶人包資料 | 地點分類與屬性、懶人包兩張表、節慶時令、景點故事、傳給朋友、長假規劃器、一鍵退回、自動補座標、載入速度（進站讀資料、`dating_map_bootstrap`） |
| `adventure-map-line-schedules.md` | 改 LINE bot、雲端排程、推播 | 每週去哪玩排程、補跑、每日推播、雨天 B 計畫、出發前檢查、投票、離線行程、偏好偵探、找吃的、美食名單、吃大餐、吃飯站、Threads 抓取、全部功能選單、活動、個人提醒、健檢／回憶／快訊 |
| `adventure-map-achievements-trips.md` | 改成就、點亮台灣、旅行卡片與介紹頁 | 成就兩張表與解鎖規則、點亮台灣、探索雷達、旅行介紹頁、行程地圖 |
| `adventure-map-ledger.md` | 改公帳、記一筆、對帳 | 公帳欄位、核對、預算、外幣、寶寶的飲料、個人卡、銀行對帳單 |
| `adventure-map-photos.md` | 加回憶照片 | 照片收件匣流程與 pre-commit |
| `styles.md` | 改 CSS、layouts | 全站與破關地圖的日系繪本風、夜晚 token |
| `content-writing.md` | 寫文章、Obsidian 筆記 | 潤稿、文章結構、圖片、表格、Obsidian |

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

## 開發限制

| ❌ 禁止 | ✅ 正確 |
| --- | --- |
| 修改 `themes/liva-hugo/` | 在 `layouts/` 建立同名檔案覆寫 |
| `npm install` | `yarn` |
| 把圖片放 `static/` 再用相對路徑引用 | 圖片與 `index.md` 放同一資料夾 |
| 建立備份檔（`_old.md`、`.bak`） | 直接修改原檔，版控用 git |
| 使用 Hugo 0.88+ 新功能 | 確認 Netlify 上 0.87.0 相容 |
| 移除 `list.html` 裡 bundle 網址的 `?v={{ $assetVersion }}` | 保留：GitHub Pages 對 CSS/JS 設 `max-age=600` 且 bundle 檔名固定，拿掉後部署完瀏覽器會吃舊版 |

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

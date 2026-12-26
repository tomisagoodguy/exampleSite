<!-- SPECTRA:START v1.6.0 -->

# Spectra Instructions

This project uses Spectra for Spec-Driven Development(SDD). Specs live in `openspec/specs/`, change proposals in `openspec/changes/`.

## Skills

Each `/spectra-*` skill carries its own trigger description; these are the groups:

- Shape and plan → `/spectra-discuss`, `/spectra-map`, `/spectra-propose`
- Continue tasks for an identified change → `/spectra-apply`
- Update requirements or plans for an identified change → `/spectra-ingest`
- Quality gate → `/spectra-verify`, `/spectra-review`, `/spectra-analyze`, `/spectra-audit`, `/spectra-drift`, `/spectra-debug`
- Finish → `/spectra-archive`, `/spectra-commit`

Explicit skill invocation takes precedence. Apply existing authorization within its unchanged scope.

## Workflow

discuss? → propose → apply ⇄ ingest → verify / review → archive

- `discuss` is optional — skip if requirements are clear
- `map` takes the place of `discuss` when the open decisions need more than one session
- Requirements change mid-work? `ingest` → resume `apply`. When the user drafted the change in plan mode, that plan is the `ingest` source.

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
| **Yarn** | — | 套件管理 |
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

> `hugo server` 的 Fast Render、換 port、建置失敗後 `static/assets/` 被刪等陷阱，寫在 `.claude/rules/local-dev-build.md`；開預覽或用 Playwright 測之前先讀。

### TypeScript 建置

```bash
yarn                          # 安裝套件
yarn dev                      # Vite 開發模式
yarn build                    # 打包（輸出至 static/，見下方說明）
yarn build:log                # 打包並存 log → logs/vite-build.log
yarn hugo:log                 # Hugo 建置 log → logs/hugo-build.log
```

> `logs/` 已被 `.gitignore` 排除。遇到 build 錯誤時，先執行對應指令產生 log，再讓 Claude 讀取 `logs/` 下的檔案。

**分包**：入口是 `src/apps/adventure-map/main.ts`，公帳、行程地圖、立體小島是分包。**不要把主程式改回直接當入口，分包也不能 import 入口裡的模組**（App 會初始化兩次）；細節與 build 後的檢查指令在 `.claude/rules/local-dev-build.md`。

### 型別檢查

專案**沒有 `tsconfig.json`**，`npx tsc --noEmit -p .` 會直接報 TS5057 失敗（不是「沒錯誤」）。要指定入口檔：

```bash
npx tsc --noEmit --strict --target es2020 --module esnext --moduleResolution bundler --lib es2022,dom,dom.iterable --allowImportingTsExtensions --skipLibCheck src/apps/adventure-map/index.ts
```

正常應該是 0 個錯誤。

- `--lib` 要用 **`es2022`**：用 `es2020` 會把 line-webhook 共用模組裡的 `.at()`、`Object.hasOwn` 報成 TS2550。程式本身沒問題，只是錯誤訊息會把真的錯誤蓋掉
- 要加 `--allowImportingTsExtensions`：有模組 import 時帶 `.ts` 副檔名，少了這個參數會報 TS5097
- 只列入口檔就夠：用動態 `import()` 載入的分包（公帳、地圖等）也會一起被檢查

> 在 **PowerShell** 執行時 `--lib` 要加引號：`--lib "es2022,dom,dom.iterable"`，否則逗號會被拆成陣列，報 TS6046。

### 查程式碼（CodeGraph）

repo 已建 CodeGraph 索引（`.codegraph/`，背景 daemon 在改檔約 1 秒後更新）。**查或改 `src/`、`supabase/functions/`、`scripts/` 的程式前，先用 `codegraph_explore`**（MCP 工具，延遲載入時用 ToolSearch 依名稱載入；沒有 MCP 時跑 `codegraph explore "<符號或問題>"`）：一次拿到帶行號的原始碼、呼叫者與影響範圍，不必 Grep → Read → 再找呼叫者。`index.ts`、`ui.ts`、`supabase.ts` 都上千行，用它省最多。

- 查詢放符號名最準（如 `renderLedgerPanel loadLedgerModule`）；問流程就把頭尾的符號一起放進去
- 回傳的原始碼就是磁碟上的現況，可以直接拿來 Edit，不用再 Read 一次
- **它不索引的照舊用 Grep / Read**：`layouts/*.html`、`content/`、`.claude/rules/*.md`、`config.toml`、CSS、`openspec/`，以及 Supabase 上的 SQL 函式與資料（用 Supabase MCP 查）

### 發布至 GitHub Pages

push 到 `main` 即由 GitHub Actions（`.github/workflows/deploy.yml`）自動以 Hugo 0.127.0 build 並部署到 `tomisagoodguy.github.io`，**無需手動操作**。部署前先跑 `check.yml`（型別、deno 測試、`scripts/check-*.ts`、分包），沒過就不部署、線上維持舊版；本機重現：`uv run --with playwright python -I .claude/skills/verify-map/scripts/verify_map.py --only checks --skip-build`。

```bat
deploy.bat                    # 便利包裝：git add → commit → push（最後仍由 GHA 自動部署）
```

---

## 架構概覽

### 破關地圖的資料流（關鍵，已改為 Supabase 即時後端）

地點與分類資料**不再**存於 `data/places.json`（此檔已移除），改由 Supabase 提供：

> **CRITICAL：破關地圖有自己的 Supabase 專案 `adventure-map`（`ugjqncbaaeghujjpkvnv`）**，2026-11-29 從 `my-case-tracker`（`zvomerdcsxvuymnpuvxk`）搬出：舊專案與 scrivener-flow 的 ETF 程式共用，容量用到 491／500 MB、IO 被耗盡，破關地圖整個停擺。SQL、RPC、資料一律對新專案下。
> - **例外：LINE 記帳 webhook `line-webhook` 仍部署在舊專案**（LINE 的 webhook 網址與 secrets 都在那，搬了要到 LINE 後台重設），程式裡寫死 `DB_URL` 直連新專案，不用自動提供的 `SUPABASE_URL`。部署這支函式時 `project_id` 要用 `zvomerdcsxvuymnpuvxk`；`static/adventure-map/line-ledger/` 的 `API_URL` 也保持舊專案網址
> - 部署 `line-webhook`（尤其沒有 Supabase CLI、要用 MCP 部署時）先讀 `.claude/rules/adventure-map-line-core.md` 的「部署 line-webhook」；搬家留下的清理紀錄在 `adventure-map-data.md`

1. `layouts/adventure-map/list.html` — 在 `<head>` 注入 `window.DATING_MAP_SUPABASE_URL` / `window.DATING_MAP_SUPABASE_KEY`（anon/publishable key，設計上可公開，非機密）
2. `src/apps/adventure-map/supabase.ts` — 建立 Supabase client，提供 `fetchPlaces` / `proposePlace` / `updatePlace` / `deletePlace` / `toggleLike` / `fetchCategories` / `upsertCategory` / `deleteCategory`，並用 `subscribeToChanges` 做即時同步（Realtime）
3. `src/apps/adventure-map/index.ts` — 組合資料存取與 `ui.ts` 的面板渲染

**進站要密碼（讀取也鎖）**：`dating_map_*` 六張表的 SELECT policy 都是 `(select dating_map_request_authorized())`，只認 header `x-dating-map-pass`（與寫入 RPC 同一組密碼，`dating_map_check_passphrase` 比對）。前端 `index.ts` `unlock()` 先驗密碼、`setReadPassphrase` 後由 `supabase.ts` 的自訂 `fetch` 每次帶上；沒帶 header 的查詢回 `[]` 而不是錯誤。用 curl／SQL 以外的方式驗資料時記得加這個 header。Realtime 收不到被鎖的表，改訂閱只記表名與時間的 `dating_map_sync`（statement trigger `dating_map_touch_sync` 寫入），收到後再重新讀取；新增要即時同步的表要補 trigger。

新增/修改地點是**資料庫操作**（透過破關地圖頁面上的表單），不是改 JSON 檔。

**其餘細節已拆到 `.claude/rules/`**，碰到對應檔案時自動載入；做不碰檔案的事（例如直接下 SQL、改雲端排程 prompt）前，先 Read 對應的檔：

| 規則檔 | 什麼時候載入／該讀 | 內容 |
| --- | --- | --- |
| `adventure-map-data.md` | 改破關地圖前端、Supabase、地點與懶人包資料；補座標、大批匯入地點前 | 地點分類與屬性、懶人包兩張表、節慶時令、景點故事、傳給朋友、長假規劃器、一鍵退回、自動補座標、歇業標記與每週檢查、載入速度（進站讀資料、`dating_map_bootstrap`） |
| `adventure-map-schedules.md` | 改雲端排程 prompt、`scripts/routines/`、Threads 抓取；新增或停用任何排程、收到「⚠️ 排程異常」通知、呼叫 `line-webhook/push` 前（排程多半不碰檔案，要主動讀） | 每週去哪玩、補跑、每日收集懶人包、全台收藏、來源記憶、Threads 點子／活動／美食、推播 API、排程紀錄與健康檢查（含停用指令）、目前狀態 |
| `adventure-map-outing.md` | 改去哪玩推薦、推播、喜好 | 推薦紀錄、週一回饋、喜好分數與學習、省錢模式、每日推播、你們都想去、偏好偵探、換一個、一起想做清單、營業時間 |
| `adventure-map-trip-day.md` | 改雨天、出發前、旅途中功能 | 雨天 B 計畫、出發前一晚檢查、投票、行程同步、離線看行程、旅途中首頁 |
| `adventure-map-food.md` | 改找吃的、美食名單、吃大餐 | 找吃的、美食名單與合併規則、吃大餐、專家說好吃的、中間點、選擇困難終結者、吃飯站 |
| `adventure-map-line-core.md` | 改 LINE 共用模組、圖文選單；跑 deno 測試、部署 line-webhook 前 | 網頁與 LINE 同步的共用模組、LINE 五個新功能、全部功能選單、圖文選單、deno 測試、部署 line-webhook |
| `adventure-map-events-remind.md` | 改活動、個人提醒、健檢 | 活動資料來源與喜好、活動分頁、LINE 個人提醒、行程健檢／回憶／旅遊快訊、誠實提醒 |
| `adventure-map-achievements-trips.md` | 改成就、點亮台灣、旅行卡片與介紹頁 | 成就兩張表與解鎖規則、點亮台灣、探索雷達、旅行介紹頁、行程地圖 |
| `adventure-map-ledger.md` | 改公帳、記一筆、對帳 | 公帳欄位、核對、預算、外幣、寶寶的飲料、個人卡、銀行對帳單 |
| `adventure-map-photos.md` | 加回憶照片、改照片上傳或 Worker（使用者請你放照片時要主動讀） | R2＋Worker＋紀錄表、加照片與收件匣、通行碼、垃圾桶、容量、備份、部署 |
| `adventure-map-ui.md` | 改破關地圖分頁、版面，或用 Playwright 測 UI 前 | 分頁狀態與桌面／手機版面、成就分頁三段、願望清單收合、測 UI 的篩選列陷阱、不知道密碼也能測 UI |
| `travel-skills.md` | 使用者要排旅行、查景點（多半不碰檔案，要主動讀） | 旅遊 skill 怎麼選、已移除的 skill、新旅行一條龍七步驟 |
| `archify.md` | 要畫架構圖、流程圖（多半不碰檔案，要主動讀） | archify 什麼時候用、安裝、輸出位置、網路、不要做的事 |
| `spectra.md` | 跑 `spectra` 指令、改 `openspec/` | 專案 context、`.spectra.yaml` 設定、CLI 陷阱 |
| `local-dev-build.md` | 開 `hugo server`、`yarn build`、改 `vite.config.ts`、用 Playwright 測之前 | hugo server 陷阱、換 port、分包規則與 build 後檢查、Vite 輸出路徑 |
| `src-modules.md` | 碰 `src/` | `src/` 各模組一行說明 |
| `styles.md` | 改 CSS、layouts | 全站與破關地圖的日系繪本風、夜晚 token |
| `content-writing.md` | 寫文章、Obsidian 筆記 | 潤稿、文章結構、圖片、表格、Obsidian |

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

---

## Spectra（SDD）流程

- **新功能、跨多個模組或動到資料表／RPC 的改動走 Spectra**（`/spectra-propose` → `/spectra-apply` → `/spectra-archive`，見頂部 Spectra Instructions）；修小 bug、調樣式、匯入資料、寫文章直接做
- `openspec/` 目錄名沿用，但指令一律用 `/spectra-*`；`openspec-*` skill 與 `/opsx:*` 是舊流程遺留
- 跑 `spectra` 指令或改 `openspec/` 前先 Read `.claude/rules/spectra.md`：專案 context 設定、不開 tdd／worktree 的原因、CLI 陷阱

---

## 自主工作方式：這個專案的對應

通則在使用者的全域 CLAUDE.md「讓 Claude 自主跑完的工作方式」，這裡只記這個 repo 用什麼對應：

| 項目 | 這個 repo |
| --- | --- |
| 端到端驗證 | `verify-map` skill：改完破關地圖，宣告完成、commit 或 push 前要不帶選項完整跑一次 |
| 產品說明 | 本檔「專案本質」與「架構概覽」 |
| 設計原則 | `.claude/rules/styles.md`、`.claude/rules/adventure-map-ui.md` |
| 威脅模型 | `docs/SECURITY.md`：新增資料表、view、RPC、webhook 路徑或第三方腳本前 MUST READ |
| 排程任務 | `.claude/rules/adventure-map-schedules.md`；目前記載的是內容收集與推播，新增維護類排程前先問使用者 |

---

## 開發限制

**已用 hook 自動擋的**（被擋時照訊息修，不要繞過）：

- `.githooks/pre-commit` → `.githooks/check-bundle.py`：commit 動到 `static/js|css|assets` 或 `list.html` 時，檢查分包缺檔、分包引用入口、bundle 網址少 `?v=`；`CHECK_BUNDLE_ALL=1 python .githooks/check-bundle.py` 可手動全查
- `.claude/hooks/block-themes.py`（PreToolUse）：擋下對 `themes/liva-hugo/` 的 Edit／Write
- `.claude/hooks/rules-reminder.py`（UserPromptSubmit）：提示命中旅行、archify、spectra、hugo server、Playwright、補座標、LINE 部署等關鍵字時，提醒先讀對應規則檔；新增規則檔時順便補關鍵字

| ❌ 禁止 | ✅ 正確 |
| --- | --- |
| 把圖片放 `static/` 再用相對路徑引用 | 圖片與 `index.md` 放同一資料夾 |
| 移除 `list.html` 裡 bundle 網址的 `?v={{ $assetVersion }}` | 保留：GitHub Pages 對 CSS/JS 設 `max-age=600` 且 bundle 檔名固定，拿掉後部署完瀏覽器會吃舊版 |

### 破關地圖常見錯誤

> 分頁與版面、Playwright 測 UI 的細節在 `.claude/rules/adventure-map-ui.md`；補座標、大批匯入在 `.claude/rules/adventure-map-data.md` 的「補座標與大批匯入」。下面只留直接下 SQL 時也必須記得的幾條。

- **地點已超過 1000 筆，讀 `dating_map_places` 一定要分頁**（PostgREST 單次上限 1000，超過不報錯，直接漏掉最新的）：曾讓 134 筆新地點在網頁上看不到。`fetchPlaces`、`trip-near.js` 都已分頁，新寫的查詢照做
- **驗證正式站要繞過快取**：HTML 本身也快取 10 分鐘；用 `curl` 看 `Age` / `X-Cache` 標頭，瀏覽器測試前先清快取（Ctrl + Shift + R）
- **資料庫函式裡的 `DELETE`／`UPDATE` 一定要有 `WHERE`**（整表清空寫 `where true`）：從 REST（網頁、LINE、腳本）進來的連線有開 `safeupdate`，沒條件會報 `DELETE requires a WHERE clause`；用 SQL Editor／MCP 測不出來，要實際打一次 RPC
- **SQL 寫入新資料列不要指定 `id`**：`id` 是 `GENERATED ALWAYS` identity；曾因手動指定 id 匯入導致序列落後 200 號、前端提案撞 PK。若又不同步，用 `select setval(pg_get_serial_sequence('<表>','id'), (select max(id) from <表>))` 校正
- **匯入地點不要用舊分類 key**：`outdoor`、`indoor`、`night_market`、`park`、`temple`、`oldshop`、`shopping`、`hiking`、`daytrip`、`indoor_sport` 已廢除，寫入後篩選列會直接顯示英文 key。匯入後用 `select category, count(*) from dating_map_places group by 1` 確認只剩上表的合法值

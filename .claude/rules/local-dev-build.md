---
paths:
  - "src/**"
  - "layouts/**"
  - "content/**"
  - "static/**"
  - "vite.config.ts"
  - "package.json"
---

# 本機預覽與打包

> **paths-scoped**：碰到上面這些檔案時自動載入；只開 `hugo server` 或用 Playwright 測、沒碰檔案時要主動 Read。內容自 CLAUDE.md 原文搬來（2026-12-24），沒有改寫，只調整標題層級。指令本身仍在 CLAUDE.md「常用指令」。

## hugo server 陷阱

> `hugo server` 開著時跑 `yarn build`，livereload 會重新整理頁面，Playwright 先前抓到的 DOM 元素全部失效；rebuild 後要重新 navigate 再測。
>
> `hugo server` 是 Fast Render 模式：改了 `layouts/` 或 `yarn build` 換掉 bundle 後，**已開過的頁面不會重新產生**（curl 拿到的還是舊 HTML）。`touch` 該頁的內容檔（破關地圖是 `content/adventure-map/_index.md`）再看，或起 server 時加 `--disableFastRender`。`hugo server` 開著時 `yarn build` 偶爾會因檔案被鎖而失敗，再跑一次即可；但失敗過一次後 `hugo server` 常會卡在 sync，bundle 一直回 500（頁面像舊版或空白），要重開 server。**失敗時 `static/assets/` 可能已被刪掉、新檔沒搬進來**（bundle 仍引用 `island3d-*.js`，推上去立體小島會 404）：commit 前先 `git status` 確認 `static/assets/` 沒有 ` D`，有就關掉 `hugo server` 再 build 一次。
>
> 換 port 一定要同時給 `--baseURL`：`list.html` 用 `absURL` 載 bundle，會指向 `localhost:1313`，跨 port 被 CORS 擋下，地圖整頁空白、沒有任何卡片。
>
> 1313 已在跑**不代表 baseURL 是 1313**（可能是別的 session 用其他 baseURL 起的，曾指向 1414 導致整頁無樣式）。測試前先 `curl -s http://localhost:1313/adventure-map/ | grep -o 'href="[^"]*css[^"]*"'` 看 bundle 指向哪個 port，不對就自己開另一個 port＋`--baseURL`。

## 分包

**分包（2026-12-11 起）**：入口是 `src/apps/adventure-map/main.ts`（只有兩支 CSS 和 `import('./index')`），主程式、公帳 `ledger.ts`、行程地圖 `tripmap.ts`（含 Leaflet）、立體小島各自是 `static/assets/` 裡帶 hash 的分包。公帳在第一次 `renderAll` 後背景載入（`index.ts` `renderLedgerPanel`），行程地圖按下才載。

- **不要把主程式改回直接當入口，分包也不能 import 入口裡的模組**：`list.html` 用 `js/adventure-map.bundle.js?v=…` 載入口，分包若從入口拿共用模組會用不帶 `?v=` 的網址，瀏覽器當成另一個模組，整個 App 初始化兩次、產生第二份狀態（曾讓「地圖選」一打開就被關掉）。分包需要的資料由呼叫端當參數傳進去，只用 `import type`。`vite.config.ts` 的 `codeSplitting.groups` 把 Vite 的 preload-helper 拆出來也是同一個原因。改完 build 後用 `grep -l 'adventure-map.bundle.js' static/assets/*.js` 確認沒有分包引用入口（應該沒有輸出）
- `index.ts` 只能用 `import type` 引用 `ledger` / `tripmap`；要呼叫裡面的函式走 `loadLedgerModule()` 或 `await import('./tripmap')`，靜態 import 會把它們拉回首屏
- **部署會補回最近 30 天被換掉的舊分包**（`scripts/keep-old-chunks.sh`，2026-12-24）：手機的 `sw.js` 先開上次存的舊頁面，舊頁面會抓舊 hash 的分包；以前部署就刪光，公帳跳「載入失敗，請檢查網路」。有人回報這句時，先 `curl` 舊分包看是不是 404，不要只查網路或 Supabase
- `localDate` / `currentMonth` 搬到 `dates.ts`（`ledger.ts` 仍轉出），主程式用這兩個不必先載公帳

## Vite 打包輸出路徑（`yarn build` 後的結果）

| 入口 | 輸出位置 |
| --- | --- |
| `src/apps/adventure-map/index.html` | `static/js/adventure-map.bundle.js` + `static/css/adventure-map.bundle.css` |
| 共用 JS chunks | `static/assets/` |

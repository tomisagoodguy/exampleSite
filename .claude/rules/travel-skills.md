---
paths:
  - "layouts/travel/**"
  - "static/adventure-map/tainan-2026/**"
  - "src/apps/adventure-map/trip*.ts"
  - "supabase/functions/line-webhook/checkup*.ts"
---

> **paths-scoped**：碰到上面這些檔案時自動載入；使用者要排旅行、查景點時要主動 Read（見 CLAUDE.md「旅行規劃」）。內容自 CLAUDE.md 原文搬來（2026-12-24），只把標題升一級，沒有改寫。

# 旅遊 skill 怎麼選（2026-12-17）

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

## 新旅行一條龍（使用者說「要去 OO」「排 OO 的旅行」時照這個跑）

1. 先看破關地圖已有的：同縣市懶人包（`dating_map_guides`，含 `🧳全台收藏`）、願望清單地點、`done` 地點、👎 的地點，以及長假規劃器／LINE「連假 N天」的方案；有現成的先拿來改
2. 研究：`travel-planner` 平行跑五個子 skill，只補現成資料沒有的
3. 查證：照 `travel-itinerary-book` 的查證流程，每站至少兩個來源核對營業時間、公休、票價、歇業
4. 排程：寫成懶人包（每天一條、同一個 `trip_key`、`sort_order` 連號、`source_url` 填 `/adventure-map/<slug>/`），排進行程後跑 🩺 健檢，有 ❌ 先改
5. 介紹頁：`trip-planner-picturebook` 寫 `dating_map_docs.html`（日系繪本風、稱「寶寶」、`.near`／`.alt`／`trip-export.js` 照上面的規則），複製載入頁資料夾
6. 結果只進資料庫（懶人包、地點、旅行卡片），網頁與 LINE 讀同一份，不另寫一套演算法；不新增推播；版面先看手機
7. 寫資料庫（SQL、RPC）與部署前先問使用者

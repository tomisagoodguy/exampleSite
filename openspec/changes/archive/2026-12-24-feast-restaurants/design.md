## Context

- 「🍴 去哪吃」（網頁 `foodfinder.ts`、LINE `food.ts`）以「現在或某一餐、附近、有開」為主，規則共用 `foodrules.ts`。它沒有節日、過節類型與每人預算
- 節日日期已在 `dating_map_occasions`（`xmas`、`newyear`、`valentine` 等，`lead_days` 21），推薦期間的判斷只有 `ranking.ts` 的 `occasionActiveOn` 一份。生日與紀念日目前沒有存任何地方
- 2026-12-17 用 SQL 量到：雙北加基隆的米其林店 145 家，其中 68 家 `cuisine` 是 null；全部名單店 3,273 家，128 家連到願望清單地點
- `food_lists_build.py` 的 `Shops.find` 先比地址（樓層已去掉），同地址只要座標差 80 公尺內就算同一家，不看店名。所以晶華酒店裡的餐廳全併進 Pierre Hermé，樂群三路 200 號的餐廳併進 Old Bridge 義式冰淇淋
- 原始名單 JSON 在遠端分支 `food-lists-raw`、`food-lists-raw-2`；`dating_map_save_food_lists` 只 upsert、不刪舊名單項
- Threads 搜尋頁在 2026-12-17 對本機回 429，所以候選店來源是聲量排行、食記整理文與 Google 地圖

## Goals / Non-Goals

**Goals:**

- 三步內（節日、類型、每人預算）拿到可以打電話訂位的大餐名單，網頁與 LINE 結果相同
- 名單店的星級與料理類型可信，重新匯入也不會再錯

**Non-Goals:**

- 不抓 Threads、不做自動蒐集排程、不代訂位、不查即時空位
- 不推播 LINE，不改圖文選單；私人的紀念日準備提醒屬於 `anniversary-planner`，不在這裡做
- 不估價：來源沒寫價格就顯示「價格沒查到」
- 不使用 Google Places 配額；節日當天營業與否以訂位時店家說的為準
- 只收雙北與基隆，其他縣市之後再說
- 不動「🍴 去哪吃」現有的種類與排序

## Decisions

### 精選店獨立一張表

`dating_map_feast_shops` 存精選店，不寫進 `dating_map_places`（會塞進願望清單），也不寫進 `dating_map_food_shops`（那張由匯入腳本管理，`dating_map_food_awards.list_key` 有 CHECK 限制六份名單）。考慮過在名單裡加第七份，但價格、電話、公休與推薦原因都沒有欄位可放。

### 規則放在純模組 feast-rules

類型、預算級距、節日選項、篩選排序與提醒判斷全在 `feast-rules.ts`（不用 Deno 全域、不用 `npm:`），網頁與 LINE 直接 import。網頁用既有的帶密碼 client 直接讀表，不另開 API 端點，因為這個功能不需要伺服器金鑰。

### 節日決定用餐日期

選節日的作用是定出日期：聖誕、跨年、情人節取 `dating_map_occasions` 最近一次還沒過的 `start_date`；生日、紀念日取使用者存的月日換算成下一次；另有「📅 其他日子」讓網頁直接挑日期。日期用來排除固定公休的店與顯示倒數。所有店都適用所有節日，不另外標，避免沒有根據的分類。

### 生日與紀念日只存資料庫

存在 `dating_map_settings` 的 `feast_dates`，形狀 `[{"key":"birthday-a","label":"生日","md":"MM-DD"}]`，讀取沿用該表的密碼 policy，寫入走 `dating_map_save_feast_dates`。repo 公開，所以真實日期與名字不寫進 SQL 檔、測試或文件，舉例用虛構日期。

這份日期兩個人用同一組網頁密碼都看得到。暫存中的 change `anniversary-planner` 存的是只有主人在 LINE 私訊看得到的紀念日（`dating_map_reminders`，網頁密碼讀不到），兩邊不共用、不同步，本功能也不讀那張表，避免準備驚喜的內容出現在網頁。網頁存日期的地方要寫明「兩個人都看得到」。

### 精選在前、米其林名單在後

先列精選店，再列 `dating_map_food_list_spots` 中 `list_keys` 含 `michelin`、且 `feastKindsOf` 對得到過節類型的店。同一家（店名正規化後相同，或 150 公尺內店名互相包含）只留精選那筆並加上米其林徽章。必比登、500碗等以小吃為主，不列入。

### 合併規則改看店名

`Shops.find` 同地址時，店名正規化後相同或互相包含才算同一家，拿掉 80 公尺條件。代價是中英文店名不同的同一家會變兩筆；重複只是多一列，掛錯星級則是錯誤資訊，所以選前者。確定是同一家的別名另列在腳本常數 `SAME_SHOP`。

### 料理類型對照檔

`scripts/michelin_cuisine.json` 以店名為鍵，值是 `{cuisine, source}`，`source` 是整理米其林名單的媒體頁或店家官網（米其林官網的 robots.txt 禁止自動讀取，不爬）。匯入腳本在名單沒有料理類型時才套用。查不到來源的留 null，該店就不出現在過節大餐。

### 修正資料分兩步，刪除要先確認

先用 `dating_map_save_food_lists` 寫入重建結果（只增不刪），再用 `fix_food_list_merge.sql` 刪掉掛錯店的名單項。刪除清單由重建前後比對產生，先給使用者看筆數與樣本，確認後才執行。

## Implementation Contract

**資料表 `dating_map_feast_shops`**

| 欄位 | 規則 |
| --- | --- |
| `name`、`area`、`address` | 必填；`area` 為縣市＋行政區 |
| `google_place_id` | 必填、唯一 |
| `lat`、`lng` | 必填 |
| `kinds` | text[]，至少一個，只接受 `teppanyaki`、`steak`、`hotpot`、`italian`、`japanese`、`french`、`omakase`、`bistro` |
| `price_min`、`price_max` | 每人、未含服務費，整數；來源沒寫就兩欄都 null |
| `price_note` | 選填，例如「一鍋 3,200 元」「另加 10%」 |
| `phone` | 選填 |
| `closed_weekdays` | int[]，0 是週日；null 是沒確認，空陣列是沒有固定公休 |
| `reason` | 必填，80 字內，只寫來源有的內容 |
| `sources` | jsonb，1 到 5 筆 `{title, url}`，https |
| `buzz` | 選填，例如「約會鐵板燒網路聲量第 1」 |
| `checked_at`、`hidden` | 查證日期；歇業時把 `hidden` 設 true |

RLS 開啟，只有帶密碼的 SELECT；網頁不能寫，增修用 SQL。

**`feast-rules.ts` 介面**

- `FEAST_KINDS`：八類的標籤；`BUDGETS`：`any` 不限、`b1` 1,500 以下、`b2` 1,501–3,000、`b3` 3,001 以上
- `feastDates(occasions, saved, today)` 回傳 `{key, label, emoji, date, daysLeft}[]`，依日期排序
- `feastKindsOf(name, cuisine)` 回傳過節類型陣列，對不到回空陣列
- `pickFeast(shops, listed, {kind, budget, date})` 回傳 `{picks, unknownPrice, closed}`
- `bookingReminder(dates, today, dismissed)` 回傳最近一個 0 到 21 天內、沒被關掉的日子或 null

**預算判斷**：`price_min` 到 `price_max` 與級距有重疊就算符合。沒有價格的放 `unknownPrice`，畫面上排在符合的店後面並標「價格沒查到」。

**LINE**（2026-12-17 使用者試用後改）：整句 `吃大餐`、`平日大餐`、`約會餐廳`、`過節大餐`、`節日大餐`、`慶生餐廳`、`生日大餐`、`約會大餐` 進入流程，預設平常日，選類型就列出全部（不限預算），日子和預算用 Quick Reply 換；postback 是 `{"s":"ft","o":<節日鍵>,"k":<類型>,"b":<預算>}`，300 字元內。結果一次回兩則：前 11 家是左右滑卡片，其他是清單（一張 10 家），不分頁；有電話才出現「📞 訂位」。「找吃的」選單多一顆「🥂 吃大餐」。

**網頁**：hero 的 `#adv-feast-btn` 按下才動態載入 `feast.ts`；分包不得引用入口 bundle。提醒列 `#adv-feast-remind` 可關閉，關閉紀錄以「節日鍵＋日期」存 localStorage `adv-feast-dismissed`，明年會再出現。

**失敗時**：精選表或名單讀不到，各自當成空的並在畫面寫「這份沒讀到」；兩份都讀不到才顯示失敗。節日表讀不到時仍可用生日、紀念日與其他日子。符合條件是 0 家時，提示放寬預算並給「不限預算」按鈕。

**範圍內**：上述資料表、規則、網頁、LINE、提醒、合併修正、料理類型補齊、CLAUDE.md 說明。**範圍外**：Non-Goals 所列，以及每日推播、去哪玩排序、偏好學習。

## Risks / Trade-offs

- [價格與公休會過期] → 卡片顯示查證日期，並寫「訂位時再確認」；聖誕、跨年店家常改賣節日套餐，這兩天另外加一句提醒
- [聲量排行是討論量，不是好評，食記可能有業配] → `buzz` 只寫「網路聲量」，來源連結都放在卡片上
- [合併規則改嚴後同一家變兩筆] → 重建後列出同地址不同名的組合人工看過，確定同一家的加進 `SAME_SHOP`
- [重建時 `shop_key` 改變，願望清單連結或 Google 快取掉了] → 重建前後比對 `place_id` 有值的店，執行 `dating_map_food_link_places` 後筆數不得少於執行前
- [hero 多一顆按鈕，手機放不下] → 390px 寬截圖確認，與「🍴 現在去哪吃？」並排或換行都不得蓋到其他按鈕

## Migration Plan

1. 執行建表與 RPC 的 SQL（只有新增）
2. 寫入候選店
3. 重建名單並寫入，使用者確認刪除清單後執行修正 SQL
4. push 後用完整 commit SHA 部署 line-webhook，網頁由 GitHub Actions 部署

退回：還原 commit 並重新部署舊 SHA 即可，新表留著不影響其他功能。執行第 3 步前把受影響的店與名單項匯出到 repo 外，需要時寫回。

## Open Questions

(none)

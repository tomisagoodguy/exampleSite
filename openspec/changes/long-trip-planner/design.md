## Context

懶人包存在 `dating_map_guides`／`dating_map_guide_stops`，前端 `index.ts` 啟動時整包讀進 `this.guides`，地點在 `this.allPlaces`（有 `area` 縣市＋鄉鎮區、`is_indoor`、`category`、`status`），節慶表在 `this.occasions`。多日旅行以 `trip_key` 串起，標題 `Day N`（`data.ts` `guideDay()`）。網頁已有「📅 照這個排行程」（`index.ts` `applyGuide`，把各站 `updatePlace` 成 `confirmed`＋`visit_date`＋`sort_order`）與旅行卡片（`saveTrip` → `dating_map_save_doc`）。LINE 端 `suggest.ts` `buildMultiTrips`／`suggestMulti` 只隨機抽一趟現成多日旅行。

截至 2026-12-13：182 條懶人包、759 站、15 個 `trip_key`（其中雪山、嘉明湖、玉山要申請入山），`stay` 地點只有 11 筆，`cost` 有寫金額的站 59 個。

## Goals / Non-Goals

**Goals:**

- 指定天數、預算、出發日、交通方式，馬上看到 3 個可比較的方案
- 每天都知道去哪、住哪一區、下雨怎麼辦，整趟大概花多少
- 選好的方案一鍵排進行程或存成旅行卡片，不用手動一天天排

**Non-Goals:**

- 不查即時票價、房價、班次：金額全是估算常數，畫面明寫「估算」
- 不改資料庫、不新增 RPC
- 不推薦訂房：住宿只給區域與附近存過的住宿名稱
- 不做連假快捷鍵與 LINE 指令（見 Open Questions）

## Decisions

### 規劃邏輯放在前端動態載入的模組

`tripplanner.ts` 上半部是不碰 DOM 的純函式（`planTrips`、`withWeather`、`planText`…），下半部是 modal；由 `index.ts` 按下按鈕時 `await import('./tripplanner')` 載入，只從共用模組（`ui`、`data`、`occasions`）拿東西，寫入交給呼叫端 callback。資料都已在前端，不用多一支 RPC；純函式也方便之後搬到 LINE bot。替代方案是寫成 SQL function，但季節、天氣、交通規則都要在 SQL 重寫一次，且網頁已有全部資料。

### 候選方案有兩種來源

(a) 同 `trip_key` 的多日旅行：同一天的路線 A／B 只留第一條，超過 N 天取前 N 天，不足時從「同交通分區、離這趟中心 40 公里內」的一日懶人包一路接最近的；接不滿就不列。(b) 縣市聚落：每個非北北基縣市，取該縣市的一日懶人包，加上同交通分區、離縣市中心 40 公里內的，從離士林最近的那條開始一路接最近的（跨縣市加 15 公里懲罰），不重複地點。

兩種都排除：要申請入山或住山屋、攀岩溯溪、紮營等（`NOT_CASUAL`，比 LINE 多了「需申請／線上申請／山屋／紮營」）、整條都去過的、節慶限定但日期不在推薦期間的；(b) 另外排除季節不合的。

### 同交通分區才能接在一起

40 公里直線距離會跨過雪山山脈（宜蘭接到三峽）或海（小琉球接到東港），所以接續時要求兩條懶人包的主要「縣市＋鄉鎮區」落在 `TRIP_TRANSPORT_RULES` 的同一條規則。

### 分數

- 季節：每天當季 +1、全年 0、不合 −2，取平均 ×0.8
- 節慶：日期範圍內有推薦期間的節慶路線，每個 +1，上限 1.5
- 預算：在預算內 +0.8；超過扣 `超出比例 ×4`，上限扣 2
- 辛苦程度：`單程時數 ×2 ÷ 天數 ×0.25`；近程（單程 < 2 小時）排 4 天以上，每多一天扣 0.3
- 沒去過的縣市（`status = 'done'` 的地點所在縣市以外）：勾「優先沒去過」時 +1.2、去過 −0.3；沒勾時沒去過 +0.15
- 去過的地點比例 ×0.8 扣分；想做清單的地點每個 +0.25，上限 0.75
- 現成多日旅行 +0.3，延長的每天 −0.1

取前 3 名，先盡量不同主要縣市，不夠再補。

### 住宿、交通、預算用規則表與估算常數

每晚住哪：當天各站地點最多的「縣市＋鄉鎮區」，附近 5 公里內 `stay` 地點最多 2 個當提示；最後一天不住。交通：`data.ts` `TRIP_TRANSPORT_RULES` 依整趟最多的「縣市＋鄉鎮區」比對（小琉球、綠島蘭嶼、澎金馬、花蓮、台東、宜蘭、桃竹苗、中部、西部遠程、近程），每條有大眾運輸與開車說明、每人來回、當地每天、開車每台車來回與單程時數；離島選開車時改用大眾運輸並註明。預算＝交通＋住宿（`TRIP_STAY_PER_NIGHT` ×晚數）＋吃（`TRIP_FOOD_PER_DAY` ×天數）＋門票：各站 `cost` 取第一個「N 元」當每人價 ×2，「停車」金額只在開車時算一次，只寫「免費」算 0，其他文字不算。

### 雨天備案

當天室內地點過半就寫「本來就以室內為主」；否則找同縣市、室內為主、不在這趟裡的一日懶人包（最近的，同一趟不重複）；找不到就列 5 公里內 2 個室內地點；都沒有就不寫。

### 天氣：7 天內才查，自己拼的方案才重排

出發日在今天起 7 天內，把 3 個方案每天的中心點一次送 Open-Meteo（多座標逗號分隔），快取 1 小時，查不到照原樣顯示。(b) 方案試所有排列（最多 120 種），讓「戶外比例 × 降雨機率」總和最小，比原順序少 15 以上才換，換了重算住宿與備案並在卡片註明。(a) 現成旅行的順序有路線邏輯（例如先到花蓮市區再進太魯閣），只顯示天氣不重排。

### 動作沿用既有寫入

「📅 排進行程」先確認，再依序把每天各站的 `idea`／`proposed` 地點 `updatePlace` 成 `confirmed`、那天日期、接在當天最後；跨天重複的地點只排第一次。「✈️ 存成旅行卡片」先確認，再呼叫 `saveTrip`（標題、`date_text` M/D–M/D、摘要每天一段、`🧳`、標籤 `🧳長假規劃器`、`area_prefix`＝主要縣市）。「📋 複製文字」產生給 LINE 的純文字。

## Implementation Contract

**行為：**

- 懶人包分頁標題列有「🧳 長假規劃器」，按下載入模組並開 modal
- 按「幫我排」後在同一個 modal 列出最多 3 個方案；組不出時顯示「湊不出這麼多天的行程」
- 每個方案：標題、縣市與日期、推薦理由、每天（日期、天氣、懶人包標題可點、站數與時段、住宿、雨天備案）、交通、花費估算與 ✅／⚠️、提醒、三個動作按鈕
- 點懶人包標題關掉 modal、清篩選並捲到那條

**介面：**

- `openTripPlanner({ guides, places, occasions, onSchedule, onSaveTrip, onOpenGuide })`
- `planTrips(data, { days, budget, startDate, transport, preferNew }): PlanOption[]`
- `withWeather(options, data, input, today): Promise<PlanOption[]>`
- `data.ts`：`TripTransportPref`、`TripTransportRule`、`TRIP_TRANSPORT_RULES`、`TRIP_STAY_PER_NIGHT`、`TRIP_FOOD_PER_DAY`、`tripTransportRule(area)`

**失敗模式：**

- 天氣查不到：`console.warn`，方案照樣顯示，不重排
- 模組載不到：沿用 `chunkFailed` 顯示「載入失敗，請檢查網路再試一次」
- 寫入失敗：沿用 `withPassphrase` 的錯誤處理

**驗收：**

- `tsc --noEmit --strict` 對 `src/apps/adventure-map/index.ts` 沒有新錯誤
- 以 2026-12-13 的真實懶人包資料跑 `planTrips`（一次性 node 腳本）：3 天、2 天、5 天、4 天各有 3 個方案，不含需申請的路線，宜蘭不會接到新北
- 手機上按「排進行程」後各天行程出現對應地點；「存成旅行卡片」後旅行分頁多一張卡片

**範圍：**

- 在內：上列模組、規則表、按鈕、樣式、兩個寫入動作
- 不在內：資料庫變更、LINE 指令、連假快捷鍵、真實票價房價

## Risks / Trade-offs

- [估算常數跟實際差很多] → 畫面與複製文字都寫「估算」，門票只算來源有寫的；常數集中在 `data.ts`，要調整改一處
- [`stay` 地點很少，多數晚上沒有住宿提示] → 至少一定有區域；之後多存住宿就自動出現
- [有些縣市只有 1–2 條一日懶人包，湊不滿天數] → 該縣市不列，交給現成旅行或其他縣市；每週排程的「🧳 全台收藏」會持續補
- [方案只拼「一天一條」，半日路線那天會偏空] → 時段顯示讓人看得出來，之後可考慮兩條半日併一天

## Migration Plan

1. 合併後 `yarn build`、push（只有前端）
2. 回滾：拿掉 `list.html` 的按鈕即可，模組不會被載入

## Open Questions

- **2027 連假快捷鍵**：人事行政總處 116 年辦公日曆表（dgpa.gov.tw）網頁與 PDF 都擋自動讀取，無法對官方來源核對（新聞報導的版本可能是修訂前的），這次不做；之後可人工核對後把日期寫進 `data.ts` 常數。
- **LINE「連假 3天」／「連假 3天 預算8000」**：這次沒做。做法建議：把 `tripplanner.ts` 純函式那段複製到 `line-webhook/tripplan.ts`（Deno，不能 import 前端）、`suggest.ts` 的 `GUIDE_SELECT` 補地點 `area`、`parse.ts` 加整句比對 `^連假\s*([2-5])\s*天(?:\s*預算\s*(\d+))?$`，回覆第一名方案文字（`planText`）＋每天懶人包按鈕；出發日用下一個週六。因為 webhook 無法在本機型別檢查、出錯會影響整個 bot，需另開 change 並實機測。

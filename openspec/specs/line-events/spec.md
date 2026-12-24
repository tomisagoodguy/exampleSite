# line-events Specification

## Purpose

讓兩個人在 LINE 與破關地圖網頁查到雙北與基隆近期活動：資料每天自動同步，以卡片呈現，並能接著找附近吃的或附在每週推播裡。

## Requirements

### Requirement: 活動資料表與權限控制
系統 SHALL 在 `adventure-map` 建立 `public.dating_map_events` 資料表，開啟 RLS，只允許帶有有效 `x-dating-map-pass` 的請求讀取，並透過 `SECURITY DEFINER` RPC 寫入與刪除。

#### Scenario: 未授權讀取被阻擋
- **WHEN** 客戶端未帶正確 `x-dating-map-pass` 查詢 `dating_map_events`
- **THEN** RLS 回傳空結果集，不得洩漏任何活動資料

#### Scenario: 冪等批次同步寫入
- **WHEN** 同步端點以同一組 `(source, external_id)` 再次呼叫 `dating_map_upsert_events`
- **THEN** 更新既有列內容而不產生重複資料，並清理所有來源已結束超過 7 天的舊活動

---
### Requirement: 雙北／北北基 Open Data 自動同步
系統 SHALL 透過 `line-webhook/events-sync` 與每日 `pg_cron` 排程，自動從文化部藝文活動 Open Data 同步台北市、新北市、基隆市近期實體活動。

#### Scenario: 每日排程同步成功
- **WHEN** `pg_cron` 攜帶正確 `x-reminder-key` 呼叫 `POST /events-sync`
- **THEN** 函式抓回文化部指定分類 JSON、篩選北北基且 `end_date >= today` 之活動、自動歸類至 `exhibition`/`market`/`season`/`music` 並寫入 `dating_map_events`，回傳同步筆數

#### Scenario: 未授權呼叫同步端點
- **WHEN** 請求未帶有效 `x-reminder-key` 或 `x-dating-map-pass`
- **THEN** 回傳 HTTP 403 且不執行任何資料庫寫入

---
### Requirement: LINE 活動指令與繪本風卡片查詢
系統 SHALL 在 LINE Bot 支援文字指令與按鈕查詢近期活動，並以日系繪本風 Flex Carousel 回覆，附「🍴 找吃的」連動。

#### Scenario: 查詢近期或分類活動
- **WHEN** 授權使用者傳送 `最近活動`、`週末活動`、`展覽`、`市集`、`花季`、`演出`、`免費活動` 或 `室內活動`
- **THEN** Bot 查詢 `dating_map_events` 並回覆最多 5 張 Flex 卡片（標示期間、快結束／免費／精選標籤、場地、摘要、活動詳情與地圖連結），並附 Quick Reply 切換分類或看更多

#### Scenario: 活動卡片連動找吃的
- **WHEN** 使用者點擊活動卡片上的「🍴 找吃的」按鈕
- **THEN** Bot 以該活動座標進入既有食物類型選單流程，找該場地附近有開的餐廳

---
### Requirement: 每週推播整合近期活動
系統 SHALL 擴充 `line-webhook/push` 支援 `includeEvents` 參數，讓每週四「每週去哪玩」推播可一併附上本週末精選或即將結束的活動卡片。

#### Scenario: 推播附帶活動卡片與 dryRun 驗證
- **WHEN** 排程以 `includeEvents: true` 呼叫 `POST /push`（含 `dryRun: true`）
- **THEN** 系統附加本週末精選／快結束活動卡片，通過 LINE `validate/push` 格式驗證並在回應列出附帶活動摘要

---
### Requirement: LIFF 入口與破關地圖網頁同步呈現
系統 SHALL 在 LIFF「記一筆」的「🗺️ 去哪玩」分頁新增活動入口，並在破關地圖網頁的「🎪 活動」分頁顯示活動清單（分頁行為見 `events-browse` 規格）。

#### Scenario: 破關地圖瀏覽、篩選與收進願望清單
- **WHEN** 使用者開啟破關地圖並切到「🎪 活動」分頁
- **THEN** 顯示進行中與即將開始的活動清單，可依四大分類切換、手動新增／刪除活動，並可一鍵將活動場地收進願望清單

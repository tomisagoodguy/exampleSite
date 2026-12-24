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
系統 SHALL 以每日 `pg_cron` 排程 `line-events-sync`（UTC 20:00，台北 04:00）呼叫 `line-webhook/events-sync`，同步台北市、新北市、基隆市近期實體活動，並把結果寫進 `dating_map_job_runs`。來源與去重規則見「多來源同步與跨來源去重」。

#### Scenario: 每日排程同步成功
- **WHEN** `pg_cron` 攜帶正確 `x-reminder-key` 呼叫 `POST /events-sync`
- **THEN** 函式只收北北基且 `end_date >= today` 的活動、歸類至 `exhibition`/`market`/`season`/`music` 並寫入 `dating_map_events`，執行紀錄列出各來源筆數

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

---
### Requirement: 多來源同步與跨來源去重
系統 SHALL 透過 `line-webhook/events-sync` 與既有每日 `pg_cron` 排程，自動從文化部 iCulture、觀光署觀光資訊資料庫「活動」、新北市文化局藝文活動三個官方來源同步台北市、新北市、基隆市近期實體活動，並在跨來源重複時只保留一筆。

#### Scenario: 多來源同步成功
- **WHEN** `pg_cron` 攜帶正確 `x-reminder-key` 呼叫 `POST /events-sync`
- **THEN** 函式平行抓取三個來源、篩選北北基與期間、推斷分類與 tag，每個來源各自寫入 `dating_map_events`，回應列出各來源筆數、補座標筆數與去重筆數

#### Scenario: 單一來源抓取失敗
- **WHEN** 其中一個來源逾時或回應格式錯誤
- **THEN** 該來源不寫入也不刪除任何既有列，其他來源照常同步，回應標示該來源失敗

#### Scenario: 來源下架活動
- **WHEN** 某自動來源整批抓取成功且有資料，而既有列不在這批資料中
- **THEN** 系統刪除該來源這些已不在清單上的列；`curated` 與 `manual` 不得整批刪除

#### Scenario: 跨來源重複活動
- **WHEN** 兩個來源的標題正規化後 key 相同
- **THEN** 只寫入優先序較高的來源（`manual` > `curated` > `iculture` > `tourism` > `ntpc`）

---
### Requirement: 活動反應紀錄
系統 SHALL 讓授權使用者對活動表示「想去」或「沒興趣」，並依 `x-dating-map-who` 按人記錄在 `dating_map_event_signals`，同一人同一場只保留最新一筆。

#### Scenario: LINE 卡片按想去
- **WHEN** 授權使用者在 LINE 活動卡片按「💖 想去」
- **THEN** 系統記一筆 `want`、把活動收進願望清單（已有同名地點則沿用並升為 proposed）並幫該人按讚，回覆確認訊息與「🎪 再看活動」按鈕

#### Scenario: LINE 卡片按沒興趣
- **WHEN** 授權使用者按「🙅 沒興趣」
- **THEN** 系統記一筆 `skip`，之後查詢活動時不再出現這場

#### Scenario: 網頁收進願望
- **WHEN** 使用者在破關地圖網頁按活動的「➕ 收進願望」
- **THEN** 除了原本建立願望之外，另記一筆 `want`（`via='web'`），記錄失敗不影響願望建立

---
### Requirement: 活動口味排序
系統 SHALL 依活動反應、願望後續是否去過與既有分類口味計算活動口味，並在 LINE 活動查詢排序中加權，同時保留探索空間。

#### Scenario: 依口味排序
- **WHEN** 使用者查詢活動且已有反應資料
- **THEN** 符合口味（分類、tag、場地、地區、免費／付費、室內／戶外）的活動排序往前，卡片標示推薦原因

#### Scenario: 換換口味
- **WHEN** 已有反應資料且第一頁有 5 格
- **THEN** 最後一格放一張口味表尚未涵蓋類型的活動，標示「🧭 換換口味」

#### Scenario: 沒有反應資料
- **WHEN** 還沒有任何活動反應
- **THEN** 排序與原本相同，只以既有分類口味作輕微加權

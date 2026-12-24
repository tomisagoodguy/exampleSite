## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: 雙北／北北基 Open Data 自動同步
系統 SHALL 以每日 `pg_cron` 排程 `line-events-sync`（UTC 20:00，台北 04:00）呼叫 `line-webhook/events-sync`，同步台北市、新北市、基隆市近期實體活動，並把結果寫進 `dating_map_job_runs`。來源與去重規則見「多來源同步與跨來源去重」。

#### Scenario: 每日排程同步成功
- **WHEN** `pg_cron` 攜帶正確 `x-reminder-key` 呼叫 `POST /events-sync`
- **THEN** 函式只收北北基且 `end_date >= today` 的活動、歸類至 `exhibition`/`market`/`season`/`music` 並寫入 `dating_map_events`，執行紀錄列出各來源筆數

#### Scenario: 未授權呼叫同步端點
- **WHEN** 請求未帶有效 `x-reminder-key` 或 `x-dating-map-pass`
- **THEN** 回傳 HTTP 403 且不執行任何資料庫寫入

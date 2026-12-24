## Context

`line-events-radar` 上線後只有文化部 iCulture 一個自動來源（2026-12-13 查線上 85 筆全是 `iculture`，市集 0 筆）。破關地圖已經有願望清單（想去／去過／不想去）、`dating_map_taste` 分類口味 view 與出遊回饋，但活動推薦沒有用到這些訊號。

查過的來源：
- 觀光署觀光資訊資料庫「活動」V2.0：`media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Event-json.zip`（政府資料開放平臺 7778，每日更新，免金鑰），欄位有 EventName、Description、PositionLat/Lon、PostalAddress、StartDateTime、EndDateTime、IsAccessibleForFree、EventStatus
- 新北市文化局藝文活動：`data.ntpc.gov.tw/api/datasets/781b822e-214a-4b9a-b4db-32c9f4626d98/csv/file`（每日更新，CSV，免金鑰）
- 不採用：`travel.taipei/open-api`（Cloudflare challenge）、其 blob 鏡像（每月才更新）、KKTIX、Accupass（沒有公開 API）、華山 1914／松山文創官網（要爬站，交給每週去哪玩排程以 `curated` 補）

## Goals / Non-Goals

- **Goals**:
  - 只用官方開放資料，不爬站、不繞驗證、不加新金鑰
  - 同一場活動在多個來源出現時只推一次
  - 從你們已經在做的動作學口味（LINE 想去／沒興趣、網頁收進願望、願望標去過、既有分類口味），不另外要求填問卷
  - 口味資料按人記，偏好偵探可以直接讀
- **Non-Goals**:
  - 不改 `dating_map_taste` 本身（另一條工作在做偏好偵探）
  - 不新增 `pg_cron` 排程，沿用 `line-events-sync`
  - 不做推播頻率個人化

## Decisions

### Decision 1: 每個來源各自寫入，整批成功才清下架活動
- `syncEvents` 平行抓 `iculture`、`tourism`、`ntpc`，每個來源回傳 `{ ok, items }`；`dating_map_upsert_events` 多一個 `p_prune`，只有 `ok=true` 且有資料時才刪同來源這次沒出現的列
- 任一來源抓失敗只影響自己，不會把舊資料清空；`curated`／`manual` 呼叫 prune 會被 RPC 擋下

### Decision 2: 跨來源去重用標題正規化 key 與來源優先序
- `dedupKey`：NFKC、轉小寫、臺→台、去年份與括號內容與標點，取前 24 字
- 優先序 `manual` > `curated` > `iculture` > `tourism` > `ntpc`；同步時先載入現有 `manual`／`curated` 的 key，自動來源撞到就不寫
- key 存進 `dedup_key` 欄位，之後要調整規則可以重算

### Decision 3: 活動反應表按人記，口味用 view 算
- `dating_map_event_signals`（`event_key` = `source:external_id`，活動被清掉後反應仍保留特徵欄位），`unique(event_key, person)`，寫入只走 `dating_map_event_signal` SECURITY DEFINER RPC，`person` 由 `dating_map_request_actor()` 決定
- `dating_map_event_taste`（security_invoker）：想去 +2、沒興趣 -2、想去後連到的地點標 done 再 +3，以 `exp(-天數/180)` 衰減；特徵權重分類 1、tag 0.7、場地 0.6、地區 0.4、免費／付費 0.3、室內／戶外 0.3；`dating_map_taste` 分類 raw × 0.5 當先驗；`weight = raw / (|raw| + 3)`

### Decision 4: 排序加口味分並保留探索格
- 原本分數加上口味（各特徵 weight × 係數，最多 +80）與「有人想去」+40；按過沒興趣的活動不出現
- 有反應資料後，第一頁最後一格放一張口味表裡還沒出現過的類型，標「🧭 換換口味」，避免越推越窄

### Decision 5: 想去直接接願望清單
- LINE「💖 想去」：同名地點已存在就沿用（idea 升為 proposed），沒有就 `dating_map_propose` 建 proposed 地點，note 帶活動期間、地點、票價與連結，再幫按的人按讚
- 網頁「➕ 收進願望」維持原本行為，另外記一筆 `want`（`via='web'`），失敗不影響收進願望

## Risks / Trade-offs

- **觀光署 JSON 外層結構沒有實際下載驗證**（開發環境連不到該主機）：解析改為遞迴找有 `EventName` 的物件，第一次同步後要看 `/events-sync` 回應的 `bySource.tourism`
- **新北 CSV 沒有座標**：沿用 `fillMissingCoords` 以地址補，每次最多 30 筆
- **標題去重可能誤判**：同名但不同場的活動會被合併，key 只取前 24 字以降低長標題差異；有問題可以改 `dedupKey` 後重算
- **反應資料少時口味不穩**：`weight` 分母 +3 讓前幾次反應影響有限，並保留探索格

## Why

懶人包已經收了全台 182 條路線（含 15 趟多日旅行），但要排一趟 3–5 天的長假，還是得自己一條條看、自己算住哪、怎麼去、錢夠不夠。LINE「✈️ 多日行程」只是隨機抽一趟現成的，天數、預算、出發日都不能指定。

## What Changes

- 懶人包分頁標題列新增「🧳 長假規劃器」按鈕，打開表單：天數 2–5、兩人總預算、出發日（預設下一個週六）、交通（大眾運輸／開車）、「優先沒去過的縣市」
- 依輸入組出最多 3 個方案：現成多日旅行裁成或延長到 N 天，以及依縣市聚落把一日懶人包拼成 N 天；依季節、節慶、預算、從士林出發的辛苦程度、沒去過的縣市算分
- 每個方案列出每天的懶人包、站數與時段、每晚住哪一區（附近存過的住宿最多 2 個）、交通建議、雨天備案，以及花費估算（交通、住宿、吃為估算常數，門票取懶人包 `cost` 有寫的數字）與預算 ✅／⚠️
- 出發日在 7 天內時查 Open-Meteo 每天天氣；自己拼的方案依天氣把戶外為主的天排到較乾的日子，卡片註明
- 每個方案可「📅 排進行程」（每天照順序定案到那天）、「✈️ 存成旅行卡片」、「📋 複製文字」
- 不做：2027 連假快捷鍵（人事行政總處辦公日曆表無法自動讀取核對）、LINE「連假 3天」指令（列在 design 的 Open Questions）

## Capabilities

### New Capabilities

- `long-trip-planner`: 依天數、預算、出發日與交通偏好，從懶人包組出多日旅行方案，並可排進行程或存成旅行卡片

### Modified Capabilities

（無）

## Impact

- Affected specs: long-trip-planner（新增）
- Affected code:
  - src/apps/adventure-map/tripplanner.ts（新檔，動態載入）：組方案的純函式、天氣、modal
  - src/apps/adventure-map/data.ts：交通規則表 `TRIP_TRANSPORT_RULES`、住宿／餐費估算常數
  - src/apps/adventure-map/index.ts：按鈕載入規劃器、排進行程（`scheduleTripDays`）、存旅行卡片（`savePlannedTrip`）
  - layouts/adventure-map/list.html：懶人包標題列按鈕
  - src/apps/adventure-map/styles/list.css：規劃器樣式
- 資料庫：無變更（沿用 `dating_map_update`、`dating_map_save_doc` 兩支既有 RPC）
- 外部服務：瀏覽器直接呼叫 `api.open-meteo.com`（與節慶天氣卡相同）
- 部署：`yarn build` 後 push（bundle 於合併時重建）

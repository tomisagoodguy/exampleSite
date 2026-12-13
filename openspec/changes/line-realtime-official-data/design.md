## Context

`suggest.ts` 的 `fetchWeatherCoords` 一次向 open-meteo 查多個座標的逐時天氣，`summarizeWeather` 取白天 8–18 點整理成 `DayWeather`（降雨機率最大值、雨量、陣風、體感），`score` 依此打分，`cards.ts` 印天氣小卡。一日推薦、每週推播（`planFor`）與多日行程都走這個函式。地點表 `dating_map_places.area` 已有「縣市＋鄉鎮區」（網站寫「台」）。LINE 已會暫存 30 分鐘內的定位（`getSavedLocation`）。

## Goals / Non-Goals

**Goals:**

- 降雨機率與特報以台灣官方為準，空品差的日子少推戶外
- 推薦卡片與文字指令能查現場附近 YouBike 與公車
- 任一金鑰沒設、API 掛掉或格式變了都不影響原本推薦

**Non-Goals:**

- 捷運、台鐵即時到站：捷運班距短，台鐵要另查車站代碼；這次先做公車與 YouBike
- 網站前端與每週排程 prompt：瀏覽器放不了私密金鑰；排程由 `/push` 卡片自動帶到
- 不寫快取表：每次推薦多打幾次 API，量很小

## Decisions

### open-meteo 打底，官方資料覆蓋

氣象署鄉鎮預報只有 3 小時降雨機率與體感，沒有雨量與陣風，所以保留 open-meteo，同一天兩邊都有時降雨機率與體感用氣象署、雨量與陣風用 open-meteo，`source` 標 `cwa`。open-meteo 查不到時用氣象署補一筆（雨量、陣風當 0），沒有就跟以前一樣只推室內為主。合併寫在 `official.ts` `mergeOfficial`，`suggest.ts` 只換 `fetchWeatherCoords` 內部。

### 依地點 area 找氣象署資料集

`area` 前三字換成「臺」對到 22 縣市的 3 天鄉鎮預報資料集（F-D0047-001 起每縣市 +4），鄉鎮名帶 `LocationName` 篩選；篩選被拒（4xx）就改抓整個縣市自己挑。同縣市的地點合併成一次請求。沒有 `area` 的地點只用 open-meteo。回應欄位新版 PascalCase、舊版 camelCase 都接受，降雨機率與體感用 `ElementName` 含「降雨機率」「體感溫度」辨認。

### 特報與空品掛在 DayWeather 上

`DayWeather` 加選填欄位 `alerts`、`aqi`、`aqiFrom`。`isWet` 加上大雨／豪雨／颱風特報，新的 `isWindy` 是陣風 ≥ 50 或強風／颱風特報。`score`：戶外為主（室內比例 < 0.5）且 AQI > 150 回 null；AQI 101–150 扣 `1 − 室內比例`。特報沒寫有效時間時只算今天。

### 空品：今天看測站，其他天看預報

即時測站值只代表現在，所以只用在今天（週末推薦的週六當天）；其他天用環境部空品區預報，縣市對到 10 個空品區。

### 即時交通按需查

推薦多半是明天或週末，當下的到站時間沒有意義，所以不在推薦時查，改成卡片按鈕與文字指令按需查。TDX token 有效一天，存在模組變數重用並提早 10 分鐘換新；一次查詢最多打 token 1 次＋YouBike 2 次＋公車站牌 1 次＋到站（依縣市分組，通常 1 次）。公車站牌用 StopUID 前三碼判斷縣市，認不得的（公路客運）略過。

## Risks / Trade-offs

- 開發環境連不到三個官方網站，回應格式依官方文件與開源範例寫成並以假資料測試；設定金鑰後要實際打一次確認（tasks 2.x）
- TDX 免費會員有呼叫量上限，超過回 429；回覆會寫「這次沒查到」
- 氣象署鄉鎮名要跟 `area` 一致；`area` 只到縣市或寫法不同的地點只用 open-meteo

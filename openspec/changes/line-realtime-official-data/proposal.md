## Why

LINE「去哪玩」的天氣只有 open-meteo（國外模式），沒有官方預報與豪雨、強風特報，也不看空氣品質；推薦行程時也沒有任何交通即時資訊，到了現場還要自己開 App 查公車與 YouBike。台灣三個官方開放資料（交通部 TDX、中央氣象署、環境部）都有免費金鑰，接上後推薦更貼近當天實際狀況。

## What Changes

- 中央氣象署：推薦查天氣時，地點有 `area`（縣市＋鄉鎮）就再查氣象署鄉鎮 3 天預報（F-D0047-0xx），白天降雨機率以氣象署為準；同時查天氣特報（W-C0033-001），大雨、豪雨、颱風特報當作下雨，強風、颱風特報當作風大。open-meteo 查不到時，有氣象署預報的地點仍可推薦
- 環境部空品：今天用 15 公里內最近測站的即時 AQI（aqx_p_432），其他天用空品區預報（aqf_p_01）。AQI 超過 150 時戶外為主的路線不推，101–150 依戶外比例扣分
- 卡片天氣小卡標出降雨來源（氣象署）、特報、空品等級；有特報或空品橘色以上時小卡改珊瑚色，戶外路線的攜帶清單加口罩
- 交通部 TDX：設好金鑰後，一日推薦卡片新增「🚌 ○○即時交通」按鈕（第一站），文字指令「附近交通」「即時交通」「附近公車」「公車」「YouBike」「微笑單車」用 30 分鐘內 LINE 定位；回覆 500 公尺內最近 3 個 YouBike 站可借可還、300 公尺內站牌各路線幾分鐘到，附 Google 地圖大眾運輸路線
- 三個金鑰都放舊專案（`zvomerdcsxvuymnpuvxk`）的 Edge Function secret；任一沒設或查詢失敗都照原本行為運作

## Capabilities

### New Capabilities

- `line-realtime-data`: 官方氣象預報與特報、空品、即時交通併入 LINE 推薦與即時查詢

### Modified Capabilities

(none)

## Impact

- LINE：supabase/functions/line-webhook/ 新檔 cwa.ts、aqi.ts、official.ts、tdx.ts；修改 suggest.ts（`DayWeather` 新欄位、`isWet`／`isWindy`／`score`、`fetchWeatherCoords`、地點多讀 `area`）、cards.ts（天氣小卡、即時交通按鈕）、outing.ts（`tr` 步驟）、parse.ts（指令）、index.ts（「附近交通」）
- 測試：supabase/tests/line-webhook/realtime_test.ts（Deno，假資料不連外網）
- Secrets（舊專案）：`CWA_API_KEY`、`MOENV_API_KEY`、`TDX_CLIENT_ID`、`TDX_CLIENT_SECRET`
- 外部服務：opendata.cwa.gov.tw、data.moenv.gov.tw、tdx.transportdata.tw（從 Supabase Edge Function 呼叫）
- 不改：資料表、RPC、網站前端（瀏覽器放不了私密金鑰，網站的節慶＋天氣卡維持 open-meteo）、每週排程 prompt（`/push` 走同一套 `planFor`，卡片自動帶到）、每天早上的個人提醒天氣

## 1. 程式（不需金鑰即可完成）

- [x] 1.1 Official forecast overrides rain chance＋「open-meteo 打底，官方資料覆蓋」＋「依地點 area 找氣象署資料集」：新增 `cwa.ts`（`splitArea`、`parseTownForecast`、`fetchCwaForecast`），`official.ts` `mergeOfficial`，`suggest.ts` `fetchWeatherCoords` 改為合併、地點多讀 `area`；驗證：Deno 測試假資料
- [x] 1.2 Weather warnings affect suitability＋「特報與空品掛在 DayWeather 上」：`cwa.ts` `parseWarnings`／`alertsOn`，`isWet`、`isWindy`、`score`；驗證：Deno 測試
- [x] 1.3 Air quality lowers outdoor guides＋「空品：今天看測站，其他天看預報」：新增 `aqi.ts`，`score` 依 AQI 排除或扣分，卡片小卡與攜帶清單；驗證：Deno 測試
- [x] 1.4 Live transit near a stop＋「即時交通按需查」：新增 `tdx.ts`，`cards.ts` 按鈕、`outing.ts` `tr` 步驟、`parse.ts` 指令、`index.ts` `replyTransit`；驗證：Deno 測試、`deno check index.ts`

## 2. 金鑰與上線（要使用者同意）

- [ ] 2.1 使用者照 `keys.md` 申請三組金鑰並設成舊專案 secret（`CWA_API_KEY`、`MOENV_API_KEY`、`TDX_CLIENT_ID`、`TDX_CLIENT_SECRET`）
- [ ] 2.2 部署 line-webhook 到 `zvomerdcsxvuymnpuvxk` [after: 2.1]
- [ ] 2.3 實測：LINE「明天去哪玩」卡片出現「（氣象署）」與空品行；按「🚌 即時交通」與打「附近交通」有 YouBike 與公車；查 function log 沒有「氣象署預報查詢失敗」「空品預報查詢失敗」「公車站牌查詢失敗」，有的話依官方實際回應修正解析 [after: 2.2]
- [ ] 2.4 更新 `CLAUDE.md` 破關地圖 LINE 段落 [after: 2.3]

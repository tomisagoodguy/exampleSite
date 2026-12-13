## 1. 排順序核心

- [x] 1.1 在 `route.ts` 實作 `orderStops`（8 站以內窮舉、可固定第一站與最後一站、更多站用最近鄰加 2-opt）、`routeKm`、`legMinutes`；驗證：`route_test.ts` 的排序、固定最後一站、空清單測試通過
- [x] 1.2 實作 `onTheWay`（最便宜插入點、多繞上限、排除已在路線上的地點）、`extraText`、`directionsUrl`（最多 9 個中途點）；驗證：`route_test.ts` 順路與地圖連結測試通過

## 2. 一句話排出一天

- [x] 2.1 在 `dayplan-parse.ts` 實作日期、時段、開始時間、活動、預算、地區解析與 `parseDayRequest`、`parseRouteRequest`；驗證：`dayplan_test.ts` 解析測試（含範例句與不搶記帳／抽籤／想做清單）通過
- [x] 2.2 在 `dayplan.ts` 實作 `buildPlans`、`schedule`、`hoursNote`、`planDay`、`planRoute`；驗證：`dayplan_test.ts` 的 `buildPlans`、`schedule`、`hoursNote` 測試通過 [after: 1.1, 2.1]
- [x] 2.3 在 `dayplan-cards.ts` 實作方案輪播卡片與排順序文字；驗證：以假資料產生卡片，大小在 LINE 限制內且 altText 正確 [after: 2.2]
- [x] 2.4 在 `parse.ts` 加入 `day_plan`、`route` 並排在記帳前，`index.ts` 接上回覆；驗證：`DENO_NO_PACKAGE_JSON=1 deno check --node-modules-dir=none index.ts` 無錯誤 [after: 2.3]

## 3. 上線

- [ ] 3.1 重新部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`（需阿康同意）；驗證：LINE 打「週六下午吃甜點再散步，預算一千」收到方案輪播，打「排順序」收到排好的順序
- [ ] 3.2 更新 `CLAUDE.md` 的 LINE bot 指令列表；驗證：內容審閱，與本 change 的 spec 一致 [after: 3.1]

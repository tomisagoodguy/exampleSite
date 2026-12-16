## 1. 共用規則與選店

- [x] 1.1 完成 Requirement: Meal slot placement（設計「插入位置由純函式決定」）：`planMealSlots` 對 spec 表格的五種站序回傳指定空檔，已有吃飯安排的回空陣列；以 `npx -y deno test` 跑 `supabase/functions/line-webhook/mealstop_test.ts` 驗證
- [x] 1.2 完成 Requirement: Meal shop selection（設計「選店先收藏後名單」）：800 公尺內依有開、收藏、名單的順序選一家，排除 👎、路線上已有、只賣甜點咖啡、確定沒開的店；以 `mealstop_test.ts` 的選店案例驗證 [after: 1.1]
- [x] 1.3 完成 Requirement: Meal stop disclosure：`mealLines` 回傳餐別與店名、來源與距離、營業狀態三行，沒確認的寫明沒確認；以 `mealstop_test.ts` 文字案例驗證 [after: 1.1]

## 2. LINE

- [x] 2.1 完成 Requirement: Meal stops in LINE recommendation cards（設計「LINE 即時查營業時間而網頁只用快取」）：去哪玩、每日與每週推播卡在對應站後多一列，站號不變，每張卡最多多查 3 次，選店失敗照常出卡；以 `mealstop_test.ts` 的卡片案例與 `npx -y deno check` 驗證 [after: 1.2, 1.3]

## 3. 網頁

- [x] 3.1 完成 Requirement: Meal stops on the website 的端點：`POST /web-meal` 驗密碼與身分後回 `{ meals }`，沒密碼 403、guide 不合法 400，不查 Google；部署後以 curl 驗證 403 [after: 2.1]
- [x] 3.2 完成設計「網頁展開卡片才讀取」：展開懶人包時在同位置顯示吃飯站，重畫後仍在，讀取失敗只顯示原本各站；以 tsc、`yarn build` 與 Playwright 在 390px 和桌面 ≥900px、白天和夜晚截圖驗證 [after: 3.1]

## 4. 上線

- [ ] 4.1 CLAUDE.md 記載吃飯站規則、端點與額度，推上 main 並以該 SHA 部署 `line-webhook`；以正式站 bundle 內容與 `/web-meal` 回應驗證 [after: 3.2]

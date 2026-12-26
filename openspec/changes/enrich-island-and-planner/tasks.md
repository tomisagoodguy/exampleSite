## 1. 縣市地圖

- [x] 1.1 完成 Requirement: Three view angles（設計「視角用三段按鈕，不存偏好」）：`island3d.ts` 的「鳥瞰／斜看／平視」各自轉到對應角度並只亮目前那顆，拖曳後都不亮，⌂ 回斜看；驗證：tsc 0 錯誤、yarn build 成功，Playwright 讀三顆按鈕的 `aria-pressed` 並各截一張圖
- [x] 1.2 [after: 1.1] 完成 Requirement: County specialties（設計「名產用程式裡的靜態清單」）：選縣市後，立體與平面、願望清單與懶人包都出現名產列，點了開正確的 Google 地圖搜尋；驗證：`npx -y tsx scripts/check-specialties.ts` 確認 22 縣市齊全、每縣市 3 到 4 樣、網址正確，並檢查清單內容沒有店名

## 2. 規劃核心

- [x] 2.1 固定 Requirement: Unchanged defaults：在 `tripplan_pace_test.ts` 用固定的虛構資料，記下修改前 `planTrips` 的方案、順序、分數與提醒；驗證：改核心前這個 deno 測試就通過
- [x] 2.2 [after: 2.1] 完成 Requirement: Slow pace preference 與 Requirement: Queue avoidance preference（設計「步調與排隊是優先，不是硬性排除」「排隊判斷沿用誠實提醒」）：先寫各情境的失敗測試再改 `tripplan-core.ts`；驗證：`tripplan_pace_test.ts` 全過，含湊不滿天數時退回全部路線
- [x] 2.3 [after: 2.2] 完成 Requirement: First and last day hours（設計「頭尾時間換算成來不及的站」）：先寫規格表格各列、格式不對的時間與天氣重排的失敗測試再改核心；驗證：`tripplan_pace_test.ts` 與既有 deno 測試全過

## 3. 規劃器畫面

- [x] 3.1 [after: 1.2, 2.3] 規劃器視窗有兩個開關與兩個可留空的時間，方案顯示約略抵達與離開時間、每天來不及的站，複製文字也有；驗證：tsc 0 錯誤，Playwright 填 09:00 出門後看到對應標示
- [x] 3.2 [after: 3.1] 完成 Requirement: Missed stops in actions：確認視窗列出會跳過的站，`scheduleTripDays` 不排它們；驗證：Playwright 攔截寫入請求，確認來不及的地點沒有送出、其他地點有，不寫入正式資料

## 4. 驗收與文件

- [x] 4.1 [after: 3.2] 新畫面在 390px 與桌面寬、白天與夜晚都不重疊、不溢出、文字看得清楚；驗證：四種組合的 Playwright 截圖逐張檢查
- [x] 4.2 [after: 3.2] `.claude/rules/adventure-map-data.md` 與 `.claude/rules/src-modules.md` 寫入三段視角、名產清單、規劃器新選項；驗證：內容與程式對照一次
- [x] 4.3 [after: 4.1, 4.2] 完整跑 `verify-map`（不帶選項）並由另一個 agent 審查程式；驗證：verify-map 全過、審查沒有未處理的必修問題

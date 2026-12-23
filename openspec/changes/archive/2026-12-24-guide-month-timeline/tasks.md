## 1. 建立月份與分段純函式

- [x] 1.1 在 `src/apps/adventure-map/guide-timeline.ts` 實作純前端分組，並於 `scripts/check-guide-timeline.ts` 加入邊界檢查；交付月份跨年、實際日期重疊、節慶唯一歸屬、季節／全年分類、日期狀態與多日旅行連續性，符合 `Month selection and date range`、`Date-aware guide sections`、`Multi-day trip continuity`、`Occasion section status and ordering`，並依照「分段邏輯使用純前端函式」、「以所選月份與下一次月份範圍為準」、「路線只歸一段，節慶優先」設計決策；以 `npx -y tsx scripts/check-guide-timeline.ts` 驗證。

## 2. 呈現月份時間軸與篩選

- [x] 2.1 [after: 1.1] 在 UI 呈現月份選擇與日期分段，移除季節／全年／節慶按鈕，並讓月份與段落筆數反映保留篩選及縣市選擇；符合 `Month selection and date range`、`Date-aware guide sections`、`Occasion section status and ordering`、`Filtered month and section counts`、`Occasion filter chips`、`Section disclosure and sticky headings`，並依「使用響應式月份控制與語意化收合區段」設計決策；於 390px、1280px 的白天與夜晚主題驗證互動與筆數。

## 3. 串接月份狀態與導覽

- [x] 3.1 [after: 2.1] 串接 `guideMonth`、搜尋、收藏、節慶卡操作與所有外部 `focusGuide` 入口；符合 `Search, favorites, and focus modes` 與 `Occasion card navigates to the timeline`，並依「協調月份狀態與跨入口導覽」、「導覽已開始的跨月節慶」設計決策；驗證每次進入預設本月、清空搜尋回到原月份、收藏維持平面與原順序、節慶「看全部」對未開始節慶開啟實際開始月份、對已開始跨月節慶開啟本月並展開該段，以及外部定位清除衝突條件並顯示目標路線。

## 4. 完成整合驗證

- [x] 4.1 [after: 3.1] 以 `npx -y tsx scripts/check-guide-timeline.ts`、專案記載的 `src/apps/adventure-map/index.ts` strict `tsc` 指令、`yarn build` 與 Playwright 截圖驗證 `guide-month-timeline` 和 `guide-occasions`；於 390px、1280px 檢查 1 月、12 月、全年、搜尋中、我的收藏及白天／夜晚主題，並確認 `static/assets/*.js` 沒有任何檔案 import `adventure-map.bundle.js`。

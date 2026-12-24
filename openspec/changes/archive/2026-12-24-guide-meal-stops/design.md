## Context

懶人包存在 `dating_map_guides`／`dating_map_guide_stops`，LINE 由 `suggest.ts` 組 `Plan`、`cards.ts` 的 `planBubble` 排版；網頁由 `ui.ts` 畫時間軸。美食資料有三個來源：`dating_map_places`（food）、`dating_map_google_saved`、`dating_map_food_list_spots`。名單店的 Google 營業時間快取在 `dating_map_food_shop_google`。專案要求 LINE 與網頁共用同一套規則。

## Goals / Non-Goals

**Goals:**

- 沒有安排吃飯的路線，在 LINE 卡片與網頁時間軸都看得到一個順路的吃飯站
- 讓使用者看得出店家來源、離哪一站多遠、那一餐有沒有確認過有開

**Non-Goals:**

- 不把吃飯站寫回懶人包或行程（「照這個排行程」不會排進吃飯站）
- LINE 多日行程卡與「📖 詳細」文字不插；網頁多日路線每天各自照規則插
- 不推薦資料庫以外的店，不新增 LINE 推播

## Decisions

### 插入位置由純函式決定

`mealstop.ts` 的 `planMealSlots` 只看站的分類、文字與時間，不連網，LINE 與網頁端點都用它。兩站以上有 `HH:MM` 且時間遞增時依時間判斷午餐與晚餐，否則在正中間的空檔插一個午餐；那裡附近沒店時，改看離正中間兩個空檔以內的。替代方案是請排程把吃飯站寫進懶人包，但店家會歇業、也無法每次換一家，所以不採用。

### 選店先收藏後名單

每個空檔取前後兩站 800 公尺內的店。收藏取最近 6 家、名單取名氣前 6 家，各自打散後收藏排前。確定那餐有開的優先於沒確認的，同一層裡收藏優先於名單，確定沒開的剔除。隨機只在前 6 家之間，避免每次都同一家又不會挑到很差的。

使用者把得獎名單也匯進 Google 收藏（2026-12-16 查，有食物分類的約 1,750 筆裡有 906 筆只在這種清單），這些歸名單，不寫成存過的；只有標明料理種類的收藏才算餐廳，因為旅行清單裡混有景點。查詢以每一站 800 公尺為範圍，不用整條路線的大框，避免市區超過查詢筆數上限而漏店。

### LINE 即時查營業時間而網頁只用快取

LINE 每次推薦最多多查 3 家，使用獨立的 `HoursLookup`，避免跟地點 id 撞號。網頁展開卡片的次數不可控，只讀快取，查不到就寫「營業時間沒確認」。替代方案是網頁也即時查，但每日 100 次額度會被翻卡片用光。

### 網頁展開卡片才讀取

新端點 `line-webhook/web-meal` 沿用 `webAuth`。第一次展開時讀取並在本次頁面快取；失敗就不顯示吃飯站，其餘內容照常。

## Implementation Contract

**Behavior**

- LINE 推薦卡在對應站之後多一列：`🍴 午餐：店名`、`📌 你們存過的・離第 2 站約 200 公尺`、營業狀態；點了開 Google 地圖。站的編號不變。
- 網頁展開懶人包後，時間軸同樣位置出現不編號的吃飯站，文字與 LINE 相同，附地圖按鈕。

**Interface**

- `planMealSlots(stops): MealSlot[]`，`MealSlot = { after: number; meal: 'lunch' | 'dinner' }`，`after` 是站的索引（0 起算）
- `MealStop = { after, meal, name, lat, lng, source, badge, km, nearSeq, open, url }`，`mealLines(m)` 回傳三行文字，LINE 與網頁共用
- `POST line-webhook/web-meal`，body `{ guide: number }` → `{ meals: MealStop[] }`；密碼或身分不對 403，guide 不是正整數 400，查詢失敗 500

**Failure modes**

- 任一資料來源讀不到：當成沒有那個來源；全部沒有就不插
- Google 額度用完：照插，標「營業時間沒確認」
- 選店過程丟錯：記 `console.error`，推薦卡照常送出

**Acceptance criteria**

- `npx -y deno test` 跑 `mealstop_test.ts` 通過，涵蓋插入位置、選店順序與文字
- Playwright 以假資料在 390px 與桌面寬、白天與夜晚截圖，吃飯站位置正確且沒有橫向溢出

**Scope**：只含 LINE 一日／半日推薦卡與網頁懶人包時間軸；其餘見 Non-Goals。

## Risks / Trade-offs

- [收藏的店可能已歇業] → LINE 即時查到歇業就剔除；沒查的標明沒確認
- [吃飯站讓 LINE 卡片變長] → 最多兩列，沿用原本站列樣式
- [Google 額度增加] → 每張卡最多 3 次，額度用完時退回沒確認
- [名單或收藏誤把不是餐廳的點當餐廳] → Google 收藏沒有食物分類的不採用

## Migration Plan

1. 推上 main，GitHub Pages 自動部署網頁；端點還沒部署時網頁讀取失敗，只是不顯示吃飯站
2. 以該 commit SHA 重新部署 `line-webhook`
3. 回復方式：以前一個 SHA 重新部署 `line-webhook`，並 revert 網頁 commit

## Open Questions

(none)

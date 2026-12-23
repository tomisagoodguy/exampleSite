## Why

目前懶人包分頁以平面清單搭配季節、節慶按鈕，使用者必須自行判斷哪些路線適合當下。改用月份時間軸後，進站即可先看本月路線，同時保留全年清單供搜尋與瀏覽。

## What Changes

- 新增月份選擇列，預設本月；月份與段落筆數依保留的篩選更新。手機可橫向捲動，桌面一次顯示 12 個月份。
- 依實際節慶日期把路線分入節慶段、當季段或全年皆宜段；`lead_days` 只影響倒數文字，不影響月份歸屬。
- 前三個節慶段預設展開，其餘節慶段、季節段與全年段預設收合；段落標題在捲動時固定顯示。
- 搜尋時自動顯示全年平面清單，清除搜尋後回到原先月份。我的收藏維持收藏順序的平面清單，並保留縣市地圖篩選。
- 保留節慶與天氣卡；其「看全部」操作改為切到節慶實際月份並展開該段。`focusGuide` 會切到全年模式並清除衝突條件，確保目標路線可見。
- 從懶人包篩選列移除季節、全年皆宜與節慶按鈕；保留其他篩選與排序功能。
- 新增純日期／分段函式及邊界檢查，涵蓋跨月、跨年節慶、多日旅行、重複節慶匹配與無標籤路線。

## Non-Goals

- 不修改資料庫、RPC、Supabase、LINE Bot 或雲端排程。
- 不修改懶人包排序演算法、節慶資料、路線內容或收藏順序。
- 不記憶月份；每次重新進入都從本月開始。

## Capabilities

### New Capabilities

- `guide-month-timeline`：選擇月份並依實際日期瀏覽可收合的懶人包段落。

### Modified Capabilities

- `guide-occasions`：以月份／段落導覽取代節慶篩選按鈕，並保留節慶／天氣卡與路線定位功能。

## Impact

前端行為與樣式涉及 `src/apps/adventure-map/ui.ts`、`src/apps/adventure-map/index.ts`、`src/apps/adventure-map/styles/list.css`；新增純函式模組 `src/apps/adventure-map/guide-timeline.ts` 與檢查腳本 `scripts/check-guide-timeline.ts`。既有節慶日期和懶人包資料只讀不改。

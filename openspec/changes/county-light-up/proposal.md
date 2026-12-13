## Why

破關地圖已經有願望清單、懶人包、旅行與成就，但看不出「兩個人一起走過台灣哪些地方」。地點幾乎都還是 `idea`（沒有標記去過），只看地點狀態永遠是零，所以需要從旅行、記帳、成就等多種紀錄一起判斷，並在缺的縣市給一個具體的下一步。

## What Changes

- 新增「🏮 點亮台灣」：成就分頁第三本冊子，22 縣市地圖依證據點亮成燈籠色，顯示「已點亮 N／22」、離島徽章（澎湖、金門、馬祖，加上小琉球、綠島、蘭嶼）與每個縣市的集章卡
- 縣市是否點亮由前端即時計算，證據有五種：去過的地點、出發日已到的旅行、連到地點或旅行的支出、已解鎖成就的連結地點、手動蓋的章
- 新增手動集章：資料表 `dating_map_county_stamps` 與驗密碼的 RPC `dating_map_stamp_county`／`dating_map_unstamp_county`，網頁可蓋章、改章、撤銷（都有確認）
- 新增「🧩 下一塊拼圖」：未點亮縣市依懶人包數、季節、相鄰、距離、能配上的連假排出前 3 名，按鈕直接打開那個縣市的懶人包
- 國定連假只用人事行政總處公告的 116 年辦公日曆表日期；沒有適合的連假時配下一個週末並說明
- LINE 新增整句指令 `點亮`／`點亮地圖`／`點亮台灣`／`還沒去過哪`：回進度、還沒去的縣市、第一名建議與 1–2 條懶人包按鈕，只讀不寫

## Capabilities

### New Capabilities

- `county-light-up`: 縣市點亮的證據計算、手動集章、下一塊拼圖建議，以及網頁與 LINE 的呈現

### Modified Capabilities

（無）

## Impact

- Affected specs: county-light-up（新增）
- Affected code:
  - src/apps/adventure-map/lightup.ts（新增，lazy chunk）：證據計算、建議排序、地圖與集章卡
  - src/apps/adventure-map/index.ts、ui.ts：第三本冊子切換、載入模組、蓋章／撤銷、跳懶人包縣市篩選
  - src/apps/adventure-map/supabase.ts：讀手動章、兩支 RPC
  - src/apps/adventure-map/data.ts：`TAIWAN_LONG_WEEKENDS`
  - src/apps/adventure-map/styles/list.css、map.css：燈籠色 token 與版面
  - layouts/adventure-map/list.html：`#adv-light-mount`
  - supabase/functions/line-webhook/lightup.ts（新增）、cards.ts、parse.ts、index.ts：LINE「點亮」
  - supabase/sql/dating_map_county_stamps.sql（新增，尚未套用）
  - CLAUDE.md：破關地圖成就段落

## Context

成就分頁有兩本冊子（`data.ts` `ACHIEVEMENT_BOOKS`，切換記在 localStorage `adv-ach-book`），由 `ui.ts` `renderAchievements` 畫。縣市地圖已有 `countymap.ts`／`taiwan-shape.ts`（縣市＝`area` 前三字，金門、馬祖在左上插圖框），懶人包有縣市篩選（`ui.ts` 模組變數 `guideMapOn`／`guideCounty`）。旅行在 `dating_map_docs`（`area_prefix`、`date_text`，目前只有台南一趟，2026 年 11 月），公帳 `dating_map_ledger` 以 `trip_slug`／`place_id` 連結，成就解鎖規則在 `achievementUnlock`（手動 `done_date` 或任一連結地點 `done`）。所有地點目前都是 `idea`。

LINE bot 在 `supabase/functions/line-webhook/`，整句指令在 `parse.ts` `COMMANDS`，Deno 不能 import 前端檔案。

## Goals / Non-Goals

**Goals:**

- 從既有資料自動點亮縣市，不必先把地點逐一標成去過
- 沒有資料佐證的縣市可手動蓋章，並能撤銷
- 對缺的縣市給可行的下一步（哪個縣市、哪個週末或連假、看哪些懶人包）
- 網頁沒建表也能用；LINE 只讀

**Non-Goals:**

- 不存點亮結果、不做歷史快照：資料一改就重算
- 不做鄉鎮層級的點亮與離島以外的額外徽章
- 不改每週去哪玩排程，也不主動推播點亮進度
- 不寫入願望清單或旅行（建議只是連到懶人包）

## Decisions

### 點亮由前端即時計算，不存結果

五種證據都已在網頁載入的資料裡，計算是純函式 `computeLights`，每張集章卡列出每種證據與最早日期，「第一次點亮」取所有證據最早的日期。替代方案是資料庫 view，但成就解鎖規則在前端（`achievementUnlock`），兩邊維護會不一致；LINE 端另寫一份同規則的計算（見下）。

證據規則：

- 地點 `status = 'done'`，日期 `visit_date`
- 旅行：`date_text` 開頭解析出 `YYYY/M/D` 且不晚於今天，以 `area_prefix` 點亮；沒寫年份的旅行不算
- 支出（`kind = 'expense'`）：連到地點就看地點 `area`；連到旅行就看旅行 `area_prefix`，但早於出發日的不算（出發前訂的車票住宿）
- 已解鎖成就的每個連結地點
- 手動章

縣市＝`area` 去空白、臺→台後的前三字，要在 22 縣市清單內。

### 離島徽章與所屬縣市連動

小琉球、綠島、蘭嶼以 `area` 開頭（`屏東縣琉球鄉`、`台東縣綠島鄉`、`台東縣蘭嶼鄉`）判斷，不算在 22 縣市裡；徽章亮了，所屬縣市以「離島徽章」證據一起亮。澎湖、金門、馬祖本身就是縣市，在離島徽章列一起顯示。

### 手動章一個縣市一列

`dating_map_county_stamps`：`county` 主鍵（CHECK 22 縣市＋3 個徽章）、`stamped_on`、`note`（≤200 字）、`stamped_by`、`created_at`。讀取照其他表用 `dating_map_request_authorized()`；寫入只走 `security definer` RPC：`dating_map_stamp_county(p_passphrase, p_county, p_stamped_on, p_note)`（同縣市再蓋＝覆寫，日期不能是未來，蓋章人取 `dating_map_request_actor()`）、`dating_map_unstamp_county(p_passphrase, p_county)`（回傳是否刪到）。statement trigger `dating_map_touch_sync` 讓另一支手機即時重讀。前端與 LINE 讀表失敗都當沒有手動章。

### 第三本冊子不進 ACHIEVEMENT_BOOKS

`AchievementView = AchievementBook | 'light'`。`ACHIEVEMENT_BOOKS` 驅動成就分類與稱號，加一本沒有成就的冊子會讓稱號、徽章計算出現空集合，所以點亮台灣只在冊子切換列多一顆按鈕，選到時隱藏成就牆與清單，內容由 `lightup.ts` 畫進 `#adv-light-mount`。`lightup.ts` 用 `await import()` 載入，第一次 `renderAll` 就在背景載（按鈕要顯示 N／22），載好重畫。

### 下一塊拼圖的排序

候選＝未點亮且不是台北市（住的地方）。每個縣市的懶人包＝任一站地點在該縣市（同 `trip_key` 算一趟）。分數：

`2×log2(1+懶人包數) + 1.2×當季比例 + 相鄰已點亮 1 + (天數夠 0.8／不夠 −1.5) − 季風季離島 1.5 − 距離公里/250`

- 當季比例：配到的出遊日月份對應季節，懶人包 `seasons` 空或包含該季的比例；沒有懶人包當 0.5
- 天數：每個縣市有建議天數（當天來回／兩天一夜／三天），配到的時段天數夠不夠
- 季風季：10–3 月的澎湖、馬祖、綠島、蘭嶼船班航班常停
- 距離：縣治座標到士林站（與 LINE 去哪玩的起點相同）

### 連假只用官方日曆表的日期

`data.ts` `TAIWAN_LONG_WEEKENDS`（LINE 端同一份 `LONG_WEEKENDS`）收人事行政總處 2026/5/21 公告的「116 年政府行政機關辦公日曆表」9 個三天以上連假。官網與政府資料開放平臺的 CSV 都放在 dgpa.gov.tw，自動讀取被拒，所以日期取自經濟日報、ETtoday 引述公告的報導，兩家一致，並逐日核對星期與天數。

配對：建議一天或兩天的縣市配下一個週六日，除非國定連假更早開始；三天的縣市配下一個國定連假。表用完（2028 年起）一律配週末。每年新日曆表公告後依同樣方式補。

### LINE 端是規則副本

Deno 不能 import 前端檔，`line-webhook/lightup.ts` 複製常數與計算，只回 `LightUpView`（已點亮、還沒去、徽章、第一名建議與 1–2 條懶人包），`cards.ts` `lightUpMessage` 排卡片。資料以 `.select()` 加 PostgREST 內嵌讀取，支出只讀有連結的。按鈕沿用懶人包「📖 詳細」的 `info` postback，不新增 postback 種類。讀取失敗回一句「地圖暫時讀不到」。

## Risks / Trade-offs

- [前端與 LINE 兩份規則會分歧] → 兩個檔案開頭註明要一起改，CLAUDE.md 也寫明
- [旅行 `date_text` 沒寫年份就不會點亮] → 網頁旅行表單鼓勵寫完整日期；必要時手動蓋章
- [連假日期來自新聞轉述而非官網檔案] → 兩家媒體一致且星期核對無誤；拿得到官方 CSV 時再核一次
- [表未建時蓋章會失敗] → 失敗走既有密碼／錯誤提示，計算照常

## Migration Plan

1. 套用 `supabase/sql/dating_map_county_stamps.sql`（adventure-map），以帶密碼的 select 確認表存在、RPC 可呼叫
2. 部署前端（`yarn build`）與 line-webhook
3. 回滾：前端與 LINE 都能在沒有表時運作，必要時 `drop table` 與兩支函式即可

## Open Questions

（無）

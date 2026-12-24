---
paths:
  - "src/apps/adventure-map/**"
  - "supabase/**"
  - "static/adventure-map/**"
  - "layouts/adventure-map/**"
  - "layouts/travel/**"
---

# 破關地圖：旅行成就、點亮台灣、旅行介紹頁

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 CLAUDE.md 原文搬來（2026-12-16），沒有改寫。

**旅行成就**（「🏆 成就」分頁，清單改編自 [ivanusto/taiwan-travel-achievement-list](https://github.com/ivanusto/taiwan-travel-achievement-list)，MIT）：

| 資料表 | 內容 |
| --- | --- |
| `dating_map_achievements` | 一項成就：`category`（`nature` 自然／`photo` 攝影／`festival` 祭典／`island` 離島）、`title`、`emoji`、`difficulty` 1–5、`when_text`（何時去）、手動解鎖紀錄 `done_date` / `done_by` / `done_note`（舊的單一心得）、`notes` jsonb 兩人各自的心得 `{人: 文字}` |
| `dating_map_achievement_places` | 成就 ↔ 地點多對多連結（`achievement_id`, `place_id`） |

- **解鎖規則（前端 `achievementUnlock` 判斷）**：`done_date` 有值（手動打勾），**或**任一連結地點 `status = 'done'`；所以地點標記「已去過」會自動解鎖成就，祭典這類沒有固定地點的只能手動
- 前端寫入走三支 RPC：`dating_map_set_achievement` 手動解鎖（`p_done=false` 清除手動紀錄）；`dating_map_save_achievement`（`saveAchievement`，`p_id` 為 `null` 時新增）存名稱、分類、emoji、難度、何時去、說明，並把連結地點**整組換成** `p_place_ids`；`dating_map_delete_achievement`（`deleteAchievement`）刪除成就，連結由 `ON DELETE CASCADE` 跟著刪，地點不動
- **心得兩人各寫一份**（2026-12-24 起，SQL 在 `supabase/sql/dating_map_achievement_notes.sql`）：寫入走 `dating_map_set_achievement_note(p_passphrase, p_id, p_identity, p_note)`（空字串＝刪掉自己那份）。解鎖表單填的心得記在解鎖的人名下；已解鎖的卡片（成就牆、地點自動解鎖的也算）有「📝 寫我的心得」，各自寫、改自己的。`done_note` 不再寫入，有 `done_by` 的舊心得已搬進 `notes`，沒記是誰的仍顯示（`ui.ts` `achievementNotes`）。取消解鎖不刪 `notes`
- 入口：「🎯 挑戰中」標題右側「＋ 新增成就」，以及每張成就卡片的「✏️ 修改／🗑️ 刪除」（成就牆也有）；表單是 `ui.ts` `openAchievementModal`，連結地點用名稱搜尋挑選
- 分類徽章門檻定義在 `data.ts` 的 `ACHIEVEMENT_CATEGORY`，稱號在 `ACHIEVEMENT_BOOKS`；新增成就分類要同時改這裡與資料表的 CHECK 約束
- **兩本冊子**（成就分頁頂部切換鈕，上次看的記在 localStorage `adv-ach-book`）：🧭 旅行成就＝`nature` / `photo` / `festival` / `island`；💑 一起的 100 件事＝`outing` 出走、`eat` 吃吃喝喝、`words` 書與文字、`music` 音樂、`play` 玩樂體驗、`talk` 心裡話、`quirky` 小怪點子（2026-10-26 匯入，`sort_order` ＝清單編號 1–100）。同一張表、同一套解鎖／成就牆／照片，分類的 `book` 欄位決定放哪本；稱號、進度、徽章各冊各算，分頁按鈕的數字是兩冊合計。100 件事的待完成清單照 `sort_order` 排，不比難度
- 100 件事只連結能一對一對上的地點（陽明山、擎天崗、九份老街、國家圖書館、美術館、花市、桌遊店、保齡球館…），「淡水看夕陽」這種去了不等於做到的不連結，靠手動打勾
- **🏮 點亮台灣**（2026-12-13 起，成就分頁第三本冊子，`lightup.ts` 用到才載入；規則與常數只有一份，在 `line-webhook/lightup-rules.ts`（純模組，網頁 `lightup.ts` 與 LINE `lightup.ts` 都 import）；規格在 `openspec/changes/county-light-up/`）：22 縣市＋離島徽章（小琉球＝`屏東縣琉球鄉`、綠島、蘭嶼，依 `area` 開頭判斷，亮了所屬縣市也亮）。**亮不亮不存結果**，每次由五種證據算：`done` 地點、出發日已到的旅行（`dating_map_docs.area_prefix`＋`date_text` 開頭的 `YYYY/M/D`）、連到地點或旅行的支出（旅行出發前先訂的不算）、已解鎖成就的連結地點、手動章；縣市取 `area` 前三字、臺→台。手動章存 `dating_map_county_stamps`（`county` 主鍵，SQL 在 `supabase/sql/dating_map_county_stamps.sql`，寫入走 `dating_map_stamp_county`／`dating_map_unstamp_county`，蓋章人由 `x-dating-map-who` 記），**表不存在時前端與 LINE 當沒有手動章照常計算**。畫面：燈籠色（`--adv-lantern`／`--adv-lantern-l`）縣市地圖、「已點亮 N／22」、離島徽章、集章冊；點縣市開集章卡（第一次點亮日、怎麼亮的、蓋章需按兩下確認、撤銷手動章走確認框）。台北市是住的地方，不進建議但可直接蓋章
- **🧩 下一塊拼圖**（`suggestNext`）：未點亮縣市（台北市除外）排前 3，分數＝`2×log2(1+懶人包數)`（同 `trip_key` 算一個）＋`1.2×`當季比例＋相鄰已點亮 1＋天數配得上連假 0.8／配不上 −1.5＋東北季風季（10–3 月）澎湖、馬祖 −1.5−離士林每 250 公里 1；「📚 看這裡的懶人包」打開懶人包地圖選並選好縣市。時間：當天來回／兩天一夜配最近週末（若國定連假更早就配連假），三天以上配下一個國定連假；連假表是 `data.ts` `TAIWAN_LONG_WEEKENDS` 與 LINE `LONG_WEEKENDS`（人事行政總處 116 年辦公日曆表的 9 個連假，官網檔案拒絕自動讀取，取自引述公告的新聞並核對星期；**每年公告新日曆表後兩處一起補**，用完就只配週末）
- **LINE `點亮`**／`點亮地圖`／`點亮台灣`／`還沒去過哪`（整句相符）：回進度條、已點亮／還沒去的縣市、離島徽章與第一名建議，按鈕是那裡 1–2 條懶人包的「📖 詳細」（當季優先、多日只放第一天）；只讀不寫
- **📊 探索雷達與等級卡**（2026-12-16 起，成就分頁最上面 `#adv-explore-mount`，三本冊子都看得到；`explore.ts` 由 `lightup.ts` 轉出、跟點亮台灣同一個分包）：規則只有一份在 `line-webhook/explore-rules.ts`（網頁與 LINE `explore.ts` 都 import）。10 類＝7 種地點分類（`food`／`cafe`／`shop`／`walk`／`museum`／`diy`／`scenery`，只算 `status = 'done'`，滿分 30／15／15／15／15／15／20）＋縣市足跡（點亮的縣市／22）＋離島（澎湖、金門、馬祖、小琉球、綠島、蘭嶼／6）＋成就挑戰（兩本冊子已解鎖／全部）；探索度＝√(數量÷滿分) 封頂 100%。點數＝去過地點 1、縣市 3、離島 5（澎金馬另外也算縣市）、成就 2；等級門檻 `EXPLORE_LEVELS`（0／10／30／60／100／160／250）。風格＝探索度最高那類（7 類以上 ≥50% 是 🌈 全能型），最快補強＝最低那類（離島只在其他都滿時建議）。縣市與離島用點亮台灣的證據：網頁 `computeLights` → `litKeys`，LINE `lightup.ts` `lightEvidence`（`lightUpView` 也改用它）。「🖼️ 存成分享圖」畫 1080×1350 canvas，走 `poster.ts` `exportPng`。LINE `探索`／`探索等級`／`探索雷達`／`雷達圖`／`等級卡`／`我們幾級`：Flex 卡片用長條顯示同樣的 10 類數字，按鈕「📊 看雷達圖・存成圖」開 `?tab=explore`（網頁切到成就分頁、展開等級卡並捲過去）。檢查：`line-webhook/explore_test.ts`

**旅行介紹頁**（「✈️ 旅行」分頁，一趟一張卡片）存在 `dating_map_docs`：

| 欄位 | 內容 |
| --- | --- |
| `slug` | 主鍵，也是網址 `/adventure-map/<slug>/` |
| `title` / `date_text` / `summary` / `emoji` / `tags` / `sort_order` | 卡片顯示用 |
| `area_prefix` | 行程地圖顯示 `dating_map_places.area` 以此開頭的地點（例如 `台南市`）；`null` 就不出現地圖按鈕 |
| `html` | 完整介紹頁 HTML（含自己的 `<style>`／`<script>`），只在 slug 頁讀取，卡片不讀 |

- **讀取要密碼**：RLS 與其他 `dating_map_*` 表相同。`static/adventure-map/<slug>/index.html` 只是載入頁，**本身不含行程資料**；它沿用 localStorage `dating_map_passphrase`，以 `x-dating-map-pass` 讀出 `html` 後用 `document.write` 換掉整頁。**不要把行程 HTML 直接放進 `static/`**：那是公開檔，密碼擋不到，裡面有飯店和日期
- **網頁可新增／修改旅行卡片**（「✈️ 旅行」標題列「＋ 新增旅行」、卡片「✏️ 修改」，`ui.ts` `openTripModal`）：走 RPC `dating_map_save_doc`（`saveTrip`，`p_slug` 為 `null` 時新增，slug 自動產生成 `trip-YYMMDD-xxxx`），只存卡片欄位與 `area_prefix`，`html` 存空字串。`has_html`（generated 欄位）為 false 時卡片顯示「📝 介紹頁還沒寫」、沒有「📖 完整行程」，才有「🗑️ 刪除」（`dating_map_delete_doc` 會拒絕刪已有 `html` 的旅行）
- 補介紹頁：用 SQL 寫入該列的 `html`（沿用網頁產生的 slug），再把 `static/adventure-map/tainan-2026/` 複製成同名 slug 資料夾（載入頁從網址最後一段取 slug，不用改內容）；沒複製資料夾，「📖 完整行程」會 404
- **每趟旅行都有「📄 存 PDF／📝 文字檔」**（方便傳給別人或其他 AI）：`static/adventure-map/trip-export.js`，由載入頁在 `html` 後面引入，所以複製載入頁就自動有，**不用改資料庫的 `html`**。按鈕插在 `.topbar` 的夜間按鈕前（沒有 `.topbar` 就浮在右下角）；PDF 走瀏覽器列印，列印前自動切淺色、示意地圖切「全部」並跳過繪製動畫，每天換頁；文字檔是從 `.wrap` 轉出的 Markdown（含 Google 地圖連結與附近清單）。新旅行的 `html` 沿用 `.topbar` / `.seg button[data-day="0"]` / `#trip-map .route` 這些 class，匯出才會完整
- 行程地圖（卡片「🗺️ 行程地圖」，`tripmap.ts`）以這趟懶人包各站為中心：行程站＝`source_url` 等於 `/adventure-map/<slug>/` 的懶人包（依 `sort_order` 第幾條＝Day 幾），每天一色、依站序編號並畫有箭頭的路線，「▶ 播放路線」逐段畫出並跳出各站資訊卡；點行程站看 500 公尺內的「🍴 吃的／👀 可以逛的」；圖層分 ⭐ 行程站（含住宿）／🍴 food・cafe／👀 museum・walk・shop・diy・scenery；「📍 我在哪」用瀏覽器定位。時段取懶人包 `time_text`，沒寫就沿用前一站。老城區靠太近的編號會在畫面上自動左右攤開（改 marker 的 `margin-left`，不是內層 transform，否則點擊範圍不跟著移）。所以這趟的懶人包要填這個 `source_url`（卡片上會顯示成「🔗 原文」），沒填就只剩全區地點、沒有距離
- 地圖上按「❤️ 想去」走原本的 `dating_map_toggle_like`，跟清單卡片的按讚是同一個欄位 `liked_by`
- **介紹頁每一站的「🍴 附近吃的／👀 附近可以逛的」**：`html` 裡每站 `<h3>` 後面放 `<div class="near" data-near="地點id,…">`（沒有地點的站，例如飯店，用 `data-near-latlng="lat,lng"`），頁尾 `<script src="/adventure-map/trip-near.js" defer>`。`static/adventure-map/trip-near.js` 用同一組密碼即時讀 `dating_map_places`，分兩組列出 500 公尺內的 `food` / `cafe`，以及 `museum` / `walk` / `shop` / `diy` / `scenery`（排除行程站與帶 `data-place-id` 的備案）；吃的沒有就提示最近一家（3 公里內），逛的沒有就不顯示。改 `html` 時別把這些 placeholder 弄掉；用 SQL `replace()` 前先確認目標字串只出現一次
- **備案框**（每站的 `<div class="alt">`）：手寫推薦的店／景點，每個 `<li data-place-id="地點id">`。**只要在當天行程附近就列，不要因營業時間跟行程對不上就移到「下次再去」**，在說明裡標清楚幾點關、晚上是否已關，讓兩人當天自己換
- **新增旅行、排行程、寫介紹頁一律先調用 `trip-planner-picturebook` skill**（2026-11-15 起，`~/.claude/skills/trip-planner-picturebook/`；整段流程與其他旅遊 skill 的分工見 CLAUDE.md「旅遊 skill 怎麼選」）：收資料清單、防歇業查證、今天模式＋天氣（每趟必做）、桌面／手機截圖閘門都在裡面；放進破關地圖時仍守本節的 `dating_map_docs`／密碼／class 規則，版面以下方台南為底
- **台南這趟的版面＝之後每趟旅行的預設風格**（2026-10-24 改成日系繪本風，**只用淺色、沒有夜間按鈕**；Huninn 字型、和紙白 `#FFFCF6`、3px 墨灰 `#3E3A39` 框、大圓角、珊瑚粉／山吹黃／水色／若竹綠四色平塗，插圖是 `html` 內的 SVG，題材換成該目的地的地標、交通、風景）。新增旅行時複製台南的頭尾改內容即可；女友想去的點標 `💕 寶寶要去的`，文字裡也稱「寶寶」，不要寫「女友」：頂端固定 `<header class="topbar">`（匯出按鈕會插進來）→ 首頁插圖＋出發倒數 → `.datetabs` 日期切換 → 「路線示意圖」`<details id="mapbox">` → 三個 `section.day`。這些都在 `<!-- Day 1 -->` 前面的頁首與 `<footer>` 之後的腳本裡，**中間的行程內容沒動**，之後改版也照這樣只換頭尾，用 `replace()` 補細節
  - 日期切換只是對 `section.day` 加 `.is-off`（`display:none`），**不要改用 `hidden` 屬性**：`trip-export.js` 轉 Markdown 會跳過 `hidden` 元素，那幾天就不會出現在文字檔；列印時 CSS 會把三天全部攤開
  - 「必去」徽章由頁尾腳本自動加在 `.stop.key` 的 `<h3>` 前；交通標籤直接寫在 `html`：`<p class="rides"><span class="ride ride--moto">🛵 機車 1.2 公里</span></p>`（`moto`／`walk`／`taxi`／`bike`／`boat`／`train`），移動列寫在 `.stop.move` 的 `<h3>` 裡
  - **預約、訂位、要先問的事寫在對應的站裡**：`<p class="todo"><b>📞 出發前</b>訂位 11/7 17:45　<a class="tel" href="tel:062999199">06-299-9199</a></p>`（放在 `.rides` 後面）；寫在備案 `<li>` 裡的店就直接接在說明後面。「出發前待辦」**只放機車駕照、現金、回程車次**這種整趟共用的事
  - 出發前待辦是 `#check .checks > li > span`，腳本執行時才包成可打勾的 checkbox，勾選狀態存 localStorage `trip-checks-tainan-2026`（只存在各自的裝置上）；`span.tel` 會轉成 `tel:` 連結
  - 示意圖用 `PTS`（等距投影座標）／`ROUTES`（每天的點順序）畫，墨灰粗線上疊當天顏色，用 `getTotalLength()` 設 `--len` 做逐段畫出的動畫；`prefers-reduced-motion` 時所有動畫關掉，路線直接畫完
- **改 `html` 不要用 `regexp_replace` 搭 `.*?`**：Postgres 的正規表示式由第一個量詞決定整條的貪婪性，`'\s*<div class="notice">.*?</div>'` 因為開頭的 `\s*` 變成貪婪，一路刪到最後一個 `</div>`，曾把整頁行程刪光（`dating_map_docs` 沒有歷史版本）。改用完整字串的 `replace()`，改完用 `<li class="stop` 數量等指標核對

## 行程地圖底圖與標記

> 自 CLAUDE.md 原文搬來（2026-12-24），沒有改寫。

> 破關地圖主畫面是清單看板，地圖有兩個：「✈️ 旅行」卡片的「🗺️ 行程地圖」（`tripmap.ts`，Leaflet `circleMarker`＋編號 `divIcon`，沒用 MarkerCluster），以及 2026-12-24 起願望清單的「🗺️ 地圖」（`placemap.ts`，`leaflet.markercluster` 聚合點，同一個 Esri 底圖，見 `adventure-map-ui.md`）；`lat` / `lng` 另用於 `region` 判定。底圖用 Esri `World_Light_Gray_Base`（免金鑰；行程地圖浮層 `.adv-tripmap` 固定用白天 token，系統深色時也不切深色底圖）：OSM 預設圖磚滿是廟宇、店家圖示會蓋過標記，CARTO 已改成要 API key（顯示「API KEY REQUIRED」），也不要疊 `World_Light_Gray_Reference`（大比例尺時區名會放大成整片模糊字）。

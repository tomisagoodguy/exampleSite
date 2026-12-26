---
paths:
  - "src/apps/adventure-map/**"
  - "supabase/**"
  - "layouts/adventure-map/**"
  - "static/adventure-map/**"
  - "content/adventure-map/**"
  - "scripts/**"
---

# 破關地圖資料：地點、懶人包、節慶、景點故事、長假規劃器

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 CLAUDE.md 原文搬來（2026-12-16），沒有改寫。資料流總覽、Supabase 專案與讀取密碼仍在 CLAUDE.md。

**地點分類與屬性**（`dating_map_places`，2026-10-18 由 19 類整併）：

| 欄位 | 合法值 | 說明 |
| --- | --- | --- |
| `category` | `food` 吃、`cafe` 咖啡甜點、`shop` 逛街、`walk` 城市散步、`museum` 展覽文化、`diy` 體驗玩樂、`scenery` 自然風景、`stay` 住宿、`quest` 破關任務（目前 0 筆，分類保留） | 只回答「去那裡做什麼」；定義在 `data.ts` 的 `CATEGORY_CONFIG`，宣告順序＝篩選列順序 |
| `region` | `north` 北北基、`tzm` 桃竹苗、`taichung` 台中、`central_south` 中南部、`east` 宜花東、`islands` 離島（澎金馬、小琉球、綠島、蘭嶼） | 無座標時為 `null` |
| `is_indoor` | `true` / `false` | 「☔ 雨天可去」篩選 |
| `area` | 縣市＋鄉鎮區，例如 `新北市瑞芳區`（`臺` 一律寫 `台`） | 願望清單分組用；無座標時為 `null` |

- 夜市→`food`、老店/商圈→`shop`、廟宇→`museum`、公園→`walk`、步道→`scenery`、室內運動→`diy`；距離遠近用 `region` 表示，不另設「一日遊」分類
- 地區篩選按鈕只顯示**有地點**的地區；新增地區（例如 `islands`）要先有地點標上該 `region`，按鈕與介紹卡才會出現
- 選了地區篩選時頂部會出現地區介紹卡（一句話、代表美食、交通、去過幾個），文字寫死在 `data.ts` 的 `REGION_INFO`；新增地區要同時補這裡與 `REGION_LABEL`
- 新增時若沒給 `region` / `is_indoor`，trigger `dating_map_places_fill_attrs` 會補預設值：`is_indoor` 依分類；`region` 依 `area` 的縣市 → `address` 開頭的縣市 → 座標（`dating_map_guess_region` 矩形框，邊界附近不準）判斷，改座標或補 `area` 時會重算，同一次更新有明確改 `region` 的以寫入值為準（2026-12-26 起，SQL 在 `supabase/sql/dating_map_region_by_area.sql`）。大批匯入仍要自行用 ArcGIS `reverseGeocode` 反查縣市、連 `area` 一起寫入
- 前端修改這兩個欄位走獨立 RPC `dating_map_set_attrs`（`setPlaceAttrs`），沒有改 `dating_map_update` 的參數簽章
- `area` 走 RPC `dating_map_set_area`（`setPlaceArea`）。座標一變，trigger `dating_map_places_clear_area` 會把它清空，所以前端在 `updatePlace` **之後**才寫回；`geocode.ts` `lookupArea` 先取地址開頭的「縣市＋鄉鎮區」，沒有再用 ArcGIS `reverseGeocode`（`featureTypes=Postal`，預設的 POI 會回「九份」這種聚落名；Postal 只給到縣時改用 `Locality`）。市中心有些點 ArcGIS 只回縣市，大批補資料時改用 Nominatim reverse（`zoom=14`）
- **🗺️ 地圖選**（願望清單分組列最前面、懶人包篩選列「全部」右邊）：`countymap.ts` `renderCountyMap` 畫台灣縣市 SVG，依數量深淺上色，點縣市（或下方縣市按鈕列）選取、再點取消；縣市取 `area` 前三字。願望清單切到地圖選時取代出門成本分組，組內依鄉鎮區分；懶人包依各站地點的縣市篩，可與季節／場景／天數疊加，多日旅行一天命中就整趟留下。縣市形狀在 `taiwan-shape.ts`（`scripts/build-taiwan-shape.py` 由 taiwan-atlas 產生，勿手改；金門、馬祖平移放大到左上插圖框）
  - **預設是 🏝️ 立體小島**（`island3d.ts`，Three.js 由 `countymap.ts` 動態 `import()`，打開地圖選才下載約 140 KB gzip）：縣市拉高成積木，高度＝數量（開根號），`MeshBasicMaterial` 平塗＋`LineMaterial` 墨線，顏色每次從 `--adv-*` token 讀，所以日夜跟著主題切換。名牌是 HTML 按鈕（疊在一起時留數量多的），工具列（桌面疊在右下角，手機排在地圖下方才不會蓋住南部）可以旋轉、縮放、切「鳥瞰／斜看／平視」（`VIEWS`，亮的是目前視角，拖曳過就都不亮，⌂ 回斜看，不記住偏好）；滾輪不縮放，手機觸控不轉島，都是為了讓整頁照常捲動。「🗺️ 換平面」切回 SVG，選擇存在 localStorage `adv-cmap-mode`；沒有 WebGL2 或載入失敗會自動用平面
  - **😋 當地名產**：選了縣市，立體與平面都多一列（`specialties.ts` `COUNTY_SPECIALTIES`，每縣市 3–4 樣、只寫食物不寫店名；每樣都要有官方來源、寫在該縣市上方註解，查不到就不放），點了用 Google 地圖搜尋「縣市 名產」。檢查：`npx -y tsx scripts/check-specialties.ts`
  - 同一個 mount 只建一次 WebGL：rerender 時把原本的 canvas 搬進新容器（`attachIsland`）
  - **🚩 去過的地點**（`status = 'done'`、有座標與 `area`）插在所屬縣市積木頂端，滑過或點旗子顯示地名（有照片加 📷）；**🎀 旅行路線**＝每趟旅行對應的懶人包各天（同行程地圖：`source_url` 等於 `/adventure-map/<slug>/`），每天一段，顏色依旅行輪替。資料由 `index.ts` `islandExtras()` 每次 renderAll 前經 `ui.ts` `setIslandExtras` 傳入；右下角「🚩 N／🎀 N」可各自隱藏
  - 經緯度換算用 `island3d.ts` `project()`，常數與 `scripts/build-taiwan-shape.py` 相同（含金門、馬祖插圖框的平移放大），改其中一邊要兩邊一起改
  - `taiwan-shape.ts` 產生時丟掉了內環，台北市在新北市「裡面」、嘉義市在嘉義縣裡面；立體版在 `ringsToShapes` 把被包住的縣市挖成洞，否則外圍縣市的積木會整塊蓋住它們
- **願望清單分組**（`data.ts` `IDEA_TIER` / `ideaTier()`，以台北為起點）：🚇 下班就能去＝北北基有填捷運站，或在台北市／新北捷運沿線區且不是 `scenery`；🚗 週末一日＝北北基其他＋桃竹苗；🧳 排趟旅行＝其餘地區；💡 活動點子＝`region` 為 `null`。組內再依 `area` 收合（`ui.ts` `groupIdeas`）：🧳 依縣市分，超過 30 筆的縣市（台中）改依鄉鎮區；💡 依分類分

**行程懶人包**（「📚 懶人包」分頁，別人分享的一日路線）存在兩張表：

| 資料表 | 內容 |
| --- | --- |
| `dating_map_guides` | 一條路線：標題、摘要、地區、來源（`source` / `source_url`）、標籤、`seasons`、`scenes`、`duration`、`trip_key`、`sort_order` |
| `dating_map_guide_stops` | 路線的每一站：`seq` 站序、`place_id` → `dating_map_places`（單一座標）、`time_text`、`transit`（到這站的交通）、`tip`、`must_try`（必點／必做）、`cost`（大約花費，文字） |

- 每一站**只對應一個地點**；「台北花市、建國花市」這種多地點寫法要拆成多筆 `dating_map_places` 再連結
- `place_id` 為 `null` 代表沒有固定地點的步驟（例如「約在捷運站」）
- `seasons text[]` 只接受 `spring` / `summer` / `autumn` / `winter`（CHECK 約束），**空陣列代表全年皆宜**；前端季節篩選列選某季只顯示有標該季的路線，「全年皆宜」另成一顆。只標季節性明顯的路線（芒花、玩水、泡湯），不要每條都標
- **新增懶人包必填 `scenes` 與 `duration`**，否則篩選時永遠不會出現：`scenes text[]` 只接受 `mountain` 山／`sea` 海／`city` 城鎮（可複選，農遊這類都不算就留空）；`duration` 只接受 `half` 半日／`day` 一日／`multi` 多日
- **多日旅行拆成每天一條**，各天填同一個 `trip_key`（例如 `hualien-3d`），`sort_order` 要連號；篩選時同趟只要一天符合就整趟顯示，卡片自動標「第 n／m 天」（依 `sort_order` 排）
- **同一天給兩條路線挑**：拆成兩條懶人包，標題寫「Day 3 路線 A：…」「Day 3 路線 B：…」（`data.ts` `guideDay()` 解析），卡片標「第 3／3 天・路線 A」，行程地圖各畫一條線、按鈕是「Day 3 A／B」；標題沒寫 `Day N` 的照 `sort_order` 第幾條算
- **節慶時令表 `dating_map_occasions`**（2026-12-13 起，2026-12-23 擴充至 29 個，SQL 在 `supabase/sql/dating_map_occasions.sql`）：一個節慶每年一列（`key`、`label`、`emoji`、`kind` = `festival` 節日／`bloom` 花季、`start_date`、`end_date`、`lead_days`），推薦期間＝`start_date − lead_days` 到 `end_date`。目前有 `newyear`／`valentine`／`xmas`／`cny`／`lantern`／`mazu`／`penghufireworks`／`fulongsand`／`dragonboat`／`balloon`／`qixi`／`ghost`／`midautumn`／`nuitblanche`／`halloween`（節日提前 14–21 天）與 `baldcypress`／`hotspring`／`sakura`／`azalea`／`greenreef`／`wisteria`／`hydrangea`／`bluetears`／`tung`／`firefly`／`lotus`／`daylily`／`silvergrass`／`maple`（花季／時令提前 7–14 天，日期是台灣估計值），資料寫到 2030 年；農曆節日直接寫每年日期，**2031 年起要用 SQL 補新的一年**。讀取要密碼，沒接 Realtime
  - 懶人包 `occasions text[]`（元素是節慶 `key`）：**有標的只在節慶推薦期間推**（LINE 與每週推薦），所以只標「路線重點就是這個節慶」的，平常也能走的別標。網頁修改表單可勾選，寫入走 `dating_map_set_guide_occasions`（未知 key 拒絕），沒改 `dating_map_save_guide` 的簽章
  - 懶人包分頁頂部「節慶＋天氣卡」（`occasions.ts` `renderOccasionCard`，`#adv-occasion-mount`）：推薦期間的節慶倒數＋最多 3 條路線、這週末士林的 open-meteo 天氣（模組內快取 1 小時）；降雨機率 ≥ 60 時室內為主的排前，另列「☔ 下雨也能去」。點路線會清篩選、捲到並展開。篩選列最後一組是節慶按鈕（只列有路線標的）；另有「☔ 雨天也能走」（`GuideFilter.rain`），只留室內為主的路線（`occasions.ts` `isIndoorMajority`：有連地點的站至少一半 `is_indoor`）
  - LINE 推播指定的路線（`planFor`）不在節慶推薦期間時直接丟錯，`push` 回 422 並在 `detail` 寫明哪條、哪天；即時推薦也只把節慶路線排在期間內的那天（`occasionDateOk`），加權和卡片標籤才一致
- **📖 景點故事**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_place_stories.sql`、種子在 `supabase/sql/seed_place_stories.sql`，規格在 `openspec/changes/guide-stories/`）：故事掛在地點上（`dating_map_place_stories`，`place_id` 主鍵，所有懶人包共用）：`teaser` ≤60 字（「你知道嗎？」開頭）、`story` ≤350 字（對兩個人說的敘事口吻）、`fun_fact` 選填、`sources` 1–5 筆 `{title, url}`（https）、`written_by`、`checked_at`；懶人包開場另存 `dating_map_guide_stories`（`intro` ≤200 字）。**沒有出處寫不進去**（CHECK `dating_map_story_sources_ok`＋RPC `dating_map_save_place_story`／`dating_map_save_guide_story` 拒收空出處，`dating_map_delete_place_story` 下架）。寫作規則：只依實際讀過的觀光署／縣市觀光網／文化部與文化局／博物館／維基百科頁面改寫，找不到就不寫，不捏造引號、人名、年份、數字，不寫票價營業時間；推播當下只讀不生成。LINE：有故事的路線卡片多一行「💬 你知道嗎？」＋「📖 聽故事」（postback `{"s":"story","g":id}`，`cards.ts` `storyText` 回故事模式文字，出處以〔編號〕標、網址列在最後），「📖 詳細」在有故事的站標 📖；網頁懶人包時間軸有可收合「📖 故事」，「🔊 聽導覽」念完該站接著念故事（`voice.ts` 長段落切 120 字一句）。表不存在或讀不到時兩邊都當沒有故事（`line-webhook/stories.ts` 回 null、`index.ts` `loadStories` 吞錯）
- **🌟 這個月先去**（2026-12-24 起，規格在 `openspec/changes/guide-month-picks/`）：懶人包分頁選了 1–12 月時，月份摘要下方先列 6 條首選、「再看 6 條」可一直展開到該月符合的全部列完（不設上限）；LINE 整句打 `這個月去哪`／`本月首選`／`每月首選`／`N月去哪玩` 回同一份順序，一則輪播 9 條（`cards.ts` `MONTH_PICK_PAGE`），最後一張「再看」送 `N月去哪玩 第2批` 接著看到完（「這個月」仍是記帳月報）。規則只有一份 `line-webhook/month-picks.ts`：先比分組（節慶 > 當季 > 全年皆宜，分組規則在 `month-rules.ts`，網頁 `guide-timeline.ts` 只是轉出），同組照 `candidateScore(…, 'far')` 排、同分 id 小的先，不隨機；每 3 條一批、同一批同一組最多 2 條，網頁與 LINE 順序相同、都不設上限；👎、沒座標、全去過（節慶路線上一輪去的不算）不列。候選是篩選前的全部懶人包；排序情境用代表日（本月＝今天，其他月＝那月 1 號），省錢月只算本月。不查天氣、營業時間，不推播。檢查：`line-webhook/month_picks_test.ts`
- 加入 14 天內的懶人包卡片標「🆕 新的・M/D 加入」並排到最前面（`ui.ts` `GUIDE_NEW_DAYS`，依 `created_at`）
- 懶人包篩選列是季節｜場景｜天數放在同一列（`ui.ts` `renderGuideFilterBar`），三組可疊加，再點一次已選的按鈕即取消。手機橫捲；桌面 ≥900px 改換行（`list.css` 與 `#adv-idea-tiers` 同一條 media query），橫捲會把頭尾按鈕截一半、看起來像跑版
- 圖卡上「N 條步道各自獨立」這種清單不是一日路線，依區域拆成幾條、摘要註明「挑 1–2 條走」，避免「照這個排行程」把全部排進同一天
- 兩張表只開放 `SELECT`（RLS），寫入走 RPC：`dating_map_save_guide`（`saveGuide`，`p_id` 為 `null` 時新增，各站以 `p_stops` jsonb 陣列**整組換掉**，陣列順序＝`seq`）、`dating_map_delete_guide`（`deleteGuide`，各站 CASCADE）。入口是懶人包標題列「＋ 提案懶人包」與卡片展開後的「✏️ 修改／🗑️ 刪除」（`ui.ts` `openGuideModal`）；網頁提案會記 `proposed_by`（卡片顯示「🙋 誰 提案」）。表單沒有 `tags` / `trip_key` / `sort_order`，修改時 RPC 保留原值，多日旅行仍要用 SQL 補 `trip_key`
- `must_try` / `cost` **只填來源原文有寫的**，不要自己估價；填了就別在 `tip` 重複同一句
- **⚠️ 歇業標記**（規格在 `openspec/specs/wishlist-freshness/`，SQL 在 `supabase/sql/dating_map_upkeep.sql`，邏輯 `line-webhook/upkeep.ts` `runFreshnessCheck`）：`dating_map_places.stale_reason` 是 `closed` 可能已歇業／`paused` 暫停營業／`ended` 展期已結束，null 是沒有標記；`stale_checked_at` 是上次查的時間
  - **每週檢查**：`pg_cron` `line-places-freshness`（`0 19 * * 2`，台北週三 03:00）呼叫 `line-webhook/freshness`（Vault `line_reminder_key` 帶 `x-reminder-key`），只看 idea／proposed／confirmed。`ended` 看備註裡「到／至／~／～／–」後面最後一個帶年份的日期，掃全部、不用 Google；`closed`／`paused` 查 Google 營業狀態，一次最多 15 家店家類、90 天內查過的跳過、懶人包用到的先查，配額用完就停、下週再接著查
  - **標記不改 status、不刪地點**。卡片上按「仍在營業」（`ui.ts` `staleBannerHTML`）呼叫 RPC `dating_map_set_stale` 清掉並記下查過時間；備註裡的過期日期沒改的話，下週會再標回 `ended`，所以展期延長時要改備註。維修、封閉公告寫「到 2026/10/31」也會被誤判成 `ended`（大凍山曾經這樣），這類備註改寫成「2026/10/31 前維修」
  - 每週去哪玩不推有標記的地點，懶人包裡有標記的站要另外查到官方說有開才推（`scripts/routines/weekly-outing.md` 第 2、3 節）
  - 停用：`select cron.unschedule('line-places-freshness');`
- **📤 傳給朋友**（2026-12-17 起，SQL 在 `supabase/sql/dating_map_guide_share.sql`；要先跑 SQL 再部署，沒跑時兩邊照樣傳文字、只是沒有連結）：朋友沒有密碼，所以每條懶人包可開一個隨機連結 `/adventure-map/share/?t=<32 碼 token>`（表 `dating_map_guide_shares`，RLS 開著且沒有 policy，只能走 RPC）。`dating_map_share_guide`（要密碼，開過就回原本的）／`dating_map_unshare_guide`（要密碼，刪掉那列＝舊網址立刻失效）／`dating_map_shared_guide(p_token)`（給 anon，只回標題、摘要、天數季節場景、各站時間交通說明必點花費與座標；**不回提案人、讚、收藏、去過、帳本，`stay` 的站不列**，旅行介紹頁的 `source_url` 也不回）。文字一份在 `line-webhook/share-core.ts`（`shareText`：住宿站拿掉、每站 Google 地圖連結、太長先拿說明再拿地圖），LINE「📖 詳細」／「📖 聽故事」的 Quick Reply「📤 傳給朋友」（postback `{s:'share',g}`，先回一則說明、再回只有路線的那則讓人長按轉傳，Quick Reply 有「🔒 關掉分享連結」`{s:'unshare',g}`）和網頁懶人包卡片「📤 傳給朋友」（`ui.ts` `openShareModal`：系統分享／複製文字／只複製連結／關掉連結）都用它。朋友看的頁是 `static/adventure-map/share/index.html`（純 HTML＋JS、不經 bundle、不碰 localStorage），地圖連結規則跟 `shareMapUrl` 一樣，改一邊要兩邊一起改。不推播
- 「🔊 聽導覽」用瀏覽器 Web Speech API（`voice.ts`）逐站朗讀，朗讀稿由 `ui.ts` 的 `guideSpeechSegments` 組出；emoji 會先濾掉、`→` 念成「到」
- 「🎨 海報」的時程甘特由 `poster.ts` 的 `parseGanttRows` 解析 `time_text`：`10:00–12:30` 直接用、`09:00` 結束取下一站開始、`30–45 分`／`1.5 小時` 接在上一站後；「午餐」這類文字不畫長條。至少兩站解析得出時間才開放甘特，所以新寫入的 `time_text` 盡量用 `HH:MM` 或 `HH:MM–HH:MM`
- 「📅 照這個排行程」會把各站地點依 `seq` 定案到同一天（寫入 `visit_date` + `sort_order`），已在行程中的地點跳過
- **🧳 長假規劃器**（2026-12-13 起，懶人包標題列按鈕，`tripplanner.ts` 按下才動態載入，規格在 `openspec/changes/long-trip-planner/`）：輸入天數 2–5、兩人總預算、出發日（預設下一個週六）、大眾運輸／開車、「優先沒去過的縣市」，組出最多 3 個方案。候選＝同 `trip_key` 多日旅行裁成／延長到 N 天（不足接同交通分區 40 公里內的一日懶人包），加上每個非北北基縣市把一日懶人包從離士林最近的一路接最近的（同交通分區才能接，避免宜蘭接到三峽、小琉球接到東港）；排除 `NOT_CASUAL`（比 LINE 多「需申請／線上申請／山屋／紮營」）、全去過、節慶期外、季節不合。分數看季節、節慶、預算、單程時數、沒去過的縣市（`done` 地點的縣市以外）、想做清單
  - 每天列懶人包、站數、`time_text` 時段、住哪一區（當天地點最多的 `area`，附近 5 公里 `stay` 最多 2 個）、雨天備案（室內過半免備案 → 同縣市室內為主的一日懶人包 → 5 公里內 2 個室內地點）
  - 交通與金額是**估算**：`data.ts` `TRIP_TRANSPORT_RULES`（依整趟最多的 `area` 比對，小琉球／綠島蘭嶼要寫在縣市規則前面）、`TRIP_STAY_PER_NIGHT`、`TRIP_FOOD_PER_DAY`；門票取各站 `cost` 第一個「N 元」×2，停車只在開車時算一次。改行情只改這幾個常數
  - 出發日 7 天內才查 Open-Meteo（多座標一次查、快取 1 小時）；自己拼的方案依天氣把戶外為主的天換到較乾的日子並註明，現成多日旅行只顯示不重排
  - **步調、排隊、頭尾時間**（2026-12-26 起，change `enrich-island-and-planner`；`PlannerInput` 的 `slow`／`avoidQueue`／`departAt`／`homeBy` 都可省略，省略時結果與以前相同，LINE 沒有用到）：🐢 慢步調（`SLOW_MAX_STOPS` 4 站）與 🚫 避開排隊（`honest.ts` 的 `queue`／`walk-in`）是**優先不是排除**：縣市聚落先只用符合的路線拼，湊不滿才用全部；多日旅行照列、依不符合的天數扣分，仍不符合的寫在 `notes`（`dayNotes`，天氣重排後要重寫）。第一天抵達＝出門＋單程時數、最後一天離開＝到家−單程時數（開車用規則的 `driveHours`，沒寫就用 `hours`；05:00 前到家算隔天），來不及的站放 `PlanDay.missed`，沒寫時間的站不判斷；排進行程時跳過 `missedPlaceIds`。測試：`tripplan_pace_test.ts`
  - 「📅 排進行程」（`index.ts` `scheduleTripDays`，跨天重複的地點只排第一次）、「✈️ 存成旅行卡片」（`savePlannedTrip` → `saveTrip`，標籤 `🧳長假規劃器`、`area_prefix`＝主要縣市；不會連到懶人包，行程地圖只顯示那個縣市存過的地點）都先跳確認；「📋 複製文字」給 LINE
  - 沒做連假快捷鍵（人事行政總處辦公日曆表擋自動讀取，無法核對）與 LINE「連假 N天」指令（做法寫在 design 的 Open Questions）

**一鍵退回**：「提案中」與「行程」清單**最下方**的小字連結（2 筆以上才出現），以及行程每天標題的「↩️ 退回」，走 RPC `dating_map_reset_to_idea(p_passphrase, p_ids)`（`resetToIdea`）：把 `proposed` / `confirmed` 改回 `idea` 並清掉 `visit_date`、`sort_order`，**`done` 不動、地點不刪**。按鈕只作用於目前篩選後看得到的地點。

**自動補座標**：頁面上「新增提案」與「修改地點」（原本無座標或地址有改）送出前，`geocode.ts` 會先用地址、再用店名查 ArcGIS `findAddressCandidates`，**分數 ≥ 90 且落在台灣範圍內**才寫入 `lat` / `lng`（`region` 由 trigger 跟著重算）；查不到照常存檔，toast 會提示「找不到座標」。門牌、公園、商圈命中率高，小店名與「捷運○○站」多半查不到，需事後用下方「補座標」方式處理。

### 破關地圖載入速度（2026-12-19，PR #50）

- **進站讀資料**（`index.ts` `init`／`loadAllData`）：記住的密碼跟所有讀取同時送出，不再「驗完 → 分類 → 地點 → 其他」一輪等一輪；密碼第一次就驗過（`verifiedFirstTry`）才用那批，否則等那批讀完丟掉、輸入正確密碼後重讀。地點前兩頁同時讀（`fetchPlaces`）。公帳那 5 種（流水、分類、設定、個人卡、銀行）不擋第一次畫面，`this.ledgerLoad` 讀完再補畫
- **先顯示上次的資料**：`supabase.ts` 的 `appFetch` 把進站那批 GET 回應存在 IndexedDB `adv-data-cache`（localStorage `adv-data-cache-at` 記有沒有存過）。下次進站先 `beginDataCacheRead` 整批讀存的並畫一次，再 `beginDataCacheWrite` 讀網路、重畫；兩批不能交錯（模式是模組共用的）。存的沒有那筆時丟 `AbortError`（其他錯誤 postgrest-js 會隔 1、2、4 秒重試）。`clearStoredPassphrase` 會一起清掉
- **Supabase client**：網頁用 `@supabase/postgrest-js`＋`@supabase/realtime-js`，不載整包 supabase-js；`supabase` 物件仍有 `from`／`rpc`／`channel`／`removeChannel`。要用 auth、storage、functions 才需要換回 supabase-js
- **活動喜好**：`dating_map_event_taste` 讀 `dating_map_event_taste_cache`（SQL 在 `supabase/sql/dating_map_event_taste_cache.sql`），按想去／沒興趣當下重算、`pg_cron` `event-taste-refresh` 每 10 分鐘重算；現算版本是 `dating_map_event_taste_live`，改喜好規則改這個 view
- **進站一次讀完**：`loadAllData` 先呼叫 RPC `dating_map_bootstrap`（SQL 在 `supabase/sql/dating_map_bootstrap.sql`，security invoker、照原本 RLS），一個請求拿回進站要的 19 個查詢；各 fetch 函式開頭 `takePreloaded` 拿走自己那份，全部開始後 `clearPreloaded`。RPC 不存在（PGRST202）一天內不再試，讀不到就照原本一個一個讀。**改了進站那些 fetch 的欄位、排序或篩選，SQL 那段要一起改**
- **📈 真實使用者速度紀錄**（2026-12-24 起，規格在 `openspec/specs/adventure-map-vitals/`，SQL 在 `supabase/sql/dating_map_vitals.sql`）：解鎖並畫好第一次畫面後才載入 `vitals.ts` 分包（`web-vitals`，約 4 KB gzip），收 LCP／INP／CLS／FCP／TTFB 與 `adv_cached_render`（先畫出手機存的資料）／`adv_fresh_render`（網路資料畫好，資料庫沒變記 `note = 'unchanged'`，標記在 `vitals-marks.ts`），切到背景時用 `supabase.ts` `sendVitals`（fetch keepalive）打 `dating_map_log_vitals` 一次送出還沒送過或值有變的，資料庫以 `(page_id, metric)` 更新同一列，所以一次進站每種指標只有一列。表 `dating_map_vitals` 只開帶密碼的 SELECT、不接 `dating_map_touch_sync`、不進 bootstrap，RPC 順手刪 180 天前的。看結果：`select * from dating_map_vitals_weekly order by week desc, metric, device`（p75，要帶密碼 header 或用 SQL Editor）
- **版型**：破關地圖頁 DOMContentLoaded 就收起主題的轉圈圈（`layouts/adventure-map/baseof.html`）；`head.html` 在這頁不載 slick、themify、venobox，部落格 Google 字體加 `media="(min-width: 900px)"`（手機導覽列本來就藏起來）

### 補座標與大批匯入

> 自 CLAUDE.md「破關地圖常見錯誤」原文搬來（2026-12-24），沒有改寫。直接下 SQL 匯入、不碰 repo 檔案時也要先 Read 這段。

- **補座標**：用**店名**查 → Google Maps MCP `maps_search_places`（Places 可用，小店命中率高）；已有**門牌地址** → ArcGIS `findAddressCandidates`（`Addr_type=PointAddress` 很準）。Google Maps MCP 的 Geocoding 未啟用；ArcGIS／Nominatim 拿店名查多半查不到或落點錯，結果都要用台北／台中經緯度框與行政區核對
- **大批景點補座標（全台、上百筆）**：Google Maps MCP 連續大量查詢會把配額用盡（回 `API quota exceeded`），後續改 ArcGIS（`countryCode=TWN`、`langCode=zh`，景點／山／瀑布命中率高）→ 查不到再用 Nominatim（`countrycodes=tw`，每秒 1 次）。**要用 Python `urllib` 呼叫**，Git Bash 的 `curl --data-urlencode` 會把中文編碼成 cp950 而查無結果。同名景點很多（火炎山、北回歸線標誌、金剛大道、白沙灣），每筆都要核對縣市／鄉鎮。**ArcGIS 分數 100 也會錯**：曾把傳藝中心定位到高雄、莒光樓到高雄同名地、Xpark 偏 4 公里；`Addr_type=Locality`（只命中鄉鎮）的結果一律改用 Google Places 重查
- **大批匯入前先跑檢查**：把待匯入地點整理成 JSON 陣列（每筆必填 `source`，說不出來源＝推測），`uv run scripts/check-places.py places.json --reverse --db --out ok.json`。BLOCK（無來源、舊分類、指定 id、座標出界、`Locality`、area 格式／臺字、region 與 area 不符、反查縣市不符）就修正後重跑，只把 `ok.json` 用 SQL 寫入；WARN 是疑似重複或缺 area／region，人看過再決定。腳本只檢查不寫入，欄位格式寫在檔頭 docstring
- **Google Maps 短網址**：`maps.app.goo.gl` 轉址後的 `q=` 參數帶完整地址（如「永康街6巷5號」），取出地址查門牌比直接解析座標可靠

## Supabase 搬家清理紀錄

> 自 CLAUDE.md 原文搬來（2026-12-24），沒有改寫。

- 舊專案裡的 `dating_map_*` 表與函式已於 2026-11-29 刪除
- 搬家暫存表 `tmp_migrate` 與 `http` 擴充已於 2026-11-29 刪除，搬家沒有留下任何暫存物件

## 整庫備份與還原

Supabase 是免費方案，沒有自動備份。2026-12-26 實際還原過一次：45 張表逐筆相符。

- **備份**：`uv run scripts/backup-ledger.py --all`，用進站密碼讀 45 張表，存到 `D:/adventure-map-backups/日期-時間/`（和 repo 不同顆硬碟；不能放進 repo）。這台電腦的工作排程器「破關地圖每週備份」每週日 21:00 執行 `scripts/backup-weekly.ps1`（沒開機就之後補跑），結果記在同資料夾的 `backup.log`，失敗會跳視窗；舊備份不會自動刪
- **還原**：`uv run scripts/restore-backup.py <備份資料夾> --db <連線字串>`，只接受空的資料庫；在一般 Postgres 測試時加 `--plain`
- **不含**：`UNREADABLE` 那 10 張鎖住的表（進站密碼雜湊、個人提醒、LINE 暫存、懶人包分享）、vault 的 `line_reminder_key`、照片原檔（用 `backup-photos.py`）
- **新增資料表時**：把建表語法補進 `supabase/sql/schema.sql`，表名補進腳本的 `ALL_TABLES`；只補前者，備份會直接報錯提醒
- `supabase/sql/schema.sql`、`cron.sql` 是從正式資料庫匯出的完整結構與定時工作，改過函式、權限或排程後要跟著更新，否則還原出來是舊版

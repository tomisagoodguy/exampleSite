---
paths:
  - "supabase/functions/line-webhook/food*.ts"
  - "supabase/functions/line-webhook/feast*.ts"
  - "supabase/functions/line-webhook/pick.ts"
  - "supabase/functions/line-webhook/mealstop*.ts"
  - "supabase/functions/line-webhook/mealdb.ts"
  - "supabase/functions/line-webhook/webfood.ts"
  - "supabase/functions/line-webhook/expert_food_test.ts"
  - "src/apps/adventure-map/foodfinder.ts"
  - "src/apps/adventure-map/feast.ts"
  - "scripts/food_lists_*"
  - "scripts/test_food_lists_build.py"
  - "scripts/michelin_cuisine.json"
  - "scripts/import-google-saved.py"
  - "scripts/routines/threads-food.md"
  - ".github/workflows/food-lists-fetch*.yml"
  - "supabase/sql/dating_map_food*"
  - "supabase/sql/dating_map_feast*"
  - "supabase/sql/dating_map_line_food_state.sql"
  - "supabase/sql/dating_map_google_saved.sql"
  - "supabase/sql/fix_food_list_merge.sql"
  - "supabase/sql/seed_feast_shops.sql"
---

# 破關地圖：找吃的、美食名單、吃大餐、吃飯站

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 `adventure-map-line-schedules.md` 依主題拆出（2026-12-24），原文沒有改寫。

- **「找吃的」**：卡片 🍴 按鈕找行程最後一站附近；日常改以 LINE 當下定位為中心（`food.ts`，不限台灣座標，出國也能用）。定位暫存於 `dating_map_line_food_state`（RLS 開啟，走 `dating_map_line_set_location`／`dating_map_line_get_location`／`dating_map_line_get_all_locations`／`dating_map_line_set_pending_food`，SQL 在 `supabase/sql/dating_map_line_food_state.sql`）：打 `找吃的` 會附原生 `📍 分享目前位置` Quick Reply（30 分鐘內有定位會一併提供沿用選項、`🤝 兩人中間`、`🎲 隨便盲抽` 與 `🏠 士林站附近` 備援）；直接傳 LINE 位置訊息就回「想吃什麼？」選單或直接接續 5 分鐘內待找意圖（找吃的／兩人中間／美食盲抽）；直接打 `咖啡廳`／`火鍋`／`中式`／`西式`／`日式`／`燒肉`／`甜點`（可加前綴或後綴價位如 `平價火鍋`、`中價咖啡廳`、`偏高燒肉`）時，30 分鐘內有定位直接查，否則先問定位（待找意圖以精簡編碼暫存於 `pending_kind`，最長 16 字）。Google 即時找、一次 5 家，每家顯示 Google 人均價位（`priceRange` 優先，否則 `priceLevel`），結果卡片附 `💰 價位` 按鈕切換不限／平價／中價／偏高（走 Google `priceLevels`，不增計費等級）；同時融合 `dating_map_places`（標 `⭐ 你們存過的`）與 Google Maps 個人收藏表 `dating_map_google_saved`（SQL 在 `supabase/sql/dating_map_google_saved.sql`，標 `📌 Google 收藏・清單名`；沒進 Google 前 20 名的近距離同類收藏最多主動補查 3 家營業時間納入候選，用 `uv run scripts/import-google-saved.py` 匯入／同步）；只推薦，不寫進願望清單
- **美食名單（米其林、必比登、黃仁勳吃過、500碗／500盤／500甜）**：一家店一列 `dating_map_food_shops`、每份名單每一屆一列 `dating_map_food_awards`（SQL 在 `supabase/sql/dating_map_food_lists.sql`），不寫進 `dating_map_places`（幾千家會塞爆願望清單）。讀取用 view `dating_map_food_list_spots`（徽章、名單、最新招牌菜、`rank` 越有名越高）與 `dating_map_food_list_near(lat, lng, 公尺, 筆數)`；寫入只走 `dating_map_save_food_lists(密碼, 店家陣列)`（以 `shop_key` 更新，舊屆不刪），匯入後跑 `dating_map_food_link_places(密碼)` 把就是願望清單地點的店連上 `place_id`。**更新資料**：Actions「美食名單抓取」把 jacksu.tw 六份名單原始 JSON 存到 `food-lists-raw` 分支，「美食名單補抓」補黃仁勳名單（只在地圖資訊框裡）與米其林反查地址到 `food-lists-raw-2`，再 `python3 scripts/food_lists_build.py --raw … --raw2 … --kh … --out …` 合併去重成匯入檔（店名去括號與分店字後相同或互相包含，且 300 公尺內或地址相同算同一家）。**LINE**：`foodlists.ts` 讀 view；「找吃的」把同類名單店併進候選並排前面（`listBoost`，卡片標 🏅 徽章，最多補 2 家 Google 沒列到的）；Google 查詢失敗時改回附近名單店；打 `附近名店`／`名店`／`名單美食`／`米其林`／`必比登`／`500碗` 等（`parse.ts` 的 `food_lists`）直接列定位附近的名單店；懶人包 📖 詳細與一日行程每站附 800 公尺內最有名的一家（`🍜 附近名單`）
- **名單合併規則**（`scripts/food_lists_build.py`，2026-12-17 起）：同地址**還要店名對得上**（相同、互相包含或列在 `SAME_SHOP` 別名）才算同一家；以前只看地址，飯店裡的餐廳會併在一起、星級掛錯店。名單沒寫料理類型的米其林店從 `scripts/michelin_cuisine.json` 補（每筆要有 https 來源，沒有就停；米其林官網 robots.txt 禁止自動讀取，不爬）。匯入 RPC 不會用空值蓋掉舊值、也不刪舊名單項，改合併規則後要另外比對清理（做法見 `supabase/sql/fix_food_list_merge.sql`）。測試 `uv run python -m unittest scripts/test_food_lists_build.py`
- **🥂 吃大餐**（原名過節大餐，2026-12-17 起，規格在 `openspec/changes/feast-restaurants/`，SQL 在 `supabase/sql/dating_map_feast.sql`）：預設平常日（不看公休、每家寫固定公休日），過節再挑日子；類型 10 種、每人預算可換，**符合的店一次列完，不分頁**（LINE 回兩則：前 11 家卡片＋其他清單）。規則只有一份 `line-webhook/feast-rules.ts`，網頁 `feast.ts`（hero `#adv-feast-btn`，動態載入）與 LINE `feast.ts`（整句 `吃大餐`／`平日大餐`／`約會餐廳`／`過節大餐`／`節日大餐`／`慶生餐廳`／`生日大餐`／`約會大餐`，「找吃的」選單也有一顆；postback `{"s":"ft",o,k,b}`，`o:"-"`＝平常日）都 import。不用 Google 配額、不推播 LINE
  - **精選店** `dating_map_feast_shops`（只有帶密碼的 SELECT，網頁不能寫）：加店照 `supabase/sql/seed_feast_shops.sql` 加一列，先用 Google 地圖核對地址、電話、公休、歇業；`google_place_id` 唯一、`sources` 1–5 筆 https、`reason` 80 字內只寫來源有的；**價格來源沒寫就兩欄都 null，不估**；`closed_weekdays` 0 是週日，null＝沒確認、空陣列＝沒有固定公休。歇業設 `hidden = true`。Threads 貼文由 `threads-scrape.yml` 每週抓，美食那份存成 `query` 開頭 `美食:`，店名要先用 Google 地圖核對再加；本機直接開搜尋頁會回 429，不要硬試。現有的 Threads 口碑來自有整理的公開報導，`buzz` 寫「Threads 網友大推，○○整理」
  - 精選在前，後面接雙北基隆的米其林名單店（`feastKindsOf` 依店名與 `cuisine` 分類，2026-12-18 起多 `chinese` 中餐・粵菜、`taiwanese` 台菜；對不到類型的只在「✨ 都可以」列，`kinds` 是空陣列，小吃、麵食不列；SQL `supabase/sql/dating_map_feast_kinds_more.sql`）；兩邊都有的只留精選那筆加徽章。那天固定公休的拿掉並寫出店名
  - **回饋與排序**（2026-12-18 起，change `feast-learning`，SQL 在 `supabase/sql/dating_map_feast_feedback.sql`，要先跑 SQL 再部署）：每人每家一個狀態 🔥 想吃／😋 好吃／😐 普通／👎 不要，再按一次取消，存 `dating_map_feast_reactions`（`shop_key` 是 `g:<google_place_id>` 或 `m:<名單店 id>`，寫入走 RPC `dating_map_feast_react`）。類型喜好只在 view `dating_map_feast_taste` 算；排序是 `feast-rules.ts` `learnOrder`：直接按過的優先、再看類型，每 5 家留 1 家「🧭 換換口味」，任一人 👎 就不列（`hidden`，網頁最下面可改回）。沒有回饋或讀不到時就是原本順序。**刻意不寫進 `dating_map_taste_signals`**，免得去哪玩一直推吃的。網頁按完順序不動，換條件或重開才重排；LINE 按鈕 `{"s":"fr",k,r}`，第一則卡片超過 48 KB 會自動少放幾張、移到清單
  - **生日、紀念日**存 `dating_map_settings` 的 `feast_dates`（`[{key,label,md}]`，RPC `dating_map_save_feast_dates`），兩個人都看得到；**真實日期不要寫進 repo**。節日只取 `dating_map_occasions` 的 `xmas`／`newyear`／`valentine`
  - 前 21 天首頁顯示可關閉的訂位提醒 `#adv-feast-remind`（`bookingReminder`），關掉的記在 localStorage `adv-feast-dismissed`（`鍵:日期`，明年會再出現）。測試 `line-webhook/feast_test.ts`
- **找吃的看時間、分餐別、點名單（網頁與 LINE 同一套）**：共用規則在 `line-webhook/foodrules.ts`（不能 import 任何東西，網頁 `foodfinder.ts` 直接相對路徑 import；網頁 tsc 是 es2020，別用 `Object.hasOwn`）。`resolveWhen` 決定拿哪個時間比（沒選餐別＝現在；選了晚一點的餐別看那一餐代表時間，已過就看明天；凌晨算前一晚宵夜），`openFit` 判斷那個時間有沒有開：還沒開、剩不到 30 分鐘打烊、公休都不推，剩不到 75 分鐘標快打烊排後面，Google 沒營業時間的排最後。餐別按鈕（早餐／午餐／下午茶／晚餐／宵夜）在選單第一列，料理種類照餐別排序；文字 `早餐`／`晚餐去哪吃`／`去哪吃` → `food_ask`（帶餐別），`午餐吃什麼` → 該餐盲抽；`米其林`／`必比登`／`500碗`／`500盤`／`500甜`／`黃仁勳` → `food_list`，只列那份名單在那個時間有開的店（名單店的 Google 地點與營業時間快取在 `dating_map_food_shop_google`，SQL 在 `supabase/sql/dating_map_food_shop_google.sql`，找到的 30 天、找不到的 14 天重查，每次最多補查 6 家）。`附近名店` 仍是不看營業時間的總表。`pending_kind` 餐別用一碼 `@b/@l/@t/@d/@n`（`breakfast`、`night` 跟料理種類撞名）。網頁 hero「🍴 現在去哪吃？」呼叫 `line-webhook/web-food`（驗證同 `/web-match`），每家店名直接連 Google 地圖，名單附整理頁連結
  - **🏅 專家說好吃的**（2026-12-16 起）：找吃的選單的名單只剩一顆 `🏅 專家說好吃的`，代號 `expert`（`foodrules.ts` `ListPick`／`EXPERT`／`listInfo`，`fetchListed` 遇到 `expert` 不篩名單），六份名單一起找那個時間有開的；結果卡片「🏅 只看一份名單」開原本的 `listMenu`（最上面多一顆六份一起）。文字 `專家推薦`／`專家說好吃的`／`專家名單`／`名單推薦` 同 `food_list`，`米其林` 等原本指令照舊。網頁 🍴 一樣只有一顆專家 chip，六份收在「只看一份名單」裡
  - **🏅 附近也有專家說好吃的**：一般找吃的（`findFood`）結果多 `nearListed`：已查到的名單店裡 1 公里內（`NEAR_LIST_KM`）、這頁沒列到的最多 3 家（`NEAR_LIST_MAX`），同類先、名氣高先（`pickNearListed`）。只讀 `dating_map_food_shop_google` 快取，不另外花 Google 額度：快取說沒開的不列，沒查過的照列但不寫營業時間。LINE 卡片最下面一段、盲抽卡片一行、網頁 `/web-food` 回 `nearListed` 同一份。只放在回覆裡，不主動推播
  - **📍 找兩人中間點吃飯**（`food.ts` `getRecentLocations`／`computeMidpoint`，規格在 `openspec/changes/line-mid-and-picker/`）：打 `約中間`／`找中間`／`中間點`／`中間吃什麼` 或帶分類／價位（如 `中間吃火鍋`、`中間平價火鍋`、`中間隨便吃`），查詢 60 分鐘內雙方最新定位（`dating_map_line_get_all_locations`）；兩人皆有定位且相距 <= 100 公里時算地理中點，顯示雙方位置、各自距離與中點 Google 地圖連結，直接複用 `findFood()`；缺誰定位就明確提示並暫存 `pending_kind`（`m`/`mr` 前綴），第二人傳定位後自動接續
  - **🎲 選擇困難終結者**（`line-webhook/pick.ts`）：① **自訂選項轉盤**：`抽 拉麵 咖哩 壽司`、`抽 火鍋、燒肉`、`幫我選 A / B` 或 `A 還是 B`（結尾是金額的空白句如 `抽 扭蛋 100` 留給記帳），無狀態 Postback（強制 <= 280 字元保護）支援不重複「不想這個，重抽」與抽完重轉，抽中食物關鍵字附「🍴 找附近…」彩蛋按鈕；② **附近美食單家盲抽**：`隨便吃`／`吃什麼`／`午餐吃什麼`／`晚餐吃什麼`（支援價位／分類／中間點組合如 `平價隨便吃`、`隨便吃火鍋`、`中間隨便吃`），依台北時段加權挑類並從前 5 強隨機抽 1 家以大卡片呈現，附「📍 導航去這家」、「🔄 換一家」、「📋 看附近 5 家」、「🎲 換種料理」／「💰 換價位」

**🍴 吃飯站**（2026-12-16 起，規格在 `openspec/changes/guide-meal-stops/`）：懶人包沒排吃的時，推薦或展開當下在適合的兩站之間插一家自己美食資料庫裡的店，不改懶人包資料、不寫進行程。
- 規則與文字只有一份在 `line-webhook/mealstop.ts`（純模組，網頁直接 import）：`planMealSlots` 決定插在哪，有 2 站以上 `HH:MM` 就看 12:00／18:00（走到 16:30 以後才有晚餐），沒寫時間就放正中間的空檔，那裡沒店改看離中間兩格內的；有 `food` 站或文字提到午餐、晚餐、夜市等就不插
- 選店在 `mealdb.ts`：前後兩站 800 公尺內，確定那餐有開的先，同樣條件下存過的（`dating_map_places` food、Google 收藏）先於名單；👎、咖啡甜點、確定沒開的不要。**Google 收藏裡只在「500碗／米其林…」匯入清單的算名單，不是自己存的**；收藏只有 `any_food` 沒有料理種類的不算餐廳（旅行清單混有景點）
- LINE 在 `planBubble`（去哪玩、每日與每週推播），每張卡最多多查 3 次 Google（`MEAL_LOOKUPS`）；網頁展開懶人包才打 `line-webhook/web-meal`，只用營業時間快取、不查 Google。多日行程卡與 📖 詳細沒有。測試 `mealstop_test.ts`

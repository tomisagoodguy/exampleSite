---
paths:
  - "supabase/functions/line-webhook/index.ts"
  - "supabase/functions/line-webhook/ranking.ts"
  - "supabase/functions/line-webhook/lightup-rules.ts"
  - "supabase/functions/line-webhook/event-rank.ts"
  - "supabase/functions/line-webhook/ledger-rules.ts"
  - "supabase/functions/line-webhook/weather-rules.ts"
  - "supabase/functions/line-webhook/richmenu.ts"
  - "supabase/functions/line-webhook/menu*.ts"
  - "supabase/functions/line-webhook/link*.ts"
  - "supabase/functions/line-webhook/paste*.ts"
  - "supabase/functions/line-webhook/reactions*.ts"
  - "supabase/functions/line-webhook/nearby*.ts"
  - "supabase/functions/line-webhook/group.ts"
  - "supabase/functions/line-webhook/tripplan*.ts"
  - "supabase/functions/line-webhook/webview.ts"
  - "supabase/functions/line-webhook/sync_test.ts"
  - "supabase/functions/line-webhook/line_five_test.ts"
  - "supabase/functions/line-webhook/github_ideas_test.ts"
  - "src/apps/adventure-map/helper.ts"
  - "src/apps/adventure-map/linetools.ts"
  - "scripts/build-richmenu.py"
  - "static/adventure-map/line/**"
  - "static/adventure-map/line-ledger/**"
---

# 破關地圖：網頁與 LINE 同步、LINE 功能、測試與部署 line-webhook

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 `adventure-map-line-schedules.md` 依主題拆出（2026-12-24），原文沒有改寫。部署 `line-webhook` 前要主動 Read 檔尾「部署 line-webhook」。

- **網頁與 LINE 同步**（2026-12-14 起，使用者要求：網頁和 LINE bot 的資訊與演算法都要同步，新功能兩邊都要有）：共用邏輯放 `line-webhook` 底下的純模組（不用 Deno 全域、不用 `npm:`），網頁直接 import，不再各寫一份
  - `ranking.ts`：懶人包排序（`toCandidate`／`candidateScore`／`candidateOrder`、紀念日徽章、想做清單、省錢模式 `THRIFTY_*`、`weekendDates`），LINE `suggest.ts` 與網頁 `pairtaste.ts` `rankGuides`（💞 適合我們排序與卡片徽章）共用
  - `lightup-rules.ts`：點亮台灣縣市、離島徽章、連假、`rankNextCounties`
  - `event-rank.ts`：近期活動分類、標籤規則、`buildEventTaste`／`sortEvents`／`placeExplore`／`eventTasteLine`；網頁活動預設排序 ✨ 推薦與 🙅 沒興趣（`dating_map_event_signal` skip）跟 LINE 一樣
  - 懶人包 ❤️ 喜歡／📌 收藏／👍 就去這條：網頁呼叫跟 LINE 同一組 RPC（`dating_map_outing_react`／`dating_map_outing_pick`），卡片顯示 `dating_map_outing_saved` 誰收藏了；按完打 `line-webhook/web-match`（驗 `x-dating-map-pass`、`x-dating-map-who`，Origin 限 `FORM_ORIGIN`）發「💞 你們都想去」，所以 line-webhook 要部署到含 `/web-match` 的版本網頁才會通知
  - `saved.ts`：「我的收藏」排序 `savedPicks`（自己收藏的在前、各最多 5 條），LINE `daily.ts` re-export，網頁懶人包篩選列「📌 我的收藏」用同一支
  - 🤖 小幫手（2026-12-15 起，`helper.ts`，懶人包分頁 `#adv-helper-mount`，用到才載入）：🏅 附近名店、🩺 行程健檢、📰 旅遊快訊、📔 一年前的今天、🎯 推薦準不準、🔎 回憶。網頁不另算，打 `line-webhook/web-text`（`webAuth` 跟 `/web-match` 同一套檢查），伺服器跑 LINE 同名指令同一支函式回同一段文字；附近名店網頁有給定位就用，否則用 LINE 存的近期位置或士林站（`foodListsText`）。旅遊快訊的 RSS、健檢的 Google 營業時間在瀏覽器拿不到，所以不搬到網頁
  - `ledger-rules.ts`（2026-12-15）：公帳金額規則只有一份：`signedAmount`、`isSelfPaid`（自己付沒核對不算公帳）、`potEffect`、`balanceThrough`、`expensesIn`、`spendByCategory`。LINE `餘額`／`這個月` 與網頁 💰 公帳都 import 它，改規則只改這裡
  - `weather-rules.ts`（2026-12-15）：`RAIN_CHANCE` 60、`RAIN_MM` 2、`isWet`（含大雨／豪雨／颱風特報）、`isWindy`、`AQI_BAD`／`AQI_POOR`。LINE `suggest.ts` re-export、`cwa.ts` 的特報判斷也來自這裡；網頁週末天氣（`occasions.ts`）與行程 ☔ 雨天備案（`rainplan.ts`）用同一支。網頁的氣象署特報打 `line-webhook/web-weather`（`{ spots: [{ date, area }] }` → `{ alerts }`，金鑰只在伺服器），還沒登入就只看降雨機率與雨量
  - 節慶推薦期間只有 `ranking.ts` `occasionActiveOn`（開始前 `lead_days` 天到結束日），標籤字樣 `occasionBadgeText`；網頁 `occasions.ts` `occasionPhase`／`occasionBadge` 直接用它們
  - 🤖 小幫手第二排（2026-12-15）：🗺️ 去哪玩、📅 明天排一天、🧭 順路排路線、🚌 附近交通、🤝 約中間、🎲 幫我選、🕵️ 二選一，加一個跟 LINE 打字一樣的輸入框。打 `line-webhook/web-ask`：`{ text }` 等於在 LINE 打這句、`{ data }` 等於按卡片按鈕、`lat`／`lng` 是網頁定位（先存成近期定位）。伺服器直接呼叫 `onText`／`onPostback`，`replyMessage` 看到 `web:` 開頭的假 replyToken 就把回覆收起來（`webCaptures`），`webview.ts` `toWebReply` 把 Flex 卡片轉成文字＋按鈕，所以網頁的去哪玩一樣看天氣、空品、營業時間。只收 `WEB_ASK_TYPES` 列的指令（記帳、群組、想做清單等不收），卡片按鈕只收二選一、去哪玩／找吃的、抽籤那幾種（`webDataOk`）
  - 檢查：`supabase/functions/line-webhook/sync_test.ts`
- **LINE 五個新功能**（2026-12-15，照片打卡同天依使用者要求拿掉，「打卡 地點」文字指令照舊；change: line-five，檢查 `line-webhook/line_five_test.ts`；網頁兩顆在 Hero 的 `#adv-link-save-btn`／`#adv-nearby-btn`，動態載入 `src/apps/adventure-map/linetools.ts`）
  - **🔗 轉傳就收藏**：文字裡有連結先走 `index.ts` `onLink`（在 `parseText` 之前）。純解析在 `linkparse.ts`（網址分類、Google 地圖網址讀店名與座標 `!3d!4d` 優先、文章／IG 標題轉搜尋字、`decide` 判斷有沒有把握）；`linkshare.ts` 跟隨短網址、讀 og:title（只抓公開網址、400KB 內）、用 Google Places 搜尋（`mapsAccess` 配額）、`withBadges` 配對美食名單徽章、`saveCandidate` 存法：網站已有同一地點（150 公尺內名稱像）就按 ❤️、idea 升成 proposed，沒有就 `dating_map_propose`（status proposed、note 記來源連結）＋❤️＋`dating_map_set_area`。不確定列最多 3 個候選（postback `{"s":"lk",…}`）。網頁打 `line-webhook/link`（`resolve`／`save`，驗證同 `/web-match`），解析與存法只有 LINE 那一份
  - **📋 貼文字變行程**（2026-12-16）：部落格內文、IG 說明、ChatGPT 排的行程整段貼上，拆成地點讓人勾選收藏，不用新的 API。純拆名稱在 `pasteparse.ts`（`extractPlaceNames` 去掉時間、Day、餐別、編號、說明與括號，📍 標的行優先、「」引號優先，箭頭／頓號拆多個，最多 `PASTE_MAX` 12 個；`cleanName` 擋記帳、聊天、縣市名、標題；`looksLikePastedPost` 判斷是不是貼文）；`paste.ts` `resolvePaste` 對網站已有的地點（不查 Google），`savePasted` 存法：已有的走 `linkshare.ts` `keepExisting`（按 ❤️、idea 升 proposed），沒有的用既有 Google Places 配額查（`searchPlaces` ＋ `decideLink` 有把握才存地址，配額用完就停查），查不到只記名稱（note `📋 從貼文拆出來的`）。LINE：打 `拆行程`／`拆地點`／`貼文收藏` 開頭一定走這條；私訊裡沒被其他指令接走、看起來像貼文的多行文字也走這條（群組只認開頭字）；回清單＋quick reply（✅ 全部收藏、📌 一個一個，postback `{"s":"ps",n,r}`），只回覆不推播。網頁 🔗 貼連結／貼文（`linetools.ts` `openLinkSave`）：一個網址走原本連結解析，其他文字打 `/link` 的 `paste`（拆＋對網站）與 `paste-save`（存），勾選清單一列 48px
  - **🔥💸👎 表情投票**（2026-12-16，SQL 在 `supabase/sql/dating_map_place_reactions.sql`：`dating_map_places.reactions` jsonb `{人: fire|pricey|nope}`、RPC `dating_map_set_reaction` 同一個再按一次取消、`dating_map_taste_signals` 加 `emoji` 來源）：❤️ 之外多三個。共用邏輯在 `reactions.ts`（網頁 import）：`reactionScore` 進 `ranking.ts` `candidateScore`（🔥 +0.6、💸 -0.3，省錢模式 -0.5）；👎 的地點不進盲選、去哪玩、一日行程、雨天備案（`rainplan-core.ts`）、附近、找吃的（`food.ts`）、連假規劃（`tripplan-core.ts` 當 risky）、多日懶人包；使用者自己點名的（`findPlace`）照樣找得到。網頁卡片展開有三個 44px 按鈕、行程地圖泡泡也有；💞 適合我們把 👎 排最後並標出來。LINE：`超想去 XX`／`🔥XX`、`太貴 XX`／`💸XX`、`不要 XX`（要空白）／`👎XX`（`parse.ts` 的 `react`），加進清單後也附三顆按鈕（postback `{"s":"rx",r,id}`）。兩人都 🔥（或 ❤️＋🔥）回覆會說「💞 你們都想去」，不另外推播。偏好偵探的 `taste.ts` 把 `emoji` 叫「投表情」
  - **📍 附近有什麼**：LINE 傳位置且沒有待找的吃的時，先回 `nearby.ts` `nearbyText`（3 公里內想做清單、名單美食 2→6 公里、經過的懶人包、附近去過幾個），再附原本的找吃的選單（一次回兩則）；打 `附近有什麼` 用 30 分鐘內定位或請對方分享。網頁用瀏覽器定位＋同一支 `nearbyPicks`
  - **👫 兩人群組**：`group.ts` ＋ `supabase/sql/dating_map_line_group.sql`（RPC `dating_map_set_line_group`，存在 `dating_map_settings` 的 `line_group`）。bot 被拉進群組回說明；群組裡打 `綁定群組`／`解除群組`／`群組狀態`；被踢出自動解除。綁了之後「💞 你們都想去」推一則到群組（`matchMessage` 的 `pair`），推失敗改回私訊。群組和多人聊天室裡所有原本的指令（記帳、`記帳`表單、`餘額`、`這個月`、`復原` 等）照舊回，跟私訊一樣，不要另外擋；只有新加的連結和照片認不出時不出聲。每日推播、雨天照舊私訊
  - **📋 全部功能**（2026-12-19，change `feature-menu`）：所有功能的按鈕清單只有一份 `line-webhook/menu.ts`（純模組，網頁 🤖 小幫手也 import）。**在 `parse.ts` 加新指令時要一起加一項**，`menu_test.ts` 會擋漏掉的。LINE 打 `全部功能`／`選單`／`說明`／`怎麼用`，或按每則回覆下方的「📋 全部功能」，回左右滑的分組卡片（`menu-cards.ts`，carousel 上限 50 KB）；黃底的要補內容（`fill`）：手機用 `fillInText` 打開鍵盤帶好開頭，電腦版 LINE 不支援，所以同時回範例與可直接按的句子（🔎 回憶列最近去過的地點）。私訊看不懂會回一句話加按鈕，群組與多人聊天室不出聲。提醒那幾顆只有主人私訊看得到。網頁只放標 `web`（類型要在 `WEB_ASK_TYPES`）或 `webText` 的，`words` 是可點著接進輸入框的詞
  - **圖文選單**：`richmenu.ts` 十二格 4 欄×3 列（2026-12-19 起）：原本 OA Manager 的記帳選單六格（記一筆、帳本開 LIFF，餘額、復原、去哪玩、找吃的）加附近有什麼、最近活動、我的收藏、今天行程、開破關地圖、全部功能；圖在 `static/adventure-map/line/richmenu.png`（2500×1686，用 `uv run scripts/build-richmenu.py` 產生，格子順序要跟 `cells()` 一致）。**用 API 設的預設選單會蓋掉 OA Manager 手動設的選單**，所以原本的按鈕一定要放進 `cells()`，改按鈕時兩邊都要想到。`POST line-webhook/richmenu`（`x-reminder-key`）預設只驗證；`{"apply":true,"ref":"<commit>"}` 建立、上傳、設成預設並刪掉其他 `poguan-main-*` 舊選單；`{"remove":true}` 拿掉 API 預設，退回 OA Manager 那個。圖文選單只出現在私訊

- **入口跟「記一筆」放在一起**：記一筆頁面（`static/adventure-map/line-ledger/`）上方有「💰 記帳／🗺️ 去哪玩／🍴 找吃的」三個分頁，「🍴 找吃的」可切換 `📍 目前位置`（僅切到此分頁才向瀏覽器要定位）、`🤝 兩人中間` 或 `🏠 士林站`，並可選價位（`✨ 不限`／`💵 平價`／`💰 中價`／`🥂 偏高`），食物清單包含 7 類與 `🎲 隨便盲抽`；選食物時先呼叫 `/liff` `action: "location"` 暫存座標再用 `liff.sendMessages` 送文字指令觸發 bot 回卡片；文字回覆下方另有「🗺️ 去哪玩」「🍴 找吃的」兩顆 Quick Reply（`index.ts` `withEntryButtons`，卡片與選單不加）。頁面 `IDEAS` 的 `text` 要與 `parse.ts` 的 `COMMANDS` 一字不差，否則 bot 不會回應
  - 私訊底部的圖文選單：原本在 LINE Official Account Manager 手動設定（記一筆／去哪玩／找吃的／帳本／餘額／復原）；2026-12-15 起改用 `richmenu.ts` 的 API 選單（含這六格），API 預設會蓋過 OA Manager 那個。改指令文字時選單也要一起改

- 本機沒有 deno，用 `npx -y deno test --no-lock --node-modules-dir=none --allow-env .`（在 `supabase/functions/line-webhook/` 下）跑測試，`deno check` 也加同樣參數

## 部署 line-webhook

> 自 CLAUDE.md 原文搬來（2026-12-24），沒有改寫。CLAUDE.md 仍保留「line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`」那條。

- **沒有 Supabase CLI 時的部署方式**（2026-12-13 起，v47）：Supabase MCP 的 `deploy_edge_function` 只上傳一支 `index.ts`，內容是一行 `import "https://raw.githubusercontent.com/tomisagoodguy/exampleSite/<完整 commit SHA>/supabase/functions/line-webhook/index.ts";`（repo 公開，部署時由 Supabase 抓檔打包）。一定要用完整 SHA 釘版本，不要用 `main`；改完程式要先 push，再用新的 SHA 重新部署。部署前可在本機對這支一行的檔案跑 `deno check`，確認各檔都抓得到。有 CLI 時照常 `supabase functions deploy line-webhook --project-ref zvomerdcsxvuymnpuvxk --no-verify-jwt`

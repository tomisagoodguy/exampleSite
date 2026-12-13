## Context

懶人包存在 `dating_map_guides`／`dating_map_guide_stops`，每站以 `place_id` 對到 `dating_map_places`。LINE bot（`supabase/functions/line-webhook/`）在 `suggest.ts` `suggest`（去哪玩、換一個）與 `planFor`（每週推播 `/push`）組出 `Plan`，`cards.ts` `planBubble` 排成 Flex 卡片，「📖 詳細」由 `outing.ts` 的 `info` postback 回 `detailText`。網頁懶人包時間軸在 `ui.ts` `guideCardHTML`／`guideStopHTML`，「🔊 聽導覽」用 `voice.ts` 的 Web Speech API 逐段朗讀 `guideSpeechSegments`（第 0 段開場、第 n 段對第 n 站）。

每週去哪玩是雲端排程（Claude），會讀網頁與資料庫挑路線；它可以寫故事，但本 change 不修改它。

## Goals / Non-Goals

**Goals:**

- 推播懶人包時帶出景點背景故事，讓兩人出發前或到現場時有話題
- 每則故事都有可點開的出處，內容不捏造
- 卡片不變長太多：卡片最多多一行與一顆按鈕，完整故事另外一則
- 故事表不存在或讀不到時，LINE 與網頁行為跟現在完全一樣

**Non-Goals:**

- 不在推播當下呼叫 AI 生成或改寫故事
- 不做網頁上的故事編輯表單：故事由 SQL 或排程以 RPC 寫入
- 多日行程卡片（`multiDayBubble`）先不放故事按鈕；故事模式文字仍可從 postback 取得
- 不做語音檔（LINE 的「聽故事」是文字，網頁朗讀沿用瀏覽器內建語音）

## Decisions

### 故事掛在地點上，不掛在懶人包的站上

同一個地點（例如龍山寺）會出現在好幾條懶人包，故事寫一次就好、修正也只修一處。`dating_map_place_stories.place_id` 是主鍵並 `references dating_map_places(id) on delete cascade`。懶人包層級只放選填的開場 `dating_map_guide_stories`（把各站串起來的一段話），`guide_id` 主鍵、`on delete cascade`。

欄位：`teaser`（1–60 字，卡片鉤子）、`story`（1–350 字，敘事口吻）、`fun_fact`（選填，1–120 字）、`sources`（jsonb）、`written_by`（1–40 字，例如 `seed:guide-stories`、`routine:weekly`、`阿康`）、`checked_at`（最後一次對照出處的時間）、`updated_at`；開場表 `intro` 1–200 字。

### 沒有出處就寫不進資料庫

`sources` 是 1–5 筆 `{title, url}`，title 1–60 字、url 必須 `https://` 開頭、不含空白、900 字以內；以 immutable 函式 `dating_map_story_sources_ok` 寫成 CHECK。寫入 RPC `dating_map_save_place_story`／`dating_map_save_guide_story` 先驗密碼（`dating_map_check_passphrase`），出處是空陣列時丟「沒有出處就不寫故事」，格式不對丟中文說明，不靠 CHECK 的英文錯誤。另有 `dating_map_delete_place_story` 下架寫錯的故事。讀取 RLS 照既有寫法 `(select dating_map_request_authorized())`；兩張表都掛 `dating_map_touch_sync` statement trigger，開著的網頁會重讀。前後端讀到的出處再檢查一次（只留 https），沒有可用出處的故事當作不存在。

### 推播只讀、讀不到就當沒有

`stories.ts` `fetchGuideStories` 用兩個獨立查詢（不併進 `GUIDE_SELECT` 的 embed），任何錯誤（表還沒建、權限、網路）都 `console.error` 後回 `null`，推薦流程照常；開場表讀不到只少開場。結果依路線順序列出有故事的站，同一個地點出現兩次只算第一次。`suggest`／`planFor` 與 `fetchBackup` 平行讀，不增加等待。

### 卡片只多一行與一顆按鈕

`planBubble` 在站點列表後加一行「💬 你知道嗎？<第一個有故事那站的 teaser>」（teaser 開頭的「你知道嗎」先去掉再加，避免重複），並在按鈕格下方加一整排「📖 聽故事」（postback `{"s":"story","g":<懶人包 id>}`，遠低於 300 字元）。沒有故事的路線卡片完全不變。每週推播的 carousel 沿用同一個 `planBubble`，雲端排程不用改就會帶故事。

### 故事模式是一則文字，出處用編號

按「📖 聽故事」回一則文字：標題「📖 <路線>・故事模式」、開場（附出處編號）、依路線順序每站「n. 站名」＋故事＋「💡 小知識」＋「出處 〔1〕〔2〕」，最後「📚 出處」列出編號、標題與網址，同一網址只列一次（淡水三站共用新北市文化局的 PDF 就只列一次）。LINE 文字上限 5000 字，沿用 `TEXT_MAX` 4500：超過時依序拿掉小知識、開場，再從最後一站往前拿掉並註明「還有 n 站的故事放不下，到網站懶人包看」，絕不把故事或網址截一半。沒有故事回「這條路線還沒有寫好的景點故事（故事都要找到可靠出處才會寫）」，讀不到回「景點故事暫時讀不到，晚點再試」。

### 網頁故事預設收起，朗讀接在該站之後

`guideStopHTML` 在有故事的站加 `<details>`「📖 故事」，展開顯示故事、小知識與出處連結（`target="_blank" rel="noopener"`）；開場在時間軸上方。用 `<details>` 不用寫 JS，也不會讓時間軸預設變長。`guideSpeechSegments` 把「說個小故事：…」接在同一站的段落後面，段號與站的對應不變，「念到這站」的高亮照舊。故事讓段落變長，`voice.ts` 把每段依句號切成 120 字內的幾個 utterance（同一段號），避開 Chrome 長句念到一半被截斷。

### 寫作規則

- 只依實際讀過的頁面改寫：交通部觀光署、各縣市觀光旅遊網、文化部／文化資產局、縣市文化局、博物館官網或其出版品、維基百科中文頁（英文頁在中文頁缺資料時可用）；部落格、旅遊平台文章、AI 摘要不算出處
- 找不到出處就不寫（種子資料中少帥禪園因此跳過）
- 敘事口吻、對兩個人說（「你們」），故事最後帶一個到現場可以做的小動作（抬頭看、找找看）
- 不捏造引號裡的話、人名、年份、數字；出處沒寫的細節不加；說法有爭議的用「相傳」「一說」並以出處的說法為準
- 用自己的話改寫，不照抄原文；`checked_at` 記對照出處的時間
- 不寫開放時間、票價等會變動的資訊（那些在懶人包站點的 tip／cost）

### 每週排程的建議補充（未套用）

雲端排程不在本 change 修改。使用者同意後，可在每週去哪玩排程 prompt 的「挑完路線」之後加入：

> 推播前，對這次挑到的懶人包查 `dating_map_place_stories`（`place_id in (各站地點)`）。最多挑 2 個還沒有故事的站：用 WebSearch／WebFetch 找交通部觀光署、縣市觀光旅遊網、文化部／文化局、博物館官網或維基百科中文頁，實際讀過頁面後，依 guide-stories 的寫作規則寫 teaser（60 字內，「你知道嗎？」開頭）、story（350 字內，對兩個人說的敘事口吻）、fun_fact（選填），以 RPC `dating_map_save_place_story` 寫入，`p_sources` 填實際讀過的頁面標題與 https 網址，`p_written_by` 填 `routine:weekly`。找不到可靠出處就跳過該站，不要硬寫。寫入失敗不影響推播。信裡列出這次新寫的故事與出處，讓阿康抽查。

## Risks / Trade-offs

- [故事仍可能有改寫錯誤] → 每則都附出處讓人點開對照；`written_by`、`checked_at` 可追；發現錯誤用 `dating_map_delete_place_story` 下架
- [PDF 出處網址很長] → 故事模式網址只在最後列一次；網頁出處只顯示標題連結
- [卡片多一行一顆按鈕，carousel 變高] → 只有一行、teaser 限 60 字；沒故事的卡片不變
- [故事表多一次查詢] → 與備案查詢平行，且只查這條路線的地點 id

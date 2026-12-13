## Context

`line-webhook/suggest.ts` 的 `suggest` 用常數 `ORIGIN`（士林站）算每條懶人包的 `Candidate.km`（最遠一站的直線距離），`km` 只用在 `inRange` 篩選（50 公里內、近一點 8／20 公里、遠一點）與「遠一點」的排序，不進入 `candidateOrder`。「找吃的」已經把發話者的 LINE 定位存在 `dating_map_line_food_state`，`food.ts` `getSavedLocation(db, actor)` 讀 30 分鐘內的定位，失敗回 `null`。`outing.ts` `outingMessage(db, step)` 目前不知道是誰發的；`index.ts` 在文字指令（`parsed.type === 'outing'`）與 postback（`isOutingStep`）兩處呼叫它，兩處都有 `actor`。

## Goals / Non-Goals

**Goals:**

- 一日推薦以發話者 30 分鐘內的定位為起點，沒有就用士林
- 距離輕微影響抽樣順序，天氣仍是主要排序
- 卡片距離文字反映實際起點

**Non-Goals:**

- 不改每週推播 `planFor`、多日行程 `suggestMulti`、雨天備案 `fetchBackup`、找吃的
- 不改用交通時間或路線距離（仍是直線距離）
- 不在「去哪玩」主動要求分享定位（不加 Quick Reply 的定位按鈕）
- 不改資料庫、不加 RPC

## Decisions

### 起點沿用找吃的存的定位，不另存

直接呼叫 `getSavedLocation(db, actor)`。好處是使用者剛找過吃的、或傳過位置訊息，去哪玩就自動跟著；不用新表、不用新 RPC。取捨：沒分享過定位的人看不出有這功能，接受，之後要再加按鈕另開變更。

### 起點放在 SuggestRequest，由 outingMessage 讀取

`SuggestRequest` 加選填 `origin?: { lat: number; lng: number; label: string }`；`suggest` 沒收到就用士林。讀定位放在 `outingMessage` 的 `go` 分支（非 multi），`suggest` 本身維持只吃參數，方便日後測試。`outingMessage` 加選填第三參數 `actor?: string`，沒給就不讀定位（`weeklyMessage` 不經過這裡，不受影響）。

### 附近 50 公里沒有路線就退回士林

`toCandidates` 加 `origin` 參數。以定位為起點算出的候選裡，`km < 50` 的一條都沒有時，用士林重算整組候選，`notice` 寫「目前位置 50 公里內沒有懶人包，改從士林算」，`Plan` 標記起點為士林。判斷只看 50 公里，不看分類或看過與否，避免「近一點」這種窄條件誤退回。

### 距離扣分 0.3 × km ÷ 50，加在 candidateOrder

`candidateOrder` 的隨機值是 0–1，按讚 +0.15、想做清單 +1、節慶 +1.5。距離扣分最大 0.3（50 公里），比隨機範圍小，遠的仍常被抽中；比想做清單小，清單優先不變。只影響「哪 8 條拿去查天氣」以及同一天氣等級（`SCORE_TIE`）內的先後，因為 `rank` 同級內照 sample 順序。`far` 不扣，否則跟「遠一點」的意圖相反。常數命名 `DISTANCE_PENALTY = 0.3`。

### 卡片文字用 Plan 帶的起點名稱

`Plan` 加 `originLabel: string`，值為「目前位置」或「士林」；`cards.ts` `planMessage` 的「離士林約 N 公里」改成 `離${originLabel}約 N 公里`。`planFor` 產生的 Plan 一律填「士林」。

## Implementation Contract

- **Behavior**：發話者 30 分鐘內在 LINE 分享過定位時，`去哪玩`／`明天去哪玩`／`週末去哪玩`／`室內的`／`近一點`／`遠一點`／`動態的`／`靜態的`／`換一個` 與卡片上的同類按鈕，以該位置算距離與 50 公里範圍，卡片寫「離目前位置約 N 公里」；沒有定位時行為與現在相同。距離越近越容易被推，但遠的仍會出現。
- **Interface**：
  - `SuggestRequest.origin?: { lat: number; lng: number; label: string }`
  - `toCandidates(guides, season, activeKeys, origin)`：`origin` 預設士林
  - `candidateOrder(c, kind, random)`：多傳 `kind` 以便 `far` 不扣分
  - `Plan.originLabel: string`
  - `outingMessage(db, step, actor?, now?)` 或等價的選填參數，`index.ts` 兩處呼叫傳入 `actor`
- **Failure modes**：讀定位失敗（RPC 錯誤）時 `getSavedLocation` 已記 log 並回 `null`，照常用士林，不回錯誤給使用者。附近沒路線時退回士林並在 notice 說明。
- **Acceptance**：
  - 型別檢查：`npx -y deno check supabase/functions/line-webhook/index.ts` 通過（本機沒裝 deno，用 npm 上的 deno 套件）
  - 以 `deno eval` 或臨時腳本呼叫 `candidateOrder`、`toCandidates` 驗證規格的距離扣分範例（5／25／45 公里 → 0.03／0.15／0.27）與 `far` 不扣分
  - 部署到 `zvomerdcsxvuymnpuvxk` 後實際在 LINE：先傳位置訊息再打 `去哪玩`，卡片顯示「離目前位置」；30 分鐘後或沒傳定位時顯示「離士林」
  - 每週推播 `dryRun` 回傳的卡片仍是「離士林」
- **Scope**：只動 supabase/functions/line-webhook/ 的 suggest.ts、outing.ts、index.ts、cards.ts；CLAUDE.md 的「換一個」段落補一句起點規則。

## Risks / Trade-offs

- **起點中途改變**：卡片按鈕帶的 `km` 是上一條相對當時起點的距離；按「近一點」時定位剛好過期，會拿士林算的距離跟舊 km 比，結果可能不夠「近」。影響小、會自己恢復，不處理。
- **群組裡誰按誰算**：postback 用按按鈕的人的定位，不是當初問的人。符合「我在哪就推哪」的直覺，接受。
- **0.3 的強度是估計值**：沒有量測，依隨機值 0–1 的範圍推算遠的路線仍有相當機會出現。若實際用起來還是常推太遠，再調 `DISTANCE_PENALTY`。

## Why

LINE「去哪玩」目前一律從士林站算距離，而且距離只拿來篩選（50 公里內、近一點／遠一點），不影響排序。人在外面時推出來的路線可能離自己很遠，天氣一樣好的兩條也不會先推近的。

## What Changes

- 「去哪玩」一日推薦（明天、週末、室內、近一點、遠一點、動態、靜態、換一個）的起點：發話者 30 分鐘內在 LINE 分享過定位，就以那個位置為起點；沒有定位就照舊用士林站
- 以即時定位為起點時，50 公里內沒有任何可推的懶人包，就退回士林站，並在卡片上說明
- 抽樣排序加入輕微的距離扣分：越近越容易被抽中，但 50 公里處的扣分小於隨機值的範圍，遠的路線仍會出現；「遠一點」不套用
- 推薦卡片的距離文字依實際起點顯示：用定位時寫「離目前位置約 N 公里」，用士林時維持「離士林約 N 公里」
- 每週推播（`planFor`）與多日行程（`suggestMulti`）不變，仍以士林為起點

## Capabilities

### New Capabilities

- `line-outing-suggest`: LINE「去哪玩」一日懶人包推薦的起點與距離排序規則

### Modified Capabilities

（無）

## Impact

- Affected specs: line-outing-suggest（新增）
- Affected code:
  - supabase/functions/line-webhook/suggest.ts：`SuggestRequest` 加起點、`toCandidates` 依起點算距離、`candidateOrder` 加距離扣分、`suggest` 的退回士林邏輯、`Plan` 帶起點名稱
  - supabase/functions/line-webhook/outing.ts：`outingMessage` 接收發話者，`go` 步驟讀定位
  - supabase/functions/line-webhook/index.ts：文字指令與 postback 呼叫 `outingMessage` 時傳入發話者
  - supabase/functions/line-webhook/cards.ts：`planMessage` 距離文字改用起點名稱
- 資料庫：不變，沿用 `dating_map_line_get_location`（30 分鐘內定位）
- 部署：line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`

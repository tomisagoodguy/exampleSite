## Why

排約會前想知道寶寶最近喜歡什麼，但現有的喜好分數 `dating_map_taste` 是兩人合計，而且線上資料很少：1137 個地點全是 `idea`、寶寶只按讚 1 個、提案 1 個，回饋總共 1 筆。光做「摘要」會一直回「資料不足」，所以要有一個好玩、低門檻的方式主動蒐集線索（解決冷啟動），再把結果用在推薦上。

## What Changes

- 新增 LINE「二選一偵探」小遊戲（`二選一`／`偵探遊戲`／`猜猜我喜歡`）：一次給兩條對比的懶人包（山／城市、室內／戶外、安靜／熱鬧、吃／逛、近／遠、免費／花錢），按「選這個」就記一票並出下一題，5 題一局，最後回一段偵探結論；線索最少的軸先問。誰玩就記誰（`LINE_USER_MAP`），寶寶與阿康都能玩
- 新增投票表 `dating_map_taste_votes`、寫入 RPC `dating_map_taste_vote`，以及每人喜好 view `dating_map_taste_person`：合併二選一、按讚（含 LINE「想去」）、提案、回饋、換一個，依時間衰減（半衰期 75 天），算 16 個 key（9 分類＋3 場景＋室內／免費／近／安靜 4 個正負軸）的分數、線索筆數與可信度
- 新增 LINE「寶寶喜歡什麼」／「偏好偵探」（看寶寶）與「我喜歡什麼」（看自己）：偵探風格短報告，前三名特徵附白話線索、最近升溫、比較不愛、一個盲點與可信度；線索太少就直說並附「玩二選一」按鈕
- LINE「去哪玩」排序加入寶寶個人喜好的小加權 `PERSON_TASTE_BOOST`（0.3，讀不到當 0）；線索夠時卡片多一行「🕵️ 寶寶最近偏好：⛰️ 山・☕ 咖啡甜點」
- 網頁「📚 懶人包」分頁頂部新增「🕵️ 寶寶偏好偵探」小卡（動態載入），顯示同樣的特徵、線索與可信度；線索少時提示到 LINE 玩二選一

## Capabilities

### New Capabilities

- `taste-detective`: 二選一遊戲、每人喜好 view、偵探報告、推薦加權與網頁小卡

### Modified Capabilities

（無；`outing-taste` 的兩人合計分數不變，個人加權另外疊加）

## Impact

- Affected specs: taste-detective（新增）
- Affected code:
  - supabase/functions/line-webhook/taste.ts（新）：懶人包特徵、六種題目軸、摘要文字
  - supabase/functions/line-webhook/detective.ts（新）：二選一流程、記票、偵探報告
  - supabase/functions/line-webhook/cards.ts：二選一 Flex 卡、去哪玩卡片的偏好一行
  - supabase/functions/line-webhook/suggest.ts：`PERSON_TASTE_BOOST`、讀個人喜好、`fetchGamePool`
  - supabase/functions/line-webhook/parse.ts、index.ts：新指令與 `td:` postback
  - src/apps/adventure-map/taste.ts（新，動態載入）、supabase.ts、index.ts、styles/list.css
  - layouts/adventure-map/list.html：`#adv-taste-mount`
  - supabase/sql/dating_map_taste_detective.sql（新檔）
- 資料庫（adventure-map `ugjqncbaaeghujjpkvnv`）：新表 `dating_map_taste_votes`、RPC `dating_map_taste_vote`、view `dating_map_taste_person`
- 部署：line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`；網頁要重新 build bundle

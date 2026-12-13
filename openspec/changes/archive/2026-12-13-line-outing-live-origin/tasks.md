## 1. 推薦核心（suggest.ts）

- [x] 1.1 實作「Recommendation origin uses recent LINE location」的計算部分，依「起點放在 SuggestRequest，由 outingMessage 讀取」：`SuggestRequest` 加選填 `origin`，`toCandidates` 依傳入起點算 `Candidate.km`（未傳時為士林 `ORIGIN`），`suggest` 把起點往下傳。驗證：`npx -y deno check supabase/functions/line-webhook/suggest.ts` 通過，且臨時腳本以台中座標呼叫 `toCandidates` 時，台北的路線 `km` 大於 100
- [x] 1.2 實作「Fall back to Shilin when nothing is near the live location」，依「附近 50 公里沒有路線就退回士林」：用定位算出的候選沒有任何一條 `km < 50` 時，改用士林重算，`notice` 寫「目前位置 50 公里內沒有懶人包，改從士林算」。驗證：臨時腳本以高雄座標、只有北部懶人包的資料呼叫，結果的起點為士林且 notice 含上述文字 [after: 1.1]
- [x] 1.3 實作「Distance slightly lowers sampling order」，依「距離扣分 0.3 × km ÷ 50，加在 candidateOrder」：新增常數 `DISTANCE_PENALTY = 0.3`，`candidateOrder` 收 `kind`，`far` 以外扣 `DISTANCE_PENALTY * km / 50`，`sampleCandidates` 傳入 `req.kind`。驗證：臨時腳本固定 random 為 0.5，5／25／45 公里的扣分為 0.03／0.15／0.27，`far` 為 0；45 公里含想做清單的分數高於 5 公里不含的 [after: 1.2]
- [x] 1.4 `Plan` 加 `originLabel`（「目前位置」或「士林」），`suggest` 依實際起點（含退回士林）填入，`planFor` 一律填「士林」，`suggestMulti` 不讀定位，符合「Weekly push and multi-day trips keep Shilin origin」。驗證：`npx -y deno check supabase/functions/line-webhook/suggest.ts` 通過，且搜尋確認 `planFor`、`suggestMulti` 都沒有使用 `origin` [after: 1.3]

## 2. 串接與卡片

- [x] 2.1 實作「起點沿用找吃的存的定位，不另存」：`outingMessage` 加選填 `actor`，`go` 步驟（非 multi）有 `actor` 時用 `getSavedLocation` 讀 30 分鐘內定位、組成 `origin`（label「目前位置」）傳給 `suggest`；`index.ts` 文字指令與 postback 兩處呼叫傳入 `actor`，讀定位失敗時照常用士林。驗證：`npx -y deno check supabase/functions/line-webhook/index.ts` 通過 [after: 1.4]
- [x] 2.2 實作「Card shows distance from the actual origin」，依「卡片文字用 Plan 帶的起點名稱」：`cards.ts` `planMessage` 的距離文字改為 `離${originLabel}約 N 公里`，每週推播（`plansMessage`）照舊顯示士林。驗證：`npx -y deno check supabase/functions/line-webhook/index.ts` 通過，並以臨時腳本產生兩種 Plan 的卡片 JSON，分別含「離目前位置約」與「離士林約」 [after: 2.1]

## 3. 部署與文件

- [x] 3.1 部署 line-webhook 到舊專案 `zvomerdcsxvuymnpuvxk`，實測：在 LINE 傳位置訊息後打 `去哪玩`，卡片顯示「離目前位置約 N 公里」；沒有 30 分鐘內定位時顯示「離士林約 N 公里」；每週推播 `dryRun` 的卡片仍是「離士林」。驗證：手動在 LINE 確認並記錄結果 [after: 2.2]
- [x] 3.2 更新根目錄 CLAUDE.md「換一個」段落：一日推薦以 30 分鐘內 LINE 定位為起點（沒有用士林，附近 50 公里沒路線退回士林），距離輕微影響抽樣順序。驗證：內容核對與 `suggest.ts` 的常數一致 [after: 3.1]

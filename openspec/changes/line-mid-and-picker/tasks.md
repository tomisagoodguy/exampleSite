## 1. 資料庫與 SQL RPC

- [x] 1.1 更新 `supabase/sql/dating_map_line_food_state.sql`，新增 `public.dating_map_line_get_all_locations(p_window_minutes integer default 60)` `SECURITY DEFINER` RPC
- [x] 1.2 透過 `supabase_mcp` 在 `adventure-map`（`ugjqncbaaeghujjpkvnv`）套用新 RPC 並以 `get_advisors` 檢查無安全警告

## 2. 兩人中間點找吃的

- [x] 2.1 擴充 `supabase/functions/line-webhook/food.ts`：支援 `pending_kind` 新編碼（`mid` / `rnd` / `midrnd` + 分類／價位）、新增 `getRecentLocations()` 與地理中點計算 `computeMidpoint()`
- [x] 2.2 更新 `supabase/functions/line-webhook/parse.ts`：新增中間點指令（`約中間`、`找中間`、`中間點`、`中間吃什麼`、`中間吃火鍋`、`中間平價火鍋` 等）
- [x] 2.3 更新 `supabase/functions/line-webhook/cards.ts` 與 `index.ts`：中點「想吃什麼？」選單（顯示雙方距離與中點地圖連結）、缺定位引導流程、以及收到 LINE 位置訊息後的自動接續邏輯

## 3. 選擇困難終結者（轉盤抽籤＋美食盲抽）

- [x] 3.1 建立 `supabase/functions/line-webhook/pick.ts`：實作選項解析、防誤吃記帳檢查、無狀態不重複重抽邏輯、300 字元 Postback 安全保護、繪本風轉盤 Flex 卡片與時段加權美食盲抽邏輯
- [x] 3.2 更新 `supabase/functions/line-webhook/cards.ts` 與 `outing.ts`：新增單家盲抽卡片 `blindFoodMessage`、`OutingStep` 新增 `blind` 步驟支援換一家／切價位／切換 5 家列表
- [x] 3.3 更新 `supabase/functions/line-webhook/parse.ts` 與 `index.ts`：整合 `pick`（自訂轉盤）、`pick_help`、`food_blind`、`mid_blind` 文字解析與 Postback 路由

## 4. LIFF 頁面與文件同步

- [x] 4.1 更新 `static/adventure-map/line-ledger/index.html`：「🍴 找吃的」地點列新增 `🤝 兩人中間`，食物選項新增 `🎲 隨便吃`，並確保送出指令與 `parse.ts` 一致
- [x] 4.2 更新 `CLAUDE.md` 記錄兩人中間點找吃的與選擇困難終結者指令、RPC 與行為

## 5. 測試驗證與部署

- [x] 5.1 以 Node 原生 TypeScript 執行自動化單元測試，覆蓋 `parse.ts`、`food.ts`（中點與 pending 編解碼）、`pick.ts`（抽籤解析、重抽、Postback 長度保護、盲抽選類）與 `cards.ts`（Flex 結構）
- [ ] 5.2 推送至 GitHub 並透過 `supabase_mcp` 部署更新後的 `line-webhook` 至 `zvomerdcsxvuymnpuvxk`（`verify_jwt: false`），驗證線上版本一致

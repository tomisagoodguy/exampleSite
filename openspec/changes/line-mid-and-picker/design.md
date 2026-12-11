## Context

`line-webhook`（部署於 `zvomerdcsxvuymnpuvxk`，連線至 `adventure-map` 資料庫 `ugjqncbaaeghujjpkvnv`）已具備：
- `dating_map_line_food_state` 表：以 `actor` 為主鍵暫存每人定位（`lat`, `lng`, `label`, `loc_at`）與待找意圖（`pending_kind`, `pending_at`），目前僅提供單人讀取 `dating_map_line_get_location(p_actor)`。
- `food.ts` `findFood()`：以任意座標為中心搜尋 Google Places 並融合 `dating_map_places` 與 `dating_map_google_saved`。
- `cards.ts`：日系繪本風 Flex Message 元件與 `OutingStep` Postback 路由。

## Goals / Non-Goals

**Goals:**
- 不改動現有資料表結構，只新增 1 支只讀 RPC `dating_map_line_get_all_locations`，讓兩個人各自傳位置後即可計算中點並找吃的。
- 讓「選擇困難終結者」涵蓋兩種最常見情境：自訂選項轉盤（零外部 API 呼叫、支援不重複重抽）與附近美食盲抽（只出 1 家大卡，零額外 API 負擔）。
- 與現有「找吃的」價位篩選、收藏優先融合、Google Places 每日／每月配額防線以及 LIFF「找吃的」分頁完整整合。

**Non-Goals:**
- 不做捷運站點資料庫或 Google Directions 交通時間計算（直線地理中點在雙北範圍已足夠直覺，且不額外消耗 Directions API）。
- 不新增投票狀態表或群組即時多人投票（轉盤採無狀態 Postback 傳遞剩餘選項，零寫入成本）。

## Decisions

1. **中間點定位有效窗設為 60 分鐘（而非單人找吃的 30 分鐘）**
   - 理由：下班約吃飯時兩人離開公司時間常差 20–50 分鐘。新增 `dating_map_line_get_all_locations(p_window_minutes integer default 60)`，並限制參數介於 1–180 分鐘，原單人 `dating_map_line_get_location` 維持 30 分鐘不變。
2. **複用 `pending_kind` 儲存「等定位的中間點／盲抽意圖」**
   - 理由：`pending_kind` 現有 CHECK 約束為 1–20 字元。定義精簡編碼格式：
     - 原格式：`{kind}` / `{kind}:{price}`（如 `hotpot:low`）
     - 盲抽：`rnd` / `rnd:{price}` / `rnd:{kind}` / `rnd:{kind}:{price}`（最長 `rnd:japanese:high` = 17 字）
     - 中間點：`mid` / `mid:{kind}` / `mid:{kind}:{price}` / `midrnd` / `midrnd:{price}`（最長 `mid:japanese:high` = 17 字）
   - 優點：完全免 ALTER TABLE，且第二個人分享位置時可無縫自動接續。
3. **中點距離門檻 100 公里**
   - 理由：兩人在不同縣市（如台北與高雄）算出的中點沒有聚餐意義。超過 100 公里時回傳友善提示而非硬查偏僻地點。
4. **自訂抽籤轉盤採無狀態 Postback 並強制 280 字元保護**
   - 理由：LINE Postback `data` 上限 300 字元。`PickStep` 設計為 `{ s: 'pick', o: string[], x?: string[] }`，序列化超過 280 字元時優先捨棄歷史淘汰清單 `x`，若仍超長則縮減重抽按鈕或改為「重新開始」，確保 Flex 卡片絕不被 LINE API 拒收。
5. **附近美食盲抽依台北時段加權選類**
   - 理由：若使用者沒指定類型（直接打 `隨便吃`），下午 14:00–17:00 提高 `cafe`/`dessert` 權重，午晚餐時段提高 `hotpot`/`chinese`/`western`/`japanese`/`bbq` 權重，抽出的結果更符合當下餐期。若抽到的分類附近沒店，自動再試最多 1 個正餐分類，避免空手而回。
6. **避免誤吃記帳文字**
   - `parsePick` 在 `parseText` 順序排在 `parseWish` 之後、記帳草稿之前；僅匹配 `抽 <選項...>`、`幫我選 <選項...>`、`選一個 <選項...>` 或含明確分隔詞（`還是`、`vs`）的問句。若純空白分隔且最後一個詞為金額（如 `抽 扭蛋 100`）且前面非全數字，交回記帳解析。

## Risks / Trade-offs

- **[Risk] 兩人定位皆超過 60 分鐘或只有一人傳定位** → 明確顯示「目前已有誰的位置（幾分鐘前）、還差誰」，並附 `📍 分享目前位置` Quick Reply 與 `約中間` 重試按鈕。
- **[Risk] LINE Postback 長度超限導致 Flex 被拒收** → 在組裝轉盤按鈕前以 `JSON.stringify(step).length` 檢查並降級，加上既有 `index.ts` Flex 失敗備援文字。
- **[Risk] 盲抽連續點「換一家」消耗 Google Places 每日 100 次額度** → 同分類內「換一家」走 `o` 偏移量（只從當次查得的候選輪換，若需重查也每次只耗 1 次 API，且受既有 `mapsAccess` 配額守護）。

## Migration Plan

1. 在 `adventure-map`（`ugjqncbaaeghujjpkvnv`）執行 `dating_map_line_get_all_locations` RPC 建立 SQL，同步更新 `supabase/sql/dating_map_line_food_state.sql`。
2. 部署更新後的 `line-webhook` 至 `my-case-tracker`（`zvomerdcsxvuymnpuvxk`，`verify_jwt: false`），驗證線上檔案逐檔一致與 `get_advisors` 無警告。
3. 提交靜態 LIFF 頁面與文件更新。

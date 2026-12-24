# line-mid-food Specification

## Purpose

兩個人在不同地方時，用各自剛分享的 LINE 定位算出中間點，直接找那附近有開的餐廳。

## Requirements

### Requirement: 查詢兩人近期定位 RPC
系統 MUST 在 `adventure-map` 資料庫提供 `public.dating_map_line_get_all_locations(p_window_minutes integer default 60)` RPC，驗證 `dating_map_request_authorized()` 後回傳指定時間窗（限制 1–180 分鐘）內具合法座標的成員定位。

#### Scenario: 授權通過且兩人皆於 60 分鐘內分享位置
- **WHEN** `line-webhook` 帶正確 `x-dating-map-pass` 呼叫 `dating_map_line_get_all_locations`
- **THEN** 回傳兩位成員的 `actor`、`lat`、`lng`、`label`、`loc_at`

#### Scenario: 未授權呼叫被拒絕
- **WHEN** 請求缺少或帶入錯誤 `x-dating-map-pass`
- **THEN** RPC 拋出 `密碼錯誤` 例外，不洩漏任何座標資料

---
### Requirement: 兩人中間點找吃的指令與計算
系統 MUST 支援 `約中間`、`找中間`、`中間點`、`中間吃什麼` 以及帶類型／價位寫法（如 `中間吃火鍋`、`中間平價火鍋`、`約中間 日式`），於兩人皆有 60 分鐘內定位且直線距離不超過 100 公里時計算地理中點，回傳中點選單或餐廳卡片並顯示雙方各自距離。

#### Scenario: 兩人皆有定位且查詢中間點選單
- **WHEN** 兩位成員皆於 60 分鐘內分享位置，任一人傳送 `約中間`
- **THEN** 系統計算地理中點座標，回覆「想吃什麼？」Flex 選單卡片，標示兩人位置與各自距離，並附中點地圖連結

#### Scenario: 兩人皆有定位且直接指定食物類型與價位
- **WHEN** 兩位成員皆於 60 分鐘內分享位置，任一人傳送 `中間平價火鍋`
- **THEN** 系統以中點座標呼叫 `findFood`（類型 `hotpot`、價位 `low`），回傳附近營業中且融合個人收藏的餐廳卡片

#### Scenario: 兩人距離超過 100 公里
- **WHEN** 兩位成員定位直線距離大於 100 公里，任一人傳送 `約中間`
- **THEN** 系統不呼叫 Google Places API，回覆友善提示說明距離過遠不適合約中間點

#### Scenario: 尚缺至少一人定位
- **WHEN** 僅有一位或零位成員在 60 分鐘內分享定位，使用者傳送 `約中間` 或 `中間吃火鍋`
- **THEN** 系統明確指出已有誰的位置、尚缺誰的位置，若發訊者自己尚未分享則暫存 `pending_kind`（如 `m` 或 `m:hotpot`）並附 `📍 分享目前位置` 按鈕；若發訊者已分享則附 `📍 找兩人中間` 快捷按鈕供另一方分享後重試

#### Scenario: 第二人分享定位後自動接續中間點推薦
- **WHEN** 使用者先傳送 `中間吃火鍋` 觸發缺定位提示，接著於 5 分鐘內分享 LINE 位置訊息且另一位成員已有 60 分鐘內定位
- **THEN** 系統自動計算兩人中點並直接回傳中點附近的火鍋餐廳卡片

## Why

公帳只記阿康和寶寶一起的錢，阿康自己刷國泰、富邦卡的個人消費目前只在 claude.ai 的月報網頁上，兩邊分開看，算不出「阿康這個月總共流出多少錢、其中多少是跟寶寶一起的」。把個人卡消費放進破關地圖的公帳回顧，才能在同一個畫面看到自己的現金流。

## What Changes

- 新增資料表 `dating_map_personal_spend`，存阿康個人信用卡（國泰、台北富邦）每一筆消費：消費日期、授權時間、卡別、商店、分類、金額；（卡別、日期、時間、金額）唯一，重複匯入不會多算。讀取與其他 `dating_map_*` 表相同要帶共用密碼（寶寶看得到沒關係），網頁不能寫入；變動時觸發 `dating_map_touch_sync` 讓開著的頁面重新讀取。
- 前端讀取這張表，公帳「📊 回顧」新增一張「💳 阿康這個月流出多少」：個人卡合計（依分類）＋阿康實際掏進公帳的錢（阿康的入金＋阿康自己付的支出）＝總流出，並列出公帳當月兩人總支出供對照。
- 每月 1 號既有的雲端排程（`trig_01JMQUx7oXVam1qtuQcC4n81`）在更新 claude.ai 月報網頁之外，也透過 Supabase 連接器把上個月的個人卡交易寫入新表；先手動補入 2026-11 的 36 筆。
- 中信卡是公帳，不寫進新表。

## Non-Goals

- 不算現金、電子發票載具、兆豐帳戶轉出等非信用卡的花費。
- 不做網頁上新增、修改、刪除個人卡消費的表單；資料只由排程匯入。
- 不為寶寶做個人卡紀錄，也不另設只有阿康看得到的密碼。
- 不把公帳支出「對半分」算進阿康的花費，只算阿康實際掏出的錢。

## Capabilities

### New Capabilities

- `ledger-personal-cashflow`: 阿康個人信用卡消費的儲存、匯入規則，以及公帳回顧中「阿康這個月流出多少」的計算與顯示。

### Modified Capabilities

(none)

## Impact

- Affected specs: `ledger-personal-cashflow`（新增）
- Affected code:
  - 新增 Supabase migration：`dating_map_personal_spend` 資料表、RLS 讀取 policy、`dating_map_touch_sync` statement trigger（專案 `ugjqncbaaeghujjpkvnv`）
  - src/apps/adventure-map/supabase.ts（新增讀取函式、Realtime 同步表名）
  - src/shared/types.ts（新增型別）
  - src/apps/adventure-map/index.ts（載入資料並傳給公帳）
  - src/apps/adventure-map/ledger.ts（回顧新卡片）
  - src/apps/adventure-map/map.css（卡片樣式，如需要）
  - CLAUDE.md（公帳章節補上新表與排程說明）
- 外部系統：claude.ai 雲端排程 `trig_01JMQUx7oXVam1qtuQcC4n81` 的 prompt 與連接器（加 Supabase）

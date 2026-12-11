## Why

阿康的薪水進兆豐，錢分散在七家銀行和證券，有的還有貸款餘額；每家每月都寄 PDF 對帳單到 Gmail 標籤「🧾 帳單對帳單」，但沒有人整理，看不出每月收入多少、刷卡以外花了多少、淨值是增加還是減少。個人卡（`dating_map_personal_spend`）和公帳（`dating_map_ledger`）已經自動化，銀行帳戶是最後一塊。

## What Changes

- 新增兩張資料表：`dating_map_bank_tx`（存款帳戶每一筆交易，標上是收入、支出、自己帳戶互轉或待確認）與 `dating_map_bank_balances`（每個帳戶每月底的存款、證券市值或貸款餘額）；只開帶密碼的讀取，由排程寫入
- 新增腳本 `scripts/bank-statements.py`：用身分證字號（富邦證券另加生日）解密對帳單 PDF、輸出文字與圖片；檢查整理好的交易 JSON，各帳戶「上月餘額＋存入−支出＝本月餘額」驗算對得上才產生寫入 SQL
- 新增雲端排程，每月讀標籤裡的對帳單、寫入兩張表、寄一封核對報告到阿康的 Gmail
- 公帳回顧新增「🏦 阿康的錢」卡片：當月收入、刷卡以外的支出、待確認的轉帳、月底淨值（存款＋證券−貸款）與比上月增減，以及近 12 個月淨值折線
- 補入 2026-08 至 2026-11 的資料
- 淨值加入玉山證券市值：月對帳單有寄就用對帳單，沒寄就用「交易明細通知」的庫存股數乘月底收盤價估算；玉山存款沒有對帳單時由每日帳務通知推算
- 中信台幣活存是兩人的公帳，不算阿康的淨值，不再匯入
- 中信信貸沒有每月餘額通知，依約定書條件以本息平均攤還推算月底餘額
- 每月固定給家裡的伙食費算進刷卡以外的支出

## Non-Goals (optional)

（見 design.md）

## Capabilities

### New Capabilities

- `bank-statement-cashflow`: 從各銀行／證券月對帳單整理出阿康每月的收入、刷卡以外的支出與月底淨值，存進破關地圖資料庫並顯示在公帳回顧

### Modified Capabilities

（無）

## Impact

- 資料庫：Supabase 專案 `ugjqncbaaeghujjpkvnv` 新增 `dating_map_bank_tx`、`dating_map_bank_balances`（含 RLS 與 `dating_map_touch_sync` trigger）
- 新增 scripts/bank-statements.py
- 前端：src/shared/types.ts、src/apps/adventure-map/data.ts、src/apps/adventure-map/supabase.ts、src/apps/adventure-map/index.ts、src/apps/adventure-map/ledger.ts、static/css/map.css（若新卡片需要樣式）、static/js/adventure-map.bundle.js
- 雲端：新增一個 claude.ai 排程（連接器 Gmail＋Supabase，掛 repo），環境需要 `CTBC_PDF_PASSWORD`（已有）與新的 `FUBON_SEC_PDF_PASSWORD`
- 文件：CLAUDE.md 公帳章節
- 隱私：破關地圖密碼寶寶也有，她看得到這些數字（使用者已確認）；repo 公開，對帳單 PDF、圖片、交易資料都不進 git

## 1. 資料庫

- [x] 1.1 Bank transaction and balance tables：以 Supabase migration 在專案 `ugjqncbaaeghujjpkvnv` 建立 `dating_map_bank_tx` 與 `dating_map_bank_balances`（依「交易與餘額分兩張表」與「唯一鍵用對帳單期別與列序」：欄位、CHECK 約束、`unique(institution, account, statement_month, seq)`、`unique(institution, account, as_of)`），開 RLS、只建帶 `dating_map_request_authorized()` 的 SELECT policy，各加 `dating_map_touch_sync` INSERT／UPDATE／DELETE statement trigger。驗證：SQL 查 `pg_policies` 兩表各只有一條 SELECT、`information_schema.triggers` 共六筆；用 publishable key 不帶密碼 `select` 兩表都回 `[]`，insert 回錯誤

## 2. 腳本

- [x] 2.1 Statement decryption and text extraction：新增 `scripts/bank-statements.py` 的 `extract` 子指令（PEP 723 依賴 pymupdf；依 institution 取 `CTBC_PDF_PASSWORD` 或 `FUBON_SEC_PDF_PASSWORD`；`--png` 存各頁圖；缺變數或密碼錯 exit 1 並點名變數、不印值；不連網路），檔頭 docstring 寫明 JSON 格式與「Claude 讀對帳單、腳本驗算」的分工。驗證：對 2026-11 兆豐 PDF 執行，輸出含 `115/10 月底餘額`、`薪　資`、`49,900.00`；不設 `FUBON_SEC_PDF_PASSWORD` 跑 `--bank fubon_sec` 得 exit 1
- [x] 2.2 Statement check before writing 與 Cash flow classification：`check` 子指令依「驗算失敗的帳戶不寫入」逐帳戶驗算、依「帳號只留末四碼」遮罩 memo／account、依「收支分類規則」實作 `classify()`（含跨對帳單金額相反配對與 824／013 轉入規則，JSON 可覆寫但須為合法值），輸出各帳戶 ✅／⛔、各 flow 合計、unknown 清單，產生兩條 `INSERT … ON CONFLICT DO NOTHING`；全部失敗 exit 2。驗證：手寫 2026-11 兆豐＋樂天 JSON 跑 check，結果符合 spec 的分類表與 49,900 驗算；把薪資改成 40,900 再跑得 ⛔ 50,800 與 exit 2；memo `中國信託 8220123 1151123` 輸出為 `中國信託 *0123 *1123` [after: 2.1]

## 3. 補資料

- [x] 3.1 Backfill from 2026-08：用 Gmail 下載 2026-08 至 2026-11 兆豐、台北富邦、樂天、將來各期，以及玉山 2026-07、中信存款 11510 對帳單（不開元大），經 `extract`→整理 JSON→`check` 產生 SQL，以 Supabase 連接器執行，再執行同一份 SQL 一次。PDF、圖、JSON、SQL 只放 scratchpad，不進 repo。驗證：`select count(*), sum(amount) from dating_map_bank_tx where institution='mega' and statement_month='2026-11-01'` 兩次都是 11 與 48900；`dating_map_bank_balances` 有 mega 49,900 與 rakuten loan 150,000（as_of 2026-11-30） [after: 1.1, 2.2]

## 4. 前端

- [x] 4.1 前端讀得到銀行資料並即時同步：`src/shared/types.ts` 新增 `BankTx`、`BankBalance` 型別；`data.ts` 新增機構名稱與 kind 的中文、emoji 對照；`supabase.ts` 新增分頁讀完的 `fetchBankTx()`、`fetchBankBalances()`（失敗 throw）；`index.ts` 新增載入（失敗存 `null`）並讓 `setupRealtime` 收到兩表名時只重讀它們。驗證：CLAUDE.md 的 tsc 指令無錯、`yarn build` 成功 [after: 1.1]
- [x] 4.2 Bank money box in the ledger review：`ledger.ts` 依「回顧卡片「🏦 阿康的錢」」與「淨值沿用最近一期」新增計算與 `bankBoxHTML`，在 `reviewHTML` 的 💳 卡之後插入（收入、刷卡以外的支出、❓ 待確認清單、淨值與比上月、沿用標記、近 12 個月淨值折線沿用 `balanceBoxHTML` 的 SVG 畫法、不含 LINE Bank／國泰／連加的註記、讀取失敗提示），無資料月份不顯示。驗證：Playwright 以假資料（spec 的 2026-11 例子與玉山 2026-07 餘額）開桌面與 390px 公帳回顧，看到薪資 40,000、繳費 1,100、3 筆待確認、玉山標「沿用 7 月」，空月份沒有 🏦 卡，日夜兩種主題截圖文字可讀 [after: 4.1]

## 5. 排程與文件

- [ ] 5.1 Monthly statement import：依「新排程而不是併入中信排程」用 RemoteTrigger 建立排程（每月 10 號 10:00 Asia/Taipei、Gmail＋Supabase 連接器、掛 repo、環境 `env_01UVVFpBz6P17KCNGYzMtVQ4`），prompt 規定：近 45 天標籤對帳單、不開元大、只 INSERT 兩張表與 SELECT 核對、驗算失敗的帳戶不寫、寄報告到阿康 Gmail（各帳戶結果、新增筆數、收入、支出、待確認、淨值、缺的機構）、檔案放 /tmp 不 commit。驗證：RemoteTrigger `get` 看到 prompt、兩個連接器與 next_run_at；手動 `run` 一次，執行紀錄顯示已匯入的期別全部略過、沒有新增列，並收到報告信 [after: 3.1]
- [ ] 5.2 CLAUDE.md 公帳章節補上兩張表的用途與欄位、只由排程寫入、分類規則、確認 unknown 的 SQL 做法、🏦 卡的計算、排程 ID 與 `FUBON_SEC_PDF_PASSWORD`。驗證：重讀該段落，內容與 design 一致 [after: 4.2, 5.1]

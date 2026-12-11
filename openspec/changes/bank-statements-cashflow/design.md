## Context

> repo 是公開的：本 change 所有金額、帳號末碼、對方名稱都是虛構例子，真實數字只在資料庫。實作時以真實對帳單驗算過。

Gmail 標籤「🧾 帳單對帳單」每月收到各家對帳單。2026-12-09 實際下載 2026-11 期檢查（以 `CTBC_PDF_PASSWORD`＝身分證字號解密，pymupdf 抽文字）：

| 機構 | 解密 | 文字層 | 內容 |
| --- | --- | --- | --- |
| 兆豐（薪轉） | 身分證 | 中文可抽 | 上月底餘額列、每筆：交易日期（民國 `1151102`）、摘要（`薪　資`／`繳稅費`／`匯　款`／`電支轉`）、支出、存入、餘額（同日只有最後一筆有）、發動行／備註、交易時間 |
| 台北富邦 | 身分證 | 中文可抽 | 承轉結餘、每筆日期、摘要（`信用卡轉`／`ＣＤ轉收`）、支出、收入、餘額、備註 |
| 樂天 | 身分證 | 中文可抽 | 活存明細（`他行轉入 824-…`、`存款利息`、`跨存回饋`）、信用貸款餘額 150,000 |
| 將來 | 身分證 | 中文可抽 | 餘額 0，無交易 |
| 玉山 | 身分證 | 中文可抽 | 最近一期 2026-07，總資產 60,000 |
| 中信存款 | 身分證 | **只有數字** | 與信用卡帳單相同，中文要看圖；最近一期 11510（9 月資料） |
| 富邦證券 | 身分證＋生日 MMDD（14 碼） | 未確認 | 需新環境變數 `FUBON_SEC_PDF_PASSWORD` |
| 元大證券 | 他人帳戶（收件人不是阿康） | — | 不處理 |
| LINE Bank、國泰綜合 | 無附件 | — | 要登入網銀，不處理 |

既有模式：`dating_map_personal_spend` 只開帶密碼的 SELECT，由雲端排程以 Supabase 連接器 `INSERT … ON CONFLICT DO NOTHING` 寫入；變動經 `dating_map_touch_sync` 寫 `dating_map_sync`，前端 `index.ts` `setupRealtime` 依表名重讀。公帳回顧在 `ledger.ts` `reviewHTML` 組卡片，已有 💳 `outflowBoxHTML`、📈 `trendBoxHTML`、🐷 `balanceBoxHTML`（手刻 SVG，`CHART_W`／`CHART_H` 常數）。中信帳單排程 `trig_019d9PFfoZP6bw3T7YDpRZBV` 已示範「下載附件→腳本→寄報告」。

## Goals / Non-Goals

**Goals:**

- 每月自動把可取得的對帳單整理成交易與月底餘額，寫入前驗算
- 公帳回顧看得到阿康當月收入、刷卡以外的支出、淨值與趨勢
- 自己帳戶之間搬錢、繳信用卡費、轉進公帳不算收入或支出
- 重跑同一期不會重複

**Non-Goals:**

- 元大證券（他人帳戶）、LINE Bank、國泰綜合對帳單、連加錢包餘額
- 網頁上新增／修改銀行交易或確認「待確認」的表單（由使用者告訴 Claude，以 SQL 更新）
- 只有阿康看得到的權限分隔（使用者已接受寶寶看得到）
- 富邦證券的逐筆買賣明細與損益（只取月底市值）
- 2026-08 以前的資料

## Decisions

### 交易與餘額分兩張表

`dating_map_bank_tx` 存存款帳戶逐筆交易，`dating_map_bank_balances` 存每帳戶每月底一個數字（存款、證券市值、貸款）。淨值只需要餘額，證券與貸款沒有逐筆交易也能算；放同一張表會讓「餘額列」與「交易列」欄位大半為空。替代方案「只存交易、由交易累加餘額」不採用：證券市值與貸款不是交易累加得出。

### Claude 讀對帳單、腳本驗算

不為每家寫專屬解析器。排程裡的 Claude 讀 `extract` 輸出的文字（中信看圖）整理成固定格式 JSON，`scripts/bank-statements.py check` 驗算後產生 SQL。理由：七家版面各不相同且會改版，專屬解析器維護成本高；驗算（期初＋存入−支出＝期末）能抓到漏列或看錯數字，比解析器更能保證正確。替代方案「每家一支 parser」不採用。

### 帳號只留末四碼

`account` 存成「活儲 *1234」這類標籤；`memo` 中連續 6 位以上數字由腳本改成 `*` 加末四碼（`中國信託 8220123` → `中國信託 *0123`）。資料寶寶看得到、日後也可能匯出，完整帳號沒有用途。

### 收支分類規則

每筆 `flow` ∈ `income`／`expense`／`transfer`／`unknown`，`kind` 細分：

| flow | kind | 判斷 |
| --- | --- | --- |
| income | `salary` | 摘要含「薪資」 |
| income | `interest` | 摘要含「利息」 |
| income | `cashback` | 摘要含「回饋」 |
| expense | `bills` | 摘要含「繳稅費」或「繳費」 |
| expense | `fee` | 摘要含「手續費」 |
| transfer | `own` | 摘要「電支轉」或備註含「連加」；或同一次匯入的另一份對帳單有金額相同、方向相反、日期差 3 天內的交易；或**轉入**且對方銀行代碼是 `824`（LINE Bank）或 `013`（國泰），這兩家是阿康自己沒匯入的帳戶 |
| transfer | `card_payment` | 摘要含「信用卡」（繳卡費，消費已在個人卡／公帳） |
| transfer | `loan` | 貸款撥款或還本 |
| unknown | `unknown` | 其餘匯款、轉入、轉出 |

規則寫在腳本 `classify()`，JSON 可帶 `flow`／`kind` 覆寫（給 Claude 看圖判斷用），覆寫值仍要在上表合法值內。`unknown` 不計入收入與支出，回顧另列、報告提醒阿康確認；確認後以 SQL `update … set flow, kind` 修改。轉出到 824／013 仍算 `unknown`：可能是轉給別人。

### 驗算失敗的帳戶不寫入

`check` 逐「帳戶×期別」驗算；不符的那個帳戶那期整組不產生 SQL，其他帳戶照寫，輸出 `⛔ <機構> <帳戶> <期別>：期初 A＋存入 B−支出 C＝D，對帳單期末 E`，全部帳戶都失敗時 exit code 2。理由：一家改版不該讓其他家整月缺資料，但錯的數字也不能進資料庫。

### 唯一鍵用對帳單期別與列序

`dating_map_bank_tx` 唯一鍵 `(institution, account, statement_month, seq)`，`seq` 是該帳戶該期第幾筆（1 起）。同日同金額的兩筆（例如兩次 1,000 電支轉）在其他欄位組合下可能相同；同一份對帳單重讀時列序不變，所以重跑不重複。`dating_map_bank_balances` 唯一鍵 `(institution, account, as_of)`。

### 淨值沿用最近一期

某機構該月沒有餘額列（玉山 7 月後沒寄、中信存款不定期），淨值沿用該帳戶最近一個 `as_of` 不晚於該月底的餘額，並在卡片標「玉山沿用 7 月」。淨值＝`deposit`＋`securities`−`loan`。完全沒有任何餘額列的月份不顯示淨值。

### 新排程而不是併入中信排程

新增獨立排程「銀行對帳單整理」，每月 10 號 10:00（Asia/Taipei），各家寄送日在 1–8 號之間（2026-12：富邦證券 1 號、樂天 5 號、兆豐 7 號、富邦／將來 8 號）。每次處理標籤中近 45 天的對帳單；已寫入的由唯一鍵略過。不併入中信排程：中信是公帳核對、會改公帳；銀行整理只寫兩張新表，失敗互不影響。腳本不連網路（只產生 SQL），寫入由 Claude 經 Supabase 連接器執行，所以環境不需開放 Supabase 網域。

### 證券市值由庫存乘收盤價推算

玉山證券月對帳單 2026-07 起沒有寄到，但每次成交的「交易明細通知」信附完整庫存股數。`check` 的 JSON 新增 `holdings`：`positions`（代號、股數、收盤價）與 `unsettled`（月底已成交未交割的淨收付，買進為負）。市值＝各檔股數×收盤價四捨五入後加總，再加 `unsettled`：庫存已含未交割的股票，錢卻還在存款裡，不扣會重複計算。存成 `esun`／`證券`／`securities`，現有 CHECK 約束已允許，不改資料表。有月對帳單的月份以對帳單總額為準。出借中的股票不在庫存表上：某檔比前一封信少、期間又沒有賣出紀錄時，沿用前一封的股數並在報告註明。

### 收盤價由 price 子指令查

`price --date <月底> <代號…>` 查證交所 `STOCK_DAY`，查無再查櫃買中心 `tradingStock`，取該月最後一個不晚於指定日的收盤價，只送出股票代號。查不到就 exit 1 並點名代號，不用別的日期或成交價代替。`extract` 與 `check` 仍不連網路。

### 貸款餘額依還款表推算

`check` 的 JSON 新增 `loans`：本金、年利率、期數、首期繳款日、`as_of`。以本息平均攤還公式算 `as_of` 當天已繳期數後的剩餘本金；已繳期數＝繳款日不晚於 `as_of` 的期數，繳款日大於當月天數時算月底。銀行按日計息，實際餘額會有小差距，卡片註明是估算。貸款條件是個資，只寫在排程 prompt，不進 repo。

### 玉山存款由每日帳務通知推算

玉山銀行綜合對帳單不是每月寄。月底餘額＝資料庫最近一筆餘額＋期間每日帳務通知的轉入−轉出，報告註明是估算；有對帳單時以對帳單為準。

### 公帳帳戶不算阿康的淨值

Supersedes「補入中信存款帳戶餘額」中的台幣活存：使用者 2026-12-11 說明那是和寶寶的公帳。這個帳戶 2026-11-01 才改當公帳，之前是阿康自己的活存，所以保留更早的餘額、補一筆 2026-11-30 餘額 0，不刪除；排程不再匯入。中信外幣活存照舊。

### 家裡伙食費用固定金額辨識

伙食費每月從薪轉戶以「電支轉／連加儲值」轉出固定金額，摘要和一般儲值相同，規則分不出來。由排程 prompt 指定金額，用既有的 `flow`／`kind` 覆寫成 `expense`／`other_expense`，每月最多一筆；金額不寫進腳本。

### 回顧卡片「🏦 阿康的錢」

`reviewHTML` 在 💳 卡之後插入，當月有任何銀行交易或可算出淨值時才顯示：
- 收入合計（依 kind 列出：薪資、利息、回饋）
- 刷卡以外的支出合計（依 kind）
- ❓ 待確認 N 筆（逐筆列日期、機構、備註、金額），沒有就不顯示
- 月底淨值、比上月增減、存款／證券／貸款三項、沿用標記
- 近 12 個月淨值折線（沿用 `balanceBoxHTML` 的 SVG 畫法與 `CHART_*` 常數，有 2 個月以上才畫）
- 一行註明「不含 LINE Bank、國泰、連加錢包、中信公帳」
- 一行註明玉山證券、玉山存款與中信信貸可能是估算

## Implementation Contract

- **資料表**：
  - `dating_map_bank_tx(id identity pk, institution text check in ('mega','fubon','rakuten','nextbank','esun','ctbc'), account text not null, statement_month date not null（該期第一天）, seq int not null, tx_date date not null, tx_time text null（HH:MM）, summary text not null, memo text not null default '', amount bigint not null（存入正、支出負）, balance_after bigint null, flow text check in ('income','expense','transfer','unknown'), kind text check in ('salary','interest','cashback','bills','fee','own','card_payment','loan','unknown','other_income','other_expense'), created_at timestamptz default now(), unique(institution, account, statement_month, seq))`
  - `dating_map_bank_balances(id identity pk, institution text check in 上列＋'fubon_sec', account text not null, kind text check in ('deposit','securities','loan'), as_of date not null, balance bigint not null（貸款存正數）, created_at, unique(institution, account, as_of))`
  - 兩表 RLS 開啟、唯一 policy 為 SELECT `using ((select dating_map_request_authorized()))`、各有 `dating_map_touch_sync` INSERT／UPDATE／DELETE statement trigger
- **腳本** `uv run scripts/bank-statements.py extract <pdf> --bank <id> [--png <dir>]`：以 `CTBC_PDF_PASSWORD`（`fubon_sec` 用 `FUBON_SEC_PDF_PASSWORD`）解密，文字印到 stdout，`--png` 存各頁圖；密碼錯誤 exit 1 並印出哪個變數。`uv run scripts/bank-statements.py check <json> --out <sql>`：JSON 格式為 `{"statements":[{"institution","account","statement_month":"YYYY-MM","opening","closing","tx":[{"date","time","summary","memo","amount","balance_after","flow?","kind?"}]}],"balances":[{"institution","account","kind","as_of","balance"}]}`；輸出每帳戶結果（✅／⛔）、各 flow 合計、`unknown` 清單，SQL 為兩條 `INSERT … ON CONFLICT DO NOTHING`。`extract` 與 `check` 不讀寫任何網路資源。`check` 另接受 `"holdings":[{"institution","account","as_of","positions":[{"code","shares","close"}],"unsettled"}]` 與 `"loans":[{"institution","account","as_of","principal","annual_rate","months","first_payment"}]`，算出的餘額併入 balances 一起寫。`uv run scripts/bank-statements.py price --date <YYYY-MM-DD> <代號…>` 每檔印一行 JSON（code、date、close）。
- **前端**：`fetchBankTx()`、`fetchBankBalances()` 分頁讀完、失敗 throw；`index.ts` 讀不到時存 `null`，🏦 卡顯示「銀行資料沒讀到」，公帳其他照常；`dating_map_sync` 收到兩表名時只重讀它們。
- **排程**：Gmail＋Supabase 連接器、掛 repo；只 INSERT 這兩張表與 SELECT 核對，`unknown` 的 UPDATE 不由排程做；不開元大那封；寄報告到阿康 Gmail（各帳戶驗算結果、收入、支出、待確認、淨值、缺哪幾家）；PDF 與圖放 /tmp，不 commit。
- **驗收**：2026-11 兆豐驗算 ✅（期初 1,000、期末 49,900）；回顧 2026-11 看得到 🏦 卡；`yarn build` 與 tsc 無錯。
- **範圍外**：見 Non-Goals。

## Risks / Trade-offs

- [Claude 看錯數字] → 驗算不過就不寫入；報告列出每帳戶結果
- [同期對帳單重寄、列序改變] → 會產生重複列；報告列出「該期已存在筆數 ≠ 本次筆數」的帳戶，不自動刪除
- [`unknown` 太多，現金流失真] → 回顧另列不混入；824／013 轉入規則降低每月雜訊；確認後以 SQL 改
- [富邦證券格式未知] → 第一次匯入時確認；只取月底市值，取不到就報告缺
- [寶寶看得到薪水、貸款、淨值] → 使用者已確認
- [排程有 Supabase 服務端權限] → prompt 限定只 INSERT 兩張表

## Migration Plan

1. 套用 migration（兩張表、policy、trigger），不含 DROP
2. 寫腳本，以已下載的 2026-11 兆豐 PDF 驗算
3. 補 2026-08 至 2026-11 資料
4. 前端上線（push 到 main）
5. 建排程並手動跑一次（應全部略過、沒有新增）
回滾：前端 revert 即不顯示；刪表需另存 DROP SQL 由使用者手動執行。

## Open Questions

- 已解決：富邦證券月對帳單只有交易與分戶帳現金，沒有庫存市值；只記分戶帳期末餘額（`deposit`）

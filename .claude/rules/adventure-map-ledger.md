---
paths:
  - "src/apps/adventure-map/ledger.ts"
  - "src/apps/adventure-map/data.ts"
  - "src/apps/adventure-map/dates.ts"
  - "supabase/functions/line-webhook/**"
  - "supabase/sql/**"
  - "static/adventure-map/line-ledger/**"
  - "scripts/backup-ledger.py"
  - "scripts/reconcile-ctbc.py"
  - "scripts/bank-statements.py"
---

# 破關地圖：💰 公帳、個人卡、銀行對帳單

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 CLAUDE.md 原文搬來（2026-12-16），沒有改寫。

**💰 公帳**（「💰 公帳」分頁，`ledger.ts`）：兩人的共同帳（**沒有規定每次入金多少**，主要記消費習慣，程式裡也沒有每月入金金額的設定），日常吃飯、生活用品、交通、約會、旅行都算；**送對方的禮物不記**。資料是一張流水表 `dating_map_ledger`：

| 欄位 | 合法值 | 說明 |
| --- | --- | --- |
| `kind` | `expense` 支出／`deposit` 入金／`adjust` 對帳調整 | 退款＝負數支出；調整可正可負 |
| `category` | 外鍵 → `dating_map_ledger_categories.key`（內建 `food` 吃飯、`cafe` 咖啡甜點、`fun` 玩樂、`transport` 交通、`stay` 住宿、`daily` 生活用品、`gift` 一起送人（預設隱藏）、`other` 其他；網頁新增的代號是 `c` + 8 碼） | 只有支出有 |
| `method` | `card` 公帳卡／`account` 公帳帳戶／`own` 自己付 | 入金與調整固定 `account`。**自己付＝付款人自己出的錢**：算進花費，但不扣公帳餘額，不轉回、不抵扣 |
| `paid_by` | `阿康`／`小黃` | 誰刷卡、誰入金（入金必填） |
| `place_id` / `trip_slug` | → `dating_map_places` / `dating_map_docs` | 可空，刪地點或旅行時 `SET NULL`，帳不會消失 |
| `checked` | boolean | `card`＝已跟信用卡帳單核對；`own` 支出的 `true` 是舊規則「已從公帳轉回」，那筆照樣扣公帳餘額（前端已無此勾選）。RPC 改了日期、金額或付款方式會自動變回 `false` |

- **「旅行」不是分類**：旅行中的吃住交通照樣歸 `food`／`stay`／`transport`，用 `trip_slug` 連到旅行，回顧才能同時回答「這月吃多少」和「這趟花多少」
- **旅行裡直接記帳**：旅行卡片「💰 記一筆」（預帶 `trip_slug`）、行程地圖站點資訊卡與地點彈窗「💰 記一筆」（預帶 `trip_slug` + `place_id`）；卡片顯示「這趟花了 $X（N 筆）・今天 $Y」（`index.ts` `tripSpend`，只算 `expense`，退款負數一起加）。表單選了地點、還沒選分類時依地點分類帶預設（`data.ts` `ledgerCategoryForPlace`：food／cafe／stay 同名，museum／diy／scenery／walk → `fun`，shop 不帶）
- **分類在網頁管理**（公帳標題列「⚙️ 分類」，`ledger.ts` `openLedgerCategoryModal`）：新增、改名、換 emoji／顏色、隱藏、排序。代號建立後不變，改名後舊帳自動顯示新名稱；**用過的分類只能隱藏**（`dating_map_delete_ledger_category` 會拒絕）。RPC：`dating_map_save_ledger_category`（`p_key` 為 `null` 時新增）、`dating_map_reorder_ledger_categories`、`dating_map_delete_ledger_category`。`data.ts` 的 `LEDGER_CATEGORY` 只是讀不到分類表時的備援，讀到後由 `applyLedgerCategories` 整組換掉；查分類一律用 `ledgerCategory(key)`（不認得的代號也有預設樣子）
- `is_special` ✨ 特別的日子已建欄位，由 `data.ts` `LEDGER_SHOW_SPECIAL` 控制是否顯示；藏起來時修改舊帳會保留原值
- **🤝 誰出了多少**（`ledger.ts` `contributions`）：每人出資＝入金＋未勾的自己付，核對頁算到今天、回顧算到該月底，顯示「X 多出 $N，Y 想打平可以存 $N 進公帳」，只是參考不提醒。補錢就是記一筆入金；入金只記實際轉帳一列
- 「✅ 核對」分兩段：🤝 誰出了多少 → 💳 對信用卡帳單
- 公帳餘額＝入金＋調整−支出（**不含未勾的自己付**，`potEffect`；流水的 +／− 仍用 `signed`）＝銀行帳戶＋信用卡未繳合計，所以**繳卡費不記**，那只是帳戶轉到信用卡
- 核對不分月份：列出所有 `method = 'card'` 且未核對的支出，依日期由舊到新，對著帳單勾；勾選時顯示已選合計
- 待核對再**依帳單期分組**（`ledger.ts` `statementsHTML`）：結帳日是 `data.ts` `LEDGER_CARD_CLOSING_DAY`（大於當月天數算月底），已過結帳日的一期標「📄 M/D 結帳的帳單」，還沒到的標「🕒 未出帳」；以消費日分期，結帳日前一兩天刷的可能實際入帳在下一期
- **流水搜尋**（`searchQuery` 模組變數）：跨所有月份，比對備註、分類、地點、旅行、誰付、付款方式；純數字詞比金額（台幣或原幣）要**完全相等**，`1,280` 不會找到 128；空白分開＝AND。打字只重畫 `[data-ledger-results]`，輸入框不失焦；最多列 200 筆
- **流水只展開最近 `LIST_OPEN_DAYS`（7）個有記帳的日子**，較早的每天收成一行 `<details>`（日期・筆數・小計）；手動點開的日子記在模組變數 `unfoldedDays`，改完帳重畫仍保持展開。一天超過 `BUSY_DAY_ROWS`（6）筆（旅行日）由 `dayRowsHTML` 改成分類小計＋金額最大的 6 筆，其餘收進「其餘 N 筆」（展開狀態記成 `more:日期`），流水與月曆共用。跨月搜尋結果不收合也不摘要
- **📅 月曆**（`ledger.ts` `calendarHTML`）：每格是當天支出、底部珊瑚色條（滿格＝有花錢日子平均的兩倍；**不要改回以最多那天為基準**，一晚住宿會把其他天全壓成最短）、📍＝那天去了哪（地點 `visit_date` 等於那天，或當天記帳連到的 `place_id`）、✈️＝當天有帳連到旅行。點某天列出那天的地點與流水（手機在月曆下方、桌面 ≥900px 在右欄），「＋ 記這天的帳」預帶日期；點開的日子存在模組變數 `calendarDay`
- **📊 回顧**全在前端由流水算出（`ledger.ts`）：分類組成條＋橫條、🔮 本月預估（`forecastMonth`：已花＋剩餘天數 × 每天速度，速度＝本月與前 3 個月平常花費依已過天數加權，**大額不拿來推速度**；月底餘額只扣公帳付的花費速度、不猜還沒記的入金）、📈 每月花費長條圖（近 12 個月，可切分類，點長條跳月）、🐷 餘額折線、⬇️ CSV（本月／全部，含 BOM 給 Excel，文字欄開頭 `=+-@` 加 `'`）、📄 存 PDF（`printReview` 把 `.adv-ledger-review` 複製到 body 最外層 `#adv-ledger-print`，`html.adv-printing` 時列印只留這塊，token 跟 `.adv-tripmap` 同一組固定淺色，`afterprint` 拿掉）。圖是手刻 SVG，文字與線條用 CSS class 吃 `--adv-*`，沒有圖表套件。桌面兩欄由 `ledger.ts` `packReview` 排成瀑布流（每張卡放進較矮那欄的 `.adv-ledger-review__col`），**不要改回 grid 逐列對齊**：短卡（這個月、預算）旁邊是高卡時下方會空一大塊
- 大額門檻 `data.ts` `LEDGER_BIG_EXPENSE`（3,000）：流水左邊珊瑚色條＋「🔺 大額」，回顧另列合計
- 寫入走 RPC：`dating_map_save_expense`（`saveExpense`，`p_id` 為 `null` 時新增）、`dating_map_delete_expense`、`dating_map_set_expense_checked`（一次多筆）。`fetchLedger` 會分頁讀完，一個月約百筆，幾年就超過 PostgREST 單次 1000 筆上限
- **流水多選刪除**：流水最下方「☑️ 一次選幾筆刪除」切到 `pickHTML`（重用核對的 `checklistHTML`，action `delete`），模式存在 `ledger.ts` 模組變數 `picking`，換月／換畫面／刪完會關掉。刪除是 `index.ts` `deleteExpenses` 逐筆呼叫 `dating_map_delete_expense`（沒有批次 RPC），每筆都進改帳紀錄、可各自復原
- 結餘一律留在公帳累積；不夠時要不要補、補多少由兩人決定（可參考 🤝 誰出了多少），系統不提醒
- **改帳紀錄**（`dating_map_ledger_history`）：row trigger `dating_map_ledger_log` 在每次 UPDATE／DELETE 寫入 `old_row` / `new_row`（jsonb），只動 `updated_at` 的不記。**誰改的不靠 RPC 參數**：`supabase.ts` 的自訂 `fetch` 每次帶 header `x-dating-map-who`（身分名稱 UTF-8 的 base64，header 不能放中文），`dating_map_request_actor()` 解出來。刪掉的帳用 `dating_map_restore_expense(p_history_id)`（`restoreExpense`）以原 id 復原，地點／旅行已不在就清空、分類不在改 `other`。入口：流水最下方連結、回顧下方按鈕（`ledger.ts` `openLedgerHistoryModal`），單筆紀錄在修改表單底部
- **對銀行餘額**（「✅ 核對」最下方，`dating_map_ledger_balances`）：實際＝銀行 − 信用卡未繳（自己付不在帳上餘額裡；`own_pending` 是舊核對點的先墊待還，新的存 0），差額＝實際 − 帳上餘額（`checkpointDiff`）。`dating_map_save_balance` 存的當下由資料庫算好 `book_balance` / `own_pending`，之後改到那天以前的帳，列表會顯示「現在」與「記錄時」不同；修改表單對「現在仍對得上」的最近核對日以前的帳顯示警告。差額可一鍵記成 `adjust`
- **分類月預算**：`dating_map_ledger_categories.monthly_budget`（null＝不設），在「⚙️ 分類」表單填，走獨立 RPC `dating_map_set_ledger_budget`（沒改 `dating_map_save_ledger_category` 簽章）。回顧有「🎯 預算」框（本月畫照天數的刻度線），流水頂端提醒用到 90% 以上的分類。**每月總預算**存於設定表 `dating_map_settings`（key `ledger_monthly_budget`，目前 20,000，`null`＝不設，RLS 驗密碼只開 SELECT，暫用 SQL 修改），前端由 `supabase.ts` `fetchLedgerSettings` 讀回後經 `data.ts` `applyLedgerSettings` 套用，讀不到時沿用備援常數 `data.ts` `LEDGER_MONTHLY_BUDGET`，算全部支出，排在預算框最上面並附 🔮 月底預估；LINE 去哪玩與每週排程共用同一個設定值判斷省錢模式
- **外幣**：`orig_amount` / `orig_currency`（ISO 代碼，兩欄同時有值或同時 null），`amount` 仍是台幣，**先用參考匯率估、核對帳單時改成實際扣款**。表單選幣別後主金額欄改填原幣，匯率查 `open.er-api.com`（免金鑰、有 CORS，localStorage `adv-fx-<幣別>` 每天快取一次），改台幣會反算匯率；幣別清單在 `data.ts` `LEDGER_CURRENCY`。`dating_map_save_expense` 有 15 參數舊版與 16 參數新版（多 `p_is_drink`）兩個 overload，前端只呼叫新版；15 參數版修改時不動 `is_drink`
- **🧋 寶寶的飲料**（寶寶想戒糖，約定一週 2 次，上限是 `data.ts` `LEDGER_DRINK_WEEKLY_LIMIT`）：支出的 `is_drink` 標記，一筆算一次，退款（負數）不算；週一到週日算一週，由 `ledger.ts` `drinkWeeks` 跨全部流水計算。目前飲料幾乎都是寶寶喝的，所以新增時選到 `cafe` 自動勾選，手動動過就不再跟分類，修改舊帳不自動變動；**不要直接用 `cafe` 分類計次**，裡面有甜點。流水頂端（只有當月）是杯子進度，回顧有 8 週長條圖與上限線。超過只用珊瑚色呈現，不跳提醒、不寫責備文字；沒有糖度資料，不估含糖量
- **備份**：`uv run scripts/backup-ledger.py [--out <資料夾>]` 把四張公帳表存成 JSON＋CSV 到 `ledger-backups/`（gitignore；repo 公開，備份絕不能 commit）。整個資料庫的備份用 `--all`，見 `adventure-map-data.md`「整庫備份與還原」
- **核對中信帳單**：中信卡每一筆都是公帳。Gmail「中國信託信用卡電子帳單」附件下載後跑 `uv run scripts/reconcile-ctbc.py <pdf…> [--png] [--apply [--add-missing]]`（`.env` 要 `CTBC_PDF_PASSWORD`）；PDF 抽不出中文店名，要店名用 `--png` 看圖（存在 `ledger-backups/statements/`）。中信結帳日是每月 6 號左右
- **💳 阿康個人卡（`dating_map_personal_spend`）**：阿康國泰、富邦卡的每一筆消費（**不是公帳，中信卡不寫進來**），欄位 `spent_on`、`auth_time`（`HH:MM`）、`card`（`cathay`／`fubon`）、`merchant`、`category`（`food` 吃／`transport` 交通／`daily` 日用採買／`clothes` 衣服／`sport` 運動休閒／`bills` 繳費／`subscription` 娛樂訂閱／`other` 其他，CHECK 約束；中文與顏色在 `data.ts` `PERSONAL_SPEND_CATEGORY`）、`amount`（刷退為負）。唯一鍵 `(card, spent_on, auth_time, amount)`，所以 `auth_time` 一定要用通知信上的真實時間，否則重跑會重複
  - **只由雲端排程寫入**：`trig_01JMQUx7oXVam1qtuQcC4n81`（每月 1 號 09:00、2 號補跑，連接器 Gmail＋Supabase）讀上個月的國泰「消費彙整通知」、富邦「即時消費通知」，用 `ON CONFLICT DO NOTHING` 一次 INSERT，同時更新 claude.ai 月報網頁（兩邊互不影響），結尾寫一筆 `dating_map_job_runs`（job `personal-spend`，補跑略過時也會補記）給每日健康檢查。RLS 只有帶密碼的 SELECT，沒有 RPC、網頁不能寫；補資料用 SQL 照同一個唯一鍵 `ON CONFLICT DO NOTHING`
  - 獨立一張表而不是公帳流水的新 `kind`／`method`：公帳的餘額、核對、預算、飲料、CSV、改帳紀錄全假設每列是共同的錢，混進去每個計算都要加排除
  - 前端 `fetchPersonalSpend`（分頁讀完，失敗時 `index.ts` 存成 `null`，💳 卡標示「個人卡沒讀到」、公帳其他照常）；`dating_map_sync` 收到這張表只重讀它
  - **回顧「💳 阿康這個月流出多少」**（`ledger.ts` `monthOutflow`／`outflowBoxHTML`，排在 🤝 誰出了多少之前）：總流出＝個人卡合計＋掏進公帳（當月阿康的入金＋阿康未勾的自己付，與 `contributions` 同定義、限單月），另列個人卡分類橫條與「公帳這個月兩人共花」（當月全部支出，含自己付）。**公帳支出不對半分給阿康**，只算實際掏出的錢；個人卡與阿康流出都沒有的月份不顯示，公帳沒紀錄、只有個人卡的月份也會顯示
- **🏦 阿康的錢（銀行對帳單，`dating_map_bank_tx`／`dating_map_bank_balances`）**：兆豐（薪轉）、台北富邦、樂天、將來、玉山、中信存款、富邦證券的月對帳單。`dating_map_bank_tx` 一列一筆存款交易（`amount` 存入正、支出負；唯一鍵 `institution, account, statement_month, seq`，`seq`＝對帳單列序）；`dating_map_bank_balances` 一列是某帳戶某月底的 `deposit`／`securities`／`loan`（貸款存正數）
  - **只由雲端排程寫入**：`trig_01W1LTsqjJM1i4VnHAf8urDw`（每月 10 號 10:00、11 號補跑，Gmail＋Supabase，掛 repo），寄報告到阿康 Gmail，最後寫一筆 `dating_map_job_runs`（job `bank-statements`，detail 不寫金額）給每日健康檢查。RLS 只有帶密碼的 SELECT、沒有 RPC。流程：`scripts/bank-statements.py extract` 解密 → Claude 整理成 JSON → `check` 驗算「期初＋存入−支出＝期末」，不過的帳戶不寫 → 執行產生的 INSERT。格式與分類規則以腳本檔頭為準
  - **`account` 字串要沿用資料庫現有的，一字不差**，改名會被當成新帳戶而重複寫入、淨值多算一次
  - 密碼：`CTBC_PDF_PASSWORD`（身分證字號，各家共用）、`FUBON_SEC_PDF_PASSWORD`（身分證字號＋生日月日），本機 `.env` 與雲端環境都要設
  - `flow` 只有 `income`／`expense` 算收支；`transfer`＝自己帳戶互轉（連加儲值、LINE Bank／國泰轉入）與繳卡費，避免跟個人卡、公帳重複；`unknown`＝待確認，不算收支。阿康說明後用 SQL 改：`update dating_map_bank_tx set flow='income', kind='other_income' where id=…`（合法 `kind` 見 `data.ts` `BANK_TX_KIND`）
  - **沒有對帳單的餘額用推算**（`check` 的 JSON 多兩個欄位，算完寫進同一張餘額表）：
    - `holdings`：玉山證券月對帳單沒寄時，用「交易明細通知」信的庫存股數×月底收盤價，加上未交割款 `unsettled`（買進為負，不扣會和存款重複算）。存成 `esun`／`證券`／`securities`。收盤價用 `bank-statements.py price --date <月底> <代號…>` 查；雲端環境的網路設定要放行 `www.twse.com.tw`、`www.tpex.org.tw`，否則回 403。**出借中的股票不在庫存表上**：股數變少卻沒有賣出紀錄，就沿用前一封信的股數
    - `loans`：中信信貸沒有每月餘額通知，照本息平均攤還推算，存成 `ctbc`／`信貸`。貸款條件只寫在排程 prompt，不進 repo
    - 玉山存款＝最近一筆餘額＋每日帳務通知的進出；通知可能漏，拿到對帳單或使用者給的實際餘額就以那個為準
  - **中信台幣活存是兩人的公帳，不要匯入**（2026-11-01 才改當公帳，之前是阿康自己的錢：9 月餘額保留、11/30 記 0，不要刪）；中信外幣活存照舊
  - 家裡伙食費從薪轉戶以固定金額「連加儲值」轉出，摘要和一般儲值相同，由排程 prompt 指定金額覆寫成 `expense`／`other_expense`
  - 富邦證券月對帳單沒有庫存市值，只記分戶帳現金（`deposit`）
  - 回顧卡片 `ledger.ts` `bankBoxHTML`（💳 之後）：淨值＝存款＋證券−貸款，某帳戶當月沒對帳單就沿用最近一期並標「沿用 N 月」。CSS class 用 `adv-ledger-money`，`adv-ledger-bank` 是核對頁「對銀行餘額」的
  - 不處理：元大證券（別人的帳戶，**不要打開**）；LINE Bank、國泰綜合對帳單沒附件
  - **repo 公開**：真實金額、帳號、對方名稱不能寫進程式註解、`openspec/` 或 commit 訊息，舉例一律用虛構數字；PDF、圖、JSON、SQL 放 repo 外面
- 清單框（`.adv-ledger-checklist`）**不能加 `overflow: hidden`**：會變成 sticky 的參考框，底部勾選列就浮在清單中間蓋住項目
- **記一筆表單**（`ledger.ts` `openExpenseModal`，`.adv-lf`）：Enter 記下來、Shift+Enter 記下來再開一張（沿用日期／誰付／付款方式／旅行，對帳單補記用）、Esc 取消；各組是 `role="radiogroup"`，Tab 在組間移動、方向鍵在組內選；金額可寫 `60+55`。鍵盤監聽掛在 `document` 捕獲階段，任何關閉路徑都要走 `finish()` 才會拿掉；`isComposing` 的 Enter（注音選字）不送出。底部按鈕列 `.adv-lf-foot` 是 sticky，手機不用捲到底
  - 可橫捲的容器（「最近記過」）Chrome 會把它當成 Tab 停點，要 `tabindex="-1"`；手機全螢幕 modal 是 flex 直排，可捲動的子元素會被壓扁，`.adv-lf > *` 要 `flex-shrink: 0`
  - Bootstrap 的 `kbd` 是白字黑底，自訂淺色 `kbd` 要一併指定 `color`
  - Playwright 測表單時選擇器要加 `.adv-lf` 前綴：篩選列的地點分類 chip 也有 `data-cat`，`[data-cat='food']` 會同時命中而違反 strict mode

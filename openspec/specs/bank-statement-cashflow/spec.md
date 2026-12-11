# bank-statement-cashflow Specification

## Purpose

Turns 阿康's monthly bank and securities statements from Gmail into checked transactions and month-end balances in the 破關地圖 database, so the ledger review can show his monthly income, non-card spending and net worth. Money moved between his own accounts, credit card payments and transfers into the shared ledger are not counted as income or spending. All amounts, account digits and counterparties in the examples are fictitious because the repository is public.

## Requirements

### Requirement: Bank transaction and balance tables

The database SHALL have a table `dating_map_bank_tx` with one row per deposit-account transaction: `institution` (one of `mega`, `fubon`, `rakuten`, `nextbank`, `esun`, `ctbc`), `account` (label holding at most the last four digits of the account number), `statement_month` (first day of the statement month), `seq` (1-based row order within that account and statement), `tx_date`, `tx_time` (`HH:MM` or null), `summary`, `memo`, `amount` (integer NTD, deposits positive, withdrawals negative), `balance_after` (nullable), `flow` (one of `income`, `expense`, `transfer`, `unknown`) and `kind`. The combination (`institution`, `account`, `statement_month`, `seq`) SHALL be unique. The database SHALL have a table `dating_map_bank_balances` with one row per account per date: `institution` (the six above or `fubon_sec`), `account`, `kind` (one of `deposit`, `securities`, `loan`), `as_of` (date) and `balance` (integer NTD, loans stored as positive numbers), unique on (`institution`, `account`, `as_of`). Reading either table SHALL require the `x-dating-map-pass` header; anonymous inserts, updates and deletes SHALL be rejected. Any insert, update or delete SHALL write the table name to `dating_map_sync`.

#### Scenario: Importing the same statement twice

- **WHEN** the 2026-11 兆豐 statement rows are inserted with `ON CONFLICT DO NOTHING` and the same SQL is run again
- **THEN** `dating_map_bank_tx` holds 11 rows for institution `mega` and statement month 2026-11, and the second run inserts none

#### Scenario: Reading without the passphrase

- **WHEN** a client selects from `dating_map_bank_tx` or `dating_map_bank_balances` without the `x-dating-map-pass` header
- **THEN** the result is an empty list

#### Scenario: Writing from the web page is rejected

- **WHEN** a browser client with the publishable key tries to insert a row into `dating_map_bank_balances`
- **THEN** the insert fails and no row is added

---
### Requirement: Statement decryption and text extraction

The command `uv run scripts/bank-statements.py extract <pdf> --bank <institution>` SHALL decrypt the statement with the password from `CTBC_PDF_PASSWORD`, or from `FUBON_SEC_PDF_PASSWORD` when the institution is `fubon_sec`, and print the text of every page. With `--png <dir>` it SHALL also save one PNG per page into that directory. When the variable is missing or the password does not open the file, it SHALL exit with code 1 and name the variable, without printing its value. The `extract` and `check` commands SHALL NOT make any network request.

#### Scenario: Opening the 兆豐 statement

- **WHEN** `extract` runs on the 2026-11 兆豐 statement with `--bank mega`
- **THEN** the output contains `115/10 月底餘額`, `薪　資` and `49,900.00`

#### Scenario: Wrong password

- **WHEN** `extract` runs with `--bank fubon_sec` and `FUBON_SEC_PDF_PASSWORD` is not set
- **THEN** the command exits with code 1 and prints that `FUBON_SEC_PDF_PASSWORD` is missing

---
### Requirement: Statement check before writing

The command `uv run scripts/bank-statements.py check <json> --out <sql>` SHALL, for every account statement in the JSON, verify that opening balance plus deposits minus withdrawals equals the closing balance. Accounts that pass SHALL be written to the SQL file as `INSERT … ON CONFLICT DO NOTHING` statements for `dating_map_bank_tx`, and all balance rows SHALL be written for `dating_map_bank_balances`; an account statement that fails SHALL be left out of the SQL and reported with ⛔ and the computed and stated closing balances. When every account statement fails, the command SHALL exit with code 2. Before writing, digit runs of six or more in `memo` and `account` SHALL be replaced by `*` followed by their last four digits. The output SHALL list, per account, the result and the totals per `flow`, and list every row whose `flow` is `unknown`.

#### Scenario: 兆豐 2026-11 passes

- **WHEN** the 2026-11 兆豐 statement is checked
- **THEN** the account is reported ✅ and its rows are in the SQL

##### Example: 兆豐 2026-11 arithmetic

- **GIVEN** opening 1,000, deposits 5,000 + 40,000 + 200,000 = 245,000, withdrawals 500 + 5,000 + 39,000 + 1,000 + 20,000 + 30,000 + 100,000 + 600 = 196,100, stated closing 49,900
- **WHEN** the check runs
- **THEN** 1,000 + 245,000 − 196,100 = 49,900 and the account passes

#### Scenario: A misread amount is caught

- **WHEN** the same statement is checked with the salary row entered as 40,900 instead of 40,000
- **THEN** the account is reported ⛔ with computed closing 50,800 against stated 49,900, it is absent from the SQL, and the command exits with code 2 because no other account passed

#### Scenario: Account numbers are masked

- **WHEN** a row has memo `中國信託 8220123 1151123`
- **THEN** the SQL stores memo `中國信託 *0123 *1123`

---
### Requirement: Securities value from holdings

The `check` command SHALL accept `holdings` entries, each with an institution, account, `as_of` date, a list of positions (stock code, shares, closing price) and an `unsettled` amount (net cash still to be paid or received for trades already executed, purchases negative). It SHALL write one `securities` balance equal to the sum of shares times closing price, each position rounded to whole NTD, plus `unsettled`. An entry with no positions, a non-positive share count or a non-positive price SHALL be rejected and reported with ⛔, without affecting other entries.

#### Scenario: Month end with an unsettled purchase

- **WHEN** holdings of 1,000 shares at 20.50 and 200 shares at 101.25 with `unsettled` −5,000 are checked
- **THEN** the securities balance is 20,500 + 20,250 − 5,000 = 35,750

#### Scenario: Missing closing price

- **WHEN** a position has closing price 0
- **THEN** that holdings entry is reported with ⛔ and is absent from the SQL

---
### Requirement: Closing price lookup

The command `uv run scripts/bank-statements.py price --date <date> <codes…>` SHALL print, for each stock code, the last closing price on or before that date within the same month, taken from the Taiwan Stock Exchange or, when not listed there, the Taipei Exchange. It SHALL send nothing but stock codes and dates. When any code has no price it SHALL name the code and exit with code 1.

#### Scenario: Month end falls on a weekend

- **WHEN** `price --date 2026-10-31 0050` runs
- **THEN** it prints the closing price of 2026-10-30

#### Scenario: Unknown code

- **WHEN** a code exists on neither exchange
- **THEN** the command names that code and exits with code 1

---
### Requirement: Loan balance from the repayment schedule

The `check` command SHALL accept `loans` entries with principal, annual rate in percent, number of monthly payments, first payment date and `as_of`, and SHALL write one `loan` balance equal to the principal remaining under level monthly repayment after every payment due on or before `as_of`. Before the first payment date the balance SHALL be the full principal; after the last it SHALL be 0.

#### Scenario: Before and after the first payment

- **WHEN** a loan of 120,000 at 12% over 12 months with first payment 2026-02-15 is checked as of 2026-01-31 and as of 2026-02-28
- **THEN** the balances are 120,000 and 110,538

---
### Requirement: Cash flow classification

Each transaction SHALL be classified as follows, unless the JSON row gives an explicit `flow` and `kind` from the allowed values: summary containing 薪資 → `income`/`salary`; 利息 → `income`/`interest`; 回饋 → `income`/`cashback`; 繳稅費 or 繳費 → `expense`/`bills`; 手續費 → `expense`/`fee`; 信用卡 → `transfer`/`card_payment`; summary 電支轉 or memo containing 連加 → `transfer`/`own`; a deposit whose counterparty bank code is `824` or `013` → `transfer`/`own`; a row matched by a row of the opposite sign and same absolute amount within 3 days in another statement of the same check run → `transfer`/`own`; every other row → `unknown`/`unknown`. Rows with `flow` `transfer` or `unknown` SHALL NOT count toward income or expense.

#### Scenario: Classifying 兆豐 and 樂天 2026-11

- **WHEN** the 2026-11 兆豐 and 樂天 statements are checked together
- **THEN** the flows come out as in the table below

##### Example: 2026-11 rows

| Row | flow / kind |
| --- | --- |
| 兆豐 薪　資 +40,000 | income / salary |
| 兆豐 繳稅費 −500 and −600 | expense / bills |
| 兆豐 電支轉 −5,000, −39,000, −1,000, −20,000, −30,000 | transfer / own |
| 兆豐 匯　款 +5,000 (甲公司), +200,000 (中國信託), −100,000 | unknown / unknown |
| 樂天 他行轉入 +3,000 and +1,000 from 824 | transfer / own |
| 樂天 存款利息 +12 | income / interest |
| 樂天 跨存回饋 +5 | income / cashback |

#### Scenario: Fixed household money counts as spending

- **WHEN** the JSON row for the monthly household transfer 電支轉 −3,000 carries `flow` `expense` and `kind` `other_expense`
- **THEN** it counts toward non-card spending, while other 電支轉 rows stay `transfer`/`own`

#### Scenario: Transfer out to LINE Bank stays unknown

- **WHEN** a withdrawal goes to bank code `824`
- **THEN** it is classified `unknown`

---
### Requirement: Monthly statement import

A cloud scheduled task SHALL run on the 10th of every month at 10:00 Asia/Taipei. It SHALL read the statements from the last 45 days in the Gmail label 🧾 帳單對帳單 for 兆豐, 台北富邦, 樂天, 將來, 玉山, 中信 bank accounts (not the CTBC card) and 富邦證券, run `extract` and `check`, and execute the generated SQL through the Supabase connector. It SHALL NOT open the 元大證券 statement addressed to another person, and SHALL NOT run UPDATE, DELETE or DDL statements. It SHALL email 阿康 a report listing each account's check result, rows inserted, income, non-card spending, unknown rows, month-end net worth and the institutions with no statement (always including LINE Bank and 國泰). It SHALL record the 玉山 securities value from the monthly statement when one arrived, otherwise from the latest trade notice holdings and month-end closing prices; the 玉山 deposit balance from a statement when one arrived, otherwise from the last stored balance plus the daily account notices; and the 中信 loan balance from its repayment schedule, and SHALL mark these as estimates in the report. It SHALL NOT import the 中信 NTD deposit account, which is the couple's shared account. Statement files and page images SHALL stay outside the repository and SHALL NOT be committed.

#### Scenario: Statements already imported

- **WHEN** the task runs and every statement in the window is already in the tables
- **THEN** it inserts no rows and the report says every account was already imported

#### Scenario: No 玉山 statement this month

- **WHEN** no 玉山 statement arrived but trade notices did
- **THEN** a `securities` balance for `esun` is inserted from the holdings and closing prices, and the report says it is an estimate

#### Scenario: One bank changes its layout

- **WHEN** the 台北富邦 statement fails the check and the others pass
- **THEN** the others are inserted, 台北富邦 is reported with ⛔ and not inserted

---
### Requirement: Backfill from 2026-08

The statements received from 2026-08 to 2026-11 SHALL be imported once by hand through the same `extract` and `check` steps, including the latest available balances of 玉山 (2026-07) and the 中信 bank account (statement 11510).

#### Scenario: November backfill

- **WHEN** the backfill has run
- **THEN** `dating_map_bank_tx` has 11 `mega` rows with statement month 2026-11 summing to 48,900, and `dating_map_bank_balances` has a `mega` deposit balance of 49,900 and a `rakuten` loan balance of 150,000 as of 2026-11-30

---
### Requirement: Bank money box in the ledger review

The ledger monthly review SHALL show a box titled 🏦 阿康的錢 for the selected month when that month has bank transactions or a computable net worth. The box SHALL show: income total with a per-kind breakdown; non-card spending total (rows with `flow` `expense`) with a per-kind breakdown; the `unknown` rows of that month listed with date, institution, memo and amount, shown only when there are any; month-end net worth equal to deposits plus securities minus loans, using for each account its latest balance with `as_of` on or before the month end and naming accounts whose balance comes from an earlier month; the change against the previous month's net worth; a net worth line for up to the last 12 months when at least 2 months have a net worth; a note that LINE Bank, 國泰, the 連加 wallet and the shared 中信 account are not included, and a note that the 玉山 balances and the 中信 loan may be estimates. When the bank tables cannot be read, the box SHALL say the bank data could not be loaded while the rest of the review still shows. The box SHALL refresh when `dating_map_sync` reports either bank table.

#### Scenario: November 2026 review

- **WHEN** the review for 2026-11 is opened after the backfill
- **THEN** the box shows salary 40,000 in income, bills 1,100 in non-card spending, and three unknown rows from 兆豐

#### Scenario: Carried-forward balance

- **WHEN** the review for 2026-11 is opened and the latest 玉山 balance is 60,000 as of 2026-07-31
- **THEN** net worth includes 60,000 for 玉山 and the box marks 玉山 as carried from July

#### Scenario: Month with no bank data

- **WHEN** the review is opened for a month before any bank balance or transaction exists
- **THEN** no 🏦 box appears

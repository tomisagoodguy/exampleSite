## Context

阿康的個人卡（國泰、台北富邦）消費目前由雲端排程 `trig_01JMQUx7oXVam1qtuQcC4n81` 每月 1 號讀 Gmail 通知信、寫進 claude.ai 月報網頁（artifact `03e9a5c3-9bd9-43c0-83fa-f16b7efa9501`）。公帳 `dating_map_ledger` 只記兩人共同的錢，`ledger.ts` 的 `contributions()` 已能算出每人「入金＋自己付」。破關地圖的資料表一律只開放帶密碼的 SELECT（`dating_map_request_authorized()`），寫入走 RPC 或被擋，變動靠 statement trigger 寫 `dating_map_sync`，前端 `index.ts` `setupRealtime` 依表名決定重讀哪些資料。

## Goals / Non-Goals

**Goals:**

- 個人卡消費存在破關地圖的 Supabase 專案 `ugjqncbaaeghujjpkvnv`，跟公帳同一個地方
- 公帳回顧能看出阿康當月總流出＝個人卡＋實際掏進公帳的錢
- 每月自動匯入，重複匯入不會多算

**Non-Goals:**

- 網頁上新增／修改個人卡消費的表單
- 現金、發票載具、銀行轉帳
- 寶寶的個人卡、只有阿康看得到的權限
- 把公帳支出對半分給阿康

## Decisions

### 獨立資料表而不是放進公帳流水

個人卡消費另開 `dating_map_personal_spend`，不塞進 `dating_map_ledger` 加一種 `kind`。公帳流水的餘額、核對、預算、飲料、CSV、改帳紀錄全都假設每列是共同的錢，混進去每個計算都要加排除條件，漏一個就算錯公帳。替代方案「`method = 'personal'`」因此不採用。

### 只由排程寫入，不開 RPC

寫入只來自雲端排程用 Supabase 連接器（服務端權限）執行 SQL，`ON CONFLICT (card, spent_on, auth_time, amount) DO NOTHING`。不建前端寫入 RPC，也不給 anon 寫入 policy：沒有網頁表單的需求，少一個能被密碼持有者改動的入口。

### 分類用英文代號、前端對照中文

`category` 存 `food` / `transport` / `daily` / `clothes` / `sport` / `bills` / `subscription` / `other`，加 CHECK 約束；前端用 `data.ts` 新增的 `PERSONAL_SPEND_CATEGORY` 對照成 吃／交通／日用採買／衣服／運動休閒／繳費／娛樂訂閱／其他 與顏色。卡別存 `cathay` / `fubon`。與破關地圖其他表用英文 key 的慣例一致。

### 流出計算重用 contributions 的規則

阿康掏進公帳的錢＝當月 `paid_by = '阿康'` 的 `deposit` 合計＋當月阿康 `method = 'own'` 的支出合計（與 `contributions()` 的 deposit／self 同一定義，但限在單月）。新函式 `monthOutflow(entries, personal, month)` 回傳 `{ personal, byCategory, shared, total, sharedExpenses }`，`sharedExpenses` 用回顧既有的當月支出合計（含自己付）。

### 回顧卡片放在「🤝 誰出了多少」之前

`reviewHTML` 的 parts 在 `🤝 誰出了多少` 之前插入 `💳 阿康這個月流出多少`；卡片內容：大字總流出、一行「個人卡 $X＋掏進公帳 $Y」、個人卡分類橫條（沿用 `.adv-ledger-bar` 樣式與 `--cat-color`）、一行「公帳這個月兩人共花 $Z」。回顧沒有公帳紀錄、只有個人卡時，空狀態分支也要顯示這張卡。

### 同步沿用 dating_map_sync

新表加 `dating_map_touch_sync` statement trigger（INSERT／UPDATE／DELETE），前端 `setupRealtime` 把 `dating_map_personal_spend` 加進「只重讀公帳」的表名清單，並在 `loadLedger` 旁新增 `loadPersonalSpend`。

## Implementation Contract

- **資料**：`dating_map_personal_spend(id bigint generated always as identity primary key, spent_on date not null, auth_time text not null, card text not null check in ('cathay','fubon'), merchant text not null, category text not null check in (8 個代號), amount integer not null, created_at timestamptz default now(), unique(card, spent_on, auth_time, amount))`；RLS 開啟，唯一 policy 為 SELECT `using ((select dating_map_request_authorized()))`。
- **前端讀取**：`supabase.ts` `fetchPersonalSpend(): Promise<PersonalSpend[]>`，分頁讀完（同 `fetchLedger`），失敗時 throw，由呼叫端顯示錯誤、公帳其他部分照常顯示。
- **畫面**：回顧選到有資料的月份時出現 💳 卡片，數字符合 spec 的 2026-11 例子；沒資料的月份不出現。
- **匯入**：排程 prompt 新增「寫入 Supabase」一節（專案 `ugjqncbaaeghujjpkvnv`、欄位對照、`ON CONFLICT DO NOTHING`、回報實際新增筆數）；連接器加 Supabase。2026-11 的 36 筆一次補入，`count=36`、`sum=13789`。
- **驗收**：`yarn build` 成功、tsc 無錯、Playwright 以假資料開公帳回顧 2026-11 看到正確數字（桌面與 390px）。
- **範圍外**：網頁寫入、其他支付來源、權限分隔、月報 artifact 的版面。

## Risks / Trade-offs

- [同日同卡同金額同分鐘的兩筆會被當成重複] → 授權時間記到分鐘，實際發生機率低；排程回報實際新增筆數，與信件筆數不符時會看得到
- [排程拿到 Supabase 服務端權限，能寫任何表] → prompt 限定只能 INSERT 這一張表，回報執行的 SQL；這是使用者自己的專案
- [寶寶看得到阿康的個人消費] → 使用者已確認沒關係

## Migration Plan

1. 套用 migration（建表、policy、trigger），不含 DROP
2. 補 2026-11 資料並以 SQL 驗證筆數與合計
3. 部署前端（push 到 main）
4. 更新排程 prompt 與連接器
回滾：前端 revert 即不顯示；表可保留不影響公帳。刪表需另存 DROP SQL 由使用者手動執行。

## Open Questions

（無）

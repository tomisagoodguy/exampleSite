## 1. 資料庫

- [x] 1.1 Personal card spending table：以 Supabase migration 在專案 `ugjqncbaaeghujjpkvnv` 建立 `dating_map_personal_spend`（獨立資料表而不是放進公帳流水；分類用英文代號、前端對照中文的 CHECK 約束；`unique(card, spent_on, auth_time, amount)`），開 RLS、只建帶 `dating_map_request_authorized()` 的 SELECT policy（只由排程寫入，不開 RPC），並加 `dating_map_touch_sync` 的 INSERT／UPDATE／DELETE statement trigger（同步沿用 dating_map_sync）。驗證：SQL 查 `pg_policies` 只有一條 SELECT、`information_schema.triggers` 有三筆；用 publishable key 不帶密碼 `select` 回 `[]`，嘗試 insert 回錯誤
- [x] 1.2 Monthly import of personal card spending 的首次補資料：把 2026-11 的 36 筆（國泰 35、富邦 1）用 `ON CONFLICT DO NOTHING` 寫入，再執行同一段 SQL 一次。驗證：`select count(*), sum(amount)` 兩次都是 36 與 13789 [after: 1.1]

## 2. 前端

- [x] 2.1 前端讀得到個人卡資料並即時同步：`src/shared/types.ts` 新增 `PersonalSpend` 型別、`data.ts` 新增 `PERSONAL_SPEND_CATEGORY`（8 個代號的中文、emoji、顏色）、`supabase.ts` 新增分頁讀完的 `fetchPersonalSpend()`（失敗 throw）、`index.ts` 新增 `loadPersonalSpend` 並在 `setupRealtime` 把 `dating_map_personal_spend` 加進只重讀公帳的表名。驗證：CLAUDE.md 的 tsc 指令無錯、`yarn build` 成功 [after: 1.1]
- [x] 2.2 Monthly cash outflow card in the ledger review：`ledger.ts` 新增 `monthOutflow`（流出計算重用 contributions 的規則：阿康當月入金＋自己付），`renderLedger` 接收個人卡資料，`reviewHTML` 依「回顧卡片放在「🤝 誰出了多少」之前」插入 💳 阿康這個月流出多少（總流出、個人卡＋掏進公帳、分類橫條、公帳兩人共花），只有個人卡沒有公帳紀錄的月份也顯示，兩者都沒有就不顯示。驗證：Playwright 以假資料（spec 的 2026-11 例子）開桌面與 390px 公帳回顧，看到 23,849／13,789／10,060／9,000，另一個空月份沒有 💳 卡，截圖檢查日夜兩種主題文字可讀 [after: 2.1]

## 3. 排程與文件

- [x] 3.1 Monthly import of personal card spending 自動化：更新雲端排程 `trig_01JMQUx7oXVam1qtuQcC4n81` 的 prompt，加上「寫入 Supabase `dating_map_personal_spend`」一節（只准 INSERT 這張表、卡別與分類代號對照、`ON CONFLICT DO NOTHING`、回報實際新增筆數），連接器加 Supabase。驗證：RemoteTrigger `get` 看到新 prompt 與兩個連接器；手動 `run` 一次，執行紀錄顯示 2026-11 已存在而略過、沒有新增列 [after: 1.2]
- [x] 3.2 CLAUDE.md 公帳章節補上 `dating_map_personal_spend` 的用途、只由排程寫入、💳 回顧卡的計算規則與排程 ID。驗證：重讀該段落，內容與 design 一致 [after: 2.2, 3.1]

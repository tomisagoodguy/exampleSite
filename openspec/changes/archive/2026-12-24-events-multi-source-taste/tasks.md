## 1. 資料庫（`adventure-map`）

- [x] 1.1 建立 `supabase/sql/dating_map_event_sources_taste.sql`（放寬 `source`、加 `tags`／`dedup_key`、重建 `dating_map_upsert_events` 加 `p_prune`、`dating_map_event_signals` 表與 RPC、`dating_map_event_taste` view），對應 Requirement: 多來源同步與跨來源去重、活動反應紀錄、活動口味排序、Decision 1、Decision 3。驗證：在本機 Postgres 16 以 stub 角色與函式套用，測過 upsert／prune、tag 過濾、curated prune 被擋、反應覆寫、口味 view 數值。
- [x] 1.2 在 `adventure-map` 套用 SQL，並跑 `get_advisors` 確認沒有新的安全警告。驗證：2026-12-13 套用成功；新 RPC 只有跟既有驗密碼 RPC 同類的 SECURITY DEFINER 提示。

## 2. LINE Webhook

- [x] 2.1 新增 `event-sources.ts`（觀光署 JSON zip、新北 CSV、tag、去重），更新 `events.ts`（多來源同步、口味排序、探索格、卡片按鈕、`reactToEvent`）、`index.ts`（`evr:` postback、同步回報）、`wish.ts`（匯出 `ensureLike`），對應 Decision 1、2、4、5。驗證：`deno check index.ts` 通過；解析器用假資料測地址、地區、室內外、tag 與去重。
- [x] 2.2 部署 `line-webhook` 到 `zvomerdcsxvuymnpuvxk`（`verify_jwt: false`，在 1.2 之後），手動呼叫一次 `/events-sync` 看 `bySource` 三個來源都有筆數。驗證：2026-12-13 部署 v48（釘在分支 commit `bea8b14`），第一次同步 iculture 109、tourism 23、ntpc 3，跨來源去重 4 筆。

## 3. 網頁

- [x] 3.1 `supabase.ts` 加 `recordEventSignal`、`EventEntry.source` 放寬，`index.ts`「➕ 收進願望」記 `want`，對應 Requirement: 活動反應紀錄。
- [x] 3.2 `yarn build` 更新 `static/` 打包檔（開發環境沒有 pwsh 與套件，留給本機）。（2026-12-24 完成：打包檔已隨後續版本更新，正式站與 repo 雜湊一致）

## 4. 文件

- [x] 4.1 更新 `CLAUDE.md` 🎪 段落（來源、去重、tag、反應、口味 view、LINE 按鈕）與最後更新日期。

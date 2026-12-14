## 1. 資料庫

- [x] 1.1 `supabase/sql/dating_map_both_want.sql`：表 `dating_map_outing_matches`、RPC `dating_map_outing_match`
- [ ] 1.2 套用 SQL 後驗證：錯誤密碼被拒、同一條第二次呼叫不再回對方

## 2. LINE webhook

- [x] 2.1 `cards.ts` `matchMessage`、`index.ts` `notifyMatches`（按 ❤️／📌 後呼叫）
- [x] 2.2 「我的收藏」列出對方收藏的、兩人都收藏的標出來（`daily.ts` `savedPicks`）
- [x] 2.3 `deno check` 通過、測試全過
- [ ] 2.4 部署後 LINE 實測：兩人對同一條按 ❤️，各收到一則「💞 你們都想去」；打「我的收藏」看到對方的 [after: 1.2]

## 3. 文件

- [x] 3.1 `CLAUDE.md` 每日去哪玩推播段落補配對與收藏

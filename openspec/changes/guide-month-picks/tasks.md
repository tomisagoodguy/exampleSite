## 1. 共用月份規則

- [x] 1.1 依「月份規則搬到 line-webhook 共用模組」完成 Requirement: Shared month rules：新增不 import 任何東西的 `supabase/functions/line-webhook/month-rules.ts`（`monthRange`、`seasonOfMonth`、泛型 `monthSections`），`src/apps/adventure-map/guide-timeline.ts` 改成轉出它們，網頁月份列與分組行為不變。驗證：`npx -y tsx scripts/check-guide-timeline.ts` 全部通過、期望值不改；tsc（CLAUDE.md 指定入口）無錯誤

## 2. 首選挑選邏輯

- [x] 2.1 [after: 1.1] 依「首選依層級再依分數排序且結果確定」與「同一組最多兩條保留多樣性」完成 Requirement: Month pick selection 與 Requirement: Section diversity cap：新增 `supabase/functions/line-webhook/month-picks.ts` 的 `monthPicks`，同 `trip_key` 合併成一個單位、依層級→`candidateScore(…, 'far', ctx)`→代表 id 排序、同組最多 2 條再補滿。驗證：`month_picks_test.ts` 涵蓋 tier beats score、同輸入同結果、多日算一條、聖誕不佔滿、只有一組時放寬，`npx -y deno test --no-lock --node-modules-dir=none --allow-env month_picks_test.ts` 通過
- [x] 2.2 [after: 2.1] 依「排除被嫌棄與已去過的路線」完成 Requirement: Excluded routes：👎 站、無座標、全去過的單位不列，節慶層用 `seasonalRevisit` 判斷去年去過可再推。驗證：`month_picks_test.ts` 加 3 個對應案例（含 2026-02-10 去過、2027 櫻花季可再推）並通過
- [x] 2.3 [after: 2.1] 依「排序情境用該月代表日」完成 Requirement: Ranking context for the month：`monthPickDate` 本月回今天、其他月份回該月第一天；不帶 `recent`；ctx 缺喜好或收藏時照常回傳。驗證：`month_picks_test.ts` 測 2026-12-24 選 3 月得 2027-03-01、空 ctx 仍有結果並通過

## 3. 網頁「🌟 這個月先去」

- [x] 3.1 [after: 2.3] 完成 Requirement: Web month picks block：`pairtaste.ts` 新增以代表日建立 `RankingContext` 的函式，`ui.ts` `renderGuideFilterBar` 在月份摘要下方畫首選（候選是篩選前全部懶人包；全年、搜尋中、我的收藏、0 條時不畫），點卡片走 `focusGuideFromOutside` 清篩選、捲動、展開；`list.css` 用 `--adv-*` token。驗證：`yarn build` 成功且 `grep -l 'adventure-map.bundle.js' static/assets/*.js` 無輸出；Playwright 假資料在 390px 與 1280px、白天與夜晚截圖看得到區塊，切「⛰️ 山」後首選不變，點卡片後該路線展開；用 `performance.now()` 量一次首選計算時間並記在 PR 說明

## 4. LINE 指令

- [x] 4.1 [after: 2.3] 依「LINE 用整句指令與精簡卡片」完成 Requirement: LINE month picks command：`parse.ts` 新增 `month_picks`（`這個月去哪`、`這個月去哪玩`、`本月首選`、`每月首選`、`N月去哪`、`N月去哪玩`，N 為 1–12），`這個月` 仍是記帳月報；`index.ts` 讀懶人包（`fetchGuides` mode `all`）、節慶、喜好、收藏組 ctx 後呼叫 `monthPicks`；`cards.ts` `monthPicksMessage` 回 carousel 與上／下個月 Quick Reply，0 條回文字；`menu.ts` 加「🌟 這個月先去」。驗證：`month_picks_test.ts` 加 parse 表格案例（含 `13月去哪`、`這個月`）與卡片大小檢查；`menu_test.ts`、`sync_test.ts` 通過；`deno check` 通過

## 5. 部署與文件

- [ ] 5.1 [after: 3.1, 4.1] push 後以新的完整 commit SHA 用一行 import 方式重新部署 line-webhook，並在 `.claude/rules/adventure-map-data.md` 懶人包段落補一條「🌟 這個月先去」說明（規則在 `month-picks.ts`、LINE 指令、不推播）。驗證：部署前對一行檔跑 `deno check`；LINE 打 `本月首選` 回的 3 條與網頁 12 月區塊一致

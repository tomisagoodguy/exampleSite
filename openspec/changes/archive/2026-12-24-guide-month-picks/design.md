## Context

- 懶人包分頁的月份時間軸由 `src/apps/adventure-map/guide-timeline.ts` 的 `guideMonthSections` 分組：節慶（節慶實際日期與月份重疊，不看 `lead_days`）→ 當季（`seasons` 含該月季節）→ 全年皆宜（`seasons` 為空）。規格在 `openspec/specs/guide-month-timeline/spec.md`。這支只在網頁，型別依賴網頁 `supabase.ts` 的 `Guide`，LINE 拿不到。
- 排序分數只有一份：`supabase/functions/line-webhook/ranking.ts` 的 `candidateScore`（兩人口味、想做清單、節慶、收藏、🔥／💸、去過比例、距離、最近推過）。網頁 `pairtaste.ts` `rankGuides` 與 LINE `suggest.ts` 都用它，但都是「加權隨機抽一條」或「依今天排序」，沒有按月份挑首選。
- 2026-12-24 實測：880 條懶人包，節慶 109、當季 65、全年皆宜 706；以 `trip_key` 合併後 846 個單位。
- LINE `這個月` 已是記帳月報指令（`parse.ts` `COMMANDS`），新指令不能用這三個字整句。

## Goals / Non-Goals

**Goals:**

- 任一月份都能算出最多 3 條首選，網頁與 LINE 同一天、同一個月份看到同樣的 3 條。
- 月份歸屬規則只有一份，時間軸分組與首選共用。
- 不改資料表、不新增 RPC、不推播。

**Non-Goals:**

- 不做「本月首選」的定期推播或排程（使用者要求不增加推播）。
- 不查天氣、不查 Google 營業時間：首選是提前規劃用，月份可能在幾個月後；當天狀況交給既有的去哪玩、健檢、出發前檢查。
- 不改時間軸原本的三組分法與月份列行為（`guide-month-timeline` 規格不動）。
- 不新增手動「釘選這個月首選」的功能。

## Decisions

### 月份規則搬到 line-webhook 共用模組

把 `guide-timeline.ts` 裡與畫面無關的部分（`monthRange`、`SEASON_BY_MONTH`、節慶與月份重疊判斷、`guideMonthSections` 的分組邏輯）搬到 `supabase/functions/line-webhook/month-rules.ts`，改用泛型（只要求 `id`、`trip_key`、`seasons`、`occasions` 欄位），不 import 任何東西。`src/apps/adventure-map/guide-timeline.ts` 改成轉出這些函式，`ui.ts` 與 `scripts/check-guide-timeline.ts` 不用改 import。

替代方案：在 `month-picks.ts` 另寫一份月份判斷 → 兩份規則會分岔（例如跨年節慶），違反「單一事實來源」，不採用。

### 首選依層級再依分數排序且結果確定

每個單位（單日懶人包，或同 `trip_key` 整趟）先決定層級：節慶 0、當季 1、全年皆宜 2，與時間軸分組相同（有標節慶但該月沒有重疊日期的不進候選）。同層用 `candidateScore(candidate, 'far', ctx)` 由高到低，同分依單位代表 id（整趟取 `sort_order` 最小那天的 id）由小到大。不用 `weightedKey` 隨機，因為網頁與 LINE 要一致、重新整理也不跳。

用 `'far'`：首選是提前規劃，多日旅行與外縣市不應被距離扣分壓到最後。

替代方案：直接用 `rankGuides` 的分數（今天日期算） → 選幾個月後的月份時季節口味情境錯，也會把節慶期間外的路線加分算錯，不採用。

### 同一組最多兩條保留多樣性

依排序貪婪地取，同一個分組（同一個節慶、當季、全年皆宜各算一組）已取 2 條就先跳過；全部看完還不足 3 條，再從跳過的依原順序補滿。避免 12 月 3 條全是聖誕。

### 排除被嫌棄與已去過的路線

- 任一站有人 👎（`reactions.ts` `nopedStops` 非空）→ 不列。
- `toCandidate` 回 null（沒有任何座標）→ 不列。
- 全部站都去過（`doneShare === 1`）→ 不列；但節慶層的單位若 `seasonalRevisit(places, windowStart)` 為真（windowStart＝該節慶列的 `start_date − lead_days`）則視為可再去，`doneShare` 以 0 計。

### 排序情境用該月代表日

`RankingContext` 的季節／平假日情境與 `thrifty` 以「代表日」計算：選的是本月用今天，其他月份用 `monthRange` 的第一天。`recent`（最近推過扣分）不帶，首選不因為剛推過而變動。網頁由 `pairtaste.ts` 新增一支以代表日建立 ctx 的函式（沿用 `rankGuides` 的 `peopleOn`、`DETECTIVE_PERSON`、`saved`），LINE 由 `suggest.ts` 現有的 `fetchTaste`／`fetchThrifty`／`fetchAllPersonTaste`／`fetchTasteContext`／`pairContext`／`fetchSavedPlaces` 組成。

### LINE 用整句指令與精簡卡片

指令（整句相符）：`這個月去哪`、`這個月去哪玩`、`本月首選`、`每月首選`、`N月去哪`、`N月去哪玩`（N 為 1–12 的阿拉伯數字）。`parse.ts` 新增型別 `month_picks`（帶 `month`，本月指令以台北今天的月份填入）。卡片是新的 `cards.ts` `monthPicksMessage`：最多 3 張 bubble 的 carousel，每張有層級標籤（例如「🎄 聖誕限定」「❄️ 冬天也適合」「🌿 全年皆宜」）、標題、摘要、理由標籤（📝 想做清單／💞 合你們口味／📌 收藏過／🔥 超想去／🧳 N 天）與既有的「📖 詳細」按鈕；訊息附 Quick Reply「上個月／下個月」。不查天氣與營業時間，所以不消耗 Google 配額。

替代方案：沿用 `plansMessage` → 需要天氣、營業時間、日期的完整 `Plan`，不適合幾個月後的月份，不採用。

## Implementation Contract

**行為**

- 網頁懶人包分頁選了 1–12 月任一月份、沒有搜尋字、沒開「📌 我的收藏」時，月份摘要下方出現「🌟 這個月先去」，列出 0–3 張小卡；0 張時整塊不顯示。點小卡＝清掉篩選、捲到該路線並展開（同節慶卡片點路線的既有行為 `focusGuideFromOutside`）。
- 網頁的首選候選是「搜尋與篩選前」的全部懶人包，不受季節／場景／天數等篩選影響，三條在篩選切換時不變。
- LINE 打上述指令回 1 則 carousel（0 條時回一句「N 月還找不到適合的路線」加 Quick Reply）。

**介面**

- `month-rules.ts`：`monthRange(month, today)`、`seasonOfMonth(month)`、`monthSections<G>(guides, occasions, month, today)`（回分組含 `key`、`kind`、`label`、`emoji`、`badge`、`guides`，排序同現行 `guideMonthSections`）。
- `month-picks.ts`：`monthPicks(input: { guides: GuideRow[]; occasions: OccasionRow[]; month: number; today: string; ctx?: RankingContext }): MonthPick[]`，`MonthPick = { id: number; guides: GuideRow[]; tier: 'occasion' | 'season' | 'all-year'; sectionKey: string; label: string; emoji: string; score: number; reasons: string[] }`；`monthPickDate(month, today): string` 回代表日。
- `parse.ts`：`{ type: 'month_picks'; month: number }`。
- `menu.ts`：在「🗺️ 去哪玩」組加「🌟 這個月先去」（text `這個月去哪`，`web: true` 只在 `WEB_ASK_TYPES` 含 `month_picks` 時設）。

**失敗模式**

- 讀不到節慶表：節慶層為空，其餘照算（與時間軸行為一致：有標節慶的路線不 fallback）。
- 讀不到喜好或收藏：ctx 對應欄位為空，分數只剩想做清單、去過、反應等，不報錯。
- LINE 讀懶人包失敗：回既有的錯誤文字格式，不吞錯。

**驗收**

- `npx -y deno test --no-lock --node-modules-dir=none --allow-env month_picks_test.ts`（在 `supabase/functions/line-webhook/`）全部通過，涵蓋 spec 的每個 scenario。
- `npx -y tsx scripts/check-guide-timeline.ts` 在搬移後仍全部通過。
- `yarn build` 成功，`grep -l 'adventure-map.bundle.js' static/assets/*.js` 沒有輸出。
- Playwright（假資料）在 390px 與 1280px 看得到「🌟 這個月先去」，點卡片會展開對應路線。
- `menu_test.ts`、`sync_test.ts` 通過。

**範圍**

- 包含：上述兩個新模組、網頁區塊與樣式、LINE 指令與卡片、選單一項、測試。
- 不包含：推播、排程、資料表、天氣與營業時間查詢、時間軸原本分組行為的任何改變。

## Risks / Trade-offs

- [首選幾乎固定，看久了沒新鮮感] → 分數裡的口味、想做清單、去過會隨使用變動；同組最多兩條保留多樣性。若仍嫌固定，之後可加「換一批」，不在本次範圍。
- [全年皆宜 706 條佔多數，沒有節慶的月份 3 條可能都來自全年皆宜] → 這是資料面的事實；層級排序保證有節慶或當季路線時一定排在前面。
- [網頁在每次 renderAll 都算首選的成本] → 單位數約 846（2026-12-24 實測），每個單位算一次 `toCandidate`＋`candidateScore`；預估在毫秒級但未量測，實作後用 `performance.now()` 量一次，超過 16ms 再改成只在月份或資料變動時重算。
- [搬移月份規則可能讓既有時間軸行為改變] → 先跑 `check-guide-timeline.ts` 當回歸檢查，搬移與新功能分成不同任務。

## Migration Plan

1. 先搬月份規則並讓網頁轉出（行為不變，跑既有檢查）。
2. 加 `month-picks.ts` 與測試。
3. 網頁區塊、LINE 指令卡片、選單。
4. push 後用新 commit SHA 重新部署 line-webhook（一行 import 的方式），部署前 `deno check`。
回滾：網頁 revert commit；LINE 用上一個 commit SHA 重新部署。沒有資料要遷移。

## Open Questions

（無）

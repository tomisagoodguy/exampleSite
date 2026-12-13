## Context

分數函式（`guideFeatures`、`pairGuideTaste`、`contextWeights`）本來只在 LINE 的 `taste.ts`，網頁只有偵探卡的摘要。

## Decisions

- **網頁直接 import LINE 的 `taste.ts`／`revisit.ts`**：兩個檔都沒有執行期 import（`taste.ts` 對 `suggest.ts` 只有型別），Vite 打包得進去。好處是算分同一份程式，不用兩邊同步。代價是網頁依賴 `supabase/functions` 路徑。
- **喜好分數只做加減分**：規劃器權重 0.8（與當季加分同級），不蓋過季節與預算；LINE 端不動。
- **回訪判斷看最近一次去過日期**：`visit_date`、`visits`、`updated_at` 取最晚。查不到日期的當作最近去過（保守，寧可不推）。`updated_at` 在編輯地點時也會更新，所以偶爾會讓一條路線晚一年才回來，這是可接受的誤差。
- **回訪期間開始日**用該節慶推薦期間的開始日（`start_date − lead_days`），多個節慶取最早；今年期間內已經去過就不再推。
- **`ActiveOccasions extends Set<string>`** 帶 `starts`，`toCandidates`、`resolveCandidates`、`rain.ts` 等呼叫端的簽名不用改。
- **懶人包分頁排序在前端算**：兩人喜好 5 分鐘快取，與偵探卡同一次讀取；多日旅行用各天平均、整趟相鄰。

## Risks

- 兩人線索還薄（12/13 才接上），排序與口味標籤在初期可能不準；排序提供開關可以關。
- 回訪規則在 LINE 重新部署前只在網頁生效。

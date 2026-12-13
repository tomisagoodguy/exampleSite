## 1. 共用邏輯

- [x] 1.1 `supabase/functions/line-webhook/revisit.ts`：`lastVisitDate`、`seasonalRevisit`
- [x] 1.2 `suggest.ts`：`Place` 加 `visit_date`／`updated_at` 並寫進 `GUIDE_SELECT`；`ActiveOccasions`（`starts`）；`toCandidates` 對標節慶且整條去過的路線套回訪規則
- [x] 1.3 `src/apps/adventure-map/pairtaste.ts`（轉接、`peopleOn`、`guideTasteScore`、`sortByTaste`）與 `supabase.ts` `fetchTasteBundle`

## 2. 網頁

- [x] 2.1 懶人包分頁：`ui.ts` 排序開關、「💞 合你們口味」標籤；`index.ts` 讀取並快取兩人喜好（偵探卡共用同一次讀取）
- [x] 2.2 長假規劃器：`tripplanner.ts` 加喜好分數與回訪規則；`index.ts` 傳入 `taste`
- [x] 2.3 `yarn build` 重新打包 `static/`

## 3. 驗證與部署

- [x] 3.1 `scripts/check-taste-everywhere.ts`、`check-occasions.ts`、`check-outing-variety.ts` 全過
- [ ] 3.2 部署 `line-webhook`（舊專案 `zvomerdcsxvuymnpuvxk`），LINE 實測：一條去年去過的花季路線在期間內出現 [after: 3.1]
- [ ] 3.3 網頁實測：懶人包分頁出現「💞 適合我們」開關與標籤、長假規劃器理由出現「💞 合你們口味」[after: 2.3]

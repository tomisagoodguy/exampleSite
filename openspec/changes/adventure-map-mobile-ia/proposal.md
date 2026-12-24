## Summary

把破關地圖手機版從「7 個子分頁＋玩／記帳兩層底部列」重整為 4 個主分頁（🧭 探索／🗳️ 計畫／📸 回憶／💰 記帳），探索分頁開場先給「今天推薦」，願望清單改成「我們挑過的在前、其餘用搜尋／快速篩選／地圖找」。

## Motivation

願望清單已有 3,459 筆 idea（2026-12-24 SQL 實測），其中 2,351 筆是近 30 天匯入；真正有人表態的只有 23 筆（按讚 10、備註寫寶寶 13、表情投票 0），去過 26 筆、定案 2 筆。資料量長得比使用量快一百多倍，手機上的問題是：

- 手機底部列兩層、玩的子分頁 7 個（願望、提案、行程、懶人包、成就、旅行、活動），390px 寬已經沒有空間再加
- 打開後要先選分頁、再選分組、再展開地區才看到地點；「這次去哪」這個最常見的問題沒有直接入口
- 懶人包頂部同時疊了節慶卡、偏好偵探、回饋、小幫手；成就分頁疊了雷達、點亮台灣、成就牆，第一次看不知道從哪開始
- 713 筆沒有座標，現有「🗺️ 地圖選」只能選縣市，看不到點位分布

手機稽核（Playwright、390×844、接近真實筆數的假資料）量到：找「台北下雨可去、寶寶想去」要點 5 下再逐列掃 88 列；每個分頁頂端重複 Hero＋橫幅約 335px；篩選列佔 4 層；開場的行程頁要滑到第 4 屏才看到這週定案的行程。完整基準在 design.md「改版前基準」。

## Proposed Solution

1. **4 個主分頁**：手機底部列改成單層 4 顆；分頁內用頂部分段切換子畫面
   - 🧭 探索：推薦｜願望清單｜懶人包｜活動
   - 🗳️ 計畫：提案｜行程（沿用現有卡片與操作）
   - 📸 回憶：成就｜旅行（雷達、點亮台灣收在成就裡，維持現狀）
   - 💰 記帳：公帳（「＋ 記一筆」改成浮動按鈕）
2. **今天推薦**：探索分頁預設子畫面，列出最多 5 個地點（另附一張「這個月的懶人包」入口卡），依「兩人表態、寶寶要去、季節／節慶、今天天氣（下雨推室內）、近期新加入」計分，每張卡一鍵「提案」或「不要」
3. **願望清單重排**：最上面「💕 我們挑過的」（按讚、🔥、備註有寶寶），下面才是全部；全部清單不再預設逐區展開，改以搜尋框＋快速篩選標籤（附近、下雨可去、寶寶要去、新加入）為主要入口
4. **地點地圖**：願望清單多一個「地圖」切換，用 Leaflet markercluster 顯示有座標的地點，點聚合放大、點地點開卡片；分包按需載入
5. **精簡標題列**：完整 Hero 與橫幅只留在推薦畫面，其他畫面改成一列標題＋可橫捲的動作按鈕（稽核量到每頁重複佔約 335px）
6. **篩選列收斂**：手機只留搜尋框＋快速篩選一列，分類／地區／屬性收進「⚙️ 篩選」底部面板；清單列標出誰按讚、是否室內
7. **行程先列未來**：今天以後的行程排最前面，已去過的收進「📒 已去過」
8. **舊連結相容**：`?tab=idea|proposed|itinerary|guides|events|achievements|trips|ledger|explore` 全部對應到新的主分頁＋子畫面

## Non-Goals

- 桌面版版面（規劃看板、deskbar）不重排；桌面只需在新結構下照常運作，桌面重整等手機版驗證後另開 change
- 不刪除、不封存任何地點，不新增資料表或欄位；熱度全部從既有欄位（`liked_by`、`reactions`、`note`、`created_at`）在前端計算
- 不改 LINE bot 的推薦算法與推播內容；網頁推薦與 LINE 的 `suggest.ts` 各自獨立
- 不補座標（713 筆沒座標的照舊走補座標流程）

## Alternatives Considered

- **依時間自動冷藏沒表態的地點**：資料最早 2026-09-12，180 天門檻目前命中 0 筆，做了也沒效果；改用「挑過的在前」解決同一個問題
- **地圖鋪滿當首頁**：3,459 個點、713 筆無座標，首頁載 Leaflet 會拖慢首屏；改為願望清單內的切換，按需載入
- **只把子分頁塞進「更多」選單**：入口數沒變少，只是藏起來，找功能的成本不變

## Impact

- Affected specs: adventure-map-mobile-nav（新增）、adventure-map-today-picks（新增）、adventure-map-wishlist-browse（新增）
- Affected code:
  - Modified: layouts/adventure-map/list.html, src/apps/adventure-map/index.ts, src/apps/adventure-map/ui.ts, src/apps/adventure-map/styles/map.css, src/apps/adventure-map/rainplan.ts, src/apps/adventure-map/fly.ts, src/apps/adventure-map/supabase.ts, src/apps/adventure-map/occasions.ts, .claude/rules/adventure-map-ui.md
  - New: src/apps/adventure-map/today.ts, src/apps/adventure-map/placemap.ts, src/apps/adventure-map/heat.ts, scripts/check-heat.ts, scripts/check-today-picks.ts, scripts/check-tabs.ts, scripts/check-quickfilter.ts, scripts/mobile-ia-audit.py, src/apps/adventure-map/tabs.ts, src/apps/adventure-map/quickfilter.ts
  - Removed: none

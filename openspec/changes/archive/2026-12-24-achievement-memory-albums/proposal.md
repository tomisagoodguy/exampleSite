## Why

成就牆目前已能在每張已解鎖成就卡片顯示其成就照片與連結地點照片，但只能逐張瀏覽，無法依主題回顧，也沒有跨成就的完整回憶時間軸。新增相簿可重用既有照片與成就資料，讓回憶可依現在及未來的主題自動整理，並避免重複維護照片。

## What Changes

- 在成就區新增獨立的回憶相簿瀏覽，提供主題相簿及全部回憶時間軸。
- 主題相簿從已解鎖成就與其成就／地點照片來源動態彙整；新增主題時可沿用主題定義擴充。
- 全部回憶以到訪日或成就解鎖日排序；無日期的項目明確分組，不推測照片拍攝日期。
- 相簿重用現有照片燈箱和 captions，不複製照片檔案、不改變照片公開可讀的既有方式。

## Capabilities

### New Capabilities

- `achievement-memory-albums`: 依成就主題瀏覽照片相簿，並以到訪／解鎖日期回顧所有已解鎖成就照片。

### Modified Capabilities


## Impact

- 破關地圖成就 UI、照片彙整與相簿樣式，預期涉及 `src/apps/adventure-map/ui.ts`、`src/apps/adventure-map/index.ts`、`src/apps/adventure-map/photos.ts` 與成就樣式。
- 重用 `dating_map_achievements`、其地點連結、既有靜態照片資料夾與 captions；不新增 Supabase 表、RPC 或外部依賴。

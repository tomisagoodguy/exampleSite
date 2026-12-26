## Why

回憶照片現在是 repo 裡的公開檔案，只有阿康能在電腦上 commit 放照片，寶寶不能從手機上傳；照片會一直撐大 repo，而且不受進站密碼保護。改存到免費 10 GB、看照片不收流量費的 Cloudflare R2，兩個人就能直接在網頁上傳，照片也不受改版與重新部署影響。

## What Changes

- 行程分頁的地點卡片與已解鎖的成就卡片新增「📷 加照片」，手機可一次選多張；上傳前在手機上縮圖並去掉 EXIF（含 GPS）
- 照片檔改存私有 R2 bucket，由 Cloudflare Worker 核對現有的進站密碼後才放行上傳與讀取
- Supabase 新增照片紀錄表，只記照片掛在哪個地點或成就、說明、大小與上傳的人，不存圖檔
- 照片可改說明、換到別的地點或成就、刪除；刪除先進垃圾桶，30 天內可救回
- 刪掉地點或成就時照片保留，列在「沒有掛在任何地方」讓兩個人重新掛
- 照片總量達 9 GB 就停止上傳，避免超過 10 GB 免費額度
- 新增電腦端備份指令，把照片與紀錄增量存到本機
- 現有 24 張照片先複製到 R2，確認顯示正常後才從 repo 移除
- **BREAKING**：電腦收件匣 `photos-inbox/` 不再由 commit 自動處理，改成執行 `scripts/add-photos.py` 直接上傳到 R2

## Capabilities

### New Capabilities

- `memory-photo-upload`: 從網頁或電腦上傳回憶照片、受密碼保護的讀取、照片管理、垃圾桶、容量上限、備份與舊照片搬移

### Modified Capabilities

- `achievement-memory-albums`: 相簿的照片來源從 repo 的照片資料夾，改為掛在成就或地點上的照片紀錄

## Impact

- Affected specs: 新增 `memory-photo-upload`，修改 `achievement-memory-albums`
- 外部服務：Cloudflare 帳號（R2、Workers），需要使用者開通；Supabase 專案 `adventure-map`（`ugjqncbaaeghujjpkvnv`）新增一張表與數支 RPC
- Affected code:
  - New:
    - workers/photo-store/src/index.ts
    - workers/photo-store/src/rules.ts
    - workers/photo-store/wrangler.toml
    - supabase/sql/dating_map_photos.sql
    - src/apps/adventure-map/photo-upload.ts
    - scripts/check-photo-store.ts
    - scripts/check-photo-index.ts
    - scripts/backup-photos.py
    - scripts/migrate-photos.py
    - scripts/test_photo_scripts.py
  - Modified:
    - src/apps/adventure-map/photos.ts
    - src/apps/adventure-map/supabase.ts
    - src/apps/adventure-map/index.ts
    - src/apps/adventure-map/ui.ts
    - src/apps/adventure-map/styles
    - layouts/adventure-map/list.html
    - scripts/add-photos.py
    - .githooks/pre-commit
    - .gitignore
    - package.json
    - photos-inbox/README.md
    - .claude/rules/adventure-map-photos.md
  - Removed:
    - static/adventure-map/photos

---
paths:
  - "photos-inbox/**"
  - "static/adventure-map/photos/**"
  - "scripts/*photo*"
  - "workers/photo-store/**"
  - "supabase/sql/dating_map_photos.sql"
  - ".githooks/**"
  - "layouts/adventure-map/**"
  - "src/apps/adventure-map/photo*.ts"
---

# 破關地圖：回憶照片

> **paths-scoped**：只在碰到上面這些檔案時載入。2026-12-26 起照片改存 Cloudflare R2（change `adventure-map-photo-upload`），不再 commit 進 repo。

**組成**：圖檔在私有 R2 bucket `adventure-map-photos`（`<uuid>.jpg` 長邊 1600、`<uuid>.thumb.jpg` 長邊 400），紀錄在 Supabase `dating_map_photos`（SQL 在 `supabase/sql/dating_map_photos.sql`），中間是 Worker `workers/photo-store/`（網址在 `list.html` 的 `DATING_MAP_PHOTO_API` 與 `scripts/photo_store.py` 的 `PHOTO_API`，改網址兩邊一起改）。

**加照片**：網頁上行程卡片與已解鎖成就的「📷 加照片」；電腦用 `photos-inbox/<地點名稱>/` 加 `uv run scripts/add-photos.py`（說明在 `photos-inbox/README.md`），或 `uv run scripts/add-photos.py <地點 id 或 ach-成就 id> <照片…> --caption "說明"`。使用者請你放照片時用後者

- **照片掛在使用者放的那個地方**，不要依照片內容改掛別處；使用者點名「某成就放照片」就用 `ach-<成就 id>`，不要為了放照片去連或新增地點
- **不要把照片 commit 進 repo**：repo 公開。pre-commit 已不處理照片，收件匣除了 README 都 gitignore
- 照片只掛在行程地點或成就；地點、成就被刪時照片留著，列在回憶相簿「沒有掛在任何地方」（刻意不設外鍵，`target_name` 記原名稱）

**看照片**：`<img>` 不能帶密碼 header，所以網頁用密碼向 `POST /session` 換通行碼，附在圖片網址 `?t=`。通行碼對齊每週、有效 7–14 天，存在 localStorage `adv-photo-session`。圖片讀不到時 `photos.ts` `renewOnce` 每個通行碼只換一次，換了還是不行就顯示 🖼️ 佔位圖。懷疑通行碼外流：重設 `PHOTO_SIGNING_KEY`，舊的立刻失效

**刪除**：先進垃圾桶 30 天。滿 30 天的由 Worker 在有人進站換通行碼時於背景清（每次最多 20 張，先刪檔再刪紀錄）；到期由資料庫時鐘判斷（`dating_map_photo_usage` 的 `expired`）

**一次選多張**：`photo-manage.ts` `openPhotoPicker` 一起刪除、換地方或救回，入口是垃圾桶的「☑️ 一次救回多張」、回憶相簿的「☑️ 選取多張」（全部照片，刻意不給全選）和看照片畫面左上的「☑️ 選多張」（只有正在看的那一組，可全選）。`index.ts` `changePhotos` 一張一張呼叫 RPC，失敗就停，沒成功的留在視窗裡仍選著

**容量**：資料庫加總含垃圾桶超過 9,000,000,000 bytes 就拒收（免費 10 GB）；單張上限 1 MB、縮圖 200 KB，改上限要同時改 `rules.ts`、`photo-encode.ts`、`photo_store.py`

**iPhone Safari 的 canvas 輸出會自帶 EXIF 區段**，Worker 一律拒收含 APP1／APP13 的檔案，所以 `photo-encode.ts` `stripJpegMetadata` 上傳前要再剝一次，不要拿掉

**拍照時間**：`dating_map_photos.taken_at` 存當地時間、不帶時區。去除 EXIF 前先讀（網頁 `photo-encode.ts` `readTakenAt`、電腦 `photo_store.py` `read_taken_at`，兩邊規則一致），讀不到就留空，**不要拿上傳時間或檔案時間代替**。「全部回憶」優先用拍攝日期。2026-12-26 以前上傳的都沒有

**部署 Worker**：在 `workers/photo-store/` 跑 `npx wrangler deploy`（要先 `npx wrangler login`）。bucket 保持私有，不要開 r2.dev 或綁網域。免費方案每次請求 CPU 10 ms，實測 0.4 MB 照片中位數 4 ms；改 Worker 後用 `npx wrangler tail adventure-map-photos --format json` 看 `cpuTime`

**備份**：`uv run scripts/backup-photos.py [--out 資料夾]` 只下載本機沒有的，並存當天紀錄；本機檔案不刪，有失敗回傳 1。使用者 2026-12-26 決定不設自動排程，手動執行

**檢查**：`npx -y tsx scripts/check-photo-store.ts`（Worker）、`npx -y tsx scripts/check-photo-index.ts`（清單合併、縮圖）、`npx -y tsx scripts/check-achievement-memory-albums.ts`、`uv run scripts/test_photo_scripts.py`

**舊照片搬移期間**：`static/adventure-map/photos/` 的舊檔與 `list.html` 注入的 `DATING_MAP_PHOTOS` 還在，`photos.ts` `buildPhotoIndex` 遇到有 `legacy_path` 紀錄的就不顯示靜態檔。使用者驗收後才移除

## 1. 開通與後端

- [x] 1.1 使用者在 Cloudflare 開通 R2，確認是否要綁付款方式並決定是否接受，再完成 `wrangler login`；驗證：`npx wrangler r2 bucket list` 執行成功。使用者不接受條件時停止，不做後續任務
- [x] 1.2 完成照片紀錄表與 RPC，落實「照片檔存私有 R2，Supabase 只存紀錄」「照片紀錄不設外鍵並記下名稱」「容量上限由資料庫把關」與 Requirement: Stop uploads before the free storage limit；SQL 存於 `supabase/sql/dating_map_photos.sql`，不含 DROP，並加上同步 trigger；驗證：以 SQL 在會復原的交易中測試密碼錯誤、同一 uuid 重送、對象不存在、超過 9,000,000,000 bytes、29 天 23 小時與 30 天邊界，並實際打一次 REST RPC 確認沒帶密碼讀到空陣列
- [x] 1.3 完成 Worker 的純規則：一週對齊的通行碼簽章與到期、JPEG 與 EXIF 檢查、欄位與大小驗證，落實「看照片用一週有效的簽章通行碼」；先寫會失敗的 `scripts/check-photo-store.ts` 再實作 `workers/photo-store/src/rules.ts`；驗證：`npx -y tsx scripts/check-photo-store.ts` 通過，案例含竄改、過期、含 EXIF、非 JPEG、超過大小
- [x] 1.4 [after: 1.2, 1.3] 完成 Worker 三個端點，落實「Worker 每次都向 Supabase 核對密碼」「先存檔再寫紀錄，用上傳編號防重複」「垃圾桶在有人打開網頁時清理」與 Requirement: Protect photos with the site passphrase；驗證：`npx -y tsx scripts/check-photo-store.ts` 以假的 R2 與 Supabase 測過各狀態碼、寫紀錄失敗後重試、清理中斷後重跑，且通行碼無效時沒有讀取 R2
- [x] 1.5 [after: 1.1, 1.4] 建立私有 bucket、以隨機值設定 `PHOTO_SIGNING_KEY` 並部署 Worker；驗證：用 `curl` 確認錯誤密碼 401、無通行碼 403、正確上傳後可讀回，並以實際照片大小（約 0.4 MB）的檔案上傳，確認 CPU 未超過 10 ms，且接近 1 MB 上限的上傳沒有被中斷；測試照片從 R2 與資料表清掉

## 2. 網頁顯示與上傳

- [x] 2.1 [after: 1.5] 網頁能同時顯示 R2 與舊靜態照片且不重複，落實「照片清單獨立讀取，不併入首批資料」、Requirement: Show partner uploads automatically 與 Requirement: Keep photos independent of site deployments；通行碼過期只重換一次，Worker 連不上顯示佔位圖；驗證：先寫 `scripts/check-photo-index.ts` 測合併、`legacy_path`、垃圾桶與超過 1000 筆分頁，通過後跑 `npx -y tsx scripts/check-achievement-memory-albums.ts`、tsc、`yarn build`，再以 Playwright 封鎖 Worker 網址確認其他功能正常
- [x] 2.2 [after: 2.1] 地點與已解鎖成就卡片可用「📷 加照片」多選上傳，落實「上傳前在手機上縮圖並重新編碼」、Requirement: Upload photos from the website 與 Requirement: Remove location metadata and resize before storage；上傳程式做成按下才載入的分包；驗證：以 Playwright 上傳含 GPS 的直式與橫式照片，檢查輸出尺寸與 EXIF，並模擬第二張斷線後重試；截圖確認 390px 與桌面 ≥900px、白天與夜晚主題；tsc 與 `yarn build` 通過
- [x] 2.3 [after: 2.2] 照片可改說明、換地方、刪除，落實 Requirement: Manage photo captions and placement，說明維持顯示在照片下方；驗證：Playwright 實際操作三個動作並用 SQL 查詢核對紀錄，截圖確認 390px 與桌面 ≥900px、白天與夜晚主題
- [x] 2.4 [after: 2.3] 回憶相簿有「沒有掛在任何地方」與「🗑️ 垃圾桶」，落實 Requirement: Keep photos when their place or achievement is deleted 與 Requirement: Recover deleted photos for 30 days；主題相簿與時間軸維持 Requirement: Build theme albums from unlocked achievements 與 Requirement: Present all memories as a dated, deduplicated timeline；驗證：以測試地點走過刪地點、重新掛、刪照片、救回，並跑 `npx -y tsx scripts/check-achievement-memory-albums.ts`；截圖確認 390px 與桌面 ≥900px、白天與夜晚主題；測試資料清除

## 3. 電腦端工具與搬移

- [x] 3.1 [after: 1.5] 備份指令可增量下載照片並保存紀錄，落實「備份由電腦主動增量下載」與 Requirement: Back up photos to the computer；`photo-backups/` 加入 `.gitignore`；驗證：`scripts/test_photo_scripts.py` 測只抓缺少的檔案、不刪本機檔、下載失敗回非 0，並實跑一次
- [x] 3.2 [after: 3.1] 收件匣指令改為上傳到 R2，落實「電腦收件匣改為直接上傳」與 Requirement: Upload photos from the computer inbox；同一原檔重跑使用固定 uuid，pre-commit 只保留 bundle 檢查，`.gitignore` 忽略收件匣原圖；驗證：`uv run scripts/test_photo_scripts.py` 測部分失敗後重跑不重複，並以 `git status` 確認收件匣原圖不會被列入
- [x] 3.3 [after: 2.4, 3.2] 搬移 24 張舊照片，落實「舊照片分三階段搬移」與 Requirement: Migrate existing photos without losing them；驗證：`scripts/migrate-photos.py` 連跑兩次仍是 24 筆，下載回來的檔案與本機雜湊、說明、掛載對象全部一致，網頁沒有重複或缺少；若舊檔含 EXIF 則先移除該區段再比對上傳版本
- [x] 3.4 [after: 3.3] 上傳時先讀出拍照時間再去除拍攝資訊，存進 `dating_map_photos.taken_at`，網頁與電腦收件匣都支援，落實 Requirement: Remember when a photo was taken；「全部回憶」優先用拍攝日期；驗證：`scripts/check-photo-index.ts`、`check-photo-store.ts`、`check-achievement-memory-albums.ts`、`scripts/test_photo_scripts.py` 通過，並實際上傳一張含 GPS 的照片，確認拍照時間正確、存下的檔案沒有 EXIF，測試照片清除
- [x] 3.5 [after: 3.3] 一次選多張刪除、換地方、救回，落實 Requirement: Manage several photos at once；驗證：Playwright 走過多選刪除、換地方、救回與中途失敗後重試

## 4. 驗收與收尾

- [ ] 4.1 [after: 3.3] 使用者與寶寶各用自己的手機上傳一張照片，確認彼此看得到、舊照片都在，並在重新部署後再看一次；驗證：使用者明確回覆驗收通過
- [ ] 4.2 [after: 4.1] 移除 `static/adventure-map/photos`、`list.html` 的照片注入碼與 `photos.ts` 的舊來源支援，更新 `.claude/rules/adventure-map-photos.md` 與 `photos-inbox/README.md`；動手前先跑一次備份；驗證：備份含全部照片、`yarn build` 與 Hugo 建置通過、正式站 24 張舊照片仍可顯示，文件不再指示把照片 commit 進 repo
4.3 取消：使用者 2026-12-26 決定不設每週自動備份（手機裡都有原檔），要備份時手動執行 `scripts/backup-photos.py`

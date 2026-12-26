## Context

- 回憶照片在 `static/adventure-map/photos/<地點 id 或 ach-成就 id>/`，Hugo 建置時由 `layouts/adventure-map/list.html` 掃資料夾注入 `window.DATING_MAP_PHOTOS`，`photos.ts` 負責顯示。實測現有 24 張照片加 24 張縮圖，共 6.7 MB
- 網頁是 GitHub Pages 靜態站，不能藏金鑰。`exampleSite` 與 `tomisagoodguy.github.io` 都是公開 repo
- 進站密碼由 Supabase RPC `dating_map_check_passphrase` 比對；資料表讀取靠 header `x-dating-map-pass`，動作的人由 `x-dating-map-who` 記錄
- 阿康先前避開 Supabase Storage，因為免費容量小（官方價目：檔案 1 GB、每月流量 5 GB）。R2 免費額度是每月 10 GB、寫入 100 萬次、讀取 1,000 萬次，流量不收費（2026-12-26 查證）
- 既有規則：照片說明放在照片下方不疊在圖上；照片掛在使用者選的地方，不依內容改掛

## Goals / Non-Goals

**Goals:**

- 兩個人都能在手機網頁上傳、看到、整理照片
- 網站改版、部署、刪除地點或成就，都不會讓照片消失
- 照片只有知道進站密碼的人看得到，圖檔不含拍攝位置
- 不產生費用；圖檔不占 Supabase 容量

**Non-Goals:**

- 不清除 git 歷史裡的舊照片：要改寫公開 repo 的歷史，風險高，另外處理
- 不支援影片：檔案大小與播放方式都不同
- 不保存原始大圖：雲端只存 1600px 與 400px 兩種，原圖留在手機或電腦
- 不做 LINE 傳照片、照片排序、裁切與濾鏡
- 不把照片納入喜好分數
- 離線版不顯示照片，維持現狀

## Decisions

### 照片檔存私有 R2，Supabase 只存紀錄

**Supersedes**: achievement-memory-albums / 重用既有照片燈箱及部署方式

圖檔放私有 bucket `adventure-map-photos`，物件名是 `<uuid>.jpg` 與 `<uuid>.thumb.jpg`；資料庫只放紀錄。被取代的是「照片由網站靜態檔提供」這部分，現有燈箱、說明與懶載入照舊沿用。該變更的 Non-Goal「不新增上傳流程」是那次的範圍限制，不影響這次。

否決的做法：Supabase Storage（容量與流量額度小，使用者已排除）；圖檔存進資料表（很快用完 500 MB）；繼續存 repo（手機不能傳、照片公開、repo 變大）；Backblaze B2（免費流量是存量的 3 倍，存量小時不夠用）；Cloudinary（容量、流量、轉檔共用點數，用量難估）。

### 看照片用一週有效的簽章通行碼

`<img>` 不能帶自訂 header，所以網頁先用密碼向 Worker 換通行碼，再附在圖片網址上。通行碼是到期時間的 HMAC-SHA256，密鑰是 Worker secret `PHOTO_SIGNING_KEY`。到期時間對齊固定的 7 天區間並再加 7 天，因此有效 7 到 14 天，同一週內網址相同，瀏覽器快取才用得上。

否決的做法：公開 bucket 加難猜網址（網址外流就永久公開）；網址直接帶密碼（會留在瀏覽紀錄與日誌）；每張圖用 `fetch` 帶 header 再轉 blob（失去原生懶載入，快取要自己做）；每張照片各自簽章（只有兩個人用，多出的複雜度換不到明顯好處）。

代價：通行碼外流時，到期前可看照片，前提是也知道照片的 uuid。更換 `PHOTO_SIGNING_KEY` 可立即讓所有通行碼失效。

### Worker 每次都向 Supabase 核對密碼

Worker 不保存進站密碼，換通行碼、上傳時都把使用者的密碼轉給 `dating_map_check_passphrase` 核對。以後改密碼不用更新 Worker。

否決的做法：在 Worker 存一份密碼（改密碼時會忘記同步）；把 R2 金鑰交給網頁（公開網頁藏不住）。

### 上傳前在手機上縮圖並重新編碼

瀏覽器用 canvas 依照片方向轉正，輸出長邊 1600px（品質 0.82）與 400px（品質 0.75）的 JPEG，比原圖小時不放大；大圖超過 1 MB 時逐步降低品質到符合上限。重新編碼後不含 EXIF；Worker 仍會檢查，含 EXIF 的檔案一律拒收，避免日後改壞時洩漏位置。讀不了的格式（例如部分 Android 瀏覽器的 HEIC）顯示原因並跳過那一張。

否決的做法：上傳原圖由 Worker 縮（檔案大、手機網路慢，免費方案每次請求 CPU 只有 10 ms）；只靠前端去 EXIF（沒有第二道檢查）。

### 先存檔再寫紀錄，用上傳編號防重複

每張照片在手機上先產生 uuid。Worker 先寫兩個 R2 物件，再呼叫 `dating_map_photo_add`。寫紀錄失敗時回報失敗，物件留著；網頁以同一個 uuid 重試會覆寫同樣的物件，資料庫遇到同一個 uuid 回傳原紀錄，不會變兩張。多張照片逐張上傳，一張失敗不影響其他張。

否決的做法：先寫紀錄再存檔（中途斷線會出現看不到的破圖）；失敗時立刻刪物件（回應遺失但其實已成功時，會刪掉真的照片）。

沒有紀錄的物件只由備份指令列出，不自動刪除：紀錄被誤清時，這些檔案是唯一的救援來源。

### 照片紀錄不設外鍵並記下名稱

`dating_map_photos` 用 `target_kind` + `target_id` 指向地點或成就，刻意不設外鍵，並存 `target_name`。地點或成就被刪時紀錄不動，網頁找不到對象就列在回憶相簿的「沒有掛在任何地方」，顯示原名稱並可重新掛。

否決的做法：外鍵加 cascade（刪地點就刪照片，奇美博物館照片曾因此從成就牆消失）；外鍵加 set null（會忘記原本掛在哪）。

### 垃圾桶在有人打開網頁時清理

刪除只寫 `deleted_at`。滿 30 天的照片在有人換通行碼時由 Worker 於背景清理，每次最多 20 張：先刪 R2 物件，再刪紀錄；中途失敗下次再做。已滿 30 天就不能救回，避免救回與清理同時發生。

否決的做法：Worker 排程清理（沒有使用者在場，就得在 Worker 保存密碼）；直接刪除（按錯救不回來）；永不清除（會一直占用容量）。

### 容量上限由資料庫把關

`dating_map_photo_add` 在交易鎖內加總所有紀錄的大小（含垃圾桶），超過 9,000,000,000 bytes 就拒絕。Worker 存檔前也先查一次用量，避免白存。上限低於 10 GB，留空間給沒有紀錄的物件。

否決的做法：只看 Cloudflare 帳單通知（超過後才知道）；每次列出整個 bucket 加總（慢，也浪費寫入類操作額度）。

### 照片清單獨立讀取，不併入首批資料

`fetchPhotos` 在首批資料畫出後另外讀，每 1000 筆分頁；資料表加上 `dating_map_touch_sync` trigger，對方上傳後只重讀照片清單。

否決的做法：併入 `dating_map_bootstrap`（那支函式很長，照片不影響首屏，不值得增加首屏資料量）。

### 舊照片分三階段搬移

擴充：網頁同時支援 R2 與舊靜態照片。搬移：`scripts/migrate-photos.py` 上傳舊照片並記下 `legacy_path`（例如 `ach-18/01.jpg`）；只要有對應紀錄（包括在垃圾桶裡的），就不再顯示那張靜態檔。收尾：驗收後才刪 repo 照片與 Hugo 注入碼。

否決的做法：一次切換（出錯時照片會全部消失）。

### 電腦收件匣改為直接上傳

`scripts/add-photos.py` 保留資料夾名稱查地點、`說明.txt`、`_done/` 的用法，輸出改成呼叫 Worker。pre-commit 不再處理收件匣，`.gitignore` 忽略收件匣內容，只追蹤 README，避免原圖被 commit 到公開 repo。

否決的做法：保留舊流程（新照片會繼續公開並撐大 repo）；commit 時順便上傳（commit 不該依賴網路，也很難看出上傳失敗）。

### 備份由電腦主動增量下載

`scripts/backup-photos.py` 下載本機沒有的照片，並存一份當天的紀錄 JSON，預設放在已忽略的 `photo-backups/`，可用 `--out` 指定雲端硬碟資料夾。本機檔案永不刪除，檔名與 R2 物件名相同，還原時可直接放回。

否決的做法：備份到第二個雲端（多一個帳號要管理）；放回 repo（照片又變公開）。

## Implementation Contract

**使用者看到的行為**

- 行程分頁的地點卡片與已解鎖成就卡片有「📷 加照片」，選完可替每張寫說明再上傳；逐張顯示進度，失敗的可單獨重試
- 照片下方有「編輯說明」「換地方」「刪除」；回憶相簿另有「沒有掛在任何地方」與「🗑️ 垃圾桶」，沒有內容時不顯示
- 對方手機開著網頁時，新照片會自動出現

**Worker 介面**（網址由 `list.html` 注入 `window.DATING_MAP_PHOTO_API`）

| 請求 | 需要 | 成功 | 失敗 |
|---|---|---|---|
| `POST /session` | header `x-dating-map-pass` | 200 `{token, expiresAt}` | 401 密碼錯；503 無法核對 |
| `POST /photos` | 同上，加 `x-dating-map-who`；multipart：`id`、`full`、`thumb`、`targetKind`、`targetId`、`caption`、`width`、`height`、選填 `legacyPath` | 200，照片紀錄 | 400 欄位錯；401；413 單檔過大；415 不是 JPEG 或含 EXIF；507 容量已滿；502 存檔或寫紀錄失敗 |
| `GET /photos/<uuid>.jpg`、`GET /photos/<uuid>.thumb.jpg` | 查詢參數 `t` | 200 `image/jpeg`，`Cache-Control: private, max-age=604800` | 403 通行碼無效或過期；404 |

- 錯誤一律回 `{error}`，內容是可直接顯示的中文。`full` 上限 1 MB、`thumb` 上限 200 KB
- 通行碼無效時不讀 R2。CORS 只允許 `ALLOWED_ORIGINS` 列出的網域
- `workers/photo-store/src/rules.ts` 放不碰網路的規則：簽章、JPEG 與 EXIF 檢查、欄位驗證

**資料表 `dating_map_photos`**

`id` identity、`object_key` uuid 唯一、`target_kind`（`place`／`achievement`）、`target_id`、`target_name`、`caption`（最多 200 字）、`bytes`、`width`、`height`、`uploaded_by`、`created_at`、`deleted_at`、`deleted_by`、`legacy_path` 唯一可空。SELECT 用 `dating_map_request_authorized()`；不開放直接寫入。

RPC 第一個參數都是 `p_passphrase`，密碼錯誤丟「密碼錯誤」：`dating_map_photo_usage`、`dating_map_photo_add`、`dating_map_photo_caption`、`dating_map_photo_move`、`dating_map_photo_trash`、`dating_map_photo_restore`、`dating_map_photo_purge`。新增與換地方時，對象必須存在；`dating_map_photo_purge` 只刪滿 30 天的紀錄。

**失敗時**

- Worker 連不上：網站其他功能照常，縮圖顯示佔位圖，上傳顯示原因且保留已選照片供重試
- 圖片回 403：網頁重新換一次通行碼並重畫；再失敗就顯示佔位圖，不反覆重試

**驗收**

- `npx -y tsx scripts/check-photo-store.ts`、`npx -y tsx scripts/check-photo-index.ts`、`npx -y tsx scripts/check-achievement-memory-albums.ts`、`uv run scripts/test_photo_scripts.py` 全部通過
- `yarn build` 與 CLAUDE.md 的 tsc 指令為 0 錯誤
- 兩支實機手機各上傳一張，另一支看得到；重新部署後照片仍在

**範圍**

- 做：Worker、資料表與 RPC、破關地圖網頁、照片相關腳本、舊照片搬移、規則文件
- 不做：`line-webhook`、旅行介紹頁的圖片、`content/` 文章圖片、git 歷史

## Risks / Trade-offs

- [R2 開通時需要綁付款方式，尚未從官方文件確認] → 第一個任務就由使用者確認；不願意綁就停下，不做後續工作
- [Worker 免費方案每次請求 CPU 10 ms，大檔偶爾會超過] → 2026-12-26 實測：約 0.4 MB（現有最大一張）中位數 4 ms、最高 9 ms；約 1 MB 中位數 5 ms、最高 18 ms（15 次有 3 次超過 10 ms）；約 2 MB 中位數 8 ms、最高 15 ms。38 次上傳都成功，沒有被中斷。使用者決定單張上限由 2 MB 降為 1 MB，不改成兩個檔案分開串流（較複雜，且量測起伏大，沒把握壓到 10 ms 以下）；萬一被中斷，用同一個 uuid 重試不會重複
- [Supabase 停擺時不能換通行碼] → 未過期的通行碼仍能看圖，但照片清單也來自 Supabase，整站本來就會受影響
- [R2 物件誤刪無法復原] → 手機留有原檔，需要時手動備份（使用者 2026-12-26 決定不設排程）；備份檔名與物件名相同
- [舊手機快取頁面仍指向靜態照片] → 移除後第一次開啟可能破圖，更新頁面後恢復
- [收件匣不再隨 commit 處理，習慣改變] → README 與規則檔同步更新，指令結束時列出結果

## Migration Plan

1. 使用者開通 Cloudflare 與 R2；建立 bucket、設定 `PHOTO_SIGNING_KEY`、部署 Worker
2. 套用 `supabase/sql/dating_map_photos.sql`（只新增，不含 DROP）
3. 部署支援兩種來源的網頁
4. 先執行一次備份指令確認可用，再搬 24 張舊照片，核對數量、說明與雜湊
5. 使用者在兩支手機驗收後，才刪除 repo 照片與 Hugo 注入碼

復原：第 5 步之前，回復網頁版本即可看到舊靜態照片。第 5 步之後，用 `git revert` 還原檔案與注入碼。R2 與資料表都保留，不需要刪除。

## Open Questions

- 使用者的 Cloudflare 帳號能否在願意接受的條件下開通 R2，由任務 1.1 確認

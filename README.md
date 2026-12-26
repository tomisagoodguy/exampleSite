# 定康筆記｜Tom's Note

以 [Hugo](https://gohugo.io/) 架設的個人知識庫，網址：<https://tomisagoodguy.github.io>

| 分區 | 內容 |
| --- | --- |
| `content/lifestyle/` | 法式料理與生活筆記 |
| `content/real-estate/` | 不動產分析、考試筆記 |
| `content/automation/` | 自動化、Office／VBA、全端開發系列文 |
| `content/adventure-map/` | 破關地圖（見下方） |
| `static/tools/` | 純前端工具頁，例如房地稅務試算 |

## 破關地圖

兩個人一起用的約會／旅行清單看板，進站要密碼。地點、懶人包、成就、旅行介紹頁、公帳都存在 Supabase，前端以 Realtime 同步。

- **願望清單 → 提案 → 行程**：地點依分類、地區、雨天可去篩選，也能從台灣縣市地圖（平面 SVG 或 Three.js 立體小島）挑
- **📚 懶人包**：一日或多日路線，可語音導覽、產生海報、一鍵排進行程
- **🎪 活動**：每天同步文化部 Open Data 的雙北藝文活動
- **🏆 成就**：旅行成就清單與「一起的 100 件事」，去過的地點自動解鎖
- **✈️ 旅行**：每趟一張卡片，附 Leaflet 行程地圖與繪本風介紹頁
- **💰 公帳**：兩人共同帳的流水、信用卡核對、月度回顧
- **LINE 機器人**（`supabase/functions/line-webhook/`）：記帳、「去哪玩」推薦、找附近吃的、活動卡片

## 技術

| 項目 | 說明 |
| --- | --- |
| Hugo Extended 0.127.0 | 靜態網站產生器，主題 `liva-hugo`，覆寫放在 `layouts/` |
| TypeScript + Vite 8 | 破關地圖前端，原始碼在 `src/apps/adventure-map/` |
| Supabase | 資料庫、RLS、RPC、Realtime、Edge Functions |
| Leaflet／Three.js | 行程地圖／立體小島 |
| Yarn | 套件管理（不要用 `npm install`） |
| Python + uv | `scripts/` 下的匯入、檢查、照片處理工具 |

## 本地開發

需要：Yarn、PowerShell 7（`yarn build` 用到 `pwsh`）。Windows 版 Hugo 已附在 repo 根目錄 `hugo.exe`。

```bash
yarn                        # 安裝套件
yarn build                  # 打包破關地圖，輸出到 static/js、static/css、static/assets
./hugo.exe server -D        # 本地預覽 http://localhost:1313
./hugo.exe --minify --gc    # 建置到 public/
```

換 port 時要一併指定 `--baseURL`，否則 bundle 會從 1313 載入而被 CORS 擋下：

```bash
./hugo.exe server -D --port 1314 --baseURL http://localhost:1314/
```

型別檢查（專案沒有 `tsconfig.json`，要指定入口）：

```bash
npx tsc --noEmit --strict --target es2020 --module esnext --moduleResolution bundler \
  --lib es2020,dom,dom.iterable --skipLibCheck src/apps/adventure-map/index.ts
```

## 部署

- **GitHub Pages**：push 到 `main`，由 `.github/workflows/deploy.yml` 以 Hugo 0.127.0 建置並部署
- **Netlify**：使用 Hugo 0.87.0，所以不要用 0.88 之後才有的 Hugo 功能

`deploy.bat` 只是 `git add → commit → push` 的捷徑。

## 目錄

```text
content/        文章（每篇一個資料夾，圖片與 index.md 放一起）
layouts/        覆寫主題的模板；永遠不要直接改 themes/
src/            破關地圖 TypeScript 原始碼
static/         直接輸出的檔案；js/css/assets 是 yarn build 的產物
supabase/       Edge Functions（line-webhook）與 SQL
scripts/        Python 工具（地點檢查、照片壓縮、公帳備份等）
openspec/       Spectra 規格與變更提案
notes-inbox/    草稿收件匣，不會發布
photos-inbox/   回憶照片收件匣，pre-commit hook 會壓縮並移除 EXIF
```

## 注意事項

- 這個 repo 是公開的：密碼、API Key 只放 `.env` 或 Supabase secrets；`ledger-backups/`、`logs/` 已在 `.gitignore`
- `layouts/adventure-map/list.html` 裡的 Supabase anon key 是設計上可公開的，資料由 RLS 與密碼保護
- 照片要經 `photos-inbox/` 或 `scripts/add-photos.py` 處理，不要直接放手機原圖
- 更詳細的開發規則寫在 [CLAUDE.md](CLAUDE.md)

## 授權

| 範圍 | 授權 |
| --- | --- |
| 程式碼、模板、腳本、SQL、設定 | [MIT](LICENSE) |
| `content/` 的文章與文中圖片 | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hant)：可轉載改寫，須標出處、不得商用 |
| 版本歷史中 `static/adventure-map/photos/` 的回憶照片 | 保留所有權利，不得使用 |
| `themes/liva-hugo/` | 依原主題授權 |

成就清單改編自 [ivanusto/taiwan-travel-achievement-list](https://github.com/ivanusto/taiwan-travel-achievement-list)（MIT）。

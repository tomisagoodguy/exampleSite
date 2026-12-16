<h1 align="center">🗺️ travel-itinerary-book</h1>

<p align="center">
  <b>把經查證、手機優先的旅遊行程製作成可分享的單檔 HTML 手冊，並可選擇輸出全展開的列印／PDF 版本。</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/授權-MIT-blue.svg" alt="MIT License">
  <img src="https://img.shields.io/badge/Claude%20Code-技能-7C3AED" alt="Claude Code skill">
  <img src="https://img.shields.io/badge/輸出-單檔%20HTML%20%2B%20PDF-2D4F39" alt="Single-file HTML + PDF">
  <img src="https://img.shields.io/badge/手機-優先-1C305C" alt="Mobile first">
</p>

---

## 這是什麼

這是一個只包含單一 skill 的獨立 repo：把零散筆記、既有草稿或尚未成形的旅行構想，整理成有取捨、有證據、可在手機上直接使用的旅遊手冊。它適合完整行程或多日目的地指南；單一旅遊事實、純翻譯／格式轉換，以及代訂或付款請求不適用。

產物是單一 HTML 檔、離線可讀；連線時載入選用的 web fonts（Noto Serif TC／Noto Sans TC），離線時退回系統字型。主時間軸保持可見，歷史、風土、人文視角、餐飲與備選方案則收進摺疊層；不依賴 JavaScript。需要列印時，可另產生全展開的 print／PDF 版本。

| 使用方式 | 適合情境 | 入口 |
|---|---|---|
| Claude Code skill | 希望由 skill 自動套用完整規劃與查證流程 | 將 repo clone 到 Claude Code 的 skill 目錄 |
| OpenAI Codex CLI skill | 希望 Codex 原生讀取 Agent Skills 規範的 `SKILL.md` | 將 repo clone 到 Codex 的 skill 目錄 |
| 任何能上網的聊天 LLM | 沒有 skill host，但模型能搜尋網路並產出完整 HTML | 貼上 [`PROMPT.md`](PROMPT.md) 的可攜指令 |

## 安裝

### Claude Code

Bash：

```bash
git clone https://github.com/jechiu16/travel-itinerary-book.git ~/.claude/skills/travel-itinerary-book
```

PowerShell：

```powershell
git clone https://github.com/jechiu16/travel-itinerary-book.git "$env:USERPROFILE\.claude\skills\travel-itinerary-book"
```

### OpenAI Codex CLI

Bash：

```bash
git clone https://github.com/jechiu16/travel-itinerary-book.git ~/.agents/skills/travel-itinerary-book
```

PowerShell：

```powershell
git clone https://github.com/jechiu16/travel-itinerary-book.git "$env:USERPROFILE\.agents\skills\travel-itinerary-book"
```

若只想在單一專案使用，也可 clone 到該專案的 `.agents/skills/travel-itinerary-book`。Codex 原生讀取 `SKILL.md`（Agent Skills 開放規範），frontmatter 無需任何修改。安裝資料夾必須命名為 `travel-itinerary-book`：skill name 須與資料夾同名，`npm run check` 會驗證。

### 聊天 LLM

開啟 [`PROMPT.md`](PROMPT.md)，完整複製 `=== PROMPT START ===` 到 `=== PROMPT END ===` 之間的區塊，貼進任何能上網的聊天 LLM；再附上旅行日期、已訂項目、限制與興趣。也可接著貼上 [`template.html`](template.html)，讓模型沿用本 repo 的版型。

這條路徑仍保留查證、護欄、主動發現與輸出結構，但沒有 skill host 的平行查證子代理，也不能直接執行 repo 內的檢查與列印腳本；實際品質取決於模型與其可用工具。

### 安裝後的使用範例

輸入：「規劃 5 天京都行程；機票已訂，飯店待訂，重視歷史與在地食物。先給我規劃摘要與需要確認的問題，再製作手冊。」

未指定路徑時，主要產物會寫到 `./out/<trip-slug>-itinerary.html`，例如 `./out/kyoto-5-day-itinerary.html`；若指定其他可寫路徑則遵從使用者指定，且不會在未確認時覆寫既有檔案。

## 運作方式

| 模式 | 處理方式 |
|---|---|
| 已訂行程 | 保留已確認的機票、住宿、票券與固定夜晚，查證周邊物流後清楚呈現 |
| 規劃中行程 | 提出路線骨架與依優先順序排列的待訂清單；未訂項目一律標示為待訂 |
| 混合行程 | 逐項判斷；已確認的照實保留，尚未確認的維持提案狀態 |

完整流程是「**發散 → 總結 → 確認 → 查證糾錯 → 組裝 → 自檢**」：先比較 2–4 種路線或節奏，總結已確認項目、提案骨架、開放問題與建議方向；確認住宿城市、交通方式與重要活動等結構選擇後，再查證營業日、票價、季節活動、預約規則與交通可行性。最後以 [`template.html`](template.html) 組裝，並檢查路線、訂位標示、連結與手機可讀性。若查證結果改變路線、成本或可行性，就更新摘要並重新確認。

## 檔案說明

| 檔案 | 用途 |
|---|---|
| [`SKILL.md`](SKILL.md) | skill 主體：適用範圍、輸出契約、模式、核心循環與交付自檢 |
| [`PROMPT.md`](PROMPT.md) | 給一般聊天 LLM 使用的可攜指令區塊 |
| [`research-and-factcheck.md`](research-and-factcheck.md) | 查證欄位、研究分工、證據與新鮮度規則 |
| [`template.html`](template.html) | 手機優先的 HTML 版型與示範內容 |
| [`scripts/check-repo.mjs`](scripts/check-repo.mjs) | 驗證 frontmatter、必要檔案、README 連結與 HTML 結構 |
| [`scripts/make-print-copy.mjs`](scripts/make-print-copy.mjs) | 產生所有摺疊區都展開的列印版 HTML |
| [`.claude-plugin/plugin.json`](.claude-plugin/plugin.json) | Claude marketplace 使用的中繼資料 |

## 開發

需要 Node.js；腳本只使用 Node.js 標準函式庫。

```bash
npm run check
npm run check:itinerary -- <output.html> [--print]
npm run build:print -- <in> <out>
npm run sample:print
```

- `npm run check`：執行 repo 契約、HTML 與本地連結檢查。
- `npm run check:itinerary -- <output.html> [--print]`：檢查產物 HTML 的結構與安全；不驗證內容事實真偽。
- `npm run build:print -- <in> <out>`：把指定 HTML 轉成全展開的列印版。
- `npm run sample:print`：以 `template.html` 建立 `dist/sample-print.html` 範例。

CI 也會執行 repo 檢查、validator 測試、sample print 建置與產物驗證。

## 定位聲明

本 repo 採「clone 即安裝」佈局：repo 根目錄本身就是 skill 目錄，不需要再搬動其中檔案。`.claude-plugin/plugin.json` 僅作為 marketplace 中繼資料；實際安裝方式以上述 skill 目錄 clone 路徑為準。

---

<p align="center"><sub>MIT 授權</sub></p>

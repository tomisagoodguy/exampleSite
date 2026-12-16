---
name: travel-guide-html
description: 產出單檔自含的互動式 HTML 旅遊指南。包含部落格實拍照片（台灣痞客邦 + 英美 blog 雙語來源）、嵌入式 YouTube 影片、驗證過的營業時間與預約資訊、業者並列比較表、針對暈船/天氣/人潮/塞車的誠實校準、依使用者人數調整的具體行程。當使用者要求「幫我做 OO 觀光指南」「整理 OO 景點」「規劃 OO 行程」「做成 HTML」「圖文並茂介紹」「分享給朋友參考」「弄成頁面」時觸發。也適用於對某地點行程持續討論中、使用者提到需要視覺化呈現、或要做對等比較（賞鯨 vs 健行、餐廳 A vs B、業者 X vs Y）的情境。特別適用於使用者第一次去某地、對景點/餐廳/活動還在猶豫、需要誠實校準（而非空泛推薦）的場合。不要用於：純事實問題（「Carmel 有多遠？」）、現成行程小修改、純對話式旅遊聊天。
---

# Interactive Travel Guide HTML Generator

產出可離線開啟、可分享給朋友、視覺化、有實拍佐證、有明確決策建議的單檔 HTML 旅遊指南。

## 設計原則

五大原則貫穿整個 workflow：

1. **真實** — 所有資訊（時間、票價、距離、機率）經 web 驗證，至少 2 個獨立來源
2. **誠實** — 主動點出缺點（暈船、塞車、霧、人潮），不空泛推銷
3. **圖文並茂** — 照片來自真實部落客，標註來源，不使用 stock photo
4. **可決策** — 給出「我推這個因為⋯」結論，不只並列選項
5. **可迭代** — 結構穩定，方便針對人數/預算/興趣修改

---

## When to use

### ✅ Should trigger

- 「幫我做 OO 觀光指南」「整理 OO 景點資訊」
- 「規劃 OO 兩日行程」+ 顯然需要視覺化輸出
- 「圖文並茂」「做成 HTML」「弄成頁面」「分享給朋友參考」
- 持續討論某地行程，使用者開始做決策（船選哪家、要不要去某景點）
- 想做對等比較（賞鯨 vs 健行、Napa vs Livermore）

### ❌ Should NOT trigger

- 純事實問題（「Carmel 有多遠？」「Monterey 在哪？」）
- 現成行程的小修改（「把 9:00 改成 10:00」）
- 純對話式旅遊聊天，沒有要輸出文件

---

## Workflow

### Step 1: Discovery（先問清楚再動手）

**Critical**：動手研究前，先用 `AskUserQuestion` 釐清 6 個關鍵變數：

| 變數 | 為何重要 |
|---|---|
| 出發地 | 決定 2 小時車程範圍內哪些選項可行 |
| 人數與關係 | 影響節奏、預算試算、餐廳氣氛建議 |
| 日期 | 季節決定景觀、人潮、天氣 |
| 體能/特殊需求 | 暈船、過敏、移動不便 → 需要替代方案 |
| 已去過的地方 | 避免重複推薦 |
| 目的（浪漫/冒險/放鬆/社交） | 影響餐廳與活動類型 |

詳見 `references/discovery-questions.md`。

### Step 2: Research with Triangulation（多源驗證）

**核心原則：每個事實至少 2 個獨立來源。**

平行發送多個搜尋（不要循序）：

```
WebSearch("地點 July weather temperature fog")
WebSearch("地點 賞鯨 痞客邦 部落格")
WebSearch("地點 attraction blog review 2026")
WebSearch("地點 YouTube tour video")
```

來源優先級：
1. 官方來源（門票、營業時間、預約）
2. 多源氣象數據（Weather Spark + AccuWeather + 官方）
3. 台灣痞客邦部落格（中文使用者視角）
4. 英美 travel blog（深度第三方心得）
5. YouTube 影片（業者頻道 + 第三方）
6. 新聞報導（特殊事件、警告）

詳見 `references/research-methodology.md`。

### Step 3: Honest Calibration（誠實校準）

這個 skill 跟一般「景點懶人包」最大差別：**主動點出陷阱，不等使用者問**。

必須校準的常見陷阱：
- 加州夏天 ≠ 熱（中央海岸常 15-22°C）
- 連假景點都好玩（Yosemite/Tahoe/Napa 會塞爆）
- 雙體船不暈（迷思！大船 > 雙體）
- 早班船看不到鯨魚（其實機率一樣）
- 官方「1 小時走完」（乘以 1.5-2）
- 餐廳「24 小時營業」（要 verify 午晚分時段）
- 「免費」（注意預約、隱藏費用）

完整 pitfall 對照表詳見 `references/calibration-patterns.md`。

### Step 4: Generate HTML

必備 10 個區塊（依序）：

1. **Hero** — 全寬背景圖 + 漸層 overlay + 標題 + tag chips
2. **Intro** — 1-2 段為何值得去
3. **Attractions** — Card grid（6-8 張）
4. **Restaurants** — Card grid + meal-time chips（🥞🍱🍷）
5. **Activities** — 簡化卡片（icon + 名稱 + 價格）
6. **Deep Dive A**（針對重要決策，如賞鯨船）
7. **Alternative Deep Dive B**（如 Point Lobos 替代賞鯨）
8. **Itinerary** — Timeline 樣式
9. **Tips Grid** — 6-8 個 tip card
10. **Footer / Sources** — 完整 URL 列表

HTML/CSS 模板、響應式設計、圖片 fallback、YouTube embed 等技術細節，詳見 `references/html-structure.md`。

### Step 5: Photo Sourcing & Attribution

**選圖準則**：
- ✅ 純景物、特寫、地標、動物、食物
- ⚠️ 小心：部落客自拍合照（縮圖看不出，實開會被使用者抱怨）
- ❌ 避免：明顯人物大頭照、家人合影

**強制 attribution**：
- 圖片 `alt` 標註來源
- Footer 完整列出 URL

詳見 `references/photo-sourcing.md`。

### Step 6: Iterate

使用者一定會要求調整。常見修改：
- 改人數（5 人 → 2 人）
- 加新餐廳
- 換掉有人物的照片
- 補齊某類照片（如近距離鯨魚）
- 替換景點（如不要重複 Pebble Beach）

修改鐵則：**保留結構，只改內容；同步更新 footer sources；檢查交叉引用**。

詳見 `references/iteration-patterns.md`。

---

## Critical Rules

1. **儲存位置：使用者 workspace folder，不要放 outputs 暫存資料夾**（使用者看不到）
2. **檔名規範：`{地點}_guide.html`**（例如 `monterey_guide.html`）
3. **照片審查：抓圖前先看原文敘述判斷有無人物**
4. **來源透明：footer 必須列出所有 URL 並分類**
5. **時間驗證：每家餐廳/景點時間都需 verify 後寫入**
6. **三角驗證：任何具體數據（溫度、機率、距離）至少 2 個獨立來源**

---

## Examples

### Example 1: 從零開始

**User**: 「我七月初要跟兩個朋友去 Monterey，幫我做一個圖文並茂的介紹」

**Claude**:
1. 用 `AskUserQuestion` 問：出發地、過夜 or 一日遊、體能需求、預算
2. 平行搜尋：天氣 + 景點 + 餐廳 + 賞鯨業者（4 個 WebSearch）
3. 抓 2-3 個部落格的圖片（含台灣痞客邦 + 英美 blog）
4. 設計 HTML 結構，產出 `monterey_guide.html` 到 workspace folder
5. 用 `computer://` 連結讓使用者開檔

### Example 2: 迭代修改

**User**: 「Carmel 我最推 La Bicyclette，幫我放在餐廳首選」

**Claude**:
1. `WebSearch` 確認 La Bicyclette 營業時間、地址、電話、預約方式
2. 同時 verify 其他餐廳 hours（順便檢查有沒有變動）
3. 用 `Edit` 工具：把 La Bicyclette 做成 featured hero card 放最上面
4. 為所有餐廳加上 🥞🍱🍷 用餐時段 chip
5. 更新 footer sources 加入 La Bicyclette 官網
6. 用 quality checklist 確認

### Example 3: 替換為替代方案

**User**: 「擔心朋友會暈船，用 Point Lobos 取代賞鯨，篇幅一樣多」

**Claude**:
1. 搜尋 Point Lobos 相關痞客邦部落格 + 英文資料
2. 抓部落格實拍照片（步道、海獅、地衣森林、Cypress 樹）
3. 找 YouTube 步道實拍影片
4. 在賞鯨 deep dive 下方新增同等深度的 Point Lobos 區塊
5. 加 vs 賞鯨直接比較表
6. 更新 footer

---

## Quality Checklist

完成後檢查：

### 內容品質
- [ ] 每個景點有真實營業時間（不是模糊敘述）
- [ ] 每個餐廳有電話、地址、是否要訂位
- [ ] 每個費用都標明（含預約優惠）
- [ ] 至少一個誠實校準（天氣/人潮/暈船/塞車）
- [ ] 替代方案（如果主推不適合某類使用者）
- [ ] 人數/預算試算具體（不是「適合家庭」而是「兩人 $130-180」）

### 視覺品質
- [ ] Hero 圖片有 emoji-fallback
- [ ] 卡片都有圖片 + emoji fallback 雙層
- [ ] YouTube 響應式（16:9，`padding-bottom: 56.25%`）
- [ ] 手機看也 OK（`auto-fit, minmax(310px, 1fr)`）
- [ ] 色彩系統一致
- [ ] 用 system fonts，不依賴 webfont

### 來源誠信
- [ ] 每張照片 `alt` 標來源
- [ ] Footer 完整列出 URL 並分類
- [ ] 影片連結可點擊
- [ ] 標註資料更新日期

### 互動性
- [ ] 業者官網是直接連結
- [ ] 訂位連結可點
- [ ] 無 broken link

---

## Troubleshooting

### 照片打開全是部落客大頭照

**Cause**: 抓圖前沒審查原文，盲目選了 og:image 或文章首圖

**Solution**:
1. 抓部落格時，看每張圖前後的文字敘述
2. 優先選 ALT 為「景物、特寫」的圖，避開「合照、阿姨、我們」這類敘述
3. 一個部落格找不到就換另一個（同地點通常有 3-5 個部落客寫過）
4. 真的找不到，用 emoji-fallback gradient 純色卡（仍然好看）

### 不同來源營業時間不一致

**Cause**: 部落格寫的時間可能過時、Yelp 資訊可能未更新、Google 可能滯後

**Solution**:
1. 優先採用「業者官網」的 hours 頁面
2. 用 Yelp / Google 當交叉驗證
3. 標註 "2026 年 5 月確認"，讓使用者知道時效性
4. 若官網無資料，標註「建議出發前打電話確認」

### Skill 在簡單問題上也觸發

**Cause**: Description 過於寬泛

**Solution**:
1. 在 description 明確列出「Do NOT use for」
2. 在工作流第一步問自己：「使用者真的需要一個 HTML 檔嗎？」
3. 純事實問題用一段話回答即可

### 餐廳資訊變動（餐廳搬家、停業）

**Cause**: 部落格 5 年前資料，餐廳可能已搬遷

**Solution**:
1. 餐廳資訊必須以**業者官網**為準（非部落格）
2. WebSearch 加入「2026」確保抓到最新
3. 範例：Phil's Fish Market 2022 年從 Moss Landing 搬到 Castroville

### Footer sources 越改越亂

**Cause**: 多次迭代後，加了新來源沒清舊的、沒分類

**Solution**:
1. Footer 永遠分類列出：景點 / 餐廳 / 活動深度資訊 / 氣候 / 其他
2. 每次新增內容必同步加入 footer
3. 修改前先 grep 確認哪些 URL 還在用

---

## Output Specifications

- **檔案位置**：使用者 workspace folder（不是 outputs）
- **檔名**：`{location}_guide.html`（例：`monterey_guide.html`、`carmel_guide.html`）
- **HTML 規模**：1500-2500 行
- **景點卡片**：6-8 張
- **餐廳卡片**：6-8 張（含 1 個 featured hero card）
- **嵌入 YouTube**：4-6 個（響應式）
- **部落格照片**：15-25 張（多元主題分區展示）
- **Deep dive 區塊**：1-2 個（每個 200+ 行）
- **Footer 來源 URL**：15-25 個
- **語言**：繁體中文為主，英文菜名/景點原名保留

---

## 三層 Progressive Disclosure 結構

依照 Anthropic 官方建議的 progressive disclosure：

- **Level 1（YAML frontmatter）**：永遠 load 到 system prompt
- **Level 2（本 SKILL.md）**：當 Claude 判斷需要時 load
- **Level 3（`references/` 內檔案）**：依需要選擇性 load

`references/` 內容：

| 檔案 | 何時讀 |
|---|---|
| `discovery-questions.md` | Step 1 要 AskUserQuestion 時 |
| `research-methodology.md` | Step 2 要設計搜尋策略時 |
| `calibration-patterns.md` | Step 3 校準寫法不熟時 |
| `html-structure.md` | Step 4 要套 HTML/CSS 範本時 |
| `photo-sourcing.md` | Step 5 抓圖選圖時 |
| `iteration-patterns.md` | Step 6 接到修改需求時 |

---

## Metadata

```yaml
version: 1.0.0
author: Peter Chen
created: 2026-05
based_on: Monterey 兩日遊規劃完整對話
language: zh-TW（主要）/ en（部分技術詞）
suitable_for: 加州 / 灣區 / 中央海岸（其他地區需調整資料來源比重）
update_cycle: 12 個月檢查部落格連結、餐廳資訊
```

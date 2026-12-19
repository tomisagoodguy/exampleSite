---
paths:
  - "static/css/**"
  - "src/apps/adventure-map/styles/**"
  - "layouts/**"
  - "assets/**"
---

# 樣式：全站與破關地圖的日系繪本風

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 CLAUDE.md 原文搬來（2026-12-16），沒有改寫。

### 全站樣式（2026-10-24 統一為日系繪本風，有白天／夜晚兩套）

- 主站覆寫層在 `static/css/custom.css` **最後一段**「日系繪本風（全站）」，token 是 `--pb-*`（色值與破關地圖 `--adv-*` 相同）；靠 cascade 蓋掉上方舊的玻璃／3D／漸層樣式，新元件直接用 `--pb-*`，不要再引用 `--accent-*`
- Huninn 由 `layouts/partials/head.html` 的 Google Fonts 載入，Huninn 只有一種字重，標題不要靠 `font-weight: 700` 做層次
- **夜晚繪本**：預設跟系統深淺色；導覽列日夜開關（主題 header 的 `#checkbox`）選過就寫 `<html data-theme>` 與 localStorage `pb-theme`，`head.html` 開頭先套用避免閃色。夜晚 token 寫兩份：`@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` 與 `:root[data-theme="dark"]`（`custom.css`、`map.css`、`travel/single.html` 都是），改色要兩處一起改；元件不另寫深色規則，主題 liva-hugo 的 `--primary-text-color` 等變數也接到 `--pb-*`
  - 平塗底（黃、珊瑚、水色、若竹）上的字用 `--pb-on-flat`（兩種主題都是墨灰），不要用 `--pb-ink`（夜晚是米白）；按鈕改 `--pb-btn-fg`；偏移實色陰影用 `--pb-drop`；標題螢光筆底線用 `--pb-mark*`
  - 新寫的樣式**不要寫死顏色**（`#fff` 底、`#333` 字），一律用 token，否則深色時會變成深字配深底；`custom.css` 上方舊規則的寫死色已換成 token
  - 舊的 `dark-mode` class 已停用：主題 `initTheme()` 會在系統深色時加上它（配的是舊玻璃風深色樣式，半套），`assets/js/index.ts` 覆寫主題同名入口，呼叫前把 `localStorage.theme` 設成 `light`，再把 `#checkbox` 換成複本拿掉主題綁的事件、改綁 `data-theme`。`static/js/theme-switch.js` 沒有任何頁面載入
  - 驗證用 Playwright `color_scheme="dark"` 截圖；**新增 `assets/` 下的檔案要重開 `hugo server`**，否則還是用主題的版本
- 旅遊筆記版型 `layouts/travel/single.html` 的 `<style>` 自帶同一組色（`.tv` 內的變數，含夜晚值與 `--on-flat` / `--drop`），圖表文字與格線在執行時讀 `.tv` 的 token

### 破關地圖樣式（2026-10-24 改為日系繪本風）

- 與台南旅行介紹頁同一套：Huninn 字型（`list.html` 由 Google Fonts 載入）、和紙白 `--adv-paper`、墨灰 `--adv-ink` 2–3px 框、大圓角、珊瑚／山吹黃／水色／若竹綠平塗；token 全在 `map.css` 的 `:root`
- **夜晚繪本**：`map.css` 的 `@media (prefers-color-scheme: dark)` 只換 `--adv-*` token；行程地圖浮層 `.adv-tripmap` 重新宣告白天 token（底圖是淺灰）。海報、旅行介紹頁（`dating_map_docs.html`）仍只有淺色
- 平塗色太淺不能當文字色，小字強調用 `--adv-coral-deep` / `--adv-green` / `--adv-yellow-deep`；**平塗底（黃、珊瑚、水色、若竹）上的文字一律 `--adv-on-flat`**（夜晚 `--adv-ink` 是米白，放在黃底上看不見），不要 `#fff`；偏移實色陰影用 `--adv-drop`
- 卡片的分類色是右下平塗陰影（`color-mix` 把 `--cat-color` 混入 `--adv-cat-lift` 比例的墨色，夜晚提亮深色分類），桌面 `.adv-card-list` 右下留了內距避免被捲動容器裁掉
- `list.html` 的 Hero SVG 插圖用 `style="fill:var(--adv-…)"` 上色（SVG 屬性不吃 `var()`）

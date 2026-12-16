# HTML Structure & CSS Templates

完整的 HTML/CSS 模板，可直接套用。所有設計遵循：響應式、無 webfont 依賴、CDN-free（除可選的 Leaflet/Chart.js）、單檔自含。

---

## 完整 HTML 骨架

```html
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{地點} 觀光完全指南</title>
<style>
  /* CSS Variables 詳見下方 */
  /* Base styles 詳見下方 */
</style>
</head>
<body>
  <!-- Hero -->
  <!-- Intro -->
  <!-- Attractions -->
  <!-- Restaurants -->
  <!-- Activities -->
  <!-- Deep Dive A -->
  <!-- Deep Dive B (Alternative) -->
  <!-- Itinerary -->
  <!-- Tips -->
  <!-- Footer -->
</body>
</html>
```

---

## CSS Variables 系統

```css
:root {
  /* 主色系（海洋藍） */
  --ocean-deep: #0a3d5c;
  --ocean: #1a6985;
  --teal: #088395;
  
  /* 暖色系 */
  --sand: #e8d5a8;
  --sand-light: #f5ecd7;
  --coral: #e76f51;    /* 強調色：CTA、推薦 */
  --sunset: #f4a261;   /* 次強調 */
  
  /* 中性色 */
  --cream: #fdfaf3;    /* 背景 */
  --text: #2d3436;
  --text-light: #5a6770;
  
  /* 陰影 */
  --shadow: 0 4px 20px rgba(10, 61, 92, 0.12);
  --shadow-hover: 0 10px 35px rgba(10, 61, 92, 0.2);
}
```

**色彩使用準則**：
- 主標題、邊框：`--ocean-deep`
- 副色塊：`--ocean` / `--teal`
- CTA 按鈕、推薦標籤：`--coral`
- 警告/注意：`--sunset`
- 中性背景：`--cream`

如果是其他主題（如山林）可換色系：
- 森林綠：`#2d6a4f` / `#52b788` / `#74c69d`
- 沙漠色：`#cb997e` / `#ddbea9` / `#ffe8d6`

---

## Base Styles

```css
* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", 
               "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif;
  background: var(--cream);
  color: var(--text);
  line-height: 1.7;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

section { padding: 60px 0; }
```

**重要**：用 system fonts，不要 Google Fonts。離線開啟時沒網路也好看。

---

## Section 1: Hero

```html
<section class="hero">
  <div class="hero-content">
    <h1>地點名稱</h1>
    <p class="subtitle">副標題</p>
    <div class="hero-tags">
      <span class="tag">📍 距離資訊</span>
      <span class="tag">🌊 特色 1</span>
      <span class="tag">🦦 特色 2</span>
    </div>
  </div>
</section>
```

```css
.hero {
  position: relative;
  height: 70vh;
  min-height: 480px;
  background: linear-gradient(135deg, #0a3d5c 0%, #1a6985 40%, #088395 100%);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  text-align: center;
}

.hero::before {
  content: "";
  position: absolute;
  inset: 0;
  background-image: url("部落格 landscape 圖 URL");
  background-size: cover;
  background-position: center;
  opacity: 0.55;
  z-index: 0;
}

.hero::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(10,61,92,0.4) 0%, rgba(10,61,92,0.7) 100%);
  z-index: 1;
}

.hero-content { position: relative; z-index: 2; padding: 0 24px; max-width: 900px; }

.hero h1 {
  font-size: clamp(2.5rem, 6vw, 4.5rem);
  font-weight: 800;
  letter-spacing: -1px;
  margin-bottom: 16px;
  text-shadow: 0 2px 30px rgba(0,0,0,0.4);
}

.hero-tags {
  display: flex; flex-wrap: wrap; gap: 10px; justify-content: center;
}

.tag {
  background: rgba(255,255,255,0.15);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255,255,255,0.3);
  padding: 6px 16px;
  border-radius: 20px;
  font-size: 0.85rem;
}
```

---

## Section 2: Card Grid（景點/餐廳通用）

```html
<div class="grid">
  <div class="card">
    <div class="card-image">
      <div class="emoji-fallback">🐠</div>
      <img class="photo" 
           src="https://pic.pimg.tw/blogger/xxx.jpg" 
           alt="景點名稱（圖：部落客名）" 
           onerror="this.style.display='none'"
           loading="lazy">
      <span class="badge must-see">必訪</span>
    </div>
    <div class="card-body">
      <h3>中文名稱</h3>
      <div class="en-name">English Name</div>
      <p>描述文字...</p>
      <div class="meta">
        <span>💰 <strong>$XX</strong></span>
        <span>⏰ <strong>時間</strong></span>
        <span>📅 <strong>須訂位</strong></span>
      </div>
    </div>
  </div>
</div>
```

```css
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(310px, 1fr));
  gap: 28px;
}

.card {
  background: white;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: var(--shadow);
  transition: transform 0.3s ease, box-shadow 0.3s ease;
  display: flex;
  flex-direction: column;
}

.card:hover {
  transform: translateY(-6px);
  box-shadow: var(--shadow-hover);
}

.card-image {
  height: 220px;
  position: relative;
  background-color: var(--ocean);
}

.card-image .emoji-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 4rem;
  background: linear-gradient(135deg, var(--ocean) 0%, var(--teal) 100%);
  z-index: 1;
}

.card-image .photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 2; /* 蓋在 fallback 上 */
}

.badge {
  position: absolute;
  top: 14px;
  right: 14px;
  background: rgba(255,255,255,0.95);
  color: var(--ocean-deep);
  padding: 5px 12px;
  border-radius: 20px;
  font-size: 0.78rem;
  font-weight: 700;
  z-index: 3;
}

.badge.must-see { background: var(--coral); color: white; }
.badge.local { background: var(--sunset); color: white; }

.card-body { padding: 24px; flex: 1; }
.card-body h3 { font-size: 1.35rem; color: var(--ocean-deep); margin-bottom: 8px; }
.en-name { font-size: 0.9rem; color: var(--text-light); font-style: italic; margin-bottom: 14px; }
.card-body p { color: var(--text-light); margin-bottom: 16px; }

.meta {
  display: flex; flex-wrap: wrap; gap: 8px 16px;
  font-size: 0.85rem; color: var(--text-light);
  padding-top: 14px; border-top: 1px solid #eee;
}
```

---

## Section 3: 餐廳用餐時段 Chips

每張餐廳卡左上角加用餐時段 chip：

```html
<div class="card-image">
  <div class="emoji-fallback">🦞</div>
  <img class="photo" src="..." />
  <span class="badge must-see">招牌</span>
  
  <!-- 用餐時段 chips（左上） -->
  <div style="position: absolute; top: 14px; left: 14px; z-index: 3; display: flex; gap: 4px; flex-wrap: wrap; max-width: 140px;">
    <span style="background: #d4f1d4; color: #2d6a4f; padding: 3px 9px; border-radius: 12px; font-weight: 700; font-size: 0.72rem; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">🍱 午</span>
    <span style="background: #e8d8f5; color: #6a3a9c; padding: 3px 9px; border-radius: 12px; font-weight: 700; font-size: 0.72rem; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">🍷 晚</span>
  </div>
</div>
```

色系規範：
- 🥞 早餐 → 背景 `#ffe5b4`, 文字 `#b8590a`
- 🍱 午餐 → 背景 `#d4f1d4`, 文字 `#2d6a4f`
- 🍷 晚餐 → 背景 `#e8d8f5`, 文字 `#6a3a9c`

---

## Section 4: Featured Hero Card（突出主推）

當有特別推薦的項目（如 Carmel 首選餐廳），用 hero card 突出：

```html
<div style="background: linear-gradient(135deg, #fff8f0 0%, #fef3e6 100%); 
            border-radius: 20px; 
            padding: 36px; 
            margin-bottom: 36px; 
            box-shadow: var(--shadow); 
            border: 2px solid var(--coral); 
            position: relative; 
            overflow: hidden;">
  <div style="position: absolute; top: -10px; right: 24px; 
              background: var(--coral); color: white; 
              padding: 8px 20px; 
              border-radius: 0 0 12px 12px; 
              font-size: 0.85rem; font-weight: 800;">⭐ 首選</div>
  
  <div style="display: grid; 
              grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); 
              gap: 32px; 
              align-items: center;">
    <!-- 左：圖片或漸層 emoji 區 -->
    <!-- 右：詳細資訊 + meta box + CTA -->
  </div>
</div>
```

---

## Section 5: YouTube Embed（響應式 16:9）

```html
<div style="background: white; border-radius: 14px; overflow: hidden; box-shadow: var(--shadow);">
  <div style="position: relative; padding-bottom: 56.25%; height: 0; background: #000;">
    <iframe src="https://www.youtube.com/embed/VIDEO_ID" 
            title="影片標題" 
            frameborder="0" 
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
            allowfullscreen 
            style="position: absolute; top: 0; left: 0; width: 100%; height: 100%;" 
            loading="lazy"></iframe>
  </div>
  <div style="padding: 16px 18px;">
    <h4 style="color: var(--ocean-deep); font-size: 1rem; margin-bottom: 4px;">影片標題</h4>
    <p style="color: var(--text-light); font-size: 0.85rem;">影片描述</p>
  </div>
</div>
```

**Padding-bottom 56.25% 技巧**：維持 16:9 比例的響應式做法（9/16 = 0.5625 = 56.25%）。

---

## Section 6: Photo Gallery

```html
<div style="display: grid; 
            grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); 
            gap: 16px; 
            margin-bottom: 50px;">
  <figure style="margin: 0; background: white; 
                 border-radius: 12px; overflow: hidden; 
                 box-shadow: var(--shadow);">
    <img src="https://pic.pimg.tw/blogger/xxx.jpg" 
         alt="景物描述（圖：部落客）" 
         style="width: 100%; height: 200px; object-fit: cover; display: block;" 
         loading="lazy">
    <figcaption style="padding: 10px 14px; 
                       color: var(--text-light); 
                       font-size: 0.85rem;">
      圖片說明文字
    </figcaption>
  </figure>
  <!-- 重複多張 -->
</div>
```

**多主題分區展示**（如鯨魚 breach / lunge feeding / tail flukes 分區）：在每個 grid 前加 h4 標題即可。

---

## Section 7: Comparison Table

```html
<div style="background: white; border-radius: 18px; padding: 32px; 
            box-shadow: var(--shadow); overflow-x: auto;">
  <table style="width: 100%; border-collapse: collapse; min-width: 600px;">
    <thead>
      <tr style="border-bottom: 2px solid var(--ocean-deep);">
        <th style="padding: 14px 12px; text-align: left;">項目</th>
        <th style="padding: 14px 12px; text-align: center; color: #2d6a4f;">方案 A</th>
        <th style="padding: 14px 12px; text-align: center; color: var(--ocean);">方案 B</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #eee;">
        <td style="padding: 12px;"><strong>項目 1</strong></td>
        <td style="padding: 12px; text-align: center; color: #2d6a4f; font-weight: 600;">✓ 內容</td>
        <td style="padding: 12px; text-align: center;">⚠️ 內容</td>
      </tr>
      <!-- 重複多列 -->
    </tbody>
  </table>
</div>
```

**強烈建議**：對等比較永遠用表格，不要用文字描述。表格 + 顏色標示 = 一眼看懂。

---

## Section 8: Quote Box（引用實測心得）

```html
<div style="background: white; border-radius: 14px; padding: 28px; 
            box-shadow: var(--shadow); position: relative;">
  <div style="position: absolute; top: 8px; left: 18px; 
              font-size: 4rem; color: var(--coral); 
              opacity: 0.2; font-family: Georgia, serif; line-height: 1;">"</div>
  <p style="font-style: italic; color: var(--text); 
            line-height: 1.8; margin: 18px 0 12px;">
    引用內容⋯
  </p>
  <div style="display: flex; align-items: center; gap: 8px; 
              color: var(--text-light); font-size: 0.82rem; 
              padding-top: 12px; border-top: 1px solid #eee;">
    <span>—</span>
    <a href="連結" target="_blank" rel="noopener" 
       style="color: var(--coral); text-decoration: none; font-weight: 600;">作者名</a>
    <span>（補充說明）</span>
  </div>
</div>
```

---

## Section 9: Timeline（行程）

```html
<div style="background: white; border-radius: 18px; padding: 40px; box-shadow: var(--shadow);">
  <h3 style="color: var(--ocean-deep); text-align: center; margin-bottom: 24px;">📅 Day 1</h3>
  <div style="position: relative; padding-left: 32px;">
    <!-- 垂直線 -->
    <div style="position: absolute; left: 8px; top: 8px; bottom: 8px; 
                width: 2px; background: var(--sand);"></div>
    
    <!-- 每個 timeline item -->
    <div style="position: relative; padding-bottom: 24px;">
      <div style="position: absolute; left: -28px; top: 4px; 
                  width: 14px; height: 14px; border-radius: 50%; 
                  background: var(--coral); border: 3px solid white; 
                  box-shadow: 0 0 0 2px var(--coral);"></div>
      <div style="font-weight: 700; color: var(--coral); font-size: 0.92rem; margin-bottom: 4px;">09:00</div>
      <h5 style="color: var(--ocean-deep); margin-bottom: 4px;">活動標題</h5>
      <p style="color: var(--text-light); font-size: 0.93rem;">說明</p>
    </div>
    <!-- 重複多項 -->
  </div>
</div>
```

---

## Section 10: Tips Grid

```html
<div class="tips-grid">
  <div class="tip-card">
    <div class="tip-icon">🧥</div>
    <h4>標題</h4>
    <p>內容</p>
  </div>
  <!-- 6-8 個 -->
</div>
```

```css
.tips-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 20px;
}

.tip-card {
  background: white;
  border-radius: 14px;
  padding: 24px;
  box-shadow: 0 2px 12px rgba(10,61,92,0.08);
  border-left: 4px solid var(--coral);
}

.tip-card .tip-icon { font-size: 1.8rem; margin-bottom: 8px; }
.tip-card h4 { color: var(--ocean-deep); margin-bottom: 8px; }
.tip-card p { font-size: 0.92rem; color: var(--text-light); }
```

---

## Section 11: Final Verdict Banner（最終推薦）

```html
<div style="background: linear-gradient(135deg, var(--ocean-deep) 0%, var(--ocean) 60%, var(--teal) 100%); 
            color: white; border-radius: 20px; padding: 44px 40px; 
            text-align: center; position: relative; overflow: hidden;">
  <div style="position: absolute; top: -40px; right: -20px; 
              font-size: 12rem; opacity: 0.08; pointer-events: none;">🐋</div>
  <h3 style="font-size: 1.6rem; margin-bottom: 18px; position: relative;">🏆 最終建議</h3>
  <p style="font-size: 1.05rem; line-height: 1.9; opacity: 0.95; 
            max-width: 820px; margin: 0 auto; position: relative;">
    具體建議內容⋯
  </p>
</div>
```

---

## Section 12: Footer + Sources

```html
<footer style="background: var(--ocean-deep); color: white; 
               text-align: center; padding: 40px 24px; margin-top: 60px;">
  <div style="max-width: 900px; margin: 0 auto 24px; text-align: left; 
              background: rgba(255,255,255,0.08); padding: 24px 28px; border-radius: 12px;">
    <h4 style="margin-bottom: 12px; opacity: 0.9;">📷 照片與資料來源</h4>
    <p style="font-size: 0.85rem; opacity: 0.8; line-height: 1.8;">
      <strong style="color: #f4a261;">景點照片：</strong><br>
      水族館、罐頭廠街：<a href="URL" style="color: #f4a261;" target="_blank">部落客名稱</a><br>
      <!-- 重複多項 -->
      
      <strong style="color: #f4a261;">餐廳資訊（2026 年 5 月確認）：</strong><br>
      <!-- 重複多項 -->
      
      <strong style="color: #f4a261;">氣候數據：</strong>
      <a href="URL">Weather Spark</a>、<a href="URL">AccuWeather</a>
    </p>
  </div>
  <p>🌊 {地點} 觀光指南 · 為 2026 國慶連假行程設計</p>
</footer>
```

**Footer 鐵則**：
- 分類列出（景點 / 餐廳 / 活動 / 氣候）
- 每個來源含 URL
- 標註資料更新月份
- 用 `target="_blank" rel="noopener"`

---

## 響應式設計斷點

```css
@media (max-width: 600px) {
  .hero { height: 60vh; }
  .section-header h2 { font-size: 1.8rem; }
  .itinerary { padding: 24px; }
}
```

CSS Grid 自動響應：`repeat(auto-fit, minmax(310px, 1fr))` 在小螢幕會自動變單欄。

---

## CSS 避坑

❌ 不要用：
- Webfont（Google Fonts）— 離線會破版
- 外部 CSS framework（Tailwind CDN）— 增加 dependency
- `position: fixed` 在 header — 手機會擋畫面
- 純白背景配淡灰文字 — 對比不足

✅ 要用：
- System fonts
- CSS Variables 集中管理顏色
- `clamp()` 做響應式字體
- `loading="lazy"` 在所有圖片與 iframe

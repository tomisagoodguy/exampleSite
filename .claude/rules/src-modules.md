---
paths:
  - "src/**"
---

# src/ 模組說明

> **paths-scoped**：碰 `src/` 時自動載入。內容自 CLAUDE.md 原文搬來（2026-12-24），沒有改寫。

```text
src/
├── apps/adventure-map/     # 破關地圖（清單看板 + Supabase）
│   ├── data.ts             # 分類設定（CATEGORY_CONFIG）、地區名稱與介紹（REGION_LABEL / REGION_INFO）
│   ├── supabase.ts         # Supabase client、CRUD、Realtime 訂閱、懶人包（fetchGuides）與成就（fetchAchievements）讀取
│   ├── geocode.ts          # 提案／編輯時以 ArcGIS 自動補座標
│   ├── voice.ts            # 懶人包語音導覽（Web Speech API，逐段朗讀＋目前站狀態）
│   ├── poster.ts           # 行程海報：Canvas 繪卷海報／時程甘特＋匯出 PNG（不畫地圖圖磚，避免 canvas tainted）
│   ├── tripplanner.ts      # 🧳 長假規劃器：從懶人包組多日方案（純函式＋modal，動態載入）
│   ├── tripmap.ts          # 旅行行程地圖：分天編號路線＋箭頭、播放動畫、吃的／逛的圖層、站點附近資訊卡、定位
│   ├── countymap.ts        # 台灣縣市地圖選擇器（願望清單、懶人包的「🗺️ 地圖選」）
│   ├── island3d.ts         # 地圖選的 🏝️ 立體小島（Three.js，動態載入）
│   ├── specialties.ts      # 各縣市名產清單（縣市地圖選了縣市後列出來）
│   ├── taiwan-shape.ts     # 縣市 SVG 路徑（scripts/build-taiwan-shape.py 產生）
│   ├── photos.ts           # 回憶照片：合併 R2 紀錄與舊靜態照片、卡片縮圖列、燈箱、讀不到時換通行碼
│   ├── photo-upload.ts     # 📷 加照片視窗（分包）；縮圖與去 EXIF 在 photo-encode.ts
│   ├── photo-manage.ts     # 照片編輯說明、換地方視窗（分包）
│   ├── update-check.ts     # 🎉 有新版提示：比對線上頁面的版本，點了換掉手機存的舊頁面
│   ├── paging.ts           # PostgREST 超過 1000 筆的分頁讀取
│   ├── ledger.ts           # 💰 公帳分頁：流水、核對信用卡帳單、月度回顧、記一筆表單
│   ├── fly.ts              # 換階段動畫：重畫前 captureCard、refresh 後 flyCard，卡片飛到新位置（看不到就飛進分頁按鈕／流程條），靠卡片上的 data-place 找新卡片
│   ├── ui.ts               # 面板 UI 邏輯（面板、懶人包時間軸、成就徽章、Modal、Toast）
│   └── index.ts            # 入口，組合各模組
└── shared/
    └── types.ts            # PlaceEntry 等共用型別
```

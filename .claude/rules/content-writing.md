---
paths:
  - "content/**"
  - "notes-inbox/**"
  - ".obsidian/**"
---

# 內容撰寫規範

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 CLAUDE.md 原文搬來（2026-12-16），沒有改寫。


### 交稿前潤稿

- 新寫或整理 `content/` 下的文章（含消化 `notes-inbox`），交稿前先調用 `humanizer-zh-tw` skill 潤一次
- 使用者自己手寫的段落**不改**，只給建議

### Lifestyle 文章結構

每篇文章放在 `content/lifestyle/<文章名稱>/`，圖片與 `index.md` 同層：

```yaml
---
title: "文章標題"
date: 2026-03-28T00:00:00+08:00
description: "一句話摘要"
type: "lifestyle"
image: "成品.jpg"       # 封面圖（同資料夾檔名）
categories:
  - "法式料理"
tags:
  - "主菜"
---
```

### 圖片嵌入

```markdown
![圖片說明](檔案名稱.jpg)          # ✅ 正確：相對路徑
{{< figure src="..." >}}           # ❌ 禁止：此主題不支援
```

- **照片說明一律放在照片外面（下方說明列），不要疊在照片上**，也不要刪掉說明。遊記 `day` / `stop` shortcode 的 `imgs="檔名|說明"` 會輸出成照片下方的 `figcaption`；新增照片版型時，`figcaption` 不用 `position:absolute` 疊在圖上，參考 `layouts/travel/single.html` 的 `.travel-day__gallery figcaption`

### Markdown 表格

pipe 左右必須有空格，separator 使用 `---`：

```markdown
| 食材 | 數量 |
| --- | --- |
| 鴨胸 | 3 塊 |
```

### Obsidian 筆記庫（repo 根目錄＝vault）

- 設定在 `.obsidian/app.json`（進版控）：Markdown 連結（非 `[[wikilink]]`）、相對路徑、附件放同資料夾，對齊 Hugo page bundle；`layouts/`、`src/`、`static/`、`themes/` 等程式目錄已從 Obsidian 排除
- **收件匣 `notes-inbox/`**：剪藏、草稿先放這裡，不在 `content/` 底下所以 Hugo 不發布（repo 公開，GitHub 上看得到）；模板在 `notes-inbox/_templates/`
- 使用者說「消化 notes-inbox」：整理成 `content/<分區>/<文章名稱>/index.md`，前置欄位照上方 Lifestyle 格式並加 `draft: true`，圖片搬進同資料夾，刪掉處理完的原稿；剪藏只留摘要與來源連結，不貼別人全文
- ❌ 不要寫 `[[...]]` 或 `![[...]]`：Hugo 不轉換，會原樣顯示在頁面上

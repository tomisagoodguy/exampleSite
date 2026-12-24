---
paths:
  - ".archify/**"
  - ".claude/skills/archify/**"
---

> **paths-scoped**：碰到上面這些檔案時自動載入；使用者要畫架構圖時要主動 Read（見 CLAUDE.md「架構圖」）。內容自 CLAUDE.md 原文搬來（2026-12-24），只把標題升一級，沒有改寫。

# 架構圖（archify skill）

[archify](https://github.com/tt-a1i/archify) 是 Claude Code 的 skill，能把程式碼畫成可互動的單檔 HTML 架構圖（架構、流程、時序、資料流、ERD 等），也能做相依性與耦合分析。

- **什麼時候用**：要看懂某塊功能的架構（例如破關地圖網頁和 LINE bot 共用的資料流）、改大功能前先畫現況、寫 PR 說明需要一張圖時，直接說「用 archify 畫…」。一般小修改不用。
- **安裝（本機一次，只裝在這個專案）**：在 repo 根目錄執行下面這行，會裝到 `.claude/skills/archify/`。skill 本身約 26 MB，已列入 `.gitignore`，不進版控，換電腦要重裝。需要 Node 18 以上；這是 `npx`，不違反「禁止 npm install」。

  ```bash
  npx -y skills@latest add tt-a1i/archify --skill archify --agent claude-code --copy --yes
  ```

- **輸出位置**：產生的圖放在 `.archify/<類型>-<名稱>-<時間>/`，已列入 `.gitignore`。要放進文章或 PR 的圖再自己複製出來。
- **網路**：archify 交付圖時會到 `archify.si` 抓一次更新清單（只是提醒有新版，不會上傳程式碼）。不想連網就設 `ARCHIFY_UPDATE_CHECK_DISABLED=1`。瀏覽器檢查用本機 Chrome。
- **不要做**：不要把 explainer 模式寫進全域 `~/.claude/CLAUDE.md`，也不要讓它自動更新；要更新時重跑上面的安裝指令。

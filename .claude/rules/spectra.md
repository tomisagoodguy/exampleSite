---
paths:
  - "openspec/**"
  - ".spectra.yaml"
  - ".spectra/**"
---

# Spectra（SDD）設定與 CLI 陷阱

> **paths-scoped**：碰到上面這些檔案時自動載入；只下 `spectra` 指令時要主動 Read（見 CLAUDE.md「Spectra（SDD）流程」）。內容自 CLAUDE.md 原文搬來（2026-12-24），沒有改寫。什麼改動要走 Spectra 仍寫在 CLAUDE.md。

- 專案 context 在 `openspec/config.yaml`，`spectra init --force` 會把它清回範本，重跑後要補回
- 專案沒有測試框架，`.spectra.yaml` 不開 `tdd`；也不開 `worktree`（junction 共用 `node_modules`，拆 worktree 曾連主目錄的一起刪）
- CLI 陷阱（實測於 scrivener-flow）：
  - 沒有 `spectra sync`；`spectra archive <name>`（不加 `--skip-specs`）就會把 delta specs 併入 `openspec/specs/`
  - `spectra task done <change> <id>` 的 `<id>` 是數字流水號，不是 `tasks.md` 的 `1.1`；先用 `spectra instructions apply --change <name> --json` 查
  - 長 artifact 不要用 heredoc 餵 `--stdin`（會被靜默截斷但仍顯示驗證通過），先 Write 成檔再 `< <file>`，寫完數 `#### Scenario` 核對
  - `spectra analyze` 逐字比對：`tasks.md` 每條要引用 spec 的 `Requirement: <名稱>` 與 design 決策標題原文，否則報 Warning

---
paths:
  - "openspec/**"
  - ".spectra.yaml"
  - ".spectra/**"
---

# Spectra（SDD）設定與 CLI 陷阱

> **paths-scoped**：碰到上面這些檔案時自動載入；只下 `spectra` 指令時要主動 Read（見 CLAUDE.md「Spectra（SDD）流程」）。內容自 CLAUDE.md 原文搬來（2026-12-24），沒有改寫。什麼改動要走 Spectra 仍寫在 CLAUDE.md。

- 專案 context 在 `openspec/config.yaml`，`spectra init --force` 會把它清回範本，重跑後要補回
- 只有 LINE 共用邏輯與 Python 腳本有測試、網頁 UI 沒有，`.spectra.yaml` 不開 `tdd`（先寫測試的規則在 `openspec/config.yaml`）；也不開 `worktree`（junction 共用 `node_modules`，拆 worktree 曾連主目錄的一起刪）
- 升級 Spectra（桌面版裝在 `%LOCALAPPDATA%\Spectra`，CLI 是同目錄的 `spectra.exe`）：從 GitHub release 下載 `Spectra_<版本>_x64-setup.exe`，用 `/S` 靜默安裝，再在專案根目錄跑 `spectra update` 重新產生 `.claude/skills/spectra-*` 和 CLAUDE.md 的 SPECTRA 區塊。**不要用 `init --force`**（會清掉 `config.yaml`）。`update` 會把 `.claude/settings.json` 的鍵重新排序，內容不變，用 `git checkout` 還原就好
- CLI 陷阱（實測於 scrivener-flow）：
  - 沒有 `spectra sync`；`spectra archive <name>`（不加 `--skip-specs`）就會把 delta specs 併入 `openspec/specs/`
  - `spectra task done <id> --change <name>`：3.1.0 起 `<id>` 可以直接用 `tasks.md` 的 `2.1`，也可以用從 1 開始的順序號
  - 只 commit 屬於某個 change 的檔案：用 `/spectra-commit`（3.1.1 起底層是 `spectra commit`，你已經 `git add` 的其他檔案不會被一起帶進去）
  - 長 artifact 不要用 heredoc 餵 `--stdin`（會被靜默截斷但仍顯示驗證通過），先 Write 成檔再 `< <file>`，寫完數 `#### Scenario` 核對
  - `spectra analyze` 逐字比對：`tasks.md` 每條要引用 spec 的 `Requirement: <名稱>` 與 design 決策標題原文，否則報 Warning

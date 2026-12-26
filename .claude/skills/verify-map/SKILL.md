---
name: verify-map
description: 破關地圖（adventure-map）端到端驗證：型別、deno 測試、check 腳本、yarn build、分包檢查，再用 Playwright 加假資料實際操作手機與桌面畫面，並想辦法弄壞它（斷線、密碼錯、空資料、500、超長與 HTML 輸入、連按兩次）。改完 src/apps/adventure-map、layouts/adventure-map、supabase/functions/line-webhook、scripts/check-*.ts 之後，宣告完成、commit 或 push 之前使用；使用者說「驗證破關地圖」「跑一次驗證」「確認沒壞」時也用。
---

# 破關地圖驗證

目標是找出哪裡壞了，不是證明它沒壞。

## 1. 跑腳本

在 repo 根目錄（約 40 秒，timeout 給 300 秒）：

```bash
uv run --with playwright python -I .claude/skills/verify-map/scripts/verify_map.py
```

| 選項 | 什麼時候用 |
| --- | --- |
| `--only checks` | 只改了 line-webhook 或純函式，沒動畫面 |
| `--only ui --scenario propose_abuse` | 修某個情境時反覆跑；`--scenario` 可重複 |
| `--skip-build` | 確定 bundle 已經是最新的才用 |

縮小範圍只用在修的過程，**宣告完成前要不帶選項完整跑一次**。

- 腳本自己找空的 port 起 `hugo server`，結束時關掉；不必先開，也不要關別人開的
- 會執行 `yarn build`，改寫 `static/js`、`static/css`、`static/assets`。跑完看 `git status`，有變動代表原本的 bundle 不是最新的，要跟原始碼一起 commit
- 對外連線全部擋掉，REST 用假資料回應，**不會碰正式的 Supabase、LINE、照片 Worker**。不要為了讓測試通過而放行

## 2. 看截圖

截圖在 `logs/verify-map/`，檔名是 `<情境>-<畫面>.png`，失敗的是 `<情境>-FAILED.png`。用 Read 打開跟這次改動有關的那幾張：文字重疊、被裁掉、顏色不對，腳本都抓不到。

## 3. 針對這次的改動再弄壞一次

固定情境只涵蓋共通的部分。想一個這次改動特有的壞法並實際操作，例如新表單就連按兩次送出、填到一半關掉、日期填過去；新清單就放 0 筆與 3,000 筆。

值得留下來的，在 `verify_map.py` 加一個情境函式並放進 `SCENARIOS`：

- docstring 第一行寫「怎麼弄壞：應該怎樣」，會直接出現在報告
- 後端的壞法加在 `FakeApi`，不要在情境裡另外攔截
- 情境互相獨立、同時執行，不要共用狀態或寫死日期（用 `day(0)`）

## 4. 回報

照這個順序，不要只說「都通過了」：

1. PASS 或 FAIL、幾項通過，以及實際跑的指令
2. 每個失敗：情境、實際看到什麼、錯誤原文、在哪個 `檔案:行號`
3. 第 3 步多試了什麼、結果如何
4. 沒驗到的部分

- 失敗時先分清楚是網站壞了還是測試寫錯；確定是測試寫錯才改測試
- 不要為了變綠而刪情境、放寬條件。這次改動以前就壞的，照樣回報並註明

## 腳本驗不到的

- 正式資料庫的 RLS、RPC、SQL 函式（`safeupdate` 這類問題要實際打一次 RPC）
- LINE 上的真實訊息與卡片、照片 Worker、Realtime 即時同步
- Service Worker（測試時關掉了）與 iPhone Safari（用的是 Chrome）
- 部署後的快取

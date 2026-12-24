## 1. LINE

- [x] 1.1 Requirement: Single feature catalog — 依「清單放純模組 menu.ts」建立 supabase/functions/line-webhook/menu.ts；menu_test.ts 確認 COMMANDS 每個類型都有對應項目，且每個項目的文字都解析得出來（驗證：deno test）
- [x] 1.2 [after: 1.1] Requirement: Feature menu on LINE — 「選單」等字與每則回覆的「📋 全部功能」都能打開分組卡片，提醒項目只給主人私訊（驗證：deno test 檢查大小與提醒項目）
- [x] 1.3 [after: 1.2] Requirement: Guided input for commands that need content — 依「補字用 LINE 的 fillInText」打開鍵盤並回範例，回憶列出最近去過的地點（驗證：deno test、deno check）
- [x] 1.4 [after: 1.3] Requirement: Unrecognised private messages get a way forward — 私訊看不懂回一句話加按鈕，群組與聊天室不出聲（驗證：deno test、deno check）
- [x] 1.5 [after: 1.1] 依「圖文選單改 12 格」更新 richmenu.ts 並用 scripts/build-richmenu.py 產圖，格子順序與 cells() 一致（驗證：deno test、目視圖檔）

## 2. 網頁

- [x] 2.1 [after: 1.4] Requirement: Grouped menu on the web helper — 小幫手改分組按鈕與可點的詞，不支援的文字顯示看不懂（驗證：yarn build、tsc、Playwright 390px 與桌面、白天與夜晚）

## 3. 文件

- [x] 3.1 [after: 2.1] CLAUDE.md 補選單規則與新增指令時要同步的地方（驗證：讀回內容與程式一致）

## Why

LINE bot 約有 60 個指令，圖文選單只放得下 9 個，其他要知道關鍵字才叫得出來；私訊打錯時 bot 不回應，使用者無從得知能做什麼。

## What Changes

- 新增一份功能清單（分組、按鈕文字、一句說明），LINE 與網頁共用
- LINE 打「全部功能」「選單」「說明」等字，或按任何回覆下方的「📋 全部功能」，回一組左右滑的選單卡片
- 需要補內容的指令（想去、去過、抽籤…）按了會打開鍵盤並帶好開頭，同時回範例與可直接按的選項
- 私訊看不懂時改回一句話加按鈕；群組維持不出聲
- 圖文選單由 9 格改 12 格，加入全部功能、最近活動、今天行程
- 網頁「🤖 小幫手」改成分組按鈕，需要補字的指令附可點的詞

## Capabilities

### New Capabilities

- `feature-menu`: 不用記關鍵字也能找到並使用 bot 的每個功能

### Modified Capabilities

(none)

## Impact

- Affected specs: feature-menu
- Affected code:
  - New: supabase/functions/line-webhook/menu.ts, supabase/functions/line-webhook/menu-cards.ts, supabase/functions/line-webhook/menu_test.ts, scripts/build-richmenu.py
  - Modified: supabase/functions/line-webhook/parse.ts, supabase/functions/line-webhook/index.ts, supabase/functions/line-webhook/richmenu.ts, supabase/functions/line-webhook/line_five_test.ts, src/apps/adventure-map/helper.ts, src/apps/adventure-map/styles/list.css, static/adventure-map/line/richmenu.png, CLAUDE.md

## Context

指令在 parse.ts 的 COMMANDS 與各段規則；回覆由 index.ts 組成。網頁小幫手透過 /web-ask 跑同一支指令，但只收 WEB_ASK_TYPES 列的類型。

## Goals / Non-Goals

**Goals:**

- 每個功能至少有一條只靠按鈕的路；清單只維護一份

**Non-Goals:**

- 不改任何指令原本的行為，原本的關鍵字照舊可打
- 不新增推播、不動資料庫
- 網頁已有自己畫面的功能（記帳、活動、大餐…）不塞進小幫手

## Decisions

### 清單放純模組 menu.ts

網頁要能直接 import，所以 menu.ts 不碰 Deno 與 npm:。LINE 卡片排版另放 menu-cards.ts。
以測試比對 COMMANDS 的每個類型都有對應項目，避免之後加指令忘了加按鈕。

### 補字用 LINE 的 fillInText

postback 帶 inputOption=openKeyboard 與 fillInText，手機會直接打開鍵盤並帶好開頭。
電腦版 LINE 不支援，所以同時回一則範例。另一個做法是多步驟問答，需要存對話狀態，不採用。

### 圖文選單改 12 格

原本 9 格都保留（API 選單會蓋掉手動設的記帳六格），改 4 欄 3 列加 3 格。圖由 scripts/build-richmenu.py 產生。

## Implementation Contract

- Behavior: 「全部功能」回 carousel；`{"s":"fill","k":<代號>}` 回範例與選項
- Interface / data shape: `MENU_GROUPS: MenuGroup[]`，項目是 text（直接送）、fill（補字）、liff、url 其中一種
- Failure modes: 回憶讀不到去過的地點時只回範例；代號不認得時回「看不懂」加選單按鈕
- Acceptance criteria: menu_test.ts 全過、既有測試不壞、網頁 390px 與桌面實測
- Scope boundaries: in scope 為選單、補字引導、看不懂的回覆、圖文選單與網頁小幫手；out of scope 為指令本身的行為

## Risks / Trade-offs

- [carousel 上限 50 KB] → 測試檢查大小
- [私訊隨手打字也會得到回覆] → 只回一句短文字，不貼整張選單；回覆訊息不計推播額度

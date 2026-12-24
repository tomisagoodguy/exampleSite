## Context

破關地圖目前手機版的結構（2026-12-24 程式現況）：

- `layouts/adventure-map/list.html` 的 `#adv-tabbar` 分兩層：下層 `.adv-mode`（🎒 玩／💰 記帳），上層 7 個 `.adv-tab`（`idea`、`proposed`、`itinerary`、`guides`、`achievements`、`trips`、`events`）；公帳時上層換成 `#adv-tabbar-ledger-new`
- `index.ts` `setupTabBar` 的 `setActive(tab)` 把分頁寫到 `#adv-app-root[data-active-tab]`，同時同步手機列、桌面 `#adv-deskbar`、流程條；`defaultTab()` 依提案 → 行程 → 願望 → 懶人包選開場；`?tab=ledger|explore` 從 LINE 連進來
- `renderAll` → `renderActiveTab` 依 `activeRenderGroup()` 只畫目前看得到的那組（`plan`、`guides`、`achievements`、`trips`、`events`、`ledger`），其他標 dirty
- 願望清單由 `ui.ts` `renderSections` → `renderAutoFound`（🤖 最近幫你找到的）＋`renderIdeaTiers`（分組按鈕＋「🗺️ 地圖選」縣市選擇）＋`renderIdeaGroups`（區域 `<details>`，預設收合）
- 反應與按讚規則已有純函式：`supabase/functions/line-webhook/reactions.ts`（`isNoped`、`isFired`，沒有 import，網頁可直接引用，`linetools.ts` 已用同樣方式共用 `nearby.ts`）；下雨判斷 `weather-rules.ts` `isWet`
- 天氣：`rainplan.ts` 內部的 `requestWeather` 打 Open-Meteo（未 export）
- 地圖套件 `leaflet`、`leaflet.markercluster` 已是相依套件；`tripmap.ts`、`guide-map.ts` 都是動態載入的分包

資料現況（SQL 實測，2026-12-24）：idea 3,459 筆（近 30 天 2,351 筆、最早 2026-09-12）、done 26、confirmed 2；idea 中按讚 10、備註含「寶寶」13、表情投票 0、`stale_reason` 2、沒座標 713。

手機稽核基準（`scripts/mobile-ia-audit.py`，390×844、假資料規模同上）見文末「改版前基準」；稽核找出的前三痛點：找候選只能逐列掃、篩選列佔 4 層、每頁重複 Hero＋橫幅約 335px，另有行程頁先列已去過。

## Goals / Non-Goals

**Goals:**

- 手機底部列固定 4 個入口，之後加功能只加子畫面，不再加底部按鈕
- 打開手機版不用翻清單就看到「今天可以去哪」
- 3,000+ 筆願望清單以搜尋、快速篩選、地圖為主要入口，表過態的永遠在最前面
- 舊的 `?tab=` 連結（LINE 帳本、看雷達圖）不會壞

**Non-Goals:**

- 桌面版規劃看板與 deskbar 不重排（只需不壞）
- 不新增資料表、欄位、RPC；不刪除或封存地點
- 不改 LINE bot 的推薦與推播
- 不補座標

## Decisions

### 分頁群組只是 data-active-tab 之上的一層

保留現有 7＋1 個 `data-active-tab` 值與各 `.adv-section[data-tab]`，另加一個 `today` 值；新增常數 `TAB_GROUP`（放在 `src/apps/adventure-map/tabs.ts`，跟 `groupDefaultTab`、`resolveTabParam`、`mobileOpeningTab` 一起當純函式測，`scripts/check-tabs.ts`；`today|idea|guides|events` → `explore`、`proposed|itinerary` → `plan`、`achievements|trips` → `memories`、`ledger` → `ledger`），`setActive` 依它更新新的底部列與子畫面切換列，並把群組寫到 `#adv-app-root[data-active-group]`。
理由：`map.css` 依 `data-active-tab` 藏篩選列、`activeRenderGroup`、dirty 重畫、桌面 deskbar 全部照舊運作，改動面最小。
替代方案：改成 4 個新的 tab 值並重寫 render 分組——要動所有 CSS 選擇器和 LINE 連結，風險高、收益小。

### 子畫面切換列用一個共用元件

`#adv-subnav` 放在看板頂端（`position: sticky`），由 `setActive` 依群組重畫按鈕；記帳群組隱藏。手機（<900px）才顯示，桌面維持 deskbar。
替代方案：每個群組各自寫一排按鈕——重複、難維持順序一致。

### 熱度與今天推薦是純函式、放在 src/apps/adventure-map

`heat.ts` 輸出 `placeHeat(p, today)`、`isBaobaoWant(p)`；`today.ts` 輸出 `todayPicks(places, { today, inSeason, wet })`（季節由 `today` 推算，不另傳）。兩者不碰 DOM、不讀網路，引用 `reactions.ts` 的 `isNoped`／`isFired`，季節用 `month-rules.ts` 的 `seasonOfMonth`（12–2 月 winter）；地點本身沒有季節欄位（2026-12-24 apply 時查證 `dating_map_places` 無 `seasons`，`PlaceEntry.seasons` 永遠是空的），改用「有這個地點當站的懶人包標了哪些季節」（`placeSeasons(guides)`，全年皆宜的懶人包不算，使用者 2026-12-24 選定），用 `scripts/check-heat.ts`、`scripts/check-today-picks.ts`（`node:assert`，`npx -y tsx` 執行）驗證規格裡的 Example 表。
理由：專案沒有測試框架，既有慣例就是 `scripts/check-*.ts`。
替代方案：沿用 LINE 的 `suggest.ts`——它以懶人包為單位且綁 Supabase 讀取，網頁要的是地點層級的推薦，硬接要拆很多。

### 天氣沿用 rainplan 的請求

把 `rainplan.ts` 的 `requestWeather` 與 `DayWeather` 改為 export，推薦畫面只查一個點（士林站 25.0936, 121.5262、今天），5 秒逾時；`isWet` 判斷沿用 `weather-rules.ts`。推薦畫面動態 import `rainplan`（已是分包）。
替代方案：在 `today.ts` 另寫一支 Open-Meteo 請求——重複實作。

### 願望清單地圖是新分包 placemap.ts

`placemap.ts` 用 `leaflet` + `leaflet.markercluster` 畫篩選後的地點，由「清單｜地圖」切換時 `import('./placemap')` 載入；載入失敗走既有 `chunkFailed`。現有「🗺️ 地圖選」（縣市選擇）保留在分組按鈕裡，不合併。
理由：首屏不帶 Leaflet；聚合解決 2,700+ 個點的效能。
替代方案：沿用 `guide-map.ts` 的熱度圖——那是懶人包站點的熱度，不是可點選的地點清單。

### 快速篩選與既有篩選列並存

快速篩選標籤（附近、下雨可去、寶寶要去、新加入）是願望清單專屬狀態，和既有分類／地區／雨天篩選以 AND 疊加；「下雨可去」標籤直接切換既有 `currentAttr.rainOnly`，不另存一份。
替代方案：拿掉既有篩選列——分類篩選仍有人用，且桌面共用。

### 非推薦畫面改用精簡標題列

手機上完整 Hero 與可關橫幅只在探索 › 推薦顯示；其他子畫面改顯示 ≤64px 的精簡標題列，Hero 上的動作按鈕（最近行程、現在去哪吃、吃大餐等）收成一排可橫向捲動的小按鈕，沿用原本的 id 與處理函式。用 `#adv-app-root[data-active-tab]` 搭配 CSS 切換，不複製 DOM。
理由：稽核量到每頁重複佔約 335px，短頁內容被擠到底部列下方。
替代方案：整個拿掉 Hero——「最近行程要去哪？」是情境 B 最短路徑，不能拿掉。

### 進階篩選收進底部面板

手機上既有分類（`#adv-filter-mount`）、屬性（`#adv-attr-mount`）、地區（`#adv-region-mount`）篩選列移到「⚙️ 篩選」開出的底部面板，原本的 render 函式不變，只換掛載位置與顯示方式；桌面維持原位。願望清單列加上按讚／🔥 的名字小標與 ☔ 室內標。
替代方案：刪掉分類篩選——仍有人用，桌面共用。

### 行程先列未來

行程排序改為（`groupItineraryByDay` 本身不變，在 `ui.ts` 呼叫端把各天拆成未來與過去）：今天以後的日子由近到遠 → 未排日期 → 過去的日子由近到遠收進一個預設收合的「📒 已去過 N 天」。手機桌面都套用（是內容排序，不是版面）。

### 開場分頁在手機與桌面分開判斷

`defaultTab()` 在 `matchMedia('(max-width: 899px)')` 時：有提案 → `proposed`，否則 → `today`；桌面維持原邏輯（`today` 在桌面不顯示）。

## Implementation Contract

**Behavior**

- 手機（<900px）底部列單層 4 顆；點群組顯示該群組上次的子畫面；子畫面切換列 sticky 在頂端
- 探索 › 推薦：最多 5 張地點卡＋1 張本月懶人包入口卡；下雨時有 ☔ 橫幅且只推室內；每張卡「🗳️ 提案」「👎 不要」
- 探索 › 願望清單：最上面「💕 我們挑過的」（heat ≥ 2，最多 12 筆）→ 搜尋＋快速篩選列（含筆數）→ 清單｜地圖切換 → 原有分組與區域清單
- 記帳：沒有子畫面列，「＋ 記一筆」改為浮動按鈕（沿用 `#adv-tabbar-ledger-new` 的處理函式）

**Interface / data shape**

- `TAB_GROUP: Record<TabId, 'explore' | 'plan' | 'memories' | 'ledger'>`，`TabId` 為 `today | idea | guides | events | proposed | itinerary | achievements | trips | ledger`
- `#adv-app-root` 多一個屬性 `data-active-group`
- `placeHeat(p: PlaceEntry, today: string): number | null`
- `placeSeasons(guides: { seasons: string[]; stops: { place_id: number | null }[] }[]): Map<number, Set<string>>`
- `todayPicks(places: PlaceEntry[], opts: { today: string; inSeason: Map<number, Set<string>>; wet: boolean | null }): { place: PlaceEntry; reasons: string[] }[]`（`wet: null` 代表天氣查不到）
- `openPlaceMap(mount: HTMLElement, places: PlaceEntry[], onPropose: (p: PlaceEntry) => void): Promise<{ update(places: PlaceEntry[]): void }>`（每次篩選後用 `update` 重畫，同一個 mount 只建一次地圖）

**Failure modes**

- 天氣請求失敗／逾時 → `wet: null`，不顯示橫幅、不跳錯誤
- 定位被拒 → 「📍 附近」關閉並 toast「沒拿到位置，先用其他篩選」
- `placemap` 分包載入失敗 → 切回清單並顯示既有分包失敗訊息
- 推薦沒有任何候選 → 空狀態＋「去願望清單挑」按鈕

**Acceptance criteria**

- `npx -y tsx scripts/check-heat.ts`、`scripts/check-today-picks.ts`、`scripts/check-tabs.ts`、`scripts/check-quickfilter.ts` 全過，涵蓋規格裡的 Example 表與純函式能驗的 Scenario
- tsc 無錯誤：`npx tsc --noEmit --strict --target es2020 --module esnext --moduleResolution bundler --lib es2022,dom,dom.iterable --allowImportingTsExtensions --skipLibCheck src/apps/adventure-map/index.ts src/apps/adventure-map/placemap.ts`（CLAUDE.md 那行用 `es2020` lib，`line-webhook` 的 `.at()`／`Object.hasOwn` 會報 TS2550、`.ts` 副檔名 import 報 TS5097，不是這次的程式；Vite 預設輸出本來就支援 es2022）；`yarn build` 成功；`CHECK_BUNDLE_ALL=1 python .githooks/check-bundle.py` 通過；`static/assets/placemap-*.js` 存在且入口 bundle 不含 markercluster
- `scripts/mobile-ia-audit.py` 改版後重跑：390px 底部列 4 顆不截字；情境 A（找台北下雨可去、寶寶想去的點）步驟數少於改版前基準；所有分頁無主控台錯誤
- Playwright 截圖確認 390px 與 1280px、白天與夜晚主題各一輪；1280px 的 deskbar 與規劃看板和改版前截圖一致
- `?tab=` 對照表每一列實測一次

**Scope boundaries**

- In scope：手機導覽、精簡標題列、推薦子畫面、願望清單的挑過的／快速篩選／進階篩選面板／列上標記／地圖、行程先列未來、舊連結相容、`.claude/rules/adventure-map-ui.md` 更新
- Out of scope：桌面版重排、LINE bot、資料表與 RPC、補座標、懶人包／成就／旅行／公帳分頁內部版面

## Risks / Trade-offs

- [熱度訊號太少：目前只有 23 筆有表態] → 推薦以季節與新加入補位；上線後表態越多推薦越準，推薦卡的「👎 不要」本身也會產生訊號
- [`today` 只在手機顯示，桌面與手機開場不同] → 規格明確寫出兩種開場；桌面重整的後續 change 再決定桌面要不要推薦
- [底部列從兩層變一層，習慣「🎒 玩／💰 記帳」的使用者要重新找] → 記帳仍是獨立一顆，位置在最右，和原本相同
- [setActive 已經同步很多東西，再加群組容易漏] → 群組只由 `TAB_GROUP` 推導，不另存狀態；`?tab=` 對照表逐列實測
- [Leaflet CSS 與 markercluster CSS 只在分包載入] → 驗收時在地圖模式截圖確認聚合圈樣式正確，夜晚主題也要看

## 改版前基準

2026-12-24 量測（Playwright、390×844、本機假資料 idea 3,459／done 26／confirmed 2、沒有網路延遲；懶人包、成就、旅行、活動、公帳是空陣列，那幾頁只看版面結構）。改版後用同一支腳本重跑，結果寫在本節下方。

| 分頁 | 首屏第一個可操作內容 | 頁高（屏） |
| --- | --- | --- |
| 行程（目前開場頁） | Hero 按鈕，接著投票卡 | 4.73 |
| 願望清單 | 搜尋框（y≈365） | 2.34（全收合） |
| 提案中 | 搜尋框 | 1.2 |
| 懶人包 | 搜尋框 | 1.61 |
| 成就 | 搜尋框 | 1.74 |
| 旅行 | ＋新增旅行（y≈427） | 1.2 |
| 活動 | ＋新增活動（y≈427） | 1.2 |
| 記帳 | ＋記一筆（y≈369） | 1.26 |

- 每個分頁頂端都重複 Hero（約 245px）加可關橫幅（約 90px），內容從 y≈365–430 才開始；底部固定列約 119px
- 情境 A（台北、下雨可去、寶寶想去）：5 下（願望清單 → 篩選 → 雨天可去 → 北北基 → 展開大安區），展開後 88 列、多 9.25 屏；沒有「寶寶想去」篩選，列上也看不到誰按讚，只能逐列掃
- 情境 B（這週定案行程）：開場就在行程，但 12/26、12/27 在第 3.95 屏，排在 26 筆已去過之後
- 篩選列在手機佔 4 層，篩完第一個結果在 y≈600–820
- DOM：願望清單全收合 1,008 個節點；展開一區（88 列）約 +1,500；全部展開 23,403 個節點、141 屏（清單沒有虛擬化）
- 願望清單數字在 DOMContentLoaded 後 454ms 出現（本機零延遲，是下限）
- 小於 44px 的觸控目標：行程 67、懶人包 50、願望清單 45、活動 19、成就 15、記帳 11、提案 10、旅行 9
- 底部列 7 顆各 52–57px 寬，沒截字，但計數徽章蓋住圖示
- 主控台：沒有程式錯誤（只有假資料造成的 404 與 web-weather CORS）

**改版目標**（估計值，6.2 重跑確認）：情境 A ≤ 3 下且第一個候選在首屏內；情境 B 第一個未來行程在首屏內；非推薦分頁的第一個可操作內容在 y < 200px；底部列 4 顆。

## 改版後量測

2026-12-24 用同一支腳本重跑（`uv run --with playwright python -I scripts/mobile-ia-audit.py --out logs/mobile-audit-after`，390×844、同一份假資料；情境 A 另讓小黃對每 25 筆願望 🔥，原本假資料沒有寶寶想去的訊號）。

| 項目 | 改版前 | 改版後 |
| --- | --- | --- |
| 開場分頁（手機、沒有提案） | 行程 | ✨ 今天推薦 |
| 底部列 | 7 顆、各 52–57px 寬 | 4 顆、各約 89–91×52px，白天／夜晚都不截字 |
| 非推薦分頁標題列高 | Hero 約 245px＋橫幅約 90px | 精簡標題列 62px、橫幅只在推薦頁 |
| 非推薦分頁第一個可操作內容 | y≈365–430 | 搜尋框 y≈140（記帳 88）；子畫面自己的第一顆按鈕（＋ 新增旅行、🧳 長假規劃器）y=194 |
| 情境 A（台北、下雨可去、寶寶想去） | 5 下，展開後逐列掃 88 列 | 3 下（願望清單 → ☔ 下雨可去 → 💕 寶寶要去），92 筆，第一個候選 y=353 在首屏內，列上直接標 🔥 寶寶／❤️ 阿康／☔ 室內 |
| 情境 B（這週定案行程） | 0 下但 12/26 在第 3.95 屏 | 1 下（計畫），12/26 在 y=393 首屏內，已去過收進「📒 已去過」 |
| 願望清單第一塊內容 | 篩選 4 層後 y≈600–820 | 「💕 我們挑過的」y≈298（< 320） |
| 各子畫面主控台程式錯誤 | 0 | 0（只剩假資料的 404 與 web-weather CORS） |
| 願望清單 <44px 觸控 | 45 | 89：精簡標題列、快速篩選、清單｜地圖、滑卡都是 40px 高，加上「我們挑過的」12 列的列內按鈕 |

- 情境 A 的「台北」：3 下拿到的是全台寶寶想去的室內點，「我們挑過的」依熱度排，第一個不一定在台北；要限縮台北再按「📍 附近」（第 4 下）或「⚙️ 篩選 › 北北基」（第 4、5 下）
- 舊版情境 A_legacy 的 `.adv-tab` 已不存在，重跑時記為 failed；改版前的數字以上面的「改版前基準」為準
- 地圖模式（5.4）收起「我們挑過的」、自動找到、分組與清單，只留地圖：篩選後的全部地點都在地圖上，清單那幾塊在地圖下方只會把地圖推出首屏
- verify 後（2026-12-24）重跑 `logs/mobile-audit-after3`：原本 ＋ 新增旅行在 y=208、超過規格的 200，把手機非推薦畫面的搜尋框上方留白 14→8px、區塊上方 18→10px 後是 194
- verify 後一併修掉的既有問題：「仍在營業」按鈕從 `cbb13c6` 起沒接上（`index.ts` 沒傳 `onDismissStale`，`supabase.ts` 也沒有呼叫 `dating_map_set_stale` 的函式），補上 `clearStale`；`goIdea` 對已按讚的人再呼叫 `dating_map_toggle_like`（切換）會把讚取消，改成只在還沒讚時補讚（願望清單、推薦卡、地圖彈窗的提案都走這裡）；推薦頁天氣分包載不到改成只寫 console、不跳錯誤也不記住失敗
- 地圖分包載入逾時 12 秒就當失敗：實測遇過預載同一支失敗後 `import()` 一直不回、畫面停在空白地圖

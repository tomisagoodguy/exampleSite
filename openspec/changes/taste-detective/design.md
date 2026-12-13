## Context

喜好資料目前只有兩人合計的 view `dating_map_taste`（`supabase/sql/dating_map_outing_feedback.sql`），訊號是回饋、換一個、小黃按讚、去過。線上資料非常稀疏（地點全是 `idea`、寶寶按讚 1 個、提案 1 個、回饋 1 筆），所以只「彙整現有資料」幾乎永遠是空的；要先讓寶寶願意花一分鐘留下線索。

LINE bot（`supabase/functions/line-webhook/`）的按鈕走 postback，上限 300 字元；`cards.ts` `encodeOutingStep` 與回饋按鈕 `fb:<id>:<rating>` 是既有的編碼方式。誰傳訊息由 secret `LINE_USER_MAP` 對應成網頁身分名（`小黃`／`阿康`）。懶人包分頁頂部已有節慶卡 `#adv-occasion-mount`（`occasions.ts`）。

## Goals / Non-Goals

**Goals:**

- 冷啟動：零資料也能在一分鐘內得到 5 條有方向的線索，而且好玩
- 每人分開算、近期的比較算數、知道自己有多少把握（線索筆數、可信度）
- 結論看得懂：每個特徵附白話線索，例如「二選一選了 3 次、按讚 1 個地點」
- 推薦會用到，但只是小加權，不蓋過想做清單與節慶

**Non-Goals:**

- 不改 `dating_map_taste`（兩人合計）與 `TASTE_BOOST`，每週排程也照舊只讀合計
- 不在網頁做二選一（網頁沒有 LINE 的「誰在玩」身分保證，先只在 LINE 玩；表已留 `source = 'web'`）
- 不做推播邀請（例如每週自動問一題）：先看寶寶會不會自己玩，要的話再加 pg_cron
- 不用照片、公帳花費當線索

## Decisions

### 二選一用懶人包當題目，題目軸寫死六種

題目是兩條真的懶人包，不是抽象問題（「你喜歡山嗎」），選完的結果能直接對到懶人包特徵，也順便讓寶寶看到有哪些路線。六種軸：`mountain_city`、`indoor_outdoor`、`quiet_lively`、`eat_stroll`、`near_far`、`free_paid`。每邊的判斷門檻在 `taste.ts` `AXES`，是用線上 138 條一日／半日懶人包的分布挑的（每邊至少十幾條），例如「吃」＝吃與咖啡站佔 25% 以上，「逛」＝逛街、散步、展覽佔一半以上且沒有吃的站。除了問近遠，兩邊都盡量挑離士林 60 公里內的，避免拿嘉義跟台北比。題庫用 `fetchGamePool`：一日／半日、不是多日旅行或離島、排除 `NOT_CASUAL`，不看季節（只問口味）。

### 線索最少的軸先問（主動補盲點）

開局時讀玩家自己的 `dating_map_taste_person`，依每個軸相關 key 的線索筆數由少到多排，同分隨機。這樣玩第二、三局時會自動去問還不知道的，而不是重複問已經很確定的。

### postback 編碼整局狀態，不另存「進行中的局」

`td:<局號>:<第幾題>:<這題的軸＋之後要問的軸>:<贏>:<輸>:<出現過的懶人包>`，例如 `td:k3x9q2:2:iqenf:48:120:12,77,48,120`，約 50 字元，`detective.ts` `encode` 超過 300 字元時丟掉最舊的「出現過」。贏輸都是 0 代表「😶 都不太想」：不記票、直接下一題。局號 6 碼小寫英數，`(person, game_id, round)` 唯一，同一題重按會覆寫，舊卡片重按也不會重複算。替代方案是像 `dating_map_line_food_state` 那樣在資料庫記進行中的局，但多一張狀態表與清理規則，postback 已經放得下。

### 投票記在新表，喜好由 view 即時算

`dating_map_taste_votes`（person、game_id、round、axis、winner/loser guide、source、created_at），RLS 只開帶密碼的 SELECT，寫入走 `dating_map_taste_vote`（驗密碼、檢查軸與兩條懶人包存在、同題覆寫）。網頁只在打開懶人包分頁時讀 view，不需要即時同步，所以不掛 `dating_map_touch_sync`。

`dating_map_taste_person`（`security_invoker`）每人 × 16 個 key。懶人包特徵與 `taste.ts` `guideFeatures` 同一套門檻（分類、場景有就是 1；`indoor` 室內站過半 ±1；`cheap` 沒有 stay／diy 且花費空白或寫免費 ±1；`near` 最遠一站 15 公里內 +1、30 公里外 −1；`quiet`＝（安靜類站數 − 熱鬧類站數）／有分類站數）。

### 線索加權與時間衰減

| 線索 | 加權 |
| --- | --- |
| 二選一 | 贏的特徵 − 輸的特徵；這題的軸 ×1，其他順帶不同的 ×0.3 |
| 按讚（含 LINE「想去」） | 想做清單（proposed／confirmed）×0.8，其他 ×0.5；自己提案又按讚的只算提案 |
| 提案（地點、懶人包） | ×0.7 |
| 回饋 | loved +2、ok +1、meh −1（與 `dating_map_taste` 同樣去重） |
| 換一個 | 被換掉的路線對要推薦的那人 ×(−0.5) |

每筆再乘 `0.5 ^ (天數 / 75)`（半衰期 75 天，約一季：口味會變，但一兩個月前選的仍算數）。按讚沒有時間欄位，用地點 `updated_at` 近似。`weight = raw / (|raw| + 3)`：比合計 view 的 5 小，因為每人資料更少，玩一局就要看得出方向。`recent` 是 30 天內未衰減的加總，用來判斷「最近升溫」。可信度＝`least(1, 線索件數 / 12)`，件數 4 以上才下結論（★★☆），12 以上 ★★★。

### 個人加權比合計小，卡片只在有把握時顯示

`PERSON_TASTE_BOOST = 0.3` × `personGuideTaste`（這條懶人包有值的特徵 × 寶寶的 weight 平均，−1 到 1），比 `TASTE_BOOST`（0.5）、想做清單（1）、節慶（1.5）都小，只在條件相近時影響先後。讀 view 失敗、view 還沒建都當空的。卡片那行只在線索 ≥ 4 件且有特徵時出現，並標出這條有對到哪幾個（「（這條有⛰️ 山）」）。每週推播 `planFor` 不加這行。

### 報告與網頁卡共用同一套摘要規則

LINE `taste.ts` `summarize` 與網頁 `src/apps/adventure-map/taste.ts` 各寫一份（Deno 與前端不能共用檔案），規則相同：前三名（分類與場景只看正向，正負軸看絕對值，門檻 0.08）、最近升溫（30 天內 |recent| ≥ 1 且佔一半以上）、比較不愛（分類或場景 weight ≤ −0.2）、盲點（六個軸裡相關 key 完全沒線索的第一個）。網頁卡是動態載入的分包，只在切到懶人包分頁時才讀，資料由 `index.ts` 經 `supabase.ts` `fetchTastePerson` 讀好傳入（分包不 import 主 bundle），5 分鐘內不重讀，讀不到就整張不畫。

## Risks / Trade-offs

- 二選一的特徵是「整條路線」的平均，題目軸以外的差異也會被算進去 → 用 ×0.3 降低順帶差異的影響
- 按讚用 `updated_at` 當時間，地點被編輯時會變「新」 → 影響只在衰減，按讚本來就是小加權
- 門檻寫在兩處（SQL view 與 `taste.ts`）→ 兩邊都加註解要一起改
- 阿康也能玩，但「寶寶喜歡什麼」只看 `小黃` 的票；阿康拿手機替寶寶玩會記成阿康 → 報告提示「請寶寶自己傳二選一」

## 部署與每週排程

- 套用 `supabase/sql/dating_map_taste_detective.sql` 到 adventure-map；部署 line-webhook 到 `zvomerdcsxvuymnpuvxk`；重新 build 網頁
- 每週去哪玩排程（`trig_01CEc1RgEu8uwQJhb42YuiB8`）本 change 不改。日後若要用，建議在第 2 節加一段（待使用者同意再改）：
  > 另外讀 `select key, weight, evidence_n, person_events from dating_map_taste_person where person = '小黃'`；`person_events` ≥ 4 時，三個推薦裡至少一條對到寶寶 weight 前兩名的特徵，LINE 文字可提一句「🕵️ 寶寶最近偏好 X，所以排了這條」；不到 4 件就不提

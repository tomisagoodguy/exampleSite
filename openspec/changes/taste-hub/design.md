## Context

- 喜好線索有 262 筆（2026-12-18 實測：換一個 77、提案 52、表情 49、二選一 34、出門 18、回饋 18、選了 10、讚 4），由 `dating_map_taste_*` view 算分，`ranking.ts` `candidateScore` 用在去哪玩、網頁「💞 適合我們」、長假規劃器。
- `dating_map_google_saved` 有 2,049 筆，其中 924 筆只在匯入的名單清單（米其林、必比登、500 碗／盤／甜、黃仁勳），自己存的 1,125 筆。現在只有找吃的、吃飯站在用。
- 實測（2026-12-18，條件：自己存的、在台灣、150 公尺內、去掉空白與括號後名稱前 4 字互相包含）：`dating_map_places` 有 85 個對得上（food 42、cafe 15、scenery 11、museum 10、shop 4、walk 3），274 條懶人包裡 31 條至少一站對得上，`dating_map_feast_shops` 0 家。
- 自己存的收藏依清單歸類後約 85% 是餐廳與咖啡（food 523、cafe 367、scenery 86、museum 21、shop 17、stay 12、diy 11），地點表的比例是 scenery 23%、food 22%、museum 18%。
- 雲端排程：每週去哪玩用 execute_sql 讀 `dating_map_taste`；每日收集懶人包與每週美食挑店不讀喜好。
- 收藏清單名稱有私人內容（含真實人名），repo 公開。

## Goals / Non-Goals

**Goals:**

- 自己存過的地點與餐廳，在懶人包與吃大餐排序加分，網頁與 LINE 用同一份規則
- 一份口味摘要給三個排程讀，排程照口味分配約八成名額、至少兩成探索
- 讀不到時一切照原本行為

**Non-Goals:**

- 依收藏的分類比例推測分類喜好
- 改偏好偵探報告、推薦準不準的數字
- 卡片新增「收藏過」標籤
- 個人卡、銀行資料
- 寫進 `dating_map_taste_signals`
- 依準確度自動調權重、公帳連地點

## Decisions

### 只看「這個地點有沒有存過」，不用收藏的分類比例

收藏比例在不同分類間不可比：大家本來就多存餐廳，少存展覽。照比例算，museum 會得到負分（實測存 21 筆，占 2%，地點表占 18%），會把「沒存」誤當成「不喜歡」。逐點比對沒有這個偏差，存了就是想去。

### 比對在資料庫做，一個 view 回傳對得上的鍵

新 view `dating_map_saved_matches(kind, ref)`：`kind = 'place'` 時 `ref` 是 `dating_map_places.id` 的字串；`kind = 'feast'` 時 `ref` 是吃大餐的店鍵（精選店 `g:<google_place_id>`、名單店 `m:<dating_map_food_shops.id>`，名單店只比雙北基隆範圍）。條件：收藏至少有一個清單不是匯入名單（同 `mealdb.ts` `AWARD_LIST` 的字樣）、座標在台灣框內、兩點緯度差 < 0.0014 且經度差 < 0.0015（約 150 公尺）、去掉空白／括號／標點並轉小寫後，任一邊名稱前 4 字出現在另一邊。`security_invoker = true`，讀取要密碼。網頁與 LINE 都只讀這個 view，不在前端比對，也不用載入 2,049 筆收藏。

另一個 view `dating_map_saved_food_kinds(kind, n)` 統計自己存的收藏的 `food_kinds`（不含 `any_food`），只給口味摘要描述用，不算分。兩個 view 都不輸出清單名稱。

### 懶人包加分 0.5，低於想做清單

`ranking.ts` 加 `SAVED_BOOST = 0.5`（e^0.5 ≈ 1.6 倍機率；想做清單 `WISH_BOOST` 是 1）。`RankingContext` 加 `saved?: ReadonlySet<number>`，候選至少一站的 `place_id` 在裡面就加分，一條只加一次。`Candidate` 不變，在 `candidateScore` 直接查 `c.guide` 的站。0.5 是初始值，跟想做清單、按讚同一個量級；未來有準確度資料再調。

### 吃大餐把存過的店當「輕的想吃」

**Supersedes**: feast-learning / 排序只在有回饋時改變

`feast-rules.ts` `learnOrder` 的分數加 `SAVED_SCORE = 1`（想吃 3、好吃 2），`FeastLearned` 加 `saved: string[]`。存過的店只要沒人按 👎 就照常列出。`learnOrder` 原本「沒有任何回饋就原樣回傳」改成「沒有回饋也沒有存過的店才原樣回傳」；探索名額只看 `taste`，不受影響。這改了 feast-learning 的 Requirement「Feast ordering learns from reactions」的沒有回饋情境，所以同步改那份規格。

### 口味摘要用 TypeScript 腳本產生，不在 SQL 再算一次

`scripts/taste-brief.ts` 用 `fetch` 打 REST（不需要套件），import `line-webhook/taste.ts` 與 `feast-rules.ts` 的既有函式，輸出 JSON 到 stdout。排程照 `scripts/check-taste-everywhere.ts` 的方式用 `npx -y tsx scripts/taste-brief.ts` 執行，密碼取自環境變數 `DATING_MAP_PASSPHRASE`，不印出。分數算法只有 TypeScript 那一份。

### 排程照口味分配名額：八成喜好、至少兩成探索

**Supersedes**: feast-learning / 排程依喜好分配名額

摘要的 `explore` 是線索最少的 3 個地點分類（不含分數最高的兩類，那是已知喜歡的）與沒有回饋的大餐類型。每日收集懶人包每 5 篇至少 1 篇鎖定 `explore`；美食挑店至少 1 家 `explore` 類型，回饋少於 5 筆時不依大餐喜好；每週去哪玩 3 個推薦裡最多 2 個依喜好挑。查證規則與收錄門檻不因喜好改變。

## Implementation Contract

**行為**

- 去哪玩、每日／每週推播、網頁「💞 適合我們」、長假規劃器：有存過地點的懶人包被抽到的機率約 1.6 倍，其他排序規則不變。
- 吃大餐（網頁與 LINE）：存過的店排在沒人按過的店前面、按過「🔥 想吃」的店後面；👎 的店照樣不列。
- 每日收集懶人包、每週美食挑店、每週去哪玩：開頭跑口味摘要，依摘要分配名額，信或回報裡寫用了哪些分類與探索哪些。

**介面與資料**

- SQL 檔 `supabase/sql/dating_map_saved_match.sql`：view `dating_map_saved_matches(kind text, ref text)`、view `dating_map_saved_food_kinds(kind text, n int)`；不含 DROP，可重跑。
- `ranking.ts`：`export const SAVED_BOOST = 0.5`；`RankingContext.saved?: ReadonlySet<number>`；`savedStops(guide, saved): number`。
- `feast-rules.ts`：`FeastLearned.saved: string[]`；`SAVED_SCORE = 1`。
- LINE `suggest.ts` 與 `feast.ts`、網頁 `supabase.ts`（`fetchSavedMatches`）各讀一次 view。
- `scripts/taste-brief.ts` 輸出：

```json
{
  "generated_at": "2026-12-18T09:00:00+08:00",
  "place": [{ "key": "museum", "weight": 0.38, "evidence": 12 }],
  "scene": [{ "key": "sea", "weight": -0.2, "evidence": 5 }],
  "feast": { "reactions": 0, "kinds": [{ "kind": "japanese", "weight": 0.4 }] },
  "explore": { "place": ["diy", "shop", "walk"], "feast": ["omakase"] },
  "saved": { "places": 85, "guides": 31, "food_kinds": [{ "kind": "chinese", "n": 389 }] },
  "avoid": { "places": ["某地點"], "feast": ["某餐廳"] },
  "unavailable": []
}
```

  `unavailable` 列出讀不到的來源（例如 `"feast"`）；整支失敗時結束碼非 0、stdout 不輸出半份 JSON。

**失敗時**

- view 不存在或讀取失敗：網頁與 LINE 當作沒有存過的地點，排序同現在，只記 `console.error`，不顯示錯誤。
- 摘要失敗：排程照原本規則跑完，回報寫「口味摘要沒讀到」。

**驗收**

- `saved_signal_test.ts`：懶人包有／沒有存過的站分數差 `SAVED_BOOST`、多站只加一次、`saved` 為空時分數不變；吃大餐規格的排序例子。
- `feast_test.ts`、`sync_test.ts` 全部通過；`deno check`、`yarn build`、tsc 沒有新錯誤。
- 正式資料庫（建好 view 後）：`dating_map_saved_matches` 的 place 筆數與本文件實測 85 相差在 ±10 內，抽 10 筆核對名稱確實是同一地點；不帶密碼讀取回空陣列。
- `npx -y tsx scripts/taste-brief.ts` 在本機輸出合法 JSON，`saved.places` > 0。
- 三份排程指示下一次執行的紀錄（`get_run_log`）看得到讀了摘要與探索分配。

**範圍**

- 在範圍內：上述 view、排序加分、摘要腳本、三份排程指示、feast-learning 文件同步、CLAUDE.md。
- 不在範圍內：卡片標籤、偏好偵探、找吃的與吃飯站（它們本來就用收藏）、Threads 關鍵字汰換（feast-learning 第二階段）。

## Risks / Trade-offs

- [名稱前 4 字比對會漏也會錯] → 150 公尺內才比，實測抽查；漏掉的只是少加分，不會壞。
- [收藏是一個 Google 帳號存的，不分是誰] → 只當兩人共同的輕微加分，不進個人喜好與「兩人都喜歡」的計算。
- [雲端環境若擋 npm，`npx tsx` 跑不起來] → 摘要失敗時排程退回原本規則並寫明；第一次執行後看紀錄確認，跑不起來再改成 execute_sql 讀 view。
- [0.5 與 1 是估計值] → 先上線，等推薦紀錄滿 100 筆再用準確度檢討。

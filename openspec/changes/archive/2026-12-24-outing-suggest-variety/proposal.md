## Why

LINE「去哪玩」每次重按常推同幾條。查 2026-12-13 的推薦紀錄與排序程式，原因有三：

1. 排序值是「隨機 0–1 ＋ 加分」，加分跟整個隨機範圍一樣大甚至更大。目前楓葉季的「石門水庫楓林步道賞楓」有節慶加分 1.5，只要天氣可以就一定排第一；想做清單（加 1）也一樣，等清單有路線時就會換成它們霸榜
2. 下雨時戶外路線全部出局，剩下的是抽樣時固定保留的「室內比例最高」那 3 條（華山松菸、北門博物館群、Xpark 這類），每次都是它們
3. 「看過的不再推」只在同一串對話裡有效（按鈕帶 `shown`），隔天重打「去哪玩」又從零開始，完全不記得昨天推過什麼

## What Changes

- 偏好分數（按讚、想做清單、節慶、喜好、省錢、去過、距離）數值不變，但抽樣改成加權隨機：權重 e^分數，排第一的機率跟權重成正比，分數高的常出現但不保證每次第一
- 新增「最近推過」扣分：讀 `dating_map_outing_log` 裡發話者 7 天內被推過的懶人包（去哪玩、換一個、每週推播），今天推過扣 2.5，逐日遞減，7 天後不扣
- 下雨備用的室內路線改從「室內為主」的路線裡照同一個隨機順序挑，不再固定拿室內比例最高的
- 多日行程的排序同樣改加權隨機

## Capabilities

### New Capabilities

- `outing-suggest-variety`: 加權隨機抽樣、最近推過降權、室內備用隨機挑選

### Modified Capabilities

- `occasion-suggest`: 節慶加分從「保證排前面」改成權重
- `line-outing-suggest`: 距離扣分改成偏好分數的一項

## Impact

- Affected specs: outing-suggest-variety（新增）、occasion-suggest、line-outing-suggest
- Affected code:
  - supabase/functions/line-webhook/suggest.ts：`candidateScore`、`weightedKey`、`recentPenalty`、`fetchRecent`、`sampleCandidates` 室內備用、`pickMultiTrip`
  - supabase/functions/line-webhook/outing.ts：把發話者傳給 `suggest`
  - scripts/check-occasions.ts：改測偏好分數
  - scripts/check-outing-variety.ts（新檔）：多樣性檢查
- 資料庫：不改。`dating_map_outing_log` 已有 SELECT policy（帶密碼），webhook 用同一組 header 讀
- 部署：line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`
- 每週推播（`planFor`）指定路線，不受影響

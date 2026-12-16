# Research Methodology

如何在最少 token、最短時間內，取得可信、可驗證、有實拍佐證的旅遊資料。

## 核心原則：三角驗證

**任何具體數據（溫度、距離、機率、票價、時間）至少 2 個獨立來源確認。**

單一來源 = 不可信。兩個來源吻合 = 可信。三個來源吻合 = 高信心。

---

## 來源優先級

### 1. 官方來源（最高優先）

針對：營業時間、門票價格、預約系統、地址

- 業者官網（如 `montereybaywhalewatch.com`）
- State Parks / National Parks 官網
- 觀光局網站（如 `seemonterey.com`）

**為何優先**：資訊最新、最權威；部落格的時間資訊可能過時 5+ 年。

---

### 2. 多源氣象數據

針對：月均溫、降雨、霧、風

| 來源 | URL pattern | 特點 |
|---|---|---|
| Weather Spark | `weatherspark.com/m/{id}/{月}/...` | 圖表豐富、歷年平均 |
| AccuWeather | `accuweather.com/.../month-weather` | 含預測 + 歷史 |
| 在地觀光局 | `seemonterey.com/blog/weather...` | 在地視角 + 季節建議 |
| 官方 NOAA | `weather.gov` | 學術級數據 |

**做法**：至少抓 2 個並比對。如果差異大（如一個說 15°C 另一個說 22°C），追加第三個來源。

---

### 3. 台灣痞客邦部落格（中文使用者視角）

針對：實拍照片、第一人稱心得、台灣人關心的細節

**搜尋技巧**：
```
WebSearch("地點 痞客邦 部落格")
WebSearch("地點英文名 痞客邦 旅遊")
WebSearch("景點名 心得 推薦")
```

**重點部落客**（灣區/加州常見）：
- 蛋寶趴趴go（`eggie.tw`, `eggface45.pixnet.net`）
- Belle's Lab 貝兒實驗室（`belleslab.pixnet.net`）
- Nana@Cali（`littlechienx2.pixnet.net`）
- 柳橙海岸記事（`orangecoast.pixnet.net`）
- 米雪兒奇幻樂園（`michellehsieh05.pixnet.net`）
- 比如說美國（`birusay.com`）
- 艾薇 ~ 廚房是我的遊樂園（`novichen.pixnet.net`）
- ~悠悠閒閒‧我的生活~（`jouying.pixnet.net`）

**抓圖技巧**：
1. `mcp__workspace__web_fetch` 抓取部落格 HTML
2. 找 `pic.pimg.tw/{blogger}/` 開頭的圖片 URL
3. **重要**：必須看圖片前後的文字敘述判斷是否為人物照
4. 改 `http://` 為 `https://`（避免 mixed content）

---

### 4. 英美 travel blog（深度第三方）

針對：詳細實測心得、CP 值評估、英文行程靈感

**好用的英文 blog**：
- `everintransit.com`（California 為主）
- `thetravelbunny.com`（國際視角）
- `worthyourwallet.com`（CP 值取向、含 2025+ 更新）
- `seatosequoia.com`（國家公園專精）
- `flyingdawnmarie.com`（攝影取向）

**搜尋技巧**：
```
WebSearch("地點 blog review 2026")
WebSearch("地點 honest review experience")
WebSearch("地點 tips first time visitor")
```

**注意**：很多英文 blog 文章發表後沒更新，要看 `meta-article:modified_time` 確認時效性。優先採用 2024-2026 更新的內容。

---

### 5. YouTube 影片

針對：視覺佐證、業者頻道、第三方評測

**搜尋技巧**：
```
WebSearch("地點 YouTube tour")
WebSearch("地點 walking video first person")
WebSearch("地點 honest review")
```

**找到後**：
- 取 YouTube ID（`v=XXXX`）
- 嵌入格式：`<iframe src="https://www.youtube.com/embed/XXXX">`
- 偏好 2024+ 影片
- 業者官方頻道 + 第三方各 1-2 個

**新聞報導也算**：ABC, CBS local 通常有戲劇性場面（如 Monterey 三連跳鯨魚）。

---

### 6. AllTrails / TripAdvisor / Yelp

針對：步道評分、實測時間、餐廳評論

**用法**：
- AllTrails：步道難度、實測時間、評分（取代官方「估計 1 小時」）
- TripAdvisor：景點評論前 3 名通常很代表性
- Yelp：餐廳評論 + 等候時間

**注意**：這些網站常被付費業者灌水，要交叉驗證。

---

## 平行搜尋策略

**錯誤**：循序搜尋一個再一個（慢、浪費 token）

```
WebSearch("Monterey weather")
[等結果]
WebSearch("Monterey 部落格")
[等結果]
WebSearch("Monterey YouTube")
[等結果]
```

**正確**：一次 message 內發 3-5 個並行搜尋

```
[同一個 message 內]:
WebSearch("Monterey July weather temperature fog")
WebSearch("Monterey 賞鯨 痞客邦 部落格")
WebSearch("Monterey Bay whale watching catamaran")
WebSearch("Monterey YouTube whale breach")
```

時間從 60 秒 → 15 秒。

---

## 部落格圖片提取流程

### Step 1: 找到部落格文章

```
WebSearch("Monterey 賞鯨 痞客邦 心得")
```

### Step 2: 抓取 HTML

```
mcp__workspace__web_fetch("https://jouying.pixnet.net/blog/post/33020911")
```

### Step 3: 提取圖片 URL

在 HTML 中找到模式：
```html
<img src="http://pic.pimg.tw/jouying/1426571618-4270641875_n.jpg" alt="IMG_6058">
```

→ 將 `http://` 改為 `https://`。

### Step 4: 審查（最重要！）

對每張要用的圖，看 HTML 中圖片**前後 2-3 行**的文字描述：

✅ 安全：
> 「遠處的海面，出現的小小的噴霧。有‧鯨‧魚!!」
> `<img src=".../IMG_6058.jpg">`

❌ 警訊：
> 「感謝 H 為我們拍下閃死人不償命的照片 XD」
> `<img src=".../couple_photo.jpg">`

**如果敘述有「我們」「合照」「自拍」「我」 → 該圖通常有人物，跳過。**

### Step 5: 記錄 attribution

每張圖記下：
- URL
- 部落客名稱
- 原文章 URL
- 描述（用於 `alt` + caption）

---

## 餐廳資訊驗證 SOP

每家餐廳必須驗證以下 5 項：

1. **營業時間**（含週幾公休、午晚分時段）
2. **電話**（最新號碼，部落格可能過時）
3. **地址**（注意搬遷，如 Phil's Fish Market 2022 搬到 Castroville）
4. **預約方式**（OpenTable / 官網 / 電話 / walk-in）
5. **價位區間**（$ / $$ / $$$ / $$$$）

**驗證做法**：
```
WebSearch("\"餐廳名\" hours lunch dinner reservation 2026")
```

優先參考：
1. 業者官網 hours 頁面
2. OpenTable 顯示時間
3. Yelp 顯示時間（注意：使用者編輯，可能過時）

**標註時效性**：寫「2026 年 5 月確認」讓使用者知道。

---

## 搜尋失敗時的應對

### 找不到台灣部落客

- 改搜中國旅遊網站（如`蜂鸟旅游`、`马蜂窝`）— 但要小心簡體中文用語
- 改用英文 blog 為主要照片來源
- 用官方/觀光局照片（通常有 high-quality 景觀照）

### 找不到 YouTube 影片

- 不要勉強塞影片，直接拿掉「影片」section
- 改用更多照片補位
- 或加入新聞報導連結卡（用文字版）

### 餐廳資訊不一致

1. 直接打官網
2. 找最近 30 天內的 Yelp 評論看是否有人提到時間
3. 標註「建議出發前再確認」

### 找不到實拍照片

- 用 CSS gradient + emoji 純色卡（仍可看）
- 不要硬塞不相關的 stock photo
- 標註「圖片暫缺」誠實面對

---

## Token Budget 建議

一份完整 deep-dive 指南預期 token 消耗：

| 階段 | 預期 token |
|---|---|
| Discovery (AskUserQuestion + 對話) | ~1000 |
| 平行 WebSearch (4-6 次) | ~3000-5000 |
| 部落格 web_fetch (3-5 次) | ~5000-8000 |
| HTML 生成（Write + 多次 Edit） | ~10000-15000 |
| 迭代修改 | ~2000-5000 / 輪 |

如果使用者只想要簡單版（沒有 deep dive），可以省略部落格 fetch + 影片搜尋，token 砍半。

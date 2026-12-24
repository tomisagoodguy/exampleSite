# 詞彙表

Spectra 的 `/spectra-discuss`、`/spectra-map`、`/spectra-propose`、`/spectra-ingest` 寫文件前會先讀這份。寫 proposal、spec、design、tasks 時用「標準用詞」，不要用「避免用」欄的詞。英文 spec 內文照樣用英文，名詞第一次出現時附上這裡的中文和程式識別字。

詳細規則在 `.claude/rules/adventure-map-*.md`；這裡只定義名詞，不重複規則。發現新名詞或用法分歧時，補在對應的表格。

## 人

| 標準用詞 | 程式／資料 | 定義 | 避免用 |
| --- | --- | --- | --- |
| 阿康 | `paid_by`、收件人陣列的 `"阿康"` | 網站主人，也是主要使用者 | 使用者A、作者 |
| 小黃 | `paid_by`、收件人陣列的 `"小黃"` | 阿康的另一半。**資料值與規格裡**用這個名字 | 女友、對方（指特定人時） |
| 寶寶 | 旅行介紹頁的 `💕 寶寶要去的` | 對小黃的稱呼，用在**給人看的文案**（旅行介紹頁、LINE 訊息、UI 文字） | 女友 |
| 兩個人 | 規格英文寫 the couple | 阿康和小黃一起；單指其中一位寫 partner | 用戶們、雙方 |

## 破關地圖：地點

| 標準用詞 | 程式／資料 | 定義 | 避免用 |
| --- | --- | --- | --- |
| 破關地圖 | `/adventure-map/`、`dating_map_*` 表 | 兩個人的約會與旅遊地點看板（網頁＋LINE bot） | 約會地圖、dating map（只用在資料表名） |
| 地點 | `dating_map_places` | 一個可以去的地方 | 景點（指資料列時）、店家 |
| 分類 | `category`：`food` 吃、`cafe` 咖啡甜點、`shop` 逛街、`walk` 城市散步、`museum` 展覽文化、`diy` 體驗玩樂、`scenery` 自然風景、`stay` 住宿、`quest` 破關任務 | 只回答「去那裡做什麼」 | `outdoor`、`indoor`、`night_market`、`park`、`temple`、`oldshop`、`shopping`、`hiking`、`daytrip`、`indoor_sport`（已廢除） |
| 地區 | `region`、`area`（縣市＋鄉鎮區，`臺` 寫 `台`） | 遠近與位置；「一日遊」由 `region` 表示 | 一日遊分類 |
| 願望清單 | `status = 'idea'` | 想去、還沒排的地點 | 想去清單、口袋名單 |
| 提案 | `status = 'proposed'` | 有人提出要去、等另一位按讚或定案 | 候選 |
| 行程 | `status = 'confirmed'`、`visit_date` | 已定案、排了日期的地點 | 確定清單 |
| 去過 | `status = 'done'` | 已經去過 | 打卡、完成 |
| 一鍵退回 | `dating_map_reset_to_idea` | 把提案、行程改回願望清單；`done` 不動 | 重置 |

## 破關地圖：懶人包與時令

| 標準用詞 | 程式／資料 | 定義 | 避免用 |
| --- | --- | --- | --- |
| 懶人包 | `dating_map_guides` | **一條**路線（一天或多日旅行的一天），含多個站 | 攻略、行程（會跟地點狀態的「行程」混淆） |
| 站 | `dating_map_guide_stops` | 懶人包裡依 `seq` 排的一站 | 停靠點、景點 |
| 場景 | `scenes`：`mountain` 山、`sea` 海、`city` 城鎮 | 懶人包的地形屬性，必填 | 類型 |
| 季節 | `seasons`：`spring`／`summer`／`autumn`／`winter`，空陣列＝全年皆宜 | 懶人包適合的季節 | 時節 |
| 天數 | `duration`：`half` 半日、`day` 一日、`multi` 多日 | 懶人包長度，必填 | 時長 |
| 節慶時令 | `dating_map_occasions`（`kind` = `festival` 節日／`bloom` 花季） | 有日期範圍的限時題材；懶人包用 `occasions` 標記 | 節日活動、檔期 |
| 當月時令 | 每週去哪玩第 0 節 | 本週末的活動＋推薦期間內的節慶懶人包＋含當季的季節路線 | 當季推薦 |
| 活動 | `dating_map_events` | 外部來源抓來、有日期的展覽或活動 | 事件、event（中文文件裡） |
| 景點故事 | `dating_map_place_stories`、`dating_map_guide_stories` | 地點或懶人包附的故事文字（LINE「📖 聽故事」） | 介紹、導覽 |
| 傳給朋友 | `dating_map_guide_shares`、`/adventure-map/share/` | 給沒有密碼的朋友看懶人包的隨機連結 | 公開、分享頁 |

## 破關地圖：出門、旅行與成就

| 標準用詞 | 程式／資料 | 定義 | 避免用 |
| --- | --- | --- | --- |
| 去哪玩 | LINE「去哪玩」、`dating_map_outing_*` | 依天氣、距離、口味推薦一條懶人包 | 出遊推薦、行程推薦 |
| 每週去哪玩 | 雲端排程 `weekly-outing` | 每週推薦這個週末去哪 | 週報 |
| 雨天 B 計畫 | `line-webhook/rain.ts`、`dating_map_rain_*` | 前一晚發現明天的計畫會下雨時，推一條 15 公里內、以室內為主的懶人包來替換 | 備案、雨備 |
| 口味 | `dating_map_taste`（view） | 兩個人對各分類與場景的喜好分數 | 偏好分數、權重 |
| 偏好偵探 | `taste-detective` change、LINE「寶寶喜歡什麼」 | 線上資料還少時，用小遊戲蒐集線索、產生偵探報告 | — |
| 旅行 | `dating_map_docs`、`/adventure-map/<slug>/` | 一趟多日出遊，有自己的旅行介紹頁 | 行程（單指旅行時） |
| 旅行介紹頁 | `content/adventure-map/<slug>/`（繪本風模板） | 一趟旅行的整頁介紹 | 旅遊頁、行程頁 |
| 行程地圖 | `tripmap.ts`，卡片「🗺️ 行程地圖」 | 把一趟旅行的懶人包各站畫在地圖上 | 路線圖 |
| 成就 | `dating_map_achievements` | 可解鎖的挑戰，分在三本冊子 | 任務、badge |
| 冊子 | 🧭 旅行成就、💑 一起的 100 件事、🏮 點亮台灣 | 成就分頁頂部切換的三組 | 分類（會跟地點分類混淆） |
| 徽章 | `ACHIEVEMENT_CATEGORY` | 成就分類達門檻得到的圖示；點亮台灣的離島也叫徽章 | 勳章 |
| 點亮台灣 | `lightup.ts`、`dating_map_county_stamps` | 22 縣市依證據自動點亮；不存結果、每次重算 | 集章（集章冊只是其中的畫面） |
| 手動章 | `dating_map_county_stamps` | 手動幫縣市蓋的章 | 打卡 |

## 破關地圖：錢

| 標準用詞 | 程式／資料 | 定義 | 避免用 |
| --- | --- | --- | --- |
| 公帳 | `dating_map_ledger`、「💰 公帳」分頁、`ledger.ts` | 兩個人的共同帳，主要記消費習慣；送對方的禮物不記 | 共同帳、共同帳戶、帳本 |
| 記一筆 | 「＋ 記一筆」 | 新增一筆公帳支出或入金 | 新增交易 |
| 支出／入金／對帳調整 | `kind`：`expense`／`deposit`／`adjust` | 公帳流水的三種列；退款是負數支出 | 儲值、轉帳（指入金時） |
| 公帳卡／公帳帳戶／自己付 | `method`：`card`／`account`／`own` | 付款方式。自己付＝付款人自己出錢，算花費也算他的出資，不扣公帳餘額、不轉回 | 自付、代墊、先墊（舊做法，已不用） |
| 核對 | 「✅ 核對」頁 | 公帳一筆跟信用卡帳單或銀行餘額對上、打勾 | — |
| 個人卡 | `ledger-personal-cashflow` spec | 阿康自己的國泰、富邦卡消費，不是公帳用的中信卡 | 私人帳 |
| 銀行對帳單 | `bank-statement-cashflow` spec | 阿康的銀行、證券月對帳單，算收入、非刷卡支出與淨值 | 帳單（會跟信用卡帳單混淆） |
| 寶寶的飲料 | 支出的 `is_drink` 標記、`LEDGER_DRINK_WEEKLY_LIMIT` | 寶寶想戒糖，約定一週的杯數上限；一筆算一次，退款不算 | 飲料分類（它是標記，不是分類） |

## 用法容易混的詞

- **「行程」有三種意思**：地點狀態 `confirmed`（標準用法）、一趟旅行、懶人包。規格裡「行程」只指 `confirmed`；旅行寫「旅行」，路線寫「懶人包」。
- **「提案」有兩種意思**：破關地圖地點或懶人包的提案，和 Spectra 的 change proposal。講 Spectra 時寫「change」或「變更」。
- **「分類」只指地點的 `category`**；成就的分組叫「冊子」，懶人包的屬性叫「場景、季節、天數」。
- **「核對」是動作，「對帳單」是文件**：公帳跟帳單比對、打勾叫核對；阿康的銀行、證券月報叫銀行對帳單；公帳裡的 `adjust` 列叫對帳調整。

# Discovery Questions Template

在動手研究前，用 `AskUserQuestion` 工具釐清下列關鍵變數。問題要精準、限制選項，不要開放式問題。

## 為何重要

**反例**：使用者只說「想去 Carmel」就馬上開始查 → 浪費 token、可能完全錯方向（不知道從哪出發、幾人、何時、體能、預算）

**正例**：先用 1-2 輪對話釐清，再進入深度研究階段，產出更符合需求

---

## 6 個核心變數

### 1. 出發地（必問）

**為什麼**：決定 2 小時車程範圍內哪些選項可行

**問法**：
```
question: "你跟朋友從哪裡出發？"
header: "出發地"
options:
  - "舊金山（SF）市區"
  - "South Bay（San Jose、Santa Clara、Mountain View）"
  - "East Bay（Oakland、Berkeley）"
  - "North Bay（Marin）"
```

**影響的決策**：
- 從 SF 出發：Point Reyes / Bodega Bay / Napa 容易，Monterey 較遠
- 從 South Bay 出發：Monterey / Carmel / Santa Cruz 1.5 小時，Pinnacles 也近
- 從 East Bay 出發：Livermore 酒鄉超近
- 從 North Bay 出發：Marin / Point Reyes / Muir Woods 都是門口

---

### 2. 人數與關係（必問）

**為什麼**：影響行程節奏、預算試算、餐廳氣氛建議、車輛安排

**問法**：
```
question: "出遊人數與關係是？"
header: "人數"
options:
  - "兩人（情侶/朋友）"
  - "3-4 人（一群朋友）"
  - "5-6 人（多對情侶/朋友群）"
  - "家庭（含小孩或長輩）"
```

**影響的決策**：
- 2 人：節奏自由，可以為一個景點停 20 分鐘；浪漫餐廳優先
- 3-4 人：一台車，餐廳要訂位
- 5-6 人：兩台車或一台大車，分組決策、預算試算
- 家庭：步道體能、餐廳兒童友善、廁所、停車

---

### 3. 日期（必問）

**為什麼**：季節決定景觀（霧、花季、鯨魚遷徙）、人潮、天氣

**問法**：
```
question: "預計什麼時候去？"
header: "日期"
options:
  - "國定假日連假"
  - "週末（一般）"
  - "平日"
  - "其他/還沒定"
```

**追加問**：具體月份（避免「夏天」這種模糊回答）

**影響的決策**：
- 國慶 7/4 連假 → Yosemite/Tahoe/Napa 必塞，Pinnacles 必熱
- 12-3 月 → 灰鯨季節，部分步道有花季
- 6-9 月 → 中央海岸常霧、座頭鯨旺季
- 平日 vs 週末 → 預約難度、Point Lobos 停車

---

### 4. 體能與特殊需求（必問）

**為什麼**：暈船、過敏、移動不便、害怕高度、有人懷孕 → 都需要替代方案

**問法**：
```
question: "有沒有特殊體能或健康考量？"
header: "特殊需求"
multiSelect: true
options:
  - "有人會暈船（避免長船程）"
  - "有人膝蓋不好（避免長步道）"
  - "有人怕高（避免懸崖步道）"
  - "都沒有特別需求"
```

**影響的決策**：
- 怕暈船 → Point Lobos 取代賞鯨、Princess Monterey 大船取代小船
- 膝蓋不好 → Bird Island Trail（平地）取代 Cypress Grove（有上下）
- 怕高 → 避開 Cliff House、Pacific Grove 山路觀景台
- 食物過敏 → 餐廳推薦要考慮（海鮮過敏 → 多推法式或義式）

---

### 5. 已去過的地方（必問）

**為什麼**：避免重複推薦、決定要不要重訪

**問法**：
```
question: "灣區/加州有哪些地方已經去過了？"
header: "已去過"
multiSelect: true
options:
  - "Half Moon Bay"
  - "Pebble Beach / 17-Mile Drive"
  - "Big Sur"
  - "Napa / Sonoma"
  - "Yosemite"
  - "Tahoe"
  - "都還沒去"
```

**進階問**：「重複去你會覺得 OK，還是想完全新的地方？」（有時候帶不同朋友去重複地點也 OK）

---

### 6. 目的與調性（建議問）

**為什麼**：影響餐廳選擇（高級 vs casual）、活動類型（冒險 vs 放鬆）、住宿建議

**問法**：
```
question: "這趟想要的調性是？"
header: "調性"
options:
  - "浪漫約會（兩人專屬）"
  - "冒險體驗（看新東西、戶外活動）"
  - "放鬆充電（不要太累）"
  - "社交聚會（一群朋友吃喝聊天）"
  - "拍照打卡（景點密集）"
```

**影響的決策**：
- 浪漫 → Bistro Moulin、La Bicyclette、看夕陽、住 B&B
- 冒險 → 賞鯨、kayak、Pinnacles 健行、Big Sur
- 放鬆 → 慢遊 Carmel、品酒、海邊散步
- 社交 → 大餐廳適合多人、Cannery Row 熱鬧
- 拍照 → Point Lobos、Pebble Beach、Lone Cypress、Carmel 童話小屋

---

## 何時可以略過問題

如果使用者一開始的訊息已經明確包含：
- 「我跟兩個朋友 7 月初要從 Mountain View 去 Monterey，怕其中一個會暈船」
- → 6 個變數已經給了 5 個（缺：已去過/目的）
- → 只追問 1-2 個遺漏

**鐵則**：寧可多問一輪，不要假設後產出錯誤內容浪費 token。

---

## Anti-pattern：不要這樣問

❌ 「請告訴我你的旅遊偏好」（太開放）
❌ 「你預算多少？」（不限選項使用者難回答）
❌ 一次問 5 個 question（最多 4 個一次）
❌ 「你想去哪裡？」（沒幫到使用者）
❌ 用 question 問可以從上下文推斷的事

✅ 用 4 個限制選項的 question 一次問完最關鍵變數

# Photo Sourcing & Attribution

如何在不違反版權、不傷害使用者體驗的前提下，使用真實部落格的實拍照片。

---

## 核心原則

1. **真實感 > 完美感**：實拍照片比 stock photo 更有說服力
2. **景物優先**：避開部落客自拍合照
3. **完整 attribution**：每張圖都標來源
4. **三個獨立來源**：每個地點至少從 2-3 個部落格取圖（避免單一風格）

---

## 選圖三層審查

### Level 1：URL/檔名快篩

**警訊關鍵字**（檔名出現 → 多半有人物）：
- `couple`, `family`, `selfie`, `me`, `us`
- `IMG_0001.jpg`（部落客常用相機檔名，難判斷）
- 過短檔名（單純編號）

**安全關鍵字**：
- `landscape`, `view`, `scenery`, `building`, `food`, `dish`
- 景點英文名（如 `lone-cypress.jpg`）
- 描述性檔名（如 `breach11.jpg`）

### Level 2：原文上下文檢查

抓部落格 HTML 後，看每張圖**前後 2-3 行的文字**：

✅ **安全例子**：
```
「遠處的海面，出現的小小的噴霧。有‧鯨‧魚!!」
<img src=".../IMG_6058.jpg">
「第一次看到鯨魚換出來的氣」
```
→ 純景物描述，圖應該是鯨魚噴霧

❌ **警訊例子**：
```
「感謝 H 為我們拍下閃死人不償命的照片 XD」
<img src=".../IMG_xxx.jpg">
```
→ 「我們」+「拍下照片」= 有人物

❌ **更明顯**：
```
「我跟老公在 Lone Cypress 前面合照」
<img src=".../IMG_yyy.jpg">
```
→ 100% 跳過

### Level 3：縮圖視覺判斷（如果可以的話）

部落格的圖通常會顯示在 og:image。如果 og:image 是人物大頭照 → 改找其他圖。

**注意**：縮圖看不出來的細節在實開時會放大。寧可保守。

---

## 不同類型的圖選擇優先級

### 景點介紹卡

優先選：
1. **地標特寫**（如 Lone Cypress、Bird Rock、罐頭廠街的空橋）
2. **遠景全景**（海岸線、山脈）
3. **建築外觀**（小鎮街景、商店）

避免：
- 部落客站在地標前合照
- 室內合照
- 餐桌合照

### 餐廳卡

優先選：
1. **食物特寫**（招牌菜、麵包碗、海鮮拼盤）
2. **餐廳外觀**（招牌、門口、招牌建築）
3. **室內氛圍**（燈光、座位、空場景）

避免：
- 部落客拿著食物自拍
- 服務員入鏡
- 同桌朋友合照

### 動物/野生

優先選：
1. **單一動物特寫**（海獺、鯨魚、海獅）
2. **群體場景**（海豚群、海獅群、鳥群）
3. **行為瞬間**（breach、進食、互動）

避免：
- 動物 + 人合照
- 人指著動物的圖

### 步道/活動

優先選：
1. **步道風景**（沒人的小徑、植被）
2. **沿途景點**（岩石、橋、樹）
3. **遠景**（往步道盡頭拍）

避免：
- 部落客在步道上的背影/正面
- 一群人在步道上

---

## Attribution 強制要求

### 在 HTML 中

每張圖必須有：

```html
<img src="https://pic.pimg.tw/blogger/xxx.jpg" 
     alt="景物描述（圖：部落客名稱）" 
     loading="lazy">
```

**為何 alt 中標來源**：
- 螢幕閱讀器會讀出
- SEO 友善
- 即使圖載入失敗，使用者也看得到出處

### 在 Footer 中

完整列出每個部落客的文章 URL：

```html
<strong>景點照片：</strong><br>
水族館、罐頭廠街：<a href="https://eggie.tw/blog/post/231021076" 
                    target="_blank" rel="noopener">蛋寶趴趴go 痞客邦</a><br>
17 哩風景道：<a href="https://belleslab.pixnet.net/blog/post/192352719" 
              target="_blank" rel="noopener">Belle's Lab 痞客邦</a><br>
```

**為何重要**：
- 法律：給予原作者 credit（合理使用範圍）
- 流量：讓使用者可以回去看原文（部落客也樂見）
- 信任：使用者知道資訊可追溯

---

## 圖片載入容錯（Emoji Fallback）

外部圖片可能載入失敗（部落格搬家、CDN 變動、無網路）。

**永遠用雙層結構**：

```html
<div class="card-image">
  <div class="emoji-fallback">🐋</div>  <!-- 永遠顯示的底層 -->
  <img class="photo" 
       src="https://pic.pimg.tw/xxx.jpg" 
       onerror="this.style.display='none'"
       loading="lazy">
</div>
```

```css
.card-image .emoji-fallback {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, var(--ocean) 0%, var(--teal) 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 4rem;
  z-index: 1;
}

.card-image .photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 2; /* 蓋在 fallback 上 */
}
```

**效果**：
- 圖載入成功 → 顯示圖
- 圖載入失敗 → 顯示漸層 + emoji（仍然好看）

---

## HTTP vs HTTPS 處理

很多舊部落格圖片是 `http://` 開頭，現代瀏覽器在 HTTPS 頁面會封鎖（mixed content）。

**Pixnet 圖片解法**：
```
原始: http://pic.pimg.tw/blogger/xxx.jpg
改為: https://pic.pimg.tw/blogger/xxx.jpg
```

`pic.pimg.tw` 同時支援 HTTPS，直接改 URL 就好。

**其他平台需個別測試**。如果改 HTTPS 後圖片就不能載入，那只能：
1. 寄信給部落客請求授權（不切實際）
2. 找其他來源
3. 用 emoji fallback

---

## 多元化：避免單一部落客

**反例**：所有 8 張景點圖都用同一個部落客的 → 風格單一、缺乏代表性

**正例**：
- 水族館 → 部落客 A
- Cannery Row → 部落客 A
- 17-Mile Drive → 部落客 B
- Carmel → 部落客 C
- Point Lobos → 部落客 D + E

這樣的好處：
- 視角多元
- 不會看膩同一個拍攝風格
- 如果某個部落客的圖斷線，不會整個 section 都壞

---

## 圖片數量建議

針對不同區塊：

| 區塊 | 建議張數 |
|---|---|
| Hero 背景 | 1 大張（高解析） |
| 每個景點卡 | 1 張 |
| 每個餐廳卡 | 1 張 |
| Deep dive photo gallery | 6-15 張（分主題） |
| Tips 區塊 | 通常不需圖 |

**Total**：一份完整指南 15-25 張部落格照片。

---

## 真實案例參考

Monterey 指南實際使用的部落客分布：

| 用途 | 部落客 | 取了幾張 |
|---|---|---|
| 水族館 + Cannery Row + 漁人碼頭 | 蛋寶趴趴go | 4 張 |
| 17-Mile Drive + Lone Cypress + Bird Rock | Belle's Lab | 4 張 |
| Carmel 童話小鎮 | 比如說美國 | 1 張 |
| 賞鯨實拍（鯨魚噴霧、背鰭、尾鰭） | ~悠悠閒閒~ | 6 張 |
| 近距離鯨魚 breach + lunge feeding | Ever In Transit | 8 張 |
| 鯨魚尾鰭 + 逆戟鯨 + 海豚 + 海獺 | Travelbunny | 6 張 |
| Point Lobos 步道 + 海岸 | Nana@Cali + 柳橙海岸 | 8 張 |

Total: 約 37 張 from 7 個不同部落客。

---

## 如果使用者抱怨「都是部落客自拍」

這代表 Level 2 審查沒做好。處理方式：

1. 立刻回應：「我重新檢查並換掉有人物的照片」
2. 同部落格找其他圖（看完整 HTML 找出純景物的圖）
3. 換另一個部落格
4. 如果真的找不到 → 改用 emoji-fallback gradient（誠實面對，不硬塞）

**鐵則**：寧可少幾張圖，不要被使用者抱怨「都是別人的自拍」。

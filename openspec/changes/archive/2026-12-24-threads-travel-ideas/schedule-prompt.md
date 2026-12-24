# 每週去哪玩排程要加的段落（Threads 點子）

貼進排程 `trig_01CEc1RgEu8uwQJhb42YuiB8` 的 prompt，共三處。要等 `supabase/sql/dating_map_threads_posts.sql` 已經在 adventure-map 執行過再貼；還沒執行時排程會走「查詢失敗」那條，不會壞。

## 一、「規則」的 SELECT 清單

在「只准 SELECT …」那串表名裡，`dating_map_guide_source_stats` 後面加上 `dating_map_threads_ideas`：

```
、`dating_map_threads_ideas`（Threads 旅遊貼文點子，4.0 用）
```

## 二、第 4 節「### 4.0 先看來源記憶」的第 4 點之後，加一小節

```
### 4.0b Threads 點子（每次都讀）
GitHub Actions 每週三晚上會抓 Threads 上的旅遊貼文，存成點子清單（只列 45 天內、還沒在來源記憶表試過的，讚多的在前）：
`select post_id, url, username, text, thread_text, like_count, image_count, published_at, query, author_tried, author_accepted from dating_map_threads_ideas limit 15;`
- 這個環境連不到 threads.com，不要打開網址。text 是主文，thread_text 是作者自己接在後面的串文，兩段合起來就是這篇的全文，算「讀到全文」。
- 每次最多試 3 篇，算在這節要試的篇數裡（近郊懶人包和 4.8 全台收藏都可以用）。author_accepted ≥ 1 的帳號優先；author_tried ≥ 3 而且 author_accepted = 0 的帳號跳過。
- 跟其他文章一樣的標準：要是作者寫出店名或景點名、有先後順序的一條路線。text 很短而 image_count 多（重點在圖片）、單一店家介紹、清單、業配，都不收，原因寫「只有圖片」「不是路線」「清單不是路線」「業配」這類短句。
- 貼文的店名、地址、營業狀態不能直接相信：每一站都要在店家官網、Google 地圖或官方觀光網站找到第二個來源核對到，核對不到就照「核對每一站」的規則整條不寫。
- 寫入懶人包時 source 寫 `Threads @帳號`，source_url 寫這篇的 url。
- 4.9 寫回來源記憶時 url＝這篇的 url、domain＝`threads.com`、author＝帳號（不含 @），收和不收都要寫；寫進去之後這篇就不會再出現在點子清單。
- 查詢失敗或沒有資料，就照原本的方式找文章，信裡寫一句「Threads 點子：沒有資料」。
```

## 三、第 6 節信件的「第 4 節試過的文章」

在列試過的文章那段加一句：

```
Threads 的貼文在那行最前面標「🧵」，並寫帳號與讚數。
```

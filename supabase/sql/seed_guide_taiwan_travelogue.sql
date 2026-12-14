-- 📚 懶人包：《臺灣漫遊錄》七日縱貫線（7 條，trip_key = taiwan-travelogue-7d）
-- 來源：https://github.com/PeterPanTW/taiwan-travelogue（以楊双子《臺灣漫遊錄》十二道菜排的七日行程）
-- ✅ 2026-12-14 已在 adventure-map（ugjqncbaaeghujjpkvnv）執行過（7 條、38 站）；跑兩次會被 trip_key 檢查擋下
--
-- 整理原則（照 CLAUDE.md 懶人包規則）：
-- - 標題、摘要、各站說明都是自己改寫，沒有抄原文；原作者自己註明「引文為虛構創作」，所以金句一律不收
-- - 原行程是 AI 生成的導演版，店家創立年份、遺址位置這類說法沒有查證，摘要裡寫明，不寫進 tip
-- - place_id 只連到資料庫裡名稱確定對得上的地點（2026-12-14 查過）；對不上的站 place_id 留 null、用 label 寫名稱，
--   之後要連的話先照 scripts/check-places.py 補地點再改 place_id
-- - must_try 只放原文寫到的菜；cost 原文沒寫，一律不填
-- - Day 2 的米篩目、Day 3 的麻薏湯（原文寫夏季 6–9 月限定）、Day 4 的菜尾湯都是「找一家」，沒有指定店

do $$
declare
  v_key constant text := 'taiwan-travelogue-7d';
  v_src constant text := 'PeterPanTW《臺灣漫遊錄．七日縱貫線之旅》';
  v_url constant text := 'https://github.com/PeterPanTW/taiwan-travelogue';
  v_note constant text := '以楊双子小說《臺灣漫遊錄》的十二道菜排成七天。原行程是 AI 生成的導演版，年份與歷史說法未查證，出發前再確認店家營業。';
  v_base int;
  v_id bigint;
begin
  if exists (select 1 from dating_map_guides where trip_key = v_key) then
    raise exception '% 已經匯入過', v_key;
  end if;
  select coalesce(max(sort_order), 0) into v_base from dating_map_guides;

  -- Day 1 台北 → 基隆 → 北投
  insert into dating_map_guides (title, summary, region, source, source_url, tags, seasons, scenes, duration, trip_key, sort_order)
  values ('臺灣漫遊錄七日 Day 1：台北北門、基隆港邊、北投泡湯',
          '從台北車站走到北門，午後搭區間車去基隆港邊吃生魚片（第 4 章），晚上回北投溫泉區散步過夜。' || v_note,
          '台北・基隆', v_src, v_url, array['臺灣漫遊錄','鐵道','溫泉'], '{}', array['city','sea'], 'multi', v_key, v_base + 1)
  returning id into v_id;
  insert into dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try) values
    (v_id, 1, 994, '台北北門', '09:00', '台北車站走路', '清代台北城留下的城門', null),
    (v_id, 2, 997, '中山堂一帶午餐', '12:00', '走路', '原文建議找一間老店吃和洋折衷的套餐', null),
    (v_id, 3, null, '基隆崁仔頂魚市一帶', '15:30', '區間車約 50 分', '第 4 章〈生魚片〉：在港邊吃生魚片', '生魚片'),
    (v_id, 4, 466, '基隆廟口夜市', '16:30', '走路', null, null),
    (v_id, 5, 901, '北投溫泉博物館', '19:30', '回台北轉新北投支線', '晚上館已關，在外面散步', null),
    (v_id, 6, 934, '瀧乃湯浴室', '20:30', '走路', '原文推薦的百年湯屋之一，泡湯過夜', null);

  -- Day 2 北投 → 新竹 → 台中
  insert into dating_map_guides (title, summary, region, source, source_url, tags, seasons, scenes, duration, trip_key, sort_order)
  values ('臺灣漫遊錄七日 Day 2：坐台鐵南下，新竹米篩目、台中老城',
          '刻意不坐高鐵，台鐵南下，在新竹吃客家米篩目（第 2 章），傍晚到台中老城，晚上找間老茶店配瓜子（第 1 章）。' || v_note,
          '台中', v_src, v_url, array['臺灣漫遊錄','鐵道','客家'], '{}', array['city'], 'multi', v_key, v_base + 2)
  returning id into v_id;
  insert into dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try) values
    (v_id, 1, null, '新竹站附近吃米篩目', '12:30', '台北坐自強號或區間車', '第 2 章〈米篩目〉，車上可以開始讀第 1 章', '米篩目'),
    (v_id, 2, 280, '臺中文學館', '15:30', '區間車到台中', '日式警察宿舍群', null),
    (v_id, 3, null, '台中第二市場', '17:00', '走路', '先逛一圈，明天早上回來吃麻薏湯', null),
    (v_id, 4, 277, '宮原眼科', '18:30', '走路', '第 1 章〈瓜子〉：找有老氣氛的茶店點茶配瓜子', '瓜子、茶');

  -- Day 3 台中 → 豐原
  insert into dating_map_guides (title, summary, region, source, source_url, tags, seasons, scenes, duration, trip_key, sort_order)
  values ('臺灣漫遊錄七日 Day 3：第二市場麻薏湯、豐原雪花齋鹹蛋糕',
          '早上在第二市場找麻薏湯（第 3 章，夏天才有），逛南屯萬和宮一帶，下午坐區間車到豐原買鹹蛋糕（第 11 章）。晚上排輕鬆一點。' || v_note,
          '台中', v_src, v_url, array['臺灣漫遊錄','市場','糕餅'], '{}', array['city'], 'multi', v_key, v_base + 3)
  returning id into v_id;
  insert into dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try) values
    (v_id, 1, null, '台中第二市場', '08:30', null, '第 3 章〈麻薏湯〉，原文寫 6–9 月才有', '麻薏湯'),
    (v_id, 2, null, '南屯萬和宮一帶', '10:00', '公車或計程車', '台中老聚落', null),
    (v_id, 3, null, '豐原廟東小吃', '12:30', '區間車約 15 分', '午餐自由挑', null),
    (v_id, 4, null, '豐原雪花齋', '14:00', '走路', '第 11 章〈鹹蛋糕〉', '鹹蛋糕、綠豆椪'),
    (v_id, 5, null, '豐原慈濟宮', '15:30', '走路', null, null);

  -- Day 4 彰化 → 鹿港 → 嘉義
  insert into dating_map_guides (title, summary, region, source, source_url, tags, seasons, scenes, duration, trip_key, sort_order)
  values ('臺灣漫遊錄七日 Day 4：彰化扇形車庫、鹿港老街、嘉義菜尾湯',
          '早上看彰化扇形車庫和八卦山，中午吃肉圓，下午逛鹿港，晚上到嘉義找有辦桌菜的老店喝菜尾湯（第 9 章）。' || v_note,
          '彰化・嘉義', v_src, v_url, array['臺灣漫遊錄','鐵道','老街'], '{}', array['city'], 'multi', v_key, v_base + 4)
  returning id into v_id;
  insert into dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try) values
    (v_id, 1, 538, '彰化扇形車庫', '09:30', '台中坐區間車', null, null),
    (v_id, 2, 419, '八卦山', '11:00', '計程車或公車', '看彰化平原', null),
    (v_id, 3, 622, '北門口肉圓', '12:30', '計程車', '原文寫阿璋或北門口二選一', '肉圓'),
    (v_id, 4, 536, '鹿港老街', '14:45', '客運約 40 分', '順路走天后宮、龍山寺', null),
    (v_id, 5, 537, '鹿港天后宮', '16:00', '走路', null, null),
    (v_id, 6, null, '嘉義找一家辦桌老店', '19:00', '客運接高鐵或台鐵南下', '第 9 章〈菜尾湯〉，要先訂位', '菜尾湯');

  -- Day 5 嘉義 → 台南
  insert into dating_map_guides (title, summary, region, source, source_url, tags, seasons, scenes, duration, trip_key, sort_order)
  values ('臺灣漫遊錄七日 Day 5：嘉義雞肉飯、台南肉燥飯與冬瓜茶',
          '嘉義吃雞肉飯當早餐，到台南逛台灣文學館和林百貨，中午吃肉燥飯（第 5 章），傍晚坐下來喝冬瓜茶（第 6 章）。' || v_note,
          '嘉義・台南', v_src, v_url, array['臺灣漫遊錄','老宅','小吃'], '{}', array['city'], 'multi', v_key, v_base + 5)
  returning id into v_id;
  insert into dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try) values
    (v_id, 1, null, '嘉義雞肉飯早餐', '08:00', null, '原文寫噴水或劉里長二選一', '雞肉飯'),
    (v_id, 2, null, '國立臺灣文學館', '10:30', '台鐵約 40 分', '原台南州廳', null),
    (v_id, 3, 784, '林百貨', '11:30', '走路', null, null),
    (v_id, 4, 781, '度小月擔仔麵 原始店', '12:30', '走路', '第 5 章〈肉臊〉，原文寫配虱目魚湯', '肉燥飯'),
    (v_id, 5, null, '神農街', '14:30', '走路', '跟孔廟商圈一起慢慢走', null),
    (v_id, 6, 498, '台南孔廟', '15:30', '走路', null, null),
    (v_id, 7, null, '義豐冬瓜茶', '17:30', '走路', '第 6 章〈冬瓜茶〉，坐下來喝', '冬瓜茶');

  -- Day 6 台南 → 高雄
  insert into dating_map_guides (title, summary, region, source, source_url, tags, seasons, scenes, duration, trip_key, sort_order)
  values ('臺灣漫遊錄七日 Day 6：哈瑪星、土魠魚咖哩、旗津、豬肉壽喜燒',
          '到高雄逛打狗英國領事館和哈瑪星，中午吃土魠魚咖哩（第 7 章），下午坐渡輪去旗津、回駁二休息，晚上吃豬肉壽喜燒（第 8 章）。' || v_note,
          '高雄', v_src, v_url, array['臺灣漫遊錄','港口','日式'], '{}', array['city','sea'], 'multi', v_key, v_base + 6)
  returning id into v_id;
  insert into dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try) values
    (v_id, 1, null, '打狗英國領事館', '10:00', '台南坐台鐵約 40 分', '順路逛哈瑪星', null),
    (v_id, 2, null, '哈瑪星或鹽埕找土魠魚咖哩', '12:30', '走路', '第 7 章〈咖哩〉', '土魠魚咖哩'),
    (v_id, 3, null, '旗津渡輪＋旗津老街', '14:30', '渡輪', null, null),
    (v_id, 4, 555, '駁二藝術特區', '16:30', '渡輪回鼓山再走路', '休息發呆', null),
    (v_id, 5, null, '鹽埕找日式老店吃壽喜燒', '19:30', '走路', '第 8 章〈壽喜燒〉：原文特別說點豬肉', '豬肉壽喜燒');

  -- Day 7 高雄 → 台中
  insert into dating_map_guides (title, summary, region, source, source_url, tags, seasons, scenes, duration, trip_key, sort_order)
  values ('臺灣漫遊錄七日 Day 7：回台中，審計新村、綠川、辛發亭蜜豆冰',
          '坐高鐵回台中，逛審計新村，中午找台菜老店，下午再去一次臺中文學館、沿綠川散步，最後在辛發亭吃蜜豆冰（第 12 章）收尾。' || v_note,
          '台中', v_src, v_url, array['臺灣漫遊錄','冰品','散步'], '{}', array['city'], 'multi', v_key, v_base + 7)
  returning id into v_id;
  insert into dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try) values
    (v_id, 1, 240, '審計新村', '10:00', '左營坐高鐵約 45 分', '也可以換勤美綠園道', null),
    (v_id, 2, null, '台菜老店午餐', '12:00', '計程車', '第 10 章〈兜麵〉：小說裡沒做成的菜，原文建議看菜單就好', null),
    (v_id, 3, 280, '臺中文學館', '14:00', '走路', '跟 Day 2 同一個地方', null),
    (v_id, 4, 278, '綠川水岸景觀步道', '15:30', '走路', '可以接著走柳川', null),
    (v_id, 5, null, '一中街辛發亭', '16:30', '公車或計程車', '第 12 章〈蜜豆冰〉', '蜜豆冰');
end $$;

-- 驗證：應該是 7 條、38 站
-- select count(*) from dating_map_guides where trip_key = 'taiwan-travelogue-7d';
-- select count(*) from dating_map_guide_stops s join dating_map_guides g on g.id = s.guide_id where g.trip_key = 'taiwan-travelogue-7d';

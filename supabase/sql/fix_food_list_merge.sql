-- 修正美食名單：同一棟飯店、百貨裡的不同餐廳曾被併成一家（change: feast-restaurants）
-- 專案 adventure-map（ugjqncbaaeghujjpkvnv）。順序：先跑這支，再用 dating_map_save_food_lists 匯入重建結果。
-- 由 2026-12-14 匯入的資料與重建結果比對產生，只適用那一次的資料 id；重跑無害。
-- 名單快取與地點連結由既有的 deferred trigger 自動重算。

begin;

-- 1. 店名改用新的寫法：換 shop_key、保留 id（地點連結與 Google 快取不掉），6 家
update public.dating_map_food_shops set shop_key = '台北市:acut牛排館@25.056,121.523', name = 'A CUT牛排館' where id = 934 and shop_key = '台北市:acut';
update public.dating_map_food_shops set shop_key = '台北市:巴黎廳1930', name = '巴黎廳1930' where id = 940 and shop_key = '台北市:巴黎廳1930x高山英紀';
update public.dating_map_food_shops set shop_key = '台北市:robins鐵板燒teppanyaki', name = 'ROBIN''S 鐵板燒 TEPPANYAKI' where id = 955 and shop_key = '台北市:robins鐵板燒';
update public.dating_map_food_shops set shop_key = '台北市:米香台菜餐廳', name = '米香台菜餐廳' where id = 958 and shop_key = '台北市:米香';
update public.dating_map_food_shops set shop_key = '台北市:taïrroir態芮', name = 'Taïrroir 態芮' where id = 2477 and shop_key = '台北市:態芮';
update public.dating_map_food_shops set shop_key = '台北市:saffron46番紅花四十六', name = 'Saffron 46 番紅花四十六' where id = 2581 and shop_key = '台北市:saffron46';

-- 3. 掛錯店的名單項，112 筆（註解是目前掛在哪家、內容）
delete from public.dating_map_food_awards where id in (
  3879,  -- Chaud Doux：plate500 2023 1盤 麵包與奶油
  3880,  -- Chaud Doux：plate500 2022 1盤 章魚、豬背脂
  3946,  -- Tutto Bello：plate500 2022 6盤
  3954,  -- 台北喜來登大飯店 請客樓：plate500 2022 1盤 片皮烤鵝
  3983,  -- Li.nu：plate500 2023 1盤 綠蘆筍 | 田豆仁 | 蛙腿
  3994,  -- NOBUO：plate500 2022 1盤 青蘋果/茴香/生蠔
  4012,  -- 亞都麗緻大飯店 巴賽麗廳：plate500 2024 3盤 龍井蝦仁、天香東坡佐三御品
  4074,  -- Smith & Wollensky：plate500 2025 1盤 涼菜九宮格
  4077,  -- Smith & Wollensky：plate500 2022 1盤 法式野菇鑲烤雞
  4078,  -- Smith & Wollensky：plate500 2021 1盤
  4091,  -- Thomas Chien：sweet500 2026 1甜 小銅鍋舒芙蕾·草莓牛奶冰淇淋
  4126,  -- 山崎：plate500 2025 1盤 炙烤胡麻豆腐
  4127,  -- 山崎：plate500 2024 1盤 薄片鮪魚飯
  4139,  -- 台北亞都麗緻大飯店 天香樓：plate500 2021 2盤
  4142,  -- 台北喜來登大飯店 辰園：plate500 2025 1盤 瑪格麗特比薩
  4163,  -- 君尹 Brisé：plate500 2021 2盤
  4177,  -- 奇岩一號 中餐廳：plate500 2024 1盤 豌豆花膠肚條湯
  4227,  -- 寒舍食譜：plate500 2025 3盤 炸全雞、青花筍，煙燻布拉塔，綠番茄莎莎醬，杜卡，香料堅果
  4251,  -- 榕居：plate500 2025 1盤 炭烤小卷濃湯
  4317,  -- Fon-Cé：plate500 2021 2盤
  4323,  -- HAWKER 好客南洋餐廳：plate500 2023 1盤 九州和牛夢美人白米飯
  4351,  -- nabo ulv：plate500 2021 1盤
  3925,  -- USHIGORO S.：plate500 2025 1盤 休息站的回憶
  3926,  -- USHIGORO S.：plate500 2024 1盤 栗子南瓜濃湯
  3927,  -- USHIGORO S.：plate500 2023 3盤 1、燉飯「石狗公魚、鹽膚木、若布、義式魚露」（1盤）
  3928,  -- USHIGORO S.：michelin  一星
  4488,  -- 亘一郎：plate500 2024 5盤 Memory 1997／經典黑松露鴨肝暖凍、爆漿麻婆豆卷、炙
  4489,  -- 亘一郎：plate500 2023 2盤 1、四色野味獵人肉派（1盤）
  4490,  -- 亘一郎：plate500 2022 4盤
  4491,  -- 亘一郎：plate500 2021 4盤
  4541,  -- 帕莎蒂娜 義大利屋：plate500 2024 1盤 法式牛肉麵
  4556,  -- 欣葉・鐘菜：plate500 2024 1盤 美國頂級沙朗牛肉捲, 生蠔
  4557,  -- 欣葉・鐘菜：plate500 2023 2盤 1、川味口水雞（1盤）
  4558,  -- 欣葉・鐘菜：plate500 2022 1盤 湘味剁椒魚頭
  4600,  -- 美享地牛排館：plate500 2021 1盤
  4616,  -- 孫麵店：sweet500 2025 1甜 千層開心GO蛋塔
  4679,  -- 黑武士特色老火鍋 信義A9店：plate500 2023 1盤 牛小排佐咖哩飯
  4684,  -- 圓山大飯店 金龍餐廳：plate500 2023 1盤 祕製鎮江元蹄
  4700,  -- 福旺：plate500 2023 1盤 海膽雙拼
  4704,  -- 樂埔薈所：plate500 2022 3盤
  4708,  -- 潮粵坊：plate500 2023 1盤 糯米椒牛肉
  4711,  -- 蔬慕：plate500 2025 1盤 超人氣香蒜奶酥麵包
  3265,  -- 勞瑞斯牛肋排餐廳：michelin  二星
  3250,  -- 桃山日本料理：plate500 2021 3盤
  3335,  -- 浪漫軒 担々麺 新光三越信義：plate500 2021 1盤
  4463,  -- 朧粵：bowl500 2025 1碗 順化香辣牛肉麵
  51,  -- 北苗二家合：sweet500 2025 1甜 綠豆粉圓
  87,  -- 基隆廟口 12號攤乾麵餛飩湯排骨麵：bowl500 2025 1碗 魯肉飯
  23,  -- 魷魚標：bowl500 2025 1碗 豬腳
  24,  -- 魷魚標：bowl500 2024 1碗 肉粥＋炸三鮮
  25,  -- 魷魚標：bowl500 2023 1碗 原汁排骨湯+滷肉飯
  113,  -- 韓貞味：bowl500 2025 1碗 生牛肉米線
  114,  -- 韓貞味：plate500 2024 1盤 好麵煮臭仙蓋麵
  115,  -- 韓貞味：bowl500 2024 1碗 米粉湯
  291,  -- 鮮魚店：plate500 2023 1盤 乾煎谷光魚
  363,  -- 彭記客家米食：bowl500 2025 1碗 米苔目
  364,  -- 彭記客家米食：bowl500 2023 1碗 炒米苔目
  416,  -- 楊記老潼關肉夾饃（大慶夜市）：sweet500 2025 1甜 硬翰拔絲米血
  433,  -- 五信豬腳麵線：bowl500 2023 1碗 炖露
  550,  -- 魚壽司：bowl500 2023 1碗 愛玉冰
  567,  -- 七分香古早味臭豆腐：bowl500 2024 1碗 臭豆腐
  815,  -- Bencotto：plate500 2024 2盤 金魚帶子餃、黑松露蟹肉蘿蔔絲酥、鮑魚鹹水餃、澎湖龍蝦豉汁蒸
  816,  -- Bencotto：plate500 2022 1盤 脆皮雞
  817,  -- Bencotto：plate500 2021 1盤
  837,  -- eslite café：plate500 2023 2盤 1、蜜糖脆皮牛小排（1盤）
  840,  -- Feeling18-18度C巧克力工房：bowl500 2025 1碗 生吐司
  850,  -- higoro（原fruit bar 忠 chu）：plate500 2023 1盤 蛋包飯
  4477,  -- Jean-Paul Hévin：plate500 2026 1盤 砂鍋一品雞
  3888,  -- Old Bridge 義式冰淇淋：plate500 2026 1盤 花膠瑤柱雞鍋
  3890,  -- Old Bridge 義式冰淇淋：plate500 2025 2盤 烏魚子馬卡龍、炭烤藍龍蝦 朝鮮薊 櫛瓜
  3891,  -- Old Bridge 義式冰淇淋：plate500 2024 3盤 熟成鴨 覆盆子 長胡椒、馬賽魚湯 干貝 海膽、乳酪鹹泡芙
  3892,  -- Old Bridge 義式冰淇淋：plate500 2023 4盤 1、布列塔尼 藍龍蝦（2盤）
  3893,  -- Old Bridge 義式冰淇淋：michelin  一星
  3855,  -- Pierre Hermé：plate500 2026 13盤 生拆膏蟹燴麻婆豆腐、一掌定乾坤、蟹粉溏心蛋、麻醬炆黃花膠（附
  3857,  -- Pierre Hermé：plate500 2025 14盤 蟹粉撈麵、鱈蟹西施泡飯、生拆膏蟹燴麻婆豆腐、梳片脆蘿蔔、膏蟹
  3858,  -- Pierre Hermé：sweet500 2025 1甜 燕窩杏汁煎堆仔
  3859,  -- Pierre Hermé：plate500 2024 1盤 西班牙伊比利豚上蓋肉
  3860,  -- Pierre Hermé：plate500 2023 11盤 1、蔥麻和牛舌（1盤）
  3861,  -- Pierre Hermé：plate500 2022 1盤 和牛雙人火鍋套餐
  3862,  -- Pierre Hermé：plate500 2021 3盤
  3863,  -- Pierre Hermé：michelin  一星
  4388,  -- WILDWOOD 原木燒烤牛排海鮮餐廳：plate500 2026 1盤 九孔鮑魚滷肉飯
  4390,  -- WILDWOOD 原木燒烤牛排海鮮餐廳：plate500 2025 1盤 炸豬排定食
  4391,  -- WILDWOOD 原木燒烤牛排海鮮餐廳：plate500 2024 2盤 烏梅慢慢烤豬肋排、酥燒鰻
  4392,  -- WILDWOOD 原木燒烤牛排海鮮餐廳：plate500 2023 3盤 1、松露臭豆腐蝦多士（1盤）
  4393,  -- WILDWOOD 原木燒烤牛排海鮮餐廳：plate500 2022 2盤
  950,  -- 上海合興糕糰店：bowl500 2025 1碗 酸白菜煮牛肉麵
  1211,  -- Café de LUGANO 盧卡諾義法餐酒館：plate500 2023 2盤 1、磯邊燒烏魚子年糕（1盤）
  1213,  -- Café de LUGANO 盧卡諾義法餐酒館：plate500 2021 2盤
  1268,  -- 大腕燒肉專門店：plate500 2023 2盤 1、續食套餐（1盤）
  1321,  -- 兄弟飯店 蘭花廳：bowl500 2024 1碗 腐皮海鮮捲
  1702,  -- 點水樓：plate500 2023 1盤 西湖醋魚
  1703,  -- 點水樓：plate500 2022 2盤
  1704,  -- 點水樓：plate500 2021 1盤
  1207,  -- 美式木柴煙燻屋：plate500 2025 2盤 BBQ Ribs 豬肋排、醬燒牛胸肉
  1209,  -- 美式木柴煙燻屋：plate500 2022 1盤 肋排
  3598,  -- 石精臼羊肉湯：bowl500 2024 1碗 棺材板
  3599,  -- 石精臼羊肉湯：bowl500 2023 1碗 湯品
  3622,  -- 基明飯桌仔：bowl500 2023 1碗 蝦捲
  3683,  -- 上讚肉圓 大腸 粉腸（27攤）：bowl500 2023 1碗 隱藏版無骨鴨肉飯
  2848,  -- Kaffee Amadeus 阿瑪迪斯咖啡館：plate500 2025 1盤 賽螃蟹
  3817,  -- 好粿緣：plate500 2024 1盤 味噌湯
  3818,  -- 好粿緣：plate500 2023 1盤 味噌湯
  3834,  -- 綠逗薏人：plate500 2023 1盤 海膽壽司套餐
  3391,  -- A CUT牛排館：plate500 2021 1盤
  2254,  -- Molino de Urdániz Taipei 渥達尼斯磨坊：plate500 2023 1盤 綠野：煙燻鯷魚、在地青蔬、皇家蛋
  2266,  -- The Flow：plate500 2023 1盤 手扒玉米雞
  2267,  -- The Flow：plate500 2022 2盤
  2570,  -- 阿真春捲：bowl500 2023 1碗 八寶冰
  3338,  -- 樂天皇朝 信義店：plate500 2021 1盤
  1355,  -- 九華樓：plate500 2021 1盤
  1387  -- A Cut：michelin  一星
);

-- 4. 從別家帶來的料理類型，匯入不會用空值蓋掉，這裡清掉，29 處
update public.dating_map_food_shops set food_kinds = '{}' where id = 3005;  -- 小小樹食 敦南店
update public.dating_map_food_shops set cuisine = null where id = 3037;  -- 山崎
update public.dating_map_food_shops set food_kinds = '{}' where id = 3037;  -- 山崎
update public.dating_map_food_shops set cuisine = null where id = 3051;  -- 奇岩一號 中餐廳
update public.dating_map_food_shops set cuisine = null where id = 2988;  -- USHIGORO S.
update public.dating_map_food_shops set food_kinds = '{}' where id = 2988;  -- USHIGORO S.
update public.dating_map_food_shops set cuisine = null where id = 3178;  -- 帕莎蒂娜 義大利屋
update public.dating_map_food_shops set cuisine = null where id = 3236;  -- 黑武士特色老火鍋 信義A9店
update public.dating_map_food_shops set cuisine = null where id = 3238;  -- 圓山大飯店 金龍餐廳
update public.dating_map_food_shops set cuisine = null where id = 3249;  -- 福旺
update public.dating_map_food_shops set cuisine = null where id = 3252;  -- 樂埔薈所
update public.dating_map_food_shops set food_kinds = '{}' where id = 3252;  -- 樂埔薈所
update public.dating_map_food_shops set food_kinds = '{}' where id = 3119;  -- 樂軒松阪亭
update public.dating_map_food_shops set cuisine = null where id = 3255;  -- 蔬慕
update public.dating_map_food_shops set cuisine = null where id = 2476;  -- 勞瑞斯牛肋排餐廳
update public.dating_map_food_shops set food_kinds = '{}' where id = 2476;  -- 勞瑞斯牛肋排餐廳
update public.dating_map_food_shops set cuisine = null where id = 2532;  -- 浪漫軒 担々麺 新光三越信義
update public.dating_map_food_shops set food_kinds = '{}' where id = 996;  -- 頁小館
update public.dating_map_food_shops set food_kinds = '{}' where id = 60;  -- 韓貞味
update public.dating_map_food_shops set cuisine = null where id = 549;  -- eslite café
update public.dating_map_food_shops set cuisine = null where id = 551;  -- Feeling18-18度C巧克力工房
update public.dating_map_food_shops set cuisine = null where id = 559;  -- higoro（原fruit bar 忠 chu）
update public.dating_map_food_shops set cuisine = null where id = 2980;  -- Old Bridge 義式冰淇淋
update public.dating_map_food_shops set cuisine = null where id = 2974;  -- Pierre Hermé
update public.dating_map_food_shops set cuisine = null where id = 3116;  -- WILDWOOD 原木燒烤牛排海鮮餐廳
update public.dating_map_food_shops set cuisine = null where id = 626;  -- 上海合興糕糰店
update public.dating_map_food_shops set cuisine = null where id = 2150;  -- Kaffee Amadeus 阿瑪迪斯咖啡館
update public.dating_map_food_shops set cuisine = null where id = 2938;  -- 好粿緣
update public.dating_map_food_shops set cuisine = null where id = 2953;  -- 綠逗薏人
update public.dating_map_food_awards set award = '1盤', dishes = null where id = 4138;  -- 台北亞都麗緻大飯店 天香樓

-- Saffron 46（換名後才對得上重建結果，原本標成鐵板燒）
update public.dating_map_food_shops set cuisine = null, food_kinds = '{}' where id = 2581;

commit;

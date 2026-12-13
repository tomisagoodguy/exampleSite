-- 景點故事種子資料（change: guide-stories）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）；尚未套用，先套 dating_map_place_stories.sql 再執行
-- 每則故事都只根據 sources 裡實際讀過的頁面改寫（2026-12-13 讀取），不照抄原文
-- 可重複執行：地點或懶人包不存在就跳過；已存在的只覆寫 written_by 仍是 seed 的那筆（人工或排程改過的不動）
-- 少帥禪園（903）找不到官方或維基來源，依規則不寫故事
-- 地點挑自 5 條台北／新北懶人包：萬華老城散步(49)、北投溫泉一日(43)、大稻埕老屋漫步(44)、淡水八里 115 觀光公車一日(16)、九份金瓜石一日(67)；金瓜石(336) 在瑞芳 177 觀光公車(17)

insert into public.dating_map_place_stories as s (place_id, teaser, story, fun_fact, sources, written_by)
select v.place_id, v.teaser, v.story, v.fun_fact, v.sources, 'seed:guide-stories'
from (values
  -- 艋舺龍山寺
  (106::bigint, '你知道嗎？二戰時正殿被炮火擊中全毀，裡頭的觀音像卻完好無損。', '把時間撥回 1738 年的艋舺：環境險惡、瘟疫不斷，從泉州來的三邑移民從家鄉晉江龍山寺分靈觀音，合資蓋了這座廟，兩年後落成。之後地震、暴風雨讓它修了又修；到了二戰末期，正殿被炮火擊中整個毀掉，觀音像卻沒事，信徒從此拜得更虔誠。等等走到前殿，你們抬頭看那對銅鑄龍柱，全台灣只有這裡有；再繞到後殿，石柱上刻的不是龍而是人物，可以一起找找看刻了什麼。', '為了節能減碳，香爐從 11 座減成 3 座，每次參拜燒的香也少了很多。', '[{"title": "維基百科：艋舺龍山寺", "url": "https://zh.wikipedia.org/zh-tw/%E8%89%8B%E8%88%BA%E9%BE%8D%E5%B1%B1%E5%AF%BA"}, {"title": "交通部觀光署：臺北龍山寺", "url": "https://www.taiwan.net.tw/m1.aspx?id=93&sno=0001090"}]'::jsonb),
  -- 剝皮寮歷史街區
  (916::bigint, '你知道嗎？一所沒蓋成的小學，意外替這條清代老街按下暫停鍵。', '你們腳下這條三公尺寬、微微彎曲的老街，清代就是熱鬧的商街，北邊還留著紅磚騎樓店屋。1908 年日本人開了康定路、廣州街，老街的生意慢慢被分走；1941 年這塊地又被劃成老松國小的預定地，從此不能蓋新房子。沒想到這道禁令，反而把閩南式店屋和日治時期的拱廊立面一起封存下來。到 1999 年這裡幾乎沒人住，市政府才動手修復，2009 年完工。電影《艋舺》上映後，更多人回頭來看這一區。', '這裡早年也叫「土炭市」，因為是早期煤炭的集散地。', '[{"title": "文化部：剝皮寮歷史街區", "url": "https://www.moc.gov.tw/en/information_250_130393.html"}, {"title": "Wikipedia：Bopiliao", "url": "https://en.wikipedia.org/wiki/Bopiliao"}, {"title": "臺北旅遊網：剝皮寮歷史街區", "url": "https://www.travel.taipei/en/attraction/details/506"}]'::jsonb),
  -- 新富町文化市場
  (917::bigint, '你知道嗎？這座 1935 年的市場整棟蓋成馬蹄形，中間留了一個天井。', '1935 年，原本的綠町市場位置偏、生意差，日本政府就在這裡另蓋了一座新市場。你們可以站在中間抬頭看：馬蹄形的建築繞著天井，光線和風都從那裡進來，攤商和客人也好走動，這是當年公設市場講究衛生的新做法。外牆的洗石子水平飾線、鋼筋混凝土樑，也都是那時的新技術。2006 年它被列為市定古蹟，修復後由忠泰建築文化藝術基金會接手，2017 年以「新富町文化市場」的名字重新開門。', '剛蓋好時的全名是「新富町食料品小賣市場」，後來大家都叫它新富市場。', '[{"title": "臺北旅遊網：新富町文化市場", "url": "https://www.travel.taipei/en/attraction/details/2228"}, {"title": "中央社：新富町文化市場", "url": "https://www.cna.com.tw/culture/article/20200118w008"}]'::jsonb),
  -- 西門紅樓
  (918::bigint, '你知道嗎？西門紅樓原本是台灣第一座由官方興建的公營市場。', '1908 年，總督府營繕課的建築師近藤十郎設計了這座紅磚建築。入口的八角樓取「八方雲集」的意思，後面的市場主體是十字形，八角樓、十字樓再加上南北兩個廣場，合起來就是西門紅樓。它也是現存最古老、保存最完整的市場古蹟。2007 年起由台北市文化基金會經營，八角樓裡有劇場和茶坊，十字樓變成文創工房，北廣場還有創意市集。你們繞到後面，就能看出八角和十字是怎麼接在一起的。', '2008 年拿下台北市都市景觀大獎的「歷史空間活化獎」。', '[{"title": "交通部觀光署：西門紅樓", "url": "https://www.taiwan.net.tw/m1.aspx?id=7387&sno=0001090"}]'::jsonb),
  -- 北投溫泉博物館
  (901::bigint, '你知道嗎？這棟紅磚木造的房子，蓋好時是東亞最大的公共浴場。', '1913 年，北投公共浴場在這裡落成，紅磚牆配上木造雨淋板，是當時東亞規模最大的浴場。戰後它換過好幾種身分：警察局、黨部，也當過招待所。後來溫泉的腐蝕加上缺乏維護，房子荒廢下來，差點被拆，是在地人把它救了回來。1995 年它被列為三級古蹟，1998 年 10 月 31 日以溫泉博物館的身分重新開門。你們走進去時，可以想像一百多年前大家在這裡泡湯聊天的樣子。', null::text, '[{"title": "Wikipedia：Beitou Hot Spring Museum", "url": "https://en.wikipedia.org/wiki/Beitou_Hot_Spring_Museum"}, {"title": "臺北旅遊網：北投溫泉博物館", "url": "https://travel.taipei/en/attraction/details/454"}]'::jsonb),
  -- 北投圖書館
  (69::bigint, '你知道嗎？這座圖書館被稱為台灣第一座綠建築圖書館，屋頂會發電還會存雨水。', '北投分館在 2006 年 11 月開幕，從一開始就照著省水省電的綠建築來蓋。兩層樓的房子開了大片窗戶，白天幾乎不用開燈；屋頂一部分鋪了太陽能板自己發電，還設計成會收集雨水，拿來沖廁所。你們在裡面挑書、找位子坐下時，可以想想頭頂上的屋頂正在默默發電、存水。', null::text, '[{"title": "Wikipedia：北投分館", "url": "https://en.wikipedia.org/wiki/Taipei_Public_Library_Beitou_Branch"}]'::jsonb),
  -- 地熱谷
  (902::bigint, '你知道嗎？地熱谷的泉水有 80 到 100 度，是大屯火山群最燙的溫泉。', '眼前這池水一年到頭冒著蒸氣，所以這裡也有「鬼湖」的外號。泉水溫度在 80 到 100°C 之間，是大屯火山群裡最燙的一處。日治時期，這片冒煙的谷地還被選為「台灣十二勝」之一。以前有人在這裡煮溫泉蛋，現在已經禁止了，一來保護水質，二來怕有人跌下去燙傷，所以你們站在步道上看就好。', '附近產的「北投石」含有鐳，全世界只在北投和日本玉川溫泉找得到。', '[{"title": "臺北旅遊網：地熱谷", "url": "https://travel.taipei/en/attraction/details/536"}]'::jsonb),
  -- 淡水紅毛城
  (471::bigint, '你知道嗎？紅毛城先後當過西班牙、荷蘭、清朝和英國人的據點。', '1628 年西班牙人在這座山丘蓋了聖多明哥城，1642 年被荷蘭人趕走，荷蘭人在附近重建堡壘。當地人叫紅頭髮的荷蘭人「紅毛」，城就這樣得名。後來它荒廢過，清朝修來當兵營；1863 年英國人租下這裡當領事館，還把外牆漆成磚紅色。直到 1972 年英國撤離，1980 年才正式歸還。你們走到旁邊的英國領事官邸，可以找找薔薇和薊花的圖案，分別代表英格蘭和蘇格蘭。', '領事官邸旁有台灣最早的草地網球場。', '[{"title": "淡水古蹟博物館：紅毛城摺頁", "url": "https://www.tshs.ntpc.gov.tw/files/file_pool/1/0M129646913653498027/%E6%AD%B7%E5%8F%B2%E6%B7%AC%E9%8D%8A%20%E9%A2%A8%E8%8F%AF%E7%9B%A1%E7%8F%BE%E2%80%93%E6%B7%A1%E6%B0%B4%E7%B4%85%E6%AF%9B%E5%9F%8E%E6%91%BA%E9%A0%81.pdf"}, {"title": "新北市文化局：淡水景點介紹", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0N172317985516605884/%E6%B7%A1%E6%B0%B4%E6%99%AF%E9%BB%9E%E4%BB%8B%E7%B4%B9.pdf"}]'::jsonb),
  -- 淡水小白宮
  (470::bigint, '你知道嗎？小白宮是清朝海關洋人長官的家，因為一身白而得名。', '1858 年第二次鴉片戰爭後，淡水被迫開港，幾年後設了海關。海關在 1866 年買下這塊地，1869 年蓋好給稅務司住的官邸。它是典型的殖民地式涼台建築：白牆、拱圈迴廊、壁爐，還有一座面向淡水河的露台；地基特別墊高、留了方形通風孔來防潮。你們站上露台往外看，對面就是觀音山，當年住在這裡的人，每天看的也是這片河景。', null::text, '[{"title": "新北市文化局：淡水景點介紹", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0N172317985516605884/%E6%B7%A1%E6%B0%B4%E6%99%AF%E9%BB%9E%E4%BB%8B%E7%B4%B9.pdf"}]'::jsonb),
  -- 滬尾砲台
  (472::bigint, '你知道嗎？這座清朝砲台從來沒打過仗，所以才保存得這麼完整。', '清法戰爭打完，清廷才意識到台灣海防的重要。首任巡撫劉銘傳在澎湖、基隆、滬尾、安平、旗後蓋了 10 座西式砲台，滬尾這座在 1886 年由他主持興建，還請了德國技師巴恩士監工。門額上的「北門鎖鑰」是劉銘傳親題的，意思是守住北邊的門戶。它從沒真正開過戰，日治時期變成砲兵的演習場。走進回字形的砲台，你們可以看看砲盤上讓砲架旋轉的環形軌道，還有牆上專門放砲彈的彈形洞。', '劉銘傳向英國怡和洋行買了 31 門大砲，其中 4 門放在滬尾。', '[{"title": "淡水古蹟博物館：滬尾礮臺摺頁", "url": "https://www.tshs.ntpc.gov.tw/files/file_pool/1/0M129651217769263238/%E6%92%AB%E4%BB%8A%E8%BF%BD%E6%98%94%20%E5%8C%97%E9%96%80%E9%8E%96%E9%91%B0%E2%80%93%E6%BB%AC%E5%B0%BE%E7%A4%AE%E8%87%BA%E6%91%BA%E9%A0%81.pdf"}, {"title": "新北市文化局：淡水景點介紹", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0N172317985516605884/%E6%B7%A1%E6%B0%B4%E6%99%AF%E9%BB%9E%E4%BB%8B%E7%B4%B9.pdf"}]'::jsonb),
  -- 黃金博物館
  (1048::bigint, '你知道嗎？館裡展示著一塊重約 220 公斤的大金磚。', '故事從 1890 年說起：基隆河裡發現金沙，三千多人湧進來淘金，順著源頭往上找，才發現金瓜石和九份底下藏著大片金礦脈。日治時期金瓜石礦區由日本人經營，1936 年人口最多時有一萬五千多人；戰後改採銅礦，1987 年停採，聚落一度像座空城。2004 年黃金博物館成立，把礦山的故事留了下來。你們可以走進本山五坑體驗坑道，再去四連棟日式宿舍，想像礦工一家人的日常。', '太子賓館原本是為日本皇太子準備的住所，現在只開放庭院。', '[{"title": "黃金博物館：園區導覽", "url": "https://www.gep.ntpc.gov.tw/files/file_pool/1/0G252598211859962042/Ch05.pdf"}, {"title": "新北市文化局：水金九採金史", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0G252583666639783443/1.pdf"}]'::jsonb),
  -- 金瓜石
  (336::bigint, '你知道嗎？「金瓜石」這個名字，來自一座長得像大南瓜的山頭。', '當地人把南瓜叫「金瓜」，山頭露出的岩塊長得像顆大南瓜，地名就這麼來了。1888 年五戶人家搬上山搭草寮耕種，留下「五號寮」這個地名；兩年後基隆河發現金沙，這座山城從此和黃金綁在一起。後來九份和金瓜石走上不同的路：九份交通方便，變成熱鬧的觀光老街；金瓜石交通不便、土地多是公有，居民沒辦法大改房子，反而把礦山聚落原本的樣子留了下來。你們慢慢走，看到的就是當年的山城。', null::text, '[{"title": "新北市文化局：水金九採金史", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0G252583666639783443/1.pdf"}]'::jsonb),
  -- 九份老街
  (127::bigint, '你知道嗎？「九份」的名字可能和樟腦有關：九十口樟腦灶，十口算一份。', '挖到金子以前，這裡靠採樟熬腦過日子，觀光署的說法是當地有九十口樟腦灶、每十口算一份，共九份。1890 年前後，有人在福山宮附近挖到金脈，淘金人潮湧了進來；日治時期產量到達顛峰，1930 年代金價上漲，九份被叫做「亞洲金都」，晚上的燈火被比作小上海、小香港。礦挖完後小鎮沉寂了幾十年，直到 1989 年《悲情城市》在威尼斯影展得獎，大家才又找回這座山城。走在階梯巷弄裡，你們可以想像那個徹夜不眠的年代。', '1939 年是九份人口最多的時候，大約有一萬八千人。', '[{"title": "交通部觀光署：九份", "url": "https://www.taiwan.net.tw/m1.aspx?sNo=0001016&id=290"}, {"title": "新北市文化局：水金九採金史", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0G252583666639783443/1.pdf"}]'::jsonb),
  -- 霞海城隍廟
  (105::bigint, '你知道嗎？這尊城隍爺，是 1853 年械鬥時從火場裡搶救出來的。', '1853 年艋舺爆發激烈械鬥，落敗的同安人從火場裡搶出霞海城隍爺的金身，一路退到大稻埕，1859 年在這裡蓋了廟，從此成為大稻埕的信仰中心。廟不大，一百多年來幾乎沒擴建，因為大家相信這裡是風水上的「雞母穴」，不敢隨便動它。每年農曆五月十三城隍聖誕，迎城隍是台北市最熱鬧的廟會。廟裡的月老也很受歡迎，你們可以一起喝杯供過月老的平安茶。', null::text, '[{"title": "交通部觀光署：臺北霞海城隍廟", "url": "https://www.taiwan.net.tw/m1.aspx?id=2595&sNo=0001016"}, {"title": "臺北旅遊網：月老參拜特輯", "url": "https://www.travel.taipei/en/featured/details/20126"}]'::jsonb),
  -- 迪化街
  (340::bigint, '你知道嗎？迪化街 1851 年就有第一家店，是台北現存最完整的老街。', '1851 年這裡出現第一家商店；兩年後，從艋舺過來的同安人在此開店，形成「中街」，這就是大稻埕最早的市街。日治時期靠南北貨和茶行撐起來，米、布、中藥也跟著進駐；直到今天，它還是南北貨、中藥和布匹最大的批發零售市場。你們抬頭看兩旁的店屋：門面窄、屋身深，前面做生意、後面住人，早期是樸素的閩南式，後來換上大正時期的巴洛克立面。過年前來，就是全台最有名的年貨大街。', null::text, '[{"title": "交通部觀光署：迪化街", "url": "https://www.taiwan.net.tw/m1.aspx?id=r108&sNo=0001016"}]'::jsonb)
) as v(place_id, teaser, story, fun_fact, sources)
join public.dating_map_places p on p.id = v.place_id
on conflict (place_id) do update set
  teaser = excluded.teaser,
  story = excluded.story,
  fun_fact = excluded.fun_fact,
  sources = excluded.sources,
  checked_at = now(),
  updated_at = now()
where s.written_by = 'seed:guide-stories';

insert into public.dating_map_guide_stories as s (guide_id, intro, sources, written_by)
select v.guide_id, v.intro, v.sources, 'seed:guide-stories'
from (values
  (49::bigint, '今天你們會走進台北最早熱鬧起來的艋舺：從 1738 年移民蓋的龍山寺出發，經過被一道禁建令意外保存的剝皮寮，再到日治時期的兩座市場，馬蹄形的新富市場和八角樓的西門紅樓，一路從清代走到日治。', '[{"title": "交通部觀光署：臺北龍山寺", "url": "https://www.taiwan.net.tw/m1.aspx?id=93&sno=0001090"}, {"title": "文化部：剝皮寮歷史街區", "url": "https://www.moc.gov.tw/en/information_250_130393.html"}, {"title": "臺北旅遊網：新富町文化市場", "url": "https://www.travel.taipei/en/attraction/details/2228"}, {"title": "交通部觀光署：西門紅樓", "url": "https://www.taiwan.net.tw/m1.aspx?id=7387&sno=0001090"}]'::jsonb),
  (43::bigint, '這天的主角是溫泉：先去百年前東亞最大的公共浴場，再到會自己發電、存雨水的綠建築圖書館，最後走到一年到頭冒著熱氣的地熱谷，看看北投的溫泉從哪裡來。', '[{"title": "Wikipedia：Beitou Hot Spring Museum", "url": "https://en.wikipedia.org/wiki/Beitou_Hot_Spring_Museum"}, {"title": "Wikipedia：北投分館", "url": "https://en.wikipedia.org/wiki/Taipei_Public_Library_Beitou_Branch"}, {"title": "臺北旅遊網：地熱谷", "url": "https://travel.taipei/en/attraction/details/536"}]'::jsonb),
  (16::bigint, '淡水河口三百多年來一直是兵家與商家必爭之地：西班牙、荷蘭、英國人先後守在紅毛城，清朝海關的洋人長官住在小白宮，劉銘傳又在山崗上築起從沒開過火的滬尾砲台。', '[{"title": "淡水古蹟博物館：紅毛城摺頁", "url": "https://www.tshs.ntpc.gov.tw/files/file_pool/1/0M129646913653498027/%E6%AD%B7%E5%8F%B2%E6%B7%AC%E9%8D%8A%20%E9%A2%A8%E8%8F%AF%E7%9B%A1%E7%8F%BE%E2%80%93%E6%B7%A1%E6%B0%B4%E7%B4%85%E6%AF%9B%E5%9F%8E%E6%91%BA%E9%A0%81.pdf"}, {"title": "新北市文化局：淡水景點介紹", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0N172317985516605884/%E6%B7%A1%E6%B0%B4%E6%99%AF%E9%BB%9E%E4%BB%8B%E7%B4%B9.pdf"}, {"title": "淡水古蹟博物館：滬尾礮臺摺頁", "url": "https://www.tshs.ntpc.gov.tw/files/file_pool/1/0M129651217769263238/%E6%92%AB%E4%BB%8A%E8%BF%BD%E6%98%94%20%E5%8C%97%E9%96%80%E9%8E%96%E9%91%B0%E2%80%93%E6%BB%AC%E5%B0%BE%E7%A4%AE%E8%87%BA%E6%91%BA%E9%A0%81.pdf"}]'::jsonb),
  (67::bigint, '一切從 1890 年基隆河裡的金沙開始：淘金客順著河找到金瓜石和九份的金礦脈，兩座山城一起繁華、一起沉寂，後來卻走上不同的路。今天你們就從博物館一路走到老街，把這段故事走完。', '[{"title": "新北市文化局：水金九採金史", "url": "https://www.culture.ntpc.gov.tw/files/file_pool/1/0G252583666639783443/1.pdf"}, {"title": "黃金博物館：園區導覽", "url": "https://www.gep.ntpc.gov.tw/files/file_pool/1/0G252598211859962042/Ch05.pdf"}, {"title": "交通部觀光署：九份", "url": "https://www.taiwan.net.tw/m1.aspx?sNo=0001016&id=290"}]'::jsonb),
  (44::bigint, '1853 年一場械鬥，讓同安人帶著城隍爺退到大稻埕，從此在這裡落地生根：先有霞海城隍廟，再有一家接一家的南北貨店，長成今天的迪化街。', '[{"title": "交通部觀光署：臺北霞海城隍廟", "url": "https://www.taiwan.net.tw/m1.aspx?id=2595&sNo=0001016"}, {"title": "交通部觀光署：迪化街", "url": "https://www.taiwan.net.tw/m1.aspx?id=r108&sNo=0001016"}]'::jsonb)
) as v(guide_id, intro, sources)
join public.dating_map_guides g on g.id = v.guide_id
on conflict (guide_id) do update set
  intro = excluded.intro,
  sources = excluded.sources,
  checked_at = now(),
  updated_at = now()
where s.written_by = 'seed:guide-stories';

/**
 * 各縣市的名產（只寫食物不寫店名）；縣市地圖選了縣市後列出來，點了用 Google 地圖搜尋。
 * 每一樣都在政府或觀光機關的網頁上看過（2026-12-26 核對），來源列在各縣市上方；新增或替換時照做，查不到就不放。
 */
export const COUNTY_SPECIALTIES: Record<string, string[]> = {
  // https://travel.klcg.gov.tw/TourContent.aspx?n=7841&s=558
  基隆市: ['鼎邊趖', '營養三明治', '泡泡冰', '天婦羅'],
  // https://www.travel.taipei/zh-tw/pictorial/article/17108
  // https://www.travel.taipei/zh-tw/event-calendar/details/387
  台北市: ['牛肉麵', '胡椒餅', '小籠包', '鳳梨酥'],
  // https://newtaipei.travel/zh-tw/shop/cuisines
  // https://newtaipei.travel/zh-tw/shop/souvenir
  新北市: ['九份芋圓', '淡水阿給', '淡水鐵蛋', '深坑臭豆腐'],
  // https://travel.tycg.gov.tw/zh-tw/travel/irresistible-souvenirs
  // https://travel.tycg.gov.tw/zh-tw/travel/shopping-and-eat
  // https://www.longtan.tycg.gov.tw/cp.aspx?n=6987
  桃園市: ['大溪豆干', '龍潭花生糖', '石門活魚', '拉拉山水蜜桃'],
  // https://idipc.hccg.gov.tw/index/aboutus/local/industry-06/
  // https://media.taiwan.net.tw/en-us/portal/travel/details/restaurant_376580000a_000040
  新竹市: ['貢丸', '炒米粉', '潤餅'],
  // https://ezgo.ardswc.gov.tw/zh-tw/tour/1343/
  // https://www.taiwan.net.tw/m1.aspx?sNo=0001108&id=A12-00275
  // https://www.hsinchu.gov.tw/News_Content.aspx?n=153&s=228329
  新竹縣: ['新埔柿餅', '北埔擂茶', '東方美人茶', '客家粄條'],
  // https://www.taiwan.net.tw/m1.aspx?sNo=0001110&id=A12-00257
  // https://www.miaoli.gov.tw/News_Content2.aspx?n=285&s=198123
  // https://www.mdares.gov.tw/ws.php?id=1298
  苗栗縣: ['大湖草莓', '客家小炒', '公館紅棗'],
  // https://travel.taichung.gov.tw/zh-tw/experience/gourmet-guide
  // https://www.fengyuan.taichung.gov.tw/1514580/post
  台中市: ['太陽餅', '大麵羹', '麻芛湯', '豐原排骨麵'],
  // https://tourism.chcg.gov.tw/Travel5.aspx
  // https://tourism.chcg.gov.tw/FoodContent.aspx?id=175&chk=36119658-a21b-40dd-9ad7-2a9a26f88457
  彰化縣: ['彰化肉圓', '爌肉飯', '鹿港牛舌餅'],
  // https://travel.nantou.gov.tw/article/南投農特產品/
  // https://travel.nantou.gov.tw/article/puli-food-compilation/
  // https://travel.nantou.gov.tw/article/南投美食賓果/
  南投縣: ['日月潭紅茶', '埔里米粉', '南投意麵', '竹山地瓜'],
  // https://www.taiwan.net.tw/m1.aspx?sno=0001115
  雲林縣: ['古坑咖啡', '西螺醬油', '北港麻油'],
  // https://travel.chiayi.gov.tw/StaticPage/TurkeyRiceOrigin
  // https://www.chiayi.gov.tw/News_Content.aspx?n=512&s=216159
  // 嘉義市觀光旅遊網《嘉遊火雞肉飯，食安我嘉最讚》專書第 3 頁（沙鍋魚頭、涼麵）
  嘉義市: ['火雞肉飯', '砂鍋魚頭', '方塊酥', '涼麵'],
  // https://ezgo.ardswc.gov.tw/zh-tw/tour/1232/
  // https://ezgo.ardswc.gov.tw/zh-tw/souvenir/664/
  // https://www.moa.gov.tw/ws.php?id=2504893
  // https://minsyong.cyhg.gov.tw/News_Content.aspx?n=71EBB16ADE11EE31&sms=AE1E0E32DA64660F&s=2C16FBFA7D689179
  嘉義縣: ['阿里山高山茶', '奮起湖便當', '東石鮮蚵', '民雄鵝肉'],
  // https://www.twtainan.net/zh-tw/shop/cuisines/
  台南市: ['牛肉湯', '擔仔麵', '虱目魚粥', '棺材板'],
  // https://takao.kcg.gov.tw/article/2057
  // https://takao.kcg.gov.tw/article/1882
  高雄市: ['美濃粄條', '岡山羊肉', '旗山香蕉'],
  // https://www.taiwan.net.tw/m1.aspx?sno=0001122
  // https://www.pthg.gov.tw/chaujou/cp.aspx?n=C8320886DC0B5451
  屏東縣: ['萬巒豬腳', '東港黑鮪魚', '潮州冷熱冰', '黑珍珠蓮霧'],
  // https://travel.yilan.gov.tw/zh-tw/cuisines/
  // https://travel.yilan.gov.tw/zh-tw/souvenirs/
  // https://ezgo.ardswc.gov.tw/zh-tw/tour/1000/
  宜蘭縣: ['三星蔥餅', '鴨賞', '宜蘭牛舌餅', '糕渣'],
  // https://tour-hualien.hl.gov.tw/TourList.aspx?n=77&sms=12302
  // https://www.hl.gov.tw/News_Content.aspx?n=32725&s=112769
  花蓮縣: ['扁食', '花蓮麻糬', '剝皮辣椒'],
  // https://kmweb.moa.gov.tw/knowledgebase.php?func=1&type=13229&id=294367
  // https://www.taitung.gov.tw/News_Content.aspx?n=13370&s=54895
  // https://www.eastcoast-nsa.gov.tw/zh-tw/travel/localdelicacies/
  台東縣: ['池上便當', '米苔目', '釋迦'],
  // https://www.penghu-nsa.gov.tw/ChiHoOneLer/Food05/Eat.htm
  // https://www.penghu-nsa.gov.tw/ChiHoOneLer/Shopping06/Gift.htm
  澎湖縣: ['仙人掌冰', '黑糖糕', '花生酥'],
  // https://www.taiwan.net.tw/m1.aspx?sNo=0001126
  金門縣: ['貢糖', '廣東粥', '高粱酒'],
  // https://www.matsu-news.gov.tw/news/article/234347
  // https://www.matsu-news.gov.tw/news/article/240200
  // https://www.matsu-news.gov.tw/news/article/177267
  連江縣: ['繼光餅', '老酒麵線', '魚麵'],
};

export function specialtyMapUrl(county: string, item: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${county} ${item}`)}`;
}

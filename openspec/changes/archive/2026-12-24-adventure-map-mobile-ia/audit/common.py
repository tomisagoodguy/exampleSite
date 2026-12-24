import json, os, re, sys, random
from urllib.parse import urlparse, parse_qs
sys.stdout.reconfigure(encoding="utf-8")
BASE = "http://localhost:1319/adventure-map/"
OUT = os.environ.get("AUDIT_OUT", os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"))
random.seed(7)
CITIES = [("台北市",["大安區","中山區","信義區","士林區","松山區","萬華區"],"north",24),
 ("新北市",["板橋區","淡水區","瑞芳區","新店區","三峽區"],"north",16),("基隆市",["仁愛區","中正區"],"north",3),
 ("桃園市",["中壢區","大溪區"],"tzm",5),("新竹縣",["竹北市","北埔鄉"],"tzm",3),("苗栗縣",["三義鄉"],"tzm",2),
 ("台中市",["西區","北區","東區","梧棲區","新社區","南屯區"],"taichung",12),
 ("台南市",["中西區","安平區","北門區"],"central_south",8),("高雄市",["鼓山區","美濃區"],"central_south",6),
 ("嘉義縣",["阿里山鄉"],"central_south",3),("南投縣",["埔里鎮"],"central_south",3),
 ("花蓮縣",["秀林鄉","花蓮市"],"east",5),("宜蘭縣",["礁溪鄉","羅東鎮"],"east",5),("台東縣",["池上鄉"],"east",3),
 ("澎湖縣",["馬公市"],"islands",2)]
CATS = ["food"]*40+["cafe"]*15+["shop"]*8+["walk"]*10+["museum"]*7+["diy"]*5+["scenery"]*13+["stay"]*2
def build_places():
    rows=[]; w=[c[3] for c in CITIES]
    for i in range(1,3488):
        city,dists,region,_=random.choices(CITIES,weights=w)[0]
        d=random.choice(dists); cat=random.choice(CATS)
        st="idea"
        if i<=26: st="done"
        elif i<=28: st="confirmed"
        rows.append(dict(id=i,name=f"測試地點{i} {d}{ {'food':'小吃','cafe':'咖啡','shop':'選物','walk':'散步','museum':'展館','diy':'手作','scenery':'步道','stay':'民宿'}[cat]}",
          category=cat,lat=25+random.random()*0.2 if region=="north" else 23+random.random(),lng=121.4+random.random()*0.3,
          description="這是一段描述文字，用來模擬真實地點卡片會有的內容長度。",address=f"{city}{d}測試路{i}號",
          status=st,proposed_by=random.choice(["小黃","阿康"]),note="🤖 自動找到" if i%40==0 else None,
          mrt_station=random.choice([None,"台北車站","士林"]),visit_date=("2026-12-26" if i==27 else "2026-12-27" if i==28 else ("2026-10-1" if st=="done" else None)),
          sort_order=i%5,liked_by=(["小黃"] if i%3==0 else (["阿康"] if i%7==0 else [])),reactions=None,
          created_at="2026-12-%02dT10:00:00Z"%(1+i%24),region=region,area=f"{city}{d}",
          is_indoor=(cat in("cafe","shop","museum","diy","food") and i%2==0) or None if False else (i%3!=0),stale_reason=None,visits=[],photos=[]))
    return rows
PLACES=build_places()
def handler(route):
    req=route.request; url=req.url; p=urlparse(url).path
    h={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}
    if req.method=="OPTIONS": return route.fulfill(status=204,headers=h)
    if "/rpc/dating_map_check_passphrase" in p: return route.fulfill(status=200,headers=h,content_type="application/json",body="true")
    if "/rpc/dating_map_bootstrap" in p: return route.fulfill(status=404,headers=h,content_type="application/json",body=json.dumps({"code":"PGRST202","message":"nf"}))
    if "/rpc/" in p: return route.fulfill(status=200,headers=h,content_type="application/json",body="null")
    if p.endswith("/dating_map_places") and req.method=="GET":
        q=parse_qs(urlparse(url).query); off=int(q.get("offset",[0])[0]); lim=int(q.get("limit",[1000])[0])
        rng=req.headers.get("range")
        if rng:
            m=re.match(r"(\d+)-(\d+)",rng)
            if m: off=int(m.group(1)); lim=int(m.group(2))-off+1
        return route.fulfill(status=200,headers=h,content_type="application/json",body=json.dumps(PLACES[off:off+lim]))
    return route.fulfill(status=200,headers=h,content_type="application/json",body="[]")
INIT="""localStorage.setItem('dating_map_passphrase','x');localStorage.setItem('dating_map_identity','阿康');localStorage.setItem('adv-intro-dismissed','1');"""
def setup(p,wait=True):
    b=p.chromium.launch(channel="chrome")
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,has_touch=True,is_mobile=True,user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1")
    ctx.add_init_script(INIT)
    ctx.route("**/rest/v1/**",handler); ctx.route("**/realtime/**",lambda r:r.abort())
    return b,ctx

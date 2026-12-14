"""把美食名單原始資料整理成匯入檔（給 RPC dating_map_save_food_lists），本身不連資料庫。

讀：
- --raw   第一輪 food-lists-raw 分支（jacksu 各名單 JSON、500碗 My Maps KML）
- --raw2  第二輪 food-lists-raw-2 分支（黃仁勳名單資訊框與座標、米其林／必比登反查地址），可省略
- --kh    davidyeh51/kaohsiung-500bowls-guide 的 data 資料夾（補高雄米其林地址與綠星），可省略
寫：--out 資料夾下 import-1.json、import-2.json…（每檔最多 300 家）與 summary.json

同一家店上多份名單、多屆只存一家：店名（去掉空白、括號、分店字）相同或互相包含，而且 300 公尺內或地址相同，就算同一家。
用法：python3 scripts/food_lists_build.py --raw food-lists-raw --raw2 food-lists-raw-2 --kh kh/data --out out
"""
from __future__ import annotations

import argparse
import json
import math
import re
import urllib.parse
from pathlib import Path

PAGES = {
    "jensen": ("jacksu.tw 黃仁勳美食地圖", "https://www.jacksu.tw/tool/life/jensen-huang-food-map"),
    "michelin": ("jacksu.tw 米其林餐廳地圖", "https://www.jacksu.tw/tool/life/michelin-restaurant"),
    "bib": ("jacksu.tw 必比登餐廳地圖", "https://www.jacksu.tw/tool/life/michelin-bib-gourmand"),
    "plate500": ("jacksu.tw 500 盤餐廳地圖", "https://www.jacksu.tw/tool/life/tw-500-plate"),
    "bowl500": ("jacksu.tw 500 碗小吃地圖", "https://www.jacksu.tw/tool/life/tw-500-bowl"),
    "sweet500": ("jacksu.tw 500 甜甜點地圖", "https://www.jacksu.tw/tool/life/tw-500-sweet"),
}
FILES = {
    "michelin": "michelin/responses/018.bin",
    "bib": "bib/responses/019.bin",
    "plate500": "plate500/responses/035.bin",
    "bowl500": "bowl500/responses/035.bin",
    "sweet500": "sweet500/responses/054.bin",
}
STARS = {"THREE_STARS": "三星", "TWO_STARS": "二星", "ONE_STAR": "一星", "selected": "入選"}
CITY_EN = {
    "Taipei": "台北市", "New Taipei": "新北市", "Taichung": "台中市", "Tainan": "台南市", "Kaohsiung": "高雄市",
    "Hsinchu County": "新竹縣", "Hsinchu City": "新竹市",
}
CITIES = ("台北市|新北市|桃園市|台中市|台南市|高雄市|基隆市|新竹市|嘉義市|新竹縣|苗栗縣|彰化縣|南投縣|雲林縣|嘉義縣|"
          "屏東縣|宜蘭縣|花蓮縣|台東縣|澎湖縣|金門縣|連江縣")
ADDR_RE = re.compile(rf"({CITIES})(\S{{1,4}}?[區鄉鎮市])")
REGION_CITY = {
    "台北": "台北市", "新北": "新北市", "桃園": "桃園市", "台中": "台中市", "台南": "台南市", "高雄": "高雄市", "基隆": "基隆市",
    "新竹": None, "嘉義": None, "苗栗": "苗栗縣", "彰化": "彰化縣", "南投": "南投縣", "雲林": "雲林縣", "屏東": "屏東縣",
    "宜蘭": "宜蘭縣", "花蓮": "花蓮縣", "台東": "台東縣", "澎湖": "澎湖縣", "金門": "金門縣", "馬祖": "連江縣", "連江": "連江縣",
}


# 各縣市大概的中心（只用來抓「地址縣市和座標差太遠」的抄錯資料，門檻 60 公里）
CITY_CENTER = {
    "台北市": (25.05, 121.55), "新北市": (25.0, 121.6), "基隆市": (25.13, 121.74), "桃園市": (24.93, 121.25),
    "新竹市": (24.8, 120.97), "新竹縣": (24.75, 121.1), "苗栗縣": (24.5, 120.9), "台中市": (24.2, 120.75),
    "彰化縣": (24.0, 120.45), "南投縣": (23.85, 120.95), "雲林縣": (23.7, 120.4), "嘉義市": (23.48, 120.45),
    "嘉義縣": (23.45, 120.5), "台南市": (23.1, 120.3), "高雄市": (22.75, 120.45), "屏東縣": (22.5, 120.6),
    "宜蘭縣": (24.65, 121.7), "花蓮縣": (23.85, 121.5), "台東縣": (22.9, 121.1), "澎湖縣": (23.57, 119.6),
    "金門縣": (24.44, 118.35), "連江縣": (26.16, 119.95),
}


def tw(s: str | None) -> str:
    return (s or "").replace("臺", "台").strip()


def norm_name(s: str) -> str:
    s = tw(s)
    s = re.sub(r"[（(][^）)]*[）)]", "", s).strip()
    s = re.sub(r"\s+\S{1,6}店$", "", s) or s  # 「春韭 晴光店」這種空格後的分店名
    s = re.sub(r"[\s・．.\-－—_/|｜、,，'’\"]", "", s)
    return s.lower()


def norm_addr(s: str) -> str:
    s = tw(s)
    s = re.sub(r"^\d{3,6}\s*", "", s)
    s = re.sub(r"[（(][^）)]*[）)]", "", s)
    s = re.sub(r"\s", "", s)
    trans = str.maketrans("０１２３４５６７８９", "0123456789")
    s = s.translate(trans)
    s = re.sub(r"(\d+)樓.*$|\d+F.*$", "", s)
    return s


def clean_addr(s: str) -> str:
    s = tw(s)
    s = re.sub(r"^\d{3,6}\s*", "", s)
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"(?<=[一-鿿]) (?=\d)|(?<=\d) (?=[一-鿿])", "", s)
    return s.strip()


def city_area(addr: str, region: str | None = None) -> tuple[str | None, str | None]:
    a = tw(addr).replace(" ", "")
    a = re.sub(r"^\d{3,6}", "", a)
    m = ADDR_RE.search(a)
    if m:
        return m.group(1), m.group(1) + m.group(2)
    for c in CITIES.split("|"):
        if a.startswith(c):
            return c, None
    if region:
        return REGION_CITY.get(tw(region)), None
    return None, None


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


CUISINE_KINDS = [
    (r"日式|日本|割烹|鐵板燒|歐日", "japanese"),
    (r"法式|法國|義式|義大利|歐陸|歐美|美式|西式|西班牙|澳式|拉丁|餐酒|無國界|創新|異國", "western"),
    (r"台式|台灣|中式|客家|粵|港式|江浙|川|湘|滬|上海|北方|小吃|素食|蔬食|原民|私廚", "chinese"),
    (r"火鍋", "hotpot"),
    (r"燒烤|燒肉", "bbq"),
    (r"咖啡", "cafe"),
    (r"甜點|烘焙", "dessert"),
]


def food_kinds(list_key: str, cuisine: str, name: str, dishes: str) -> list[str]:
    """店的料理類型（LINE「找吃的」七類）。有菜系就以菜系為準，沒有才看店名與招牌菜。"""
    k: set[str] = set()
    if list_key == "sweet500":
        k.add("dessert")
    for pat, kind in CUISINE_KINDS:
        if cuisine and re.search(pat, cuisine):
            k.add(kind)
    t = name if cuisine else f"{name} {dishes}"
    if re.search(r"咖啡|coffee|cafe|café", t, re.I):
        k.add("cafe")
    if re.search(r"火鍋|麻辣鍋|鍋物|羊肉爐|薑母鴨|涮涮", t):
        k.add("hotpot")
    if re.search(r"(?<!紅)燒肉|燒烤|烤肉|串燒|居酒屋", t):
        k.add("bbq")
    if re.search(r"甜點|冰品|豆花|蛋糕|麵包|烘焙|冰店|綿綿冰|甜湯|紅豆餅|甜品", t):
        k.add("dessert")
    if not cuisine:
        if re.search(r"壽司|拉麵|丼|天婦羅|割烹|鰻", t):
            k.add("japanese")
        if re.search(r"義式|義大利|法式|牛排|披薩|pizza|bistro", t, re.I):
            k.add("western")
        if re.search(r"台菜|客家|港式|粵|川菜|江浙|小吃|麵|飯|粥|餃|包子|湯包|海鮮|熱炒|小館|魯肉|滷肉|豬腳", t):
            k.add("chinese")
    return sorted(k)


class Shops:
    def __init__(self) -> None:
        self.shops: list[dict] = []
        self.by_name: dict[str, list[int]] = {}
        self.by_addr: dict[str, int] = {}

    def find(self, name: str, addr: str, at: tuple[float, float] | None) -> int | None:
        n = norm_name(name)
        a = norm_addr(addr) if addr else ""
        if a and a in self.by_addr:
            i = self.by_addr[a]
            sn = norm_name(self.shops[i]["name"])
            if n and (n in sn or sn in n or (at and self.shops[i]["at"] and km(at, self.shops[i]["at"]) < 0.08)):
                return i
        cands = list(self.by_name.get(n, []))
        if len(n) >= 2:
            cands += [i for k, v in self.by_name.items() if len(k) >= 2 and k != n and (k in n or n in k) for i in v]
        best = None
        if not at and not a:
            return None
        for i in cands:
            s = self.shops[i]
            if at and s["at"]:
                d = km(at, s["at"])
                if d < 0.3 and (best is None or d < best[0]):
                    best = (d, i)
            elif a and s["addr_norm"] and (a == s["addr_norm"]):
                best = (0, i)
        return best[1] if best else None

    def add(self, e: dict) -> None:
        at = (e["lat"], e["lng"]) if e.get("lat") and e.get("lng") else None
        i = self.find(e["name"], e.get("address", ""), at)
        if i is None:
            i = len(self.shops)
            self.shops.append({
                "name": tw(e["name"]).strip(), "address": None, "city": None, "area": None, "at": None,
                "geocode_by": None, "cuisine": None, "kinds": set(), "awards": {}, "addr_norm": "", "newest": "",
            })
            self.by_name.setdefault(norm_name(e["name"]), []).append(i)
        s = self.shops[i]
        newer = (e.get("edition") or "") >= s["newest"]
        if e.get("address"):
            # 地址取各名單、各屆最常出現的那個（偶爾有一屆抄錯成分店地址）；一樣多取最新的
            na = norm_addr(e["address"])
            cnt = s.setdefault("addr_count", {})
            cnt[na] = cnt.get(na, 0) + 1
            self.by_addr.setdefault(na, i)
            if at:
                s.setdefault("addr_at", {}).setdefault(na, at)
            if not s["address"] or cnt[na] > cnt.get(s["addr_norm"], 0) or (cnt[na] == cnt.get(s["addr_norm"], 0) and newer):
                s["address"] = clean_addr(e["address"])
                s["addr_norm"] = na
                if s.get("addr_at", {}).get(na):
                    s["at"] = s["addr_at"][na]
                    s["geocode_by"] = e.get("geocode_by", "jacksu")
        if e.get("name") and newer and e["list_key"] != "jensen":
            s["name"] = tw(e["name"]).strip()
        if at and not s["at"]:
            s["at"] = at
            s["geocode_by"] = e.get("geocode_by", "jacksu")
        c, ar = city_area(e.get("address") or "", e.get("region"))
        s["city"] = s["city"] or c or e.get("city")
        s["area"] = s["area"] or ar or e.get("area")
        if e.get("cuisine"):
            s["cuisine"] = s["cuisine"] or e["cuisine"]
        s["kinds"] |= set(food_kinds(e["list_key"], e.get("cuisine") or "", e["name"], e.get("dishes") or ""))
        if newer:
            s["newest"] = e.get("edition") or s["newest"]
        key = (e["list_key"], e.get("edition") or "")
        src, url = PAGES[e["list_key"]]
        s["awards"][key] = {
            "list_key": e["list_key"], "edition": e.get("edition") or "", "award": e.get("award"),
            "dishes": (e.get("dishes") or None), "source": src, "source_url": url,
        }


def load_jacksu(raw: Path, rev: dict, kh_mich: dict) -> list[dict]:
    out: list[dict] = []
    for key, rel in FILES.items():
        f = raw / rel
        if not f.exists():
            continue
        for x in json.loads(f.read_text()):
            if key in ("michelin", "bib"):
                if x.get("country_flag") != "tw":
                    continue
                r = rev.get(x["identifier"], {}) or {}
                k = kh_mich.get(norm_name(x["name"]))
                addr = (k or {}).get("address") or ""
                # 反查只拿縣市與行政區：回來的門牌是座標旁最近的店，不一定是這家，所以不當地址
                rc, rd = tw(r.get("Region")), tw(r.get("City") or r.get("Subregion") or r.get("District"))
                e = {
                    "list_key": key, "edition": "", "name": x["name"], "address": addr,
                    "lat": x["lat"], "lng": x["lng"],
                    "city": rc if rc in CITIES.split("|") else CITY_EN.get(x.get("city_name")),
                    "area": (rc + rd) if rc in CITIES.split("|") and re.search(r"[區鄉鎮市]$", rd or "") else None,
                    "award": STARS.get(x.get("michelin_award")) if key == "michelin" else None,
                    "cuisine": (k or {}).get("cuisine"),
                }
                out.append(e)
                if k and k.get("category") == "綠星" and key == "michelin":
                    out.append({**e, "award": "綠星", "edition": "綠星"})
            else:
                unit = {"bowl500": ("bowls", "碗"), "plate500": ("plates", "盤"), "sweet500": ("sweets", "甜")}[key]
                n = x.get(unit[0])
                out.append({
                    "list_key": key, "edition": str(x.get("year") or ""), "name": x["name"], "address": x.get("address") or "",
                    "lat": x.get("lat"), "lng": x.get("lng"), "region": x.get("region"),
                    "award": f"{int(n)}{unit[1]}" if isinstance(n, (int, float)) and n else None,
                    "dishes": x.get("dishes") or None, "cuisine": x.get("cuisine") or None,
                })
    return out


def load_jensen(raw2: Path) -> list[dict]:
    f = raw2 / "jensen" / "markers.json"
    g = raw2 / "jensen" / "geocode.json"
    if not f.exists():
        return []
    geo = {x["name"]: x for x in json.loads(g.read_text())} if g.exists() else {}
    out = []
    for m in json.loads(f.read_text()):
        gx = geo.get(m["name"], {})
        # 資訊框連結的查詢字串是「店名 地址」，比從資訊框文字猜地址可靠
        q = urllib.parse.parse_qs(urllib.parse.urlparse(m.get("href") or "").query).get("query", [""])[0]
        addr = q[len(m["name"]):].strip() if q.startswith(m["name"]) else ""
        addr = addr or gx.get("address") or ""
        lines = [l.strip() for l in (m.get("text") or "").split("\n") if l.strip()]
        desc = next((l for l in lines if len(l) > 15 and re.search(r"[，。]", l) and "Google" not in l), None)
        e = {"list_key": "jensen", "edition": "", "name": m["name"], "address": addr, "dishes": desc}
        good = [c for c in gx.get("candidates", []) if c.get("score", 0) >= 90
                and c.get("attributes", {}).get("Addr_type") in ("PointAddress", "Subaddress", "StreetAddress", "POI", "StreetName")]
        if good and norm_addr(gx.get("address") or "") == norm_addr(addr):
            e["lat"], e["lng"] = good[0]["location"]["y"], good[0]["location"]["x"]
            e["geocode_by"] = "arcgis" if good[0]["attributes"]["Addr_type"] != "StreetName" else "arcgis:street"
        out.append(e)
    # 夜市攤位常查不到門牌：借同一條路上已查到門牌的名單店座標（約略位置，geocode_by 標 approx）
    road = lambda a: (re.search(r"[區鄉鎮市]([^區鄉鎮市]+?[路街])", tw(a).replace(" ", "")) or [None, None])[1]
    for e in out:
        if e.get("lat") or not road(e["address"]):
            continue
        anchor = next((o for o in out if o.get("geocode_by") == "arcgis" and road(o["address"]) == road(e["address"])), None) \
            or next((o for o in out if o.get("lat") and road(o["address"]) == road(e["address"])), None)
        if anchor:
            e["lat"], e["lng"], e["geocode_by"] = anchor["lat"], anchor["lng"], f"approx:{anchor['name']}"[:40]
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True)
    ap.add_argument("--raw2")
    ap.add_argument("--kh")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    raw, out = Path(a.raw), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    rev: dict = {}
    jensen: list[dict] = []
    if a.raw2 and (Path(a.raw2) / "michelin_reverse.json").exists():
        rev = json.loads((Path(a.raw2) / "michelin_reverse.json").read_text())
    if a.raw2:
        jensen = load_jensen(Path(a.raw2))
    kh_mich: dict = {}
    if a.kh and (Path(a.kh) / "kaohsiung_michelin.json").exists():
        for x in json.loads((Path(a.kh) / "kaohsiung_michelin.json").read_text()):
            kh_mich[norm_name(x["name"])] = x

    entries = load_jacksu(raw, rev, kh_mich)
    # 新的一屆先放，地址與店名以最新的為準；黃仁勳最後放，盡量併進已有座標的店
    entries.sort(key=lambda e: (e["list_key"] == "jensen", -(int(e["edition"]) if e["edition"].isdigit() else 0)))
    shops = Shops()
    for e in entries + jensen:
        shops.add(e)

    fixed = 0
    for s in shops.shops:
        # 地址的縣市離座標 60 公里以上：多半是某一屆抄錯地址，改用其他屆座標對得上的地址
        if s["at"] and s["address"]:
            c, _ = city_area(s["address"])
            if c in CITY_CENTER and km(s["at"], CITY_CENTER[c]) > 60:
                alt = next((na for na, at in s.get("addr_at", {}).items()
                            if city_area(na)[0] in CITY_CENTER and km(s["at"], CITY_CENTER[city_area(na)[0]]) <= 60), None)
                if alt:
                    s["address"], s["city"], s["area"] = alt, *city_area(alt)
                else:
                    s["address"] = None
                    s["city"], s["area"] = None, None
                fixed += 1
    rows = []
    keys: dict[str, int] = {}
    for s in shops.shops:
        base = f"{s['city'] or '台灣'}:{norm_name(s['name']) or s['name']}"
        k = base if base not in keys else f"{base}@{s['at'][0]:.3f},{s['at'][1]:.3f}" if s["at"] else f"{base}#{keys[base] + 1}"
        keys[base] = keys.get(base, 0) + 1
        rows.append({
            "shop_key": k[:200], "name": s["name"], "address": s["address"], "city": s["city"],
            "area": (s["area"] or "")[:20] or None,
            "lat": round(s["at"][0], 6) if s["at"] else None, "lng": round(s["at"][1], 6) if s["at"] else None,
            "geocode_by": s["geocode_by"], "cuisine": s["cuisine"], "food_kinds": sorted(s["kinds"]),
            "awards": list(s["awards"].values()),
        })
    for i in range(0, len(rows), 300):
        (out / f"import-{i // 300 + 1}.json").write_text(json.dumps(rows[i:i + 300], ensure_ascii=False))
    summary = {
        "shops": len(rows),
        "no_coords": sum(1 for r in rows if r["lat"] is None),
        "by_list": {},
        "multi_list": sum(1 for r in rows if len({w["list_key"] for w in r["awards"]}) > 1),
        "entries": len(entries) + len(jensen),
        "address_fixed": fixed,
    }
    for r in rows:
        for lk in {w["list_key"] for w in r["awards"]}:
            summary["by_list"][lk] = summary["by_list"].get(lk, 0) + 1
    (out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1))
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()

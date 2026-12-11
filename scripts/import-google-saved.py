# /// script
# requires-python = ">=3.10"
# ///
"""匯入 Google Maps 個人收藏清單到 Supabase `dating_map_google_saved`。

供 LINE「找吃的」融合推薦使用，不寫入破關地圖願望清單（`dating_map_places`）。

用法：
    uv run scripts/import-google-saved.py --snippet
        印出瀏覽器 Console 匯出腳本（在已登入的 Google Maps 貼上即可下載 google-maps-saved.json）

    uv run scripts/import-google-saved.py path/to/google-maps-saved.json --dry-run
        只解析並印出分類統計，不寫入資料庫

    uv run scripts/import-google-saved.py path/to/google-maps-saved.json --prune
        匯入並同步刪除資料庫中已取消收藏的舊紀錄

    uv run scripts/import-google-saved.py path/to/Takeout/已儲存/ path/to/SavedPlaces.json
        同時匯入 Google Takeout 的清單 CSV 與 GeoJSON

需要專案根目錄 .env 設有 DATING_MAP_PASSPHRASE（或環境變數）。
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
SUPABASE_URL = "https://ugjqncbaaeghujjpkvnv.supabase.co"
SUPABASE_KEY = "sb_publishable_9ollFNeSr2qtQy_B1RVUig_aFuGWpk-"
BATCH_SIZE = 300

VALID_KINDS = ("cafe", "hotpot", "chinese", "western", "japanese", "bbq", "dessert", "any_food")

# 明顯非餐飲的清單名關鍵字：不從這些清單推斷美食分類
NON_FOOD_LIST_RE = re.compile(
    r"住宿|飯店|旅館|民宿|hotel|生活|運動|健身|步道|登山|爬山|景點|自然|古蹟|文化|展覽|博物館|美術館|公園|露營|海邊|溫泉|滑雪|購物|市場|書店|逛街|醫院|診所|私人地點|待確認",
    re.IGNORECASE,
)

# 預設清單（內容可能混雜餐廳與非餐廳，需搭配店名判斷，不強行指定單一料理類）
GENERIC_LIST_RE = re.compile(
    r"^(想去的地方|喜愛地點|已加星號的地點|最愛|want to go|favorites?|starred places|travel plans|旅遊計畫)$",
    re.IGNORECASE,
)

# 清單名稱 → FoodKind 對應（由具體到廣泛）
LIST_KIND_RULES: tuple[tuple[re.Pattern[str], tuple[str, ...]], ...] = (
    (re.compile(r"咖啡|cafe|café|coffee", re.IGNORECASE), ("cafe",)),
    (re.compile(r"甜點|甜品|冰品|冰店|飲料|茶飲|麵包|烘焙|bakery|dessert|pastry", re.IGNORECASE), ("dessert",)),
    (re.compile(r"火鍋|鍋物|麻辣鍋|涮涮鍋|薑母鴨|羊肉爐|酸菜魚|hot\s*pot", re.IGNORECASE), ("hotpot",)),
    (re.compile(r"燒肉|烤肉|燒烤|串燒|yakiniku|bbq", re.IGNORECASE), ("bbq",)),
    (re.compile(r"居酒屋|izakaya", re.IGNORECASE), ("japanese", "bbq")),
    (re.compile(r"日式|日本|日料|壽司|拉麵|烏龍|刺身|丼飯|懷石|天婦羅|sushi|ramen|japanese", re.IGNORECASE), ("japanese",)),
    (re.compile(r"早午餐|brunch", re.IGNORECASE), ("western", "cafe")),
    (re.compile(r"早餐|breakfast", re.IGNORECASE), ("chinese", "western")),
    (
        re.compile(
            r"西式|異國|義式|法式|義大利麵|排餐|牛排|披薩|餐酒|漢堡|歐陸|泰式|韓式|越式|印度|墨西哥|bistro|pasta|pizza|steak|western|wine",
            re.IGNORECASE,
        ),
        ("western",),
    ),
    (
        re.compile(
            r"台式|中式|熱炒|海鮮|合菜|飯類|便當|麵食|水餃|小吃|夜市|港式|川菜|湘菜|台菜|滷肉飯|牛肉麵|chinese|taiwanese",
            re.IGNORECASE,
        ),
        ("chinese",),
    ),
    (re.compile(r"酒吧|bar|live|pub|lounge|威士忌|whisky", re.IGNORECASE), ("any_food",)),
)

# 店名關鍵字 → FoodKind（給預設清單或未命中的項目補分類）
NAME_KIND_RULES: tuple[tuple[re.Pattern[str], tuple[str, ...]], ...] = (
    (re.compile(r"咖啡|cafe|café|coffee|roaster|espresso|珈琲", re.IGNORECASE), ("cafe",)),
    (re.compile(r"甜點|蛋糕|可頌|麵包|烘焙|冰店|霜淇淋|豆花|仙草|湯圓|粉圓|鬆餅|千層|塔|patisserie|bakery|gelato|ice cream|dessert|sweets", re.IGNORECASE), ("dessert",)),
    (re.compile(r"火鍋|鍋物|麻辣鍋|涮涮鍋|石頭鍋|壽喜燒|薑母鴨|羊肉爐|小火鍋|hot\s*pot|shabu", re.IGNORECASE), ("hotpot",)),
    (re.compile(r"燒肉|烤肉|燒烤|炭烤|串燒|燒鳥|yakiniku|bbq|yakitori", re.IGNORECASE), ("bbq",)),
    (re.compile(r"壽司|拉麵|烏龍麵|蕎麥麵|居酒屋|天婦羅|豬排|生魚片|刺身|丼|日式|日本料理|割烹|懷石|sushi|ramen|udon|soba|izakaya|tempura|tonkatsu", re.IGNORECASE), ("japanese",)),
    (re.compile(r"義大利麵|牛排|餐酒館|披薩|漢堡|早午餐|法式|義式|歐陸|小酒館|bistro|pasta|pizza|steak|burger|brunch|trattoria|osteria|brasserie", re.IGNORECASE), ("western",)),
    (re.compile(r"牛肉麵|滷肉飯|魯肉飯|控肉飯|雞肉飯|鴨肉|鵝肉|水餃|鍋貼|小籠包|熱炒|海產|海鮮餐廳|台菜|川菜|港式|茶餐廳|麵館|麵店|麵攤|米苔目|肉圓|臭豆腐|蚵仔|粥|便當|排骨飯|羊肉湯|牛肉湯|豆漿|飯糰", re.IGNORECASE), ("chinese",)),
)

# 店名明顯不是餐廳時，不自動給 any_food
NON_FOOD_NAME_RE = re.compile(
    r"飯店|酒店|民宿|旅店|旅館|會館|hotel|resort|hostel|inn\b|公園|步道|古道|森林遊樂區|國家公園|博物館|美術館|紀念館|展覽館|車站|高鐵|機場|醫院|診所|銀行|郵局|派出所|學校|大學|國小|國中|高中|宮$|廟$|寺$|神社|教堂|停車場|加油站|藥局|眼鏡|髮廊|理髮|健身房|運動中心|游泳池",
    re.IGNORECASE,
)

# Google Maps URL 座標擷取模式
URL_COORD_PATTERNS = (
    re.compile(r"!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)"),
    re.compile(r"@(-?\d+\.\d+),(-?\d+\.\d+)"),
    re.compile(r"[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)"),
)
URL_FID_RE = re.compile(r"(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)")

BROWSER_EXPORT_SNIPPET = r"""(async () => {
  const B = 'https://www.google.com/maps/preview/entitylist/';
  const Q = '?authuser=0&hl=zh-TW&gl=tw&pb=';
  const hex = (d) => '0x' + BigInt.asUintN(64, BigInt(d)).toString(16);
  const parseJson = (t) => JSON.parse(t.startsWith(")]}'") ? t.slice(5) : t);

  // 1. 取得所有自訂清單 ID
  const listIds = new Set();
  try {
    const r = await fetch(B + 'list' + Q + '!1m1!1e2!2m1!1e1!3m1!1e1!4i500!6m3!1sx!7e81!28e2');
    const txt = await r.text();
    const walk = (node) => {
      if (!Array.isArray(node)) return;
      if (typeof node[0] === 'string' && /^[A-Za-z0-9_-]{18,40}$/.test(node[0]) && typeof node[4] === 'string') {
        listIds.add(node[0]);
      }
      for (const child of node) walk(child);
    };
    walk(parseJson(txt));
  } catch (e) {
    console.warn('entitylist/list 讀取失敗，將改用系統預設清單與備援清單:', e);
  }

  // 2. 系統內建清單（已加星號、想去的地方、喜愛地點）＋自訂清單
  const targets = [
    { block: '!1m1!2e1', fallback: '已加星號的地點' },
    { block: '!1m1!2e2', fallback: '想去的地方' },
    { block: '!1m1!2e3', fallback: '喜愛地點' },
    ...[...listIds].map((id) => ({ block: '!1m4!1s' + id + '!2e1!3m1!1e1', fallback: id })),
  ];

  const byKey = new Map();
  let listCount = 0;
  for (const t of targets) {
    try {
      const res = await fetch(B + 'getlist' + Q + t.block + '!2e2!3e2!4i2000!6m3!1sx!7e81!28e2!8i3!16b1');
      if (!res.ok) continue;
      const root = parseJson(await res.text())[0];
      if (!root) continue;
      const title = (typeof root[4] === 'string' && root[4].trim()) || t.fallback;
      const items = root[8] || [];
      if (!items.length) continue;
      listCount++;
      for (const it of items) {
        const name = (typeof it[2] === 'string' ? it[2].trim() : '') || '';
        const coords = it[1] && it[1][5];
        const lat = coords && typeof coords[2] === 'number' ? coords[2] : null;
        const lng = coords && typeof coords[3] === 'number' ? coords[3] : null;
        if (!name || lat == null || lng == null) continue;
        const fidArr = it[1] && it[1][6];
        const fid = fidArr && fidArr[0] != null && fidArr[1] != null ? hex(fidArr[0]) + ':' + hex(fidArr[1]) : null;
        const note = typeof it[3] === 'string' && it[3].trim() ? it[3].trim() : null;
        const key = fid || (name + '@' + lat.toFixed(4) + ',' + lng.toFixed(4));
        const cur = byKey.get(key) || { fid, name, lat, lng, lists: [], note: null };
        if (!cur.lists.includes(title)) cur.lists.push(title);
        if (note && !cur.note) cur.note = note;
        byKey.set(key, cur);
      }
      await new Promise((r) => setTimeout(r, 150));
    } catch (e) {
      console.warn('skip list', t.fallback, e);
    }
  }

  const out = [...byKey.values()];
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'google-maps-saved.json';
  a.click();
  console.log(`完成！共匯出 ${listCount} 個清單、${out.length} 個去重地點。`);
})();"""


@dataclass
class SavedItem:
    """正規化後的單筆 Google Maps 收藏地點。"""

    source_key: str
    name: str
    lat: float
    lng: float
    list_names: list[str] = field(default_factory=list)
    note: str | None = None
    maps_url: str | None = None


def load_passphrase() -> str | None:
    """環境變數優先，其次讀專案根目錄 .env 的 DATING_MAP_PASSPHRASE。"""
    if os.environ.get("DATING_MAP_PASSPHRASE"):
        return os.environ["DATING_MAP_PASSPHRASE"]
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            key, _, value = line.partition("=")
            if key.strip() == "DATING_MAP_PASSPHRASE":
                return value.strip().strip("\"'")
    return None


def make_source_key(name: str, lat: float, lng: float, fid: str | None = None, url: str | None = None) -> str:
    """產生穩定的去重鍵：優先用 Google FID，否則用正規化名稱＋四位小數座標雜湊。"""
    if fid and fid.strip():
        return f"fid:{fid.strip().lower()}"
    if url:
        m = URL_FID_RE.search(url)
        if m:
            return f"fid:{m.group(1).lower()}"
    norm = re.sub(r"\s+", "", name.strip().lower()).replace("臺", "台")
    raw = f"{norm}|{lat:.4f}|{lng:.4f}"
    digest = hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]
    return f"geo:{digest}"


def infer_food_kinds(name: str, list_names: list[str]) -> list[str]:
    """依所屬 Google Maps 清單名稱與店名，推斷對應的找吃的分類。"""
    kinds: list[str] = []
    has_generic_or_unknown = False
    has_non_food_list = False

    for raw_list in list_names:
        lst = raw_list.strip()
        if not lst:
            continue
        if GENERIC_LIST_RE.match(lst):
            has_generic_or_unknown = True
            continue
        if NON_FOOD_LIST_RE.search(lst):
            has_non_food_list = True
            continue
        matched = False
        for pattern, mapped in LIST_KIND_RULES:
            if pattern.search(lst):
                for k in mapped:
                    if k not in kinds:
                        kinds.append(k)
                matched = True
        if not matched:
            has_generic_or_unknown = True

    # 若還沒從美食清單得出具體分類（或只有預設／自訂未分類清單），用店名關鍵字補推斷
    concrete = [k for k in kinds if k != "any_food"]
    if not concrete and (has_generic_or_unknown or not list_names) and not has_non_food_list:
        for pattern, mapped in NAME_KIND_RULES:
            if pattern.search(name):
                for k in mapped:
                    if k not in kinds:
                        kinds.append(k)
        if not kinds and not NON_FOOD_NAME_RE.search(name):
            kinds.append("any_food")

    return [k for k in kinds if k in VALID_KINDS]


def extract_coords_from_url(url: str) -> tuple[float, float] | None:
    """從 Google Maps 網址嘗試解析 (lat, lng)。"""
    for pat in URL_COORD_PATTERNS:
        m = pat.search(url)
        if m:
            lat, lng = float(m.group(1)), float(m.group(2))
            if -90 <= lat <= 90 and -180 <= lng <= 180:
                return lat, lng
    return None


def merge_item(bucket: dict[str, SavedItem], item: SavedItem) -> None:
    """依 source_key 合併多清單與備註。"""
    existing = bucket.get(item.source_key)
    if existing is None:
        bucket[item.source_key] = item
        return
    for lst in item.list_names:
        if lst and lst not in existing.list_names:
            existing.list_names.append(lst)
    if item.note and not existing.note:
        existing.note = item.note
    if item.maps_url and not existing.maps_url:
        existing.maps_url = item.maps_url


def load_json_file(path: Path, bucket: dict[str, SavedItem]) -> int:
    """讀取瀏覽器匯出 JSON 或 Google Takeout GeoJSON（Saved Places.json）。"""
    data: Any = json.loads(path.read_text(encoding="utf-8-sig"))
    added = 0

    # 格式 1：Google Takeout GeoJSON FeatureCollection
    if isinstance(data, dict) and data.get("type") == "FeatureCollection":
        for feat in data.get("features") or []:
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates")
            props = feat.get("properties") or {}
            loc = props.get("location") or {}
            if not (isinstance(coords, list) and len(coords) >= 2):
                continue
            lng, lat = coords[0], coords[1]
            if not (isinstance(lat, (int, float)) and isinstance(lng, (int, float))):
                continue
            if lat == 0 and lng == 0:
                continue
            name = (loc.get("name") or props.get("Title") or props.get("title") or "").strip()
            if not name:
                continue
            url = (props.get("google_maps_url") or props.get("URL") or "").strip() or None
            note = (props.get("Comment") or props.get("Note") or "").strip() or None
            list_name = path.stem.replace("Saved Places", "已加星號的地點")
            key = make_source_key(name, float(lat), float(lng), url=url)
            merge_item(
                bucket,
                SavedItem(
                    source_key=key,
                    name=name[:200],
                    lat=float(lat),
                    lng=float(lng),
                    list_names=[list_name],
                    note=note[:300] if note else None,
                    maps_url=url[:500] if url else None,
                ),
            )
            added += 1
        return added

    # 格式 2：瀏覽器匯出陣列 [{fid, name, lat, lng, lists, note, url}]
    records: list[dict[str, Any]] = []
    if isinstance(data, list):
        records = [r for r in data if isinstance(r, dict)]
    elif isinstance(data, dict) and isinstance(data.get("items"), list):
        records = [r for r in data["items"] if isinstance(r, dict)]
    elif isinstance(data, dict) and isinstance(data.get("lists"), dict):
        for list_title, entries in data["lists"].items():
            if not isinstance(entries, list):
                continue
            for entry in entries:
                if isinstance(entry, dict):
                    copied = dict(entry)
                    copied.setdefault("lists", [list_title])
                    records.append(copied)

    for rec in records:
        name = str(rec.get("name") or rec.get("title") or "").strip()
        lat = rec.get("lat")
        lng = rec.get("lng")
        if not name or not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
            continue
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            continue
        raw_lists = rec.get("lists") or rec.get("list_names") or []
        if isinstance(raw_lists, str):
            raw_lists = [raw_lists]
        lists = [str(x).strip() for x in raw_lists if str(x).strip()]
        fid = str(rec.get("fid") or "").strip() or None
        url = str(rec.get("url") or rec.get("maps_url") or "").strip() or None
        note = str(rec.get("note") or "").strip() or None
        key = str(rec.get("source_key") or "").strip() or make_source_key(name, float(lat), float(lng), fid=fid, url=url)
        merge_item(
            bucket,
            SavedItem(
                source_key=key[:160],
                name=name[:200],
                lat=float(lat),
                lng=float(lng),
                list_names=lists,
                note=note[:300] if note else None,
                maps_url=url[:500] if url else None,
            ),
        )
        added += 1
    return added


def load_csv_file(path: Path, bucket: dict[str, SavedItem]) -> tuple[int, int]:
    """讀取 Google Takeout 清單 CSV（標題、附註、網址）。回傳 (匯入數, 缺座標跳過數)。"""
    list_name = path.stem.strip()
    added = 0
    skipped_no_coord = 0
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            name = (row.get("標題") or row.get("Title") or row.get("name") or "").strip()
            url = (row.get("網址") or row.get("URL") or row.get("url") or "").strip()
            note = (row.get("附註") or row.get("Note") or row.get("註解") or row.get("Comment") or "").strip() or None
            if not name:
                continue
            lat_s = (row.get("lat") or row.get("latitude") or "").strip()
            lng_s = (row.get("lng") or row.get("longitude") or "").strip()
            coords: tuple[float, float] | None = None
            if lat_s and lng_s:
                try:
                    coords = (float(lat_s), float(lng_s))
                except ValueError:
                    coords = None
            if coords is None and url:
                coords = extract_coords_from_url(url)
            if coords is None:
                skipped_no_coord += 1
                continue
            lat, lng = coords
            key = make_source_key(name, lat, lng, url=url or None)
            merge_item(
                bucket,
                SavedItem(
                    source_key=key,
                    name=name[:200],
                    lat=lat,
                    lng=lng,
                    list_names=[list_name] if list_name else [],
                    note=note[:300] if note else None,
                    maps_url=url[:500] if url else None,
                ),
            )
            added += 1
    return added, skipped_no_coord


def post_rpc(passphrase: str, payload: dict[str, Any]) -> Any:
    """呼叫 Supabase RPC `dating_map_upsert_google_saved`。"""
    url = f"{SUPABASE_URL}/rest/v1/rpc/dating_map_upsert_google_saved"
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "x-dating-map-pass": passphrase,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Supabase RPC 失敗 (HTTP {exc.code}): {detail}") from exc


def collect_files(inputs: list[str]) -> list[Path]:
    """展開輸入路徑（支援單檔或整個資料夾）。"""
    files: list[Path] = []
    for raw in inputs:
        p = Path(raw)
        if not p.exists():
            raise FileNotFoundError(f"找不到檔案或資料夾：{p}")
        if p.is_dir():
            for child in sorted(p.rglob("*")):
                if child.is_file() and child.suffix.lower() in {".json", ".geojson", ".csv"}:
                    files.append(child)
        else:
            files.append(p)
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description="匯入 Google Maps 收藏清單到 Supabase dating_map_google_saved")
    parser.add_argument("inputs", nargs="*", help="JSON / GeoJSON / CSV 檔案或資料夾路徑")
    parser.add_argument("--dry-run", action="store_true", help="只解析與顯示統計，不寫入資料庫")
    parser.add_argument("--prune", action="store_true", help="同步刪除資料庫中不在本次清單內的舊紀錄")
    parser.add_argument("--snippet", action="store_true", help="印出瀏覽器 Console 一鍵匯出腳本")
    args = parser.parse_args()

    if args.snippet:
        print(BROWSER_EXPORT_SNIPPET)
        return 0

    if not args.inputs:
        parser.print_help()
        return 1

    files = collect_files(args.inputs)
    bucket: dict[str, SavedItem] = {}
    csv_skipped = 0

    for f in files:
        suf = f.suffix.lower()
        if suf in {".json", ".geojson"}:
            n = load_json_file(f, bucket)
            print(f"讀取 {f.name}：{n} 筆")
        elif suf == ".csv":
            n, skipped = load_csv_file(f, bucket)
            csv_skipped += skipped
            print(f"讀取 {f.name}：{n} 筆（無座標跳過 {skipped} 筆）")

    if not bucket:
        print("沒有可匯入的有效座標地點。")
        if csv_skipped:
            print("提示：Google Takeout 的清單 CSV 沒有經緯度，建議改用 `--snippet` 從瀏覽器一鍵匯出含完整座標的 JSON。")
        return 1

    rows: list[dict[str, Any]] = []
    kind_counter: Counter[str] = Counter()
    list_counter: Counter[str] = Counter()
    for item in bucket.values():
        food_kinds = infer_food_kinds(item.name, item.list_names)
        for k in food_kinds:
            kind_counter[k] += 1
        for lst in item.list_names:
            list_counter[lst] += 1
        rows.append(
            {
                "source_key": item.source_key,
                "name": item.name,
                "lat": round(item.lat, 6),
                "lng": round(item.lng, 6),
                "list_names": item.list_names,
                "food_kinds": food_kinds,
                "note": item.note,
                "maps_url": item.maps_url,
            }
        )

    print(f"\n去重後共 {len(rows)} 筆有效座標地點（來自 {len(list_counter)} 個清單）：")
    print("清單分布（前 15 名）：", ", ".join(f"{k}({v})" for k, v in list_counter.most_common(15)))
    print("找吃的分類對應：", ", ".join(f"{k}={kind_counter[k]}" for k in VALID_KINDS if kind_counter[k]))
    non_food_count = sum(1 for r in rows if not r["food_kinds"])
    if non_food_count:
        print(f"非餐飲略過分類：{non_food_count} 筆（仍會留存以供定位比對）")

    if args.dry_run:
        print("\n抽樣前 5 筆：")
        for sample in rows[:5]:
            print(" ", json.dumps(sample, ensure_ascii=False))
        return 0

    passphrase = load_passphrase()
    if not passphrase:
        print("錯誤：請在 .env 或環境變數設定 DATING_MAP_PASSPHRASE", file=sys.stderr)
        return 1

    total_upserted = 0
    total_deleted = 0
    all_keys = [r["source_key"] for r in rows]
    for i in range(0, len(rows), BATCH_SIZE):
        batch = rows[i : i + BATCH_SIZE]
        is_last = i + BATCH_SIZE >= len(rows)
        payload: dict[str, Any] = {"p_items": batch, "p_prune": bool(args.prune and is_last)}
        if args.prune and is_last:
            payload["p_keep_keys"] = all_keys
        res = post_rpc(passphrase, payload)
        row_res = res[0] if isinstance(res, list) and res else {}
        total_upserted += int(row_res.get("upserted", 0))
        total_deleted += int(row_res.get("deleted", 0))
        print(f"已送出第 {i + 1}–{i + len(batch)} 筆...")

    print(f"\n✅ 匯入完成：更新／新增 {total_upserted} 筆，清除舊紀錄 {total_deleted} 筆。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

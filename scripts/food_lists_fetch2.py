# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright>=1.45"]
# ///
"""第二輪：補第一輪抓不到的資料，存到 --out 資料夾，本身不寫資料庫。

1. 黃仁勳美食地圖：頁面一直有地圖請求，等不到 networkidle，所以改成 domcontentloaded；
   名單沒有 JSON 檔，店家資料只在地圖標記的資訊框裡。逐一用 JS 點每個標記，存資訊框文字與 Google 地圖連結，
   也存含店名的 JS 檔（可能內含座標）。
2. 用 ArcGIS 查座標：黃仁勳名單的地址 → 座標（findAddressCandidates）。
3. 用 ArcGIS 反查地址：第一輪米其林、必比登 JSON 只有座標，沒有地址與行政區（reverseGeocode，只限台灣的店）。

用法：uv run scripts/food_lists_fetch2.py --raw <第一輪 food-lists-raw 資料夾> --out <輸出資料夾>
"""
from __future__ import annotations

import argparse
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

JENSEN = "https://www.jacksu.tw/tool/life/jensen-huang-food-map"
ARCGIS = "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer"

MARKERS_JS = r"""
() => {
  const seen = new Set();
  const out = [];
  document.querySelectorAll('[role="button"], button').forEach((b, i) => {
    const label = b.querySelector('[aria-label], [title]');
    const name = label ? (label.getAttribute('aria-label') || label.getAttribute('title') || '').trim() : '';
    if (!name || seen.has(name)) return;
    if (!b.closest('[aria-roledescription="map"], .gm-style, gmp-map, [role="region"]') && !b.closest('main')) return;
    seen.add(name);
    b.setAttribute('data-food-marker', String(out.length));
    out.push(name);
  });
  return out;
}
"""

PANEL_JS = r"""
() => {
  const a = Array.from(document.querySelectorAll('a[href*="google.com/maps/search"]')).pop();
  if (!a) return null;
  let p = a.parentElement;
  for (let i = 0; i < 4 && p && !/[市縣]/.test(p.innerText); i++) p = p.parentElement;
  return { href: a.href, text: p ? p.innerText : a.innerText };
}
"""


def get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (food-lists fetch)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def jensen(out: Path) -> list[dict]:
    d = out / "jensen"
    (d / "scripts").mkdir(parents=True, exist_ok=True)
    rows: list[dict] = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 1600}, locale="zh-TW")
        n = {"i": 0}

        def on_response(resp):
            try:
                if resp.request.resource_type in ("script", "xhr", "fetch", "document"):
                    body = resp.body()
                    if "喜相逢".encode() in body:
                        n["i"] += 1
                        (d / "scripts" / f"{n['i']:03d}.txt").write_bytes(body)
                        (d / "scripts" / f"{n['i']:03d}.url").write_text(resp.url)
            except Exception:
                pass

        page.on("response", on_response)
        page.goto(JENSEN, wait_until="domcontentloaded", timeout=120_000)
        page.wait_for_timeout(15_000)
        (d / "page.html").write_text(page.content())
        names = page.evaluate(MARKERS_JS)
        for i, name in enumerate(names):
            row = {"name": name}
            try:
                page.evaluate(f"() => document.querySelector('[data-food-marker=\"{i}\"]').click()")
                page.wait_for_timeout(700)
                row.update(page.evaluate(PANEL_JS) or {})
            except Exception as e:  # noqa: BLE001
                row["error"] = str(e)[:300]
            rows.append(row)
        browser.close()
    (d / "markers.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
    return rows


def address_of(row: dict) -> str:
    q = urllib.parse.parse_qs(urllib.parse.urlparse(row.get("href", "")).query).get("query", [""])[0]
    for line in (row.get("text") or "").split("\n"):
        line = line.strip()
        if line and ("市" in line or "縣" in line) and any(c.isdigit() for c in line) and len(line) < 60:
            return line
    return q.replace(row["name"], "").strip()


def geocode(rows: list[dict], out: Path) -> None:
    res = []
    for row in rows:
        addr = address_of(row)
        item = {"name": row["name"], "address": addr}
        if addr:
            url = f"{ARCGIS}/findAddressCandidates?" + urllib.parse.urlencode({
                "SingleLine": addr.replace(" ", ""), "countryCode": "TWN", "langCode": "zh",
                "outFields": "Addr_type,Score,Match_addr,Region,Subregion,City,District", "maxLocations": 3, "f": "json",
            })
            try:
                item["candidates"] = get_json(url).get("candidates", [])
            except Exception as e:  # noqa: BLE001
                item["error"] = str(e)[:200]
            time.sleep(0.25)
        res.append(item)
    (out / "jensen" / "geocode.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))


def reverse(raw: Path, out: Path) -> None:
    res = {}
    for key, rel in (("michelin", "michelin/responses/018.bin"), ("bib", "bib/responses/019.bin")):
        f = raw / rel
        if not f.exists():
            continue
        for x in json.loads(f.read_text()):
            if x.get("country_flag") != "tw" or x["identifier"] in res:
                continue
            url = f"{ARCGIS}/reverseGeocode?" + urllib.parse.urlencode({
                "location": f"{x['lng']},{x['lat']}", "langCode": "zh-TW", "f": "json",
            })
            try:
                res[x["identifier"]] = get_json(url).get("address", {})
            except Exception as e:  # noqa: BLE001
                res[x["identifier"]] = {"error": str(e)[:200]}
            time.sleep(0.2)
    (out / "michelin_reverse.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    summary = {}
    try:
        rows = jensen(out)
        summary["jensen_markers"] = len(rows)
        summary["jensen_with_panel"] = sum(1 for r in rows if r.get("text"))
        geocode(rows, out)
    except Exception as e:  # noqa: BLE001
        summary["jensen_error"] = str(e)[:500]
    try:
        reverse(Path(a.raw), out)
        summary["reverse"] = "ok"
    except Exception as e:  # noqa: BLE001
        summary["reverse_error"] = str(e)[:500]
    (out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1))
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()

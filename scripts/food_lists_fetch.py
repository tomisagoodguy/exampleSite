# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright>=1.45"]
# ///
"""抓美食名單原始資料（jacksu.tw 六份清單＋500碗官方 Google My Maps），存到 --out 資料夾，本身不寫資料庫。

jacksu.tw 的清單是前端載入的，所以用 headless Chromium 開頁：
- 記下頁面載入的 JSON 回應（之後優先讀這些）
- 同時把「全部」分頁的卡片一路按「載入更多」到底，存每張卡的連結與文字（JSON 抓不到時的備案）
整理成匯入檔是 scripts/food_lists_build.py 的事。

用法：uv run scripts/food_lists_fetch.py --out food-lists-raw
"""
from __future__ import annotations

import argparse
import json
import re
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

JACKSU = {
    "jensen": "https://www.jacksu.tw/tool/life/jensen-huang-food-map",
    "michelin": "https://www.jacksu.tw/tool/life/michelin-restaurant",
    "bib": "https://www.jacksu.tw/tool/life/michelin-bib-gourmand",
    "plate500": "https://www.jacksu.tw/tool/life/tw-500-plate",
    "bowl500": "https://www.jacksu.tw/tool/life/tw-500-bowl",
    "sweet500": "https://www.jacksu.tw/tool/life/tw-500-sweet",
}
MYMAPS_MID = "19E5ausxMMacpaiOhadZFvns_UOlgFNo"

EXTRACT_JS = r"""
() => Array.from(document.querySelectorAll('article')).map(a => ({
  hrefs: Array.from(a.querySelectorAll('a[href]')).map(x => x.href),
  texts: Array.from(a.querySelectorAll('*'))
    .filter(e => e.children.length === 0 && e.innerText && e.innerText.trim())
    .map(e => e.innerText.trim()),
}))
"""


def load_all(page, log):
    for _ in range(400):
        btn = page.locator("button", has_text=re.compile(r"載入更多|顯示更多|Load more"))
        if btn.count() == 0 or not btn.first.is_visible():
            return
        btn.first.click()
        page.wait_for_timeout(300)
    log.append("load_all: hit 400 clicks")


def grab(page, key: str, url: str, out: Path) -> dict:
    log: list[str] = []
    responses: list[dict] = []
    bodies_dir = out / key / "responses"
    bodies_dir.mkdir(parents=True, exist_ok=True)

    def on_response(resp):
        try:
            ct = resp.headers.get("content-type", "")
            rtype = resp.request.resource_type
            entry = {"url": resp.url, "status": resp.status, "ct": ct, "type": rtype}
            if rtype in ("xhr", "fetch") or "json" in ct or resp.url.split("?")[0].endswith(".json"):
                body = resp.body()
                name = f"{len(responses):03d}.bin"
                (bodies_dir / name).write_bytes(body)
                entry["file"] = name
                entry["size"] = len(body)
            elif rtype == "script" and "jacksu" in resp.url:
                text = resp.text()
                hits = sorted(set(re.findall(r"[\"'`](/[A-Za-z0-9_\-./]*(?:api|data|json)[A-Za-z0-9_\-./?=&]*)[\"'`]", text)))
                hits += sorted(set(re.findall(r"https?://[A-Za-z0-9_\-.]+/[A-Za-z0-9_\-./?=&]*(?:api|json|sheet|csv)[A-Za-z0-9_\-./?=&]*", text)))
                entry["hits"] = hits[:80]
                entry["size"] = len(text)
            responses.append(entry)
        except Exception as e:  # noqa: BLE001
            log.append(f"response {resp.url}: {e}")

    page.on("response", on_response)
    page.goto(url, wait_until="networkidle", timeout=90000)
    page.wait_for_timeout(3000)
    (out / key / "page.html").write_text(page.content(), encoding="utf-8")

    tabs = page.get_by_role("tab")
    tab_names = [tabs.nth(i).inner_text().strip() for i in range(tabs.count())]
    cards: dict[str, list] = {}
    if "全部" in tab_names:
        page.get_by_role("tab", name="全部").click()
        page.wait_for_timeout(1500)
        load_all(page, log)
        cards["全部"] = page.evaluate(EXTRACT_JS)
    elif tab_names:
        for i, name in enumerate(tab_names):
            tabs.nth(i).click()
            page.wait_for_timeout(1500)
            load_all(page, log)
            cards[name] = page.evaluate(EXTRACT_JS)
    else:
        load_all(page, log)
        cards[""] = page.evaluate(EXTRACT_JS)
    page.remove_listener("response", on_response)
    result = {"key": key, "url": url, "tabs": tab_names, "log": log, "responses": responses,
              "card_counts": {k: len(v) for k, v in cards.items()}}
    (out / key / "cards.json").write_text(json.dumps(cards, ensure_ascii=False), encoding="utf-8")
    (out / key / "meta.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    return result


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="food-lists-raw")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    summary = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(locale="zh-TW", viewport={"width": 1280, "height": 900})
        for key, url in JACKSU.items():
            page = ctx.new_page()
            try:
                r = grab(page, key, url, out)
                summary[key] = {"tabs": r["tabs"], "cards": r["card_counts"], "log": r["log"],
                                "json_responses": [x for x in r["responses"] if "file" in x]}
            except Exception as e:  # noqa: BLE001
                summary[key] = {"error": str(e)}
            page.close()
            time.sleep(3)
        browser.close()
    try:
        req = urllib.request.Request(
            f"https://www.google.com/maps/d/kml?mid={MYMAPS_MID}&forcekml=1",
            headers={"User-Agent": "Mozilla/5.0"})
        kml = urllib.request.urlopen(req, timeout=60).read()
        (out / "mymaps_500bowls.kml").write_bytes(kml)
        summary["mymaps"] = {"bytes": len(kml)}
    except Exception as e:  # noqa: BLE001
        summary["mymaps"] = {"error": str(e)}
    (out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=1)[:20000])


if __name__ == "__main__":
    main()

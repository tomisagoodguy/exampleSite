# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright>=1.45"]
# ///
"""抓 Threads 旅遊、美食或活動貼文，存進破關地圖的候選表 dating_map_threads_posts。

旅遊給每日收集懶人包當點子來源；美食給「🥂 吃大餐」找店，店名要人核對過才會放進精選店；
活動給「🎪 活動」找最近台北有什麼好玩的，每日收集排程核對過日期場地才寫入。

不用登入：用 Playwright 開公開頁面，從頁面內嵌的 JSON（script[type=application/json][data-sjs]）
取出貼文。做法搬自 Kang-Core 的 services/threads-scraper（scrape_search／scrape_profile／scrape_thread）。

用法：
    uv run scripts/threads_scrape.py --dry-run            # 只抓不寫，印出會寫入的貼文
    uv run scripts/threads_scrape.py --dry-run --out posts.json
    uv run scripts/threads_scrape.py --topic food         # 美食（預設 travel，活動是 events）
    uv run scripts/threads_scrape.py                      # 抓完寫進 Supabase（要 DATING_MAP_PASSPHRASE）

第一次在本機跑要先裝瀏覽器：uv run --with playwright playwright install chromium

抓什麼看 scripts/threads_sources.json（旅遊）、threads_sources_food.json（美食）與 threads_sources_events.json（活動）：關鍵字搜尋為主，accounts 可以追蹤指定帳號。
量刻意開小（Meta 條款不允許自動抓取，量大容易被擋）：每次最多 6 個關鍵字、5 個帳號、
每頁只捲 1 次，頁與頁之間隨機等 15–30 秒；讚數最高的幾篇另外打開貼文頁，
把作者自己接在後面的串文補進 thread_text（很多行程是一篇拆成好幾則）。

寫入走 RPC dating_map_save_threads_posts（驗密碼，以 post_id upsert），SQL 在
supabase/sql/dating_map_threads_posts.sql。圖片裡的文字讀不到，只存文字。
"""

from __future__ import annotations

import argparse
import json
import os
import random
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable, Iterator

ROOT = Path(__file__).resolve().parent.parent
CONFIG = Path(__file__).resolve().parent / "threads_sources.json"
CONFIGS = {
    "travel": CONFIG,
    "food": CONFIG.with_name("threads_sources_food.json"),
    "events": CONFIG.with_name("threads_sources_events.json"),
}
BASE = "https://www.threads.com"
# 開頁面用 .net（會轉址到 .com），與抓得到的 Kang-Core threads-scraper 一致；存進資料庫的網址仍用 BASE
FETCH_BASE = "https://www.threads.net"

# 與 layouts/adventure-map/list.html 相同的 publishable key，設計上可公開
SUPABASE_URL = "https://ugjqncbaaeghujjpkvnv.supabase.co"
SUPABASE_KEY = "sb_publishable_9ollFNeSr2qtQy_B1RVUig_aFuGWpk-"

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
MAX_TEXT = 4000


# ── 解析（純函式，測試在 scripts/test_threads_scrape.py）────────────────


def iter_key(obj: Any, key: str) -> Iterator[Any]:
    """深度優先找出巢狀 dict／list 裡所有叫 key 的值（取代 nested_lookup）。"""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == key:
                yield v
            yield from iter_key(v, key)
    elif isinstance(obj, list):
        for v in obj:
            yield from iter_key(v, key)


def _int(value: Any) -> int:
    """讚數、回覆數可能是 int、None 或「12 則回覆」這種字串。"""
    if isinstance(value, bool):
        return 0
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        head = value.strip().split(" ")[0].replace(",", "")
        return int(head) if head.isdigit() else 0
    return 0


def post_url(username: str, code: str) -> str:
    return f"{BASE}/@{username}/post/{code}"


def search_url(keyword: str, serp_type: str = "default") -> str:
    """serp_type=tags 是主題標籤搜尋，default 是一般搜尋。"""
    return f"{FETCH_BASE}/search?q={urllib.parse.quote(keyword)}&serp_type={serp_type}"


def profile_url(account: str) -> str:
    return f"{FETCH_BASE}/@{account.lstrip('@')}"


def parse_post(item: dict) -> dict | None:
    """thread_items 的一個元素 → 貼文 dict；缺 id、帳號或代碼就回 None。"""
    post = item.get("post") if isinstance(item, dict) else None
    if not isinstance(post, dict):
        return None
    user = post.get("user") or {}
    post_id = str(post.get("pk") or post.get("id") or "").split("_")[0]
    username = user.get("username") or ""
    code = post.get("code") or ""
    if not post_id or not username or not code:
        return None
    text = ((post.get("caption") or {}).get("text") or "").strip()
    info = post.get("text_post_app_info") or {}
    reply_count = _int(info.get("direct_reply_count")) or _int(item.get("view_replies_cta_string"))
    taken_at = post.get("taken_at")
    published_at = (
        datetime.fromtimestamp(int(taken_at), tz=timezone.utc).isoformat()
        if isinstance(taken_at, (int, float)) and taken_at > 0
        else None
    )
    carousel = post.get("carousel_media_count")
    if isinstance(carousel, int) and carousel > 0:
        image_count = carousel
    else:
        image_count = 1 if (post.get("image_versions2") or {}).get("candidates") else 0
    return {
        "post_id": post_id,
        "code": code,
        "url": post_url(username, code),
        "username": username,
        "text": text,
        "like_count": _int(post.get("like_count")),
        "reply_count": reply_count,
        "published_at": published_at,
        "image_count": image_count,
    }


def posts_from_datasets(datasets: Iterable[str]) -> list[list[dict]]:
    """頁面內嵌 JSON → 串（每串是同一個 thread_items 的貼文，第一則是主文）。"""
    threads: list[list[dict]] = []
    for raw in datasets:
        if '"ScheduledServerJS"' not in raw or "thread_items" not in raw:
            continue
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            continue
        for items in iter_key(data, "thread_items"):
            if not isinstance(items, list):
                continue
            parsed = [p for p in (parse_post(i) for i in items) if p]
            if parsed:
                threads.append(parsed)
    return threads


def author_continuation(thread: list[dict], main: dict) -> str:
    """同一串裡作者自己接在主文後面的貼文（行程常拆成好幾則），依序接起來。"""
    seen = {main["post_id"]}
    parts: list[str] = []
    for p in thread:
        if p["post_id"] in seen or p["username"] != main["username"] or not p["text"]:
            continue
        seen.add(p["post_id"])
        parts.append(p["text"])
    return "\n\n".join(parts)[:MAX_TEXT]


def related_texts(threads: list[list[dict]], main: dict) -> str:
    """貼文頁上別人的貼文，讚多的在前，一則一行；只留文字，不存帳號。

    沒登入時這一區多半是 Threads 配的相關貼文，不是底下的留言，所以不能當成對主文的回覆。
    """
    others = {
        p["post_id"]: p
        for thread in threads
        for p in thread
        if p["post_id"] != main["post_id"] and p["username"] != main["username"] and p["text"]
    }
    ranked = sorted(others.values(), key=lambda p: p["like_count"], reverse=True)
    return "\n".join(f"【相關貼文】{' '.join(p['text'].split())}" for p in ranked)[:MAX_TEXT]


def expand_targets(posts: list[dict], cfg: dict) -> list[dict]:
    """要另外打開的貼文：預設讚最多的幾篇，expand_by=replies 時挑留言最多的。"""
    by_replies = cfg.get("expand_by") == "replies"
    ranked = sorted(posts, key=lambda p: p["reply_count"], reverse=True) if by_replies else posts
    return ranked[: cfg.get("expand_top", 0)]


def is_candidate(post: dict, cfg: dict, now: datetime, must_match: list[str] | None = None) -> bool:
    """夠長、夠新、有一點讚；有給 must_match（設定檔的 account／search_must_match）時另外要提到其中一個字。"""
    text = post.get("text") or ""
    if len(text) < cfg["min_text_length"]:
        return False
    if post.get("like_count", 0) < cfg["min_likes"]:
        return False
    published = post.get("published_at")
    if not published:
        return False
    if datetime.fromisoformat(published) < now - timedelta(days=cfg["max_age_days"]):
        return False
    if must_match and not any(word in text for word in must_match):
        return False
    return True


def select_posts(found: list[dict], max_posts: int) -> list[dict]:
    """同一篇被多個關鍵字搜到只留一筆（保留第一個找到它的來源），依讚數排序取前 max_posts。"""
    unique: dict[str, dict] = {}
    for p in found:
        unique.setdefault(p["post_id"], p)
    return sorted(unique.values(), key=lambda p: p["like_count"], reverse=True)[:max_posts]


def to_row(post: dict) -> dict:
    """寫進 RPC 的欄位；文字截到 MAX_TEXT 字。"""
    return {
        "post_id": post["post_id"],
        "code": post["code"],
        "url": post["url"],
        "username": post["username"],
        "text": post["text"][:MAX_TEXT],
        "thread_text": post.get("thread_text") or "",
        "like_count": post["like_count"],
        "reply_count": post["reply_count"],
        "published_at": post["published_at"],
        "image_count": post["image_count"],
        "found_by": post["found_by"],
        "query": post["query"],
    }


def load_config(path: Path = CONFIG) -> dict:
    cfg = json.loads(path.read_text(encoding="utf-8"))
    cfg["keywords"] = cfg.get("keywords", [])[: cfg.get("max_keywords", 6)]
    cfg["accounts"] = [a.lstrip("@") for a in cfg.get("accounts", [])][: cfg.get("max_accounts", 5)]
    return cfg


# ── 瀏覽器 ───────────────────────────────────────────────


def read_datasets(page: Any, url: str, scrolls: int) -> list[str]:
    """打開頁面、捲幾次，回傳所有內嵌 JSON 的文字。逾時照樣解析已經載入的部分。"""
    status: int | None = None
    try:
        response = page.goto(url, wait_until="networkidle", timeout=30000)
        status = response.status if response else None
    except Exception as e:  # noqa: BLE001 - networkidle 常逾時，頁面多半已可解析
        print(f"  ⚠ 開頁逾時，照樣解析：{type(e).__name__}")
    try:
        page.wait_for_selector("[data-pressable-container=true]", timeout=15000)
        for _ in range(scrolls):
            page.mouse.wheel(0, 4000)
            page.wait_for_timeout(2500)
        return page.eval_on_selector_all(
            'script[type="application/json"][data-sjs]', "els => els.map(e => e.textContent || '')"
        )
    except Exception as e:  # noqa: BLE001 - 留下狀態碼與落點，才分得出限流、要求登入或改版
        print(f"  ⚠ 沒等到貼文：{type(e).__name__}，HTTP {status}，停在 {page.url.split('?')[0]}")
        try:
            print(f"  頁面文字：{' / '.join(page.inner_text('body').split())[:200]}")
        except Exception as e2:  # noqa: BLE001 - 只是除錯資訊
            print(f"  讀不到頁面文字：{type(e2).__name__}")
        return []


def pause(cfg: dict) -> None:
    low, high = cfg.get("delay_seconds", [15, 30])
    time.sleep(random.uniform(low, high))


def scrape(cfg: dict, headless: bool = True) -> tuple[list[dict], int, int]:
    """回傳（候選貼文, 打開的頁數, 一篇都沒解析到的頁數）。"""
    from playwright.sync_api import sync_playwright

    now = datetime.now(timezone.utc)
    found: list[dict] = []
    pages = empty = 0
    targets = [("search", k, search_url(k, cfg.get("serp_type", "default"))) for k in cfg["keywords"]] + [
        ("account", a, profile_url(a)) for a in cfg["accounts"]
    ]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=headless)
        context = browser.new_context(
            viewport={"width": 1440, "height": 1000}, user_agent=USER_AGENT
        )
        page = context.new_page()
        for i, (kind, query, url) in enumerate(targets):
            if i:
                pause(cfg)
            print(f"🔍 {kind}: {query}")
            threads = posts_from_datasets(read_datasets(page, url, cfg["scrolls"]))
            pages += 1
            if not threads:
                empty += 1
                print("  ⚠ 沒解析到貼文（可能被要求登入或頁面改版）")
                continue
            must = cfg.get("account_must_match" if kind == "account" else "search_must_match")
            kept = 0
            for thread in threads:
                main = thread[0]
                if kind == "account" and main["username"].lower() != query.lower():
                    continue
                if is_candidate(main, cfg, now, must):
                    found.append({**main, "found_by": kind, "query": cfg.get("query_prefix", "") + query, "thread_text": author_continuation(thread, main)})
                    kept += 1
            print(f"  ✓ {sum(len(t) for t in threads)} 則，留 {kept} 篇")

        selected = select_posts(found, cfg["max_posts"])
        for post in expand_targets(selected, cfg):
            if post["thread_text"] and not cfg.get("with_related"):
                continue
            pause(cfg)
            print(f"📖 展開串文 {post['url']}")
            pages += 1
            threads = posts_from_datasets(read_datasets(page, post["url"], 0))
            for thread in threads:
                if thread and thread[0]["post_id"] == post["post_id"]:
                    post["thread_text"] = author_continuation(thread, thread[0]) or post["thread_text"]
                    break
            if cfg.get("with_related"):
                parts = [post["thread_text"], related_texts(threads, post)]
                post["thread_text"] = "\n\n".join(p for p in parts if p)[:MAX_TEXT]
        browser.close()
    return selected, pages, empty


# ── 寫入 ─────────────────────────────────────────────────


def load_passphrase() -> str | None:
    """環境變數優先（GitHub Actions secret），其次讀專案根目錄 .env 的 DATING_MAP_PASSPHRASE。"""
    if os.environ.get("DATING_MAP_PASSPHRASE"):
        return os.environ["DATING_MAP_PASSPHRASE"]
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            key, _, value = line.partition("=")
            if key.strip() == "DATING_MAP_PASSPHRASE":
                return value.strip().strip("\"'")
    return None


def save_rows(rows: list[dict], passphrase: str) -> dict:
    req = urllib.request.Request(
        f"{SUPABASE_URL}/rest/v1/rpc/dating_map_save_threads_posts",
        data=json.dumps({"p_passphrase": passphrase, "p_items": rows}, ensure_ascii=False).encode("utf-8"),
        headers={"apikey": SUPABASE_KEY, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.load(res)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="只抓不寫入資料庫")
    ap.add_argument("--out", type=Path, help="把結果另存成 JSON")
    ap.add_argument("--topic", choices=sorted(CONFIGS), default="travel", help="抓旅遊、美食還是活動")
    ap.add_argument("--config", type=Path, help="改用別的設定檔（蓋過 --topic）")
    ap.add_argument("--headed", action="store_true", help="顯示瀏覽器視窗（除錯用）")
    args = ap.parse_args()

    cfg = load_config(args.config or CONFIGS[args.topic])
    passphrase = None
    if not args.dry_run:
        passphrase = load_passphrase()
        if not passphrase:
            print("✗ 缺 DATING_MAP_PASSPHRASE（環境變數或 .env），或改用 --dry-run")
            return 1

    posts, pages, empty = scrape(cfg, headless=not args.headed)
    rows = [to_row(p) for p in posts]
    print(f"\n共 {len(rows)} 篇候選（開了 {pages} 頁，{empty} 頁沒解析到貼文）")
    for r in rows[:10]:
        print(f"  ❤️ {r['like_count']:>5}  @{r['username']}  {r['text'][:40].replace(chr(10), ' ')}")
    if args.dry_run:
        for r in rows:
            print(f"\n── @{r['username']} {r['published_at'][:10]} 圖 {r['image_count']} 張 {r['url']}")
            print(f"{r['text'][:600]}\n[串文] {r['thread_text'][:600]}")
    if args.out:
        args.out.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"💾 {args.out}")

    if pages and empty == pages:
        print("✗ 每一頁都沒解析到貼文，可能被 Threads 擋了或頁面改版，這次不寫入")
        return 2
    if args.dry_run or not rows:
        return 0
    result = save_rows(rows, passphrase or "")
    print(f"✓ 寫入：{result}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

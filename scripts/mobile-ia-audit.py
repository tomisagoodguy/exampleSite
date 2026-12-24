"""破關地圖手機版稽核：UI 改版前後對照用的量測工具。

執行：
    uv run --with playwright python -I scripts/mobile-ia-audit.py --out logs/mobile-audit

流程：找空的 port 起 hugo server，Playwright（390x844）攔截 Supabase REST 回假資料
（idea 3,459 / done 26 / confirmed 2），逐分頁量測，輸出 audit.json、report.md 與截圖。
"""

from __future__ import annotations

import argparse
import json
import random
import re
import socket
import subprocess
import sys
import time
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

sys.stdout.reconfigure(encoding="utf-8")

from playwright.sync_api import Page, Route, sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
FIRST_PORT = 1319
VIEWPORT_H = 844

CITIES: list[tuple[str, list[str], str, int]] = [
    (
        "台北市",
        ["大安區", "中山區", "信義區", "士林區", "松山區", "萬華區"],
        "north",
        24,
    ),
    ("新北市", ["板橋區", "淡水區", "瑞芳區", "新店區", "三峽區"], "north", 16),
    ("基隆市", ["仁愛區", "中正區"], "north", 3),
    ("桃園市", ["中壢區", "大溪區"], "tzm", 5),
    ("新竹縣", ["竹北市", "北埔鄉"], "tzm", 3),
    ("苗栗縣", ["三義鄉"], "tzm", 2),
    ("台中市", ["西區", "北區", "東區", "梧棲區", "新社區", "南屯區"], "taichung", 12),
    ("台南市", ["中西區", "安平區", "北門區"], "central_south", 8),
    ("高雄市", ["鼓山區", "美濃區"], "central_south", 6),
    ("嘉義縣", ["阿里山鄉"], "central_south", 3),
    ("南投縣", ["埔里鎮"], "central_south", 3),
    ("花蓮縣", ["秀林鄉", "花蓮市"], "east", 5),
    ("宜蘭縣", ["礁溪鄉", "羅東鎮"], "east", 5),
    ("台東縣", ["池上鄉"], "east", 3),
    ("澎湖縣", ["馬公市"], "islands", 2),
]
CATS = (
    ["food"] * 40
    + ["cafe"] * 15
    + ["shop"] * 8
    + ["walk"] * 10
    + ["museum"] * 7
    + ["diy"] * 5
    + ["scenery"] * 13
    + ["stay"] * 2
)
CAT_LABEL = {
    "food": "小吃",
    "cafe": "咖啡",
    "shop": "選物",
    "walk": "散步",
    "museum": "展館",
    "diy": "手作",
    "scenery": "步道",
    "stay": "民宿",
}

# 假密碼與身分，只寫進攔截後的假環境，不是真值
INIT_SCRIPT = (
    "localStorage.setItem('dating_map_passphrase','x');"
    "localStorage.setItem('dating_map_identity','阿康');"
    "localStorage.setItem('adv-intro-dismissed','1');"
)

JS_SMALL = """()=>{const out=[];document.querySelectorAll('a,button,input,select,textarea,summary,[role=button]').forEach(e=>{
const r=e.getBoundingClientRect();const cs=getComputedStyle(e);
if(r.width===0||r.height===0||cs.visibility==='hidden'||cs.display==='none')return;if(e.closest('[hidden]'))return;
if(r.width<44||r.height<44)out.push((e.className||e.tagName).toString().slice(0,40)+'|'+Math.round(r.width)+'x'+Math.round(r.height))});return out}"""

# 首屏（扣掉底部固定列約 120px）內、非導覽列的可操作元素，依 DOM 順序
JS_FIRST = """()=>{const vh=innerHeight;const hits=[];
document.querySelectorAll('a,button,input,select,summary,[role=button]').forEach(e=>{
const r=e.getBoundingClientRect();const cs=getComputedStyle(e);
if(r.width===0||r.height===0||cs.display==='none'||cs.visibility==='hidden')return;
if(e.closest('#adv-tabbar,.adv-tabbar,#adv-deskbar,.adv-fab,#adv-fab,#adv-subnav'))return;
if(r.top>=0&&r.bottom<=vh-120)hits.push({label:(e.textContent||e.getAttribute('aria-label')||e.placeholder||e.tagName).trim().replace(/\\s+/g,' ').slice(0,28),
y:Math.round(r.top),hero:!!e.closest('.adv-hero,[class*=hero]')})});return hits}"""

JS_INFO = """()=>({sh:document.documentElement.scrollHeight,nodes:document.querySelectorAll('*').length,
visNodes:[...document.querySelectorAll('.adv-board *')].filter(e=>e.offsetParent!==null).length,
tab:document.querySelector('#adv-app-root')?.dataset.activeTab,
group:document.querySelector('#adv-app-root')?.dataset.activeGroup||null})"""


def build_places() -> list[dict[str, Any]]:
    """產生固定種子的假地點（3,487 筆：idea 3,459 / done 26 / confirmed 2）。

    Returns:
        地點 dict 清單，欄位對應 dating_map_places。
    """
    random.seed(7)
    rows: list[dict[str, Any]] = []
    weights = [c[3] for c in CITIES]
    for i in range(1, 3488):
        city, dists, region, _ = random.choices(CITIES, weights=weights)[0]
        dist = random.choice(dists)
        cat = random.choice(CATS)
        status = "idea"
        if i <= 26:
            status = "done"
        elif i <= 28:
            status = "confirmed"
        if i == 27:
            visit = "2026-12-26"
        elif i == 28:
            visit = "2026-12-27"
        else:
            visit = "2026-10-1" if status == "done" else None
        rows.append(
            {
                "id": i,
                "name": f"測試地點{i} {dist}{CAT_LABEL[cat]}",
                "category": cat,
                "lat": 25 + random.random() * 0.2
                if region == "north"
                else 23 + random.random(),
                "lng": 121.4 + random.random() * 0.3,
                "description": "這是一段描述文字，用來模擬真實地點卡片會有的內容長度。",
                "address": f"{city}{dist}測試路{i}號",
                "status": status,
                "proposed_by": random.choice(["小黃", "阿康"]),
                "note": "🤖 自動找到" if i % 40 == 0 else None,
                "mrt_station": random.choice([None, "台北車站", "士林"]),
                "visit_date": visit,
                "sort_order": i % 5,
                "liked_by": ["小黃"]
                if i % 3 == 0
                else (["阿康"] if i % 7 == 0 else []),
                "reactions": None,
                "created_at": f"2026-12-{1 + i % 24:02d}T10:00:00Z",
                "region": region,
                "area": f"{city}{dist}",
                "is_indoor": i % 3 != 0,
                "stale_reason": None,
                "visits": [],
                "photos": [],
            }
        )
    return rows


def make_handler(places: list[dict[str, Any]]) -> Callable[[Route], None]:
    """建立 Supabase REST 攔截函式。

    Args:
        places: 假地點清單。

    Returns:
        給 `context.route` 用的處理函式。
    """
    cors = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "*",
    }

    def handler(route: Route) -> None:
        req = route.request
        path = urlparse(req.url).path
        if req.method == "OPTIONS":
            route.fulfill(status=204, headers=cors)
        elif "/rpc/dating_map_check_passphrase" in path:
            route.fulfill(
                status=200, headers=cors, content_type="application/json", body="true"
            )
        elif "/rpc/dating_map_bootstrap" in path:
            # 回 404 讓前端走逐表讀取
            route.fulfill(
                status=404,
                headers=cors,
                content_type="application/json",
                body=json.dumps({"code": "PGRST202", "message": "nf"}),
            )
        elif "/rpc/" in path:
            route.fulfill(
                status=200, headers=cors, content_type="application/json", body="null"
            )
        elif path.endswith("/dating_map_places") and req.method == "GET":
            query = parse_qs(urlparse(req.url).query)
            off = int(query.get("offset", [0])[0])
            lim = int(query.get("limit", [1000])[0])
            rng = req.headers.get("range")
            m = re.match(r"(\d+)-(\d+)", rng) if rng else None
            if m:
                off = int(m.group(1))
                lim = int(m.group(2)) - off + 1
            route.fulfill(
                status=200,
                headers=cors,
                content_type="application/json",
                body=json.dumps(places[off : off + lim]),
            )
        else:
            route.fulfill(
                status=200, headers=cors, content_type="application/json", body="[]"
            )

    return handler


def find_free_port(start: int = FIRST_PORT) -> int:
    """從 start 起找第一個沒人聽的 port。

    Args:
        start: 起始 port。

    Returns:
        可用的 port。
    """
    for port in range(start, start + 100):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    raise RuntimeError("找不到空的 port")


def start_hugo(port: int) -> subprocess.Popen[bytes]:
    """啟動 hugo server 並等到頁面可讀。

    Args:
        port: 要使用的 port。

    Returns:
        hugo 子行程（由呼叫端負責停止）。
    """
    exe = REPO_ROOT / "hugo.exe"
    proc = subprocess.Popen(
        [
            str(exe),
            "server",
            "-D",
            "--port",
            str(port),
            "--baseURL",
            f"http://localhost:{port}/",
            "--disableFastRender",
        ],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    url = f"http://localhost:{port}/adventure-map/"
    deadline = time.time() + 120
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"hugo 提早結束，代碼 {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=3) as resp:
                if resp.status == 200:
                    return proc
        except OSError:
            time.sleep(1)
    raise RuntimeError("hugo server 120 秒內沒有就緒")


def stop_hugo(proc: subprocess.Popen[bytes] | None) -> None:
    """停掉自己啟動的 hugo（含子行程）。

    Args:
        proc: start_hugo 回傳的行程；None 則略過。
    """
    if proc is None or proc.poll() is not None:
        return
    if sys.platform == "win32":
        subprocess.run(
            ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
            capture_output=True,
            check=False,
        )
    else:
        proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()


def wait_ready(page: Page) -> None:
    """等願望清單數量出現（新舊版都試），逾時則多等幾秒。

    Args:
        page: 已 goto 的頁面。
    """
    try:
        page.wait_for_function(
            "()=>/3459|3,459/.test([...document.querySelectorAll('[data-tab-target],[data-group-target]')].map(e=>e.textContent).join(' '))",
            timeout=60000,
        )
    except Exception:  # noqa: BLE001 - 新版徽章可能不顯示數字，改用固定等待
        time.sleep(6)
    time.sleep(1.5)


def new_page(
    pw: Any, base: str, places: list[dict[str, Any]] | None = None
) -> tuple[Any, Page, list[str]]:
    """開手機尺寸瀏覽器與頁面，並收集主控台錯誤。

    Args:
        pw: sync_playwright 實例。
        base: 破關地圖網址。
        places: 假地點；省略時用 build_places()。

    Returns:
        (browser, page, errors)。
    """
    browser = pw.chromium.launch(channel="chrome")
    ctx = browser.new_context(
        viewport={"width": 390, "height": VIEWPORT_H},
        device_scale_factor=2,
        has_touch=True,
        is_mobile=True,
        user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1",
    )
    ctx.add_init_script(INIT_SCRIPT)
    ctx.route(
        "**/rest/v1/**", make_handler(places if places is not None else build_places())
    )
    ctx.route("**/realtime/**", lambda r: r.abort())
    page = ctx.new_page()
    errors: list[str] = []
    page.on(
        "console", lambda m: errors.append(m.text[:140]) if m.type == "error" else None
    )
    page.on("pageerror", lambda e: errors.append("PAGEERR " + str(e)[:140]))
    page.goto(base, wait_until="domcontentloaded")
    wait_ready(page)
    return browser, page, errors


def list_tab_steps(page: Page) -> tuple[list[dict[str, Any]], list[str]]:
    """依頁面上實際存在的按鈕列出分頁與點擊方式。

    先找舊版 `.adv-tab[data-tab-target]`；找不到再試新版 `[data-group-target]`
    加 `#adv-subnav [data-tab-target]`；兩者都沒有就記錄並回傳空清單。

    Args:
        page: 已載入的頁面。

    Returns:
        (分頁清單, 記錄)。分頁項目含 key、clicks（依序點的 selector）。
    """
    notes: list[str] = []
    tabs: list[dict[str, Any]] = []
    legacy = page.evaluate(
        "()=>[...document.querySelectorAll('.adv-tab[data-tab-target]')].map(e=>e.dataset.tabTarget)"
    )
    if legacy:
        notes.append("版面：舊版（.adv-tab）")
        # 行程是開場頁，維持基準的順序放最前
        order = sorted(legacy, key=lambda t: (t != "itinerary", legacy.index(t)))
        tabs = [{"key": t, "clicks": [f".adv-tab[data-tab-target={t}]"]} for t in order]
        if page.locator(".adv-mode--ledger").count():
            tabs.append(
                {
                    "key": "ledger",
                    "clicks": [".adv-mode--ledger"],
                    "after": ".adv-mode--play",
                }
            )
        return tabs, notes
    groups = page.evaluate(
        "()=>[...document.querySelectorAll('[data-group-target]')].map(e=>e.dataset.groupTarget)"
    )
    if not groups:
        notes.append(
            "找不到 .adv-tab[data-tab-target] 也找不到 [data-group-target]，略過分頁量測"
        )
        return [], notes
    notes.append("版面：新版（data-group-target + #adv-subnav）")
    for g in groups:
        gsel = f"[data-group-target={g}]"
        page.click(gsel)
        time.sleep(0.8)
        subs = page.evaluate(
            "()=>[...document.querySelectorAll('#adv-subnav [data-tab-target]')].filter(e=>e.offsetParent!==null).map(e=>e.dataset.tabTarget)"
        )
        if not subs:
            tabs.append({"key": g, "clicks": [gsel]})
            notes.append(f"群組 {g} 沒有子畫面按鈕，以群組本身量測")
        for s in subs:
            tabs.append(
                {
                    "key": f"{g}/{s}",
                    "clicks": [gsel, f"#adv-subnav [data-tab-target={s}]"],
                }
            )
    return tabs, notes


def measure_page(
    page: Page, key: str, out: Path, errors: list[str], err_start: int
) -> dict[str, Any]:
    """量測目前分頁並截圖。

    Args:
        page: 頁面（已切到該分頁）。
        key: 分頁代號，用於檔名。
        out: 輸出資料夾。
        errors: 累積的主控台錯誤。
        err_start: 進入此分頁前的錯誤數。

    Returns:
        量測結果 dict。
    """
    page.evaluate("window.scrollTo(0,0)")
    time.sleep(0.5)
    safe = key.replace("/", "_")
    page.screenshot(path=str(out / f"tab_{safe}_viewport.png"))
    info = page.evaluate(JS_INFO)
    hits = page.evaluate(JS_FIRST)
    # 內容起點：橫幅「知道了」之後的第一個元素；沒有橫幅就取 y>=300 的第一個（跳過 Hero 按鈕列）
    dismiss = [h["y"] for h in hits if h["label"] == "知道了"]
    cut = dismiss[0] if dismiss else 300
    non_hero = [h for h in hits if h["y"] > cut or (not dismiss and h["y"] >= cut)]
    non_hero = [h for h in non_hero if h["label"] != "知道了"]
    info["screens"] = round(info["sh"] / VIEWPORT_H, 2)
    info["first_actionable_y"] = hits[0]["y"] if hits else None
    info["first_actionable_label"] = hits[0]["label"] if hits else None
    info["first_non_hero_y"] = non_hero[0]["y"] if non_hero else None
    info["first_non_hero_label"] = non_hero[0]["label"] if non_hero else None
    info["first_hits"] = [f"{h['label']}@{h['y']}" for h in hits[:12]]
    small = page.evaluate(JS_SMALL)
    info["small_targets"] = len(small)
    info["small_sample"] = small[:15]
    page.screenshot(path=str(out / f"tab_{safe}_full.png"), full_page=True)
    info["console_errors"] = errors[err_start:]
    return info


def scenario_a_legacy(page: Page, out: Path) -> dict[str, Any]:
    """情境 A（舊版）：找台北、下雨可去的點，數步驟。

    步驟：願望清單 → 篩選 → 雨天可去 → 北北基 → 展開「大安區」。

    Args:
        page: 剛載入的頁面。
        out: 截圖資料夾。

    Returns:
        步驟數與展開後的列數、DOM 變化。
    """
    steps: list[str] = []
    page.click(".adv-tab[data-tab-target=idea]")
    steps.append("tap 願望清單")
    page.click("text=篩選")
    steps.append("tap 篩選")
    page.click('.adv-guide-season:has-text("雨天可去")')
    steps.append("tap 雨天可去")
    page.click('.adv-guide-season:has-text("北北基")')
    steps.append("tap 北北基")
    time.sleep(1)
    first_group_y = page.evaluate(
        "()=>{const g=[...document.querySelectorAll('.adv-idea-group-head')].filter(e=>e.offsetParent);return g[0]?Math.round(g[0].getBoundingClientRect().top+scrollY):null}"
    )
    n0 = page.evaluate("document.querySelectorAll('*').length")
    sh0 = page.evaluate("document.documentElement.scrollHeight")
    page.locator('.adv-idea-group-head:has-text("大安區")').first.click()
    steps.append("tap 展開大安區")
    time.sleep(0.8)
    n1 = page.evaluate("document.querySelectorAll('*').length")
    sh1 = page.evaluate("document.documentElement.scrollHeight")
    rows = page.evaluate(
        "document.querySelectorAll('details[open] .adv-row, .adv-idea-group[open] .adv-row').length"
    )
    page.screenshot(path=str(out / "scenA_group_open.png"))
    return {
        "status": "run",
        "steps": len(steps),
        "step_list": steps,
        "first_group_y": first_group_y,
        "rows_opened": rows,
        "nodes_before": n0,
        "nodes_after": n1,
        "nodes_added": n1 - n0,
        "screens_added": round((sh1 - sh0) / VIEWPORT_H, 2),
        "who_liked_filter": False,
    }


def build_places_baobao() -> list[dict[str, Any]]:
    """情境 A（新版）用：build_places() 再讓小黃對每 25 筆願望 🔥（假資料原本沒有寶寶想去的訊號）。

    Returns:
        地點 dict 清單。
    """
    rows = build_places()
    for p in rows:
        if p["status"] == "idea" and p["id"] % 25 == 0:
            p["reactions"] = {"小黃": "fire"}
    return rows


FIRST_CANDIDATE_JS = """()=>{const rows=[...document.querySelectorAll('#adv-idea-picked .adv-row-wrap, #adv-section-idea .adv-row-wrap')]
  .filter(e=>e.offsetParent!==null);const r=rows[0];if(!r)return null;const b=r.getBoundingClientRect();
  return {y:Math.round(b.top),bottom:Math.round(b.bottom),text:r.querySelector('.adv-row-name')?.textContent.trim(),
    meta:r.querySelector('.adv-row-meta')?.textContent.trim(),badges:[...r.querySelectorAll('.adv-row-badge')].map(x=>x.textContent.trim())}}"""


def scenario_a_new(page: Page, out: Path) -> dict[str, Any]:
    """情境 A（新版）：找台北、下雨可去、寶寶想去的點。

    步驟：探索 › 願望清單 → ☔ 下雨可去 → 💕 寶寶要去；看第一個候選是否在首屏、列上有沒有誰想去。

    Args:
        page: 剛載入的頁面（停在開場分頁）。
        out: 截圖資料夾。

    Returns:
        步驟數、篩完筆數與第一個候選位置。
    """
    steps: list[str] = []
    start_tab = page.evaluate(
        "document.querySelector('#adv-app-root').dataset.activeTab"
    )
    if start_tab != "idea":
        page.click("#adv-subnav [data-tab-target=idea]")
        steps.append("tap 願望清單")
        time.sleep(0.8)
    page.click('[data-quick="rain"]')
    steps.append("tap ☔ 下雨可去")
    time.sleep(0.6)
    page.click('[data-quick="baobao"]')
    steps.append("tap 💕 寶寶要去")
    time.sleep(0.8)
    page.evaluate("window.scrollTo(0,0)")
    time.sleep(0.3)
    first = page.evaluate(FIRST_CANDIDATE_JS)
    count = page.evaluate(
        "document.querySelector('.adv-quick__count')?.textContent.trim()"
    )
    page.screenshot(path=str(out / "scenA_new.png"))
    tabbar_top = page.evaluate(
        "Math.round(document.querySelector('#adv-tabbar')?.getBoundingClientRect().top ?? innerHeight)"
    )
    return {
        "status": "run",
        "steps": len(steps),
        "step_list": steps,
        "start_tab": start_tab,
        "result_count": count,
        "first_candidate": first,
        "first_in_first_screen": bool(first) and first["bottom"] <= tabbar_top,
        "who_liked_filter": True,
    }


def scenario_b_legacy(page: Page, out: Path) -> dict[str, Any]:
    """情境 B（舊版）：看這週已定案行程。

    記錄開場分頁、12/26–12/27 標題在頁面中的 y，並點 Hero「最近行程要去哪」。

    Args:
        page: 剛載入的頁面（停在開場分頁）。
        out: 截圖資料夾。

    Returns:
        步驟數與已定案日期位置。
    """
    tab = page.evaluate("document.querySelector('#adv-app-root').dataset.activeTab")
    ys = page.evaluate(
        """()=>{const hs=[...document.querySelectorAll('.adv-board *')].filter(e=>e.children.length===0&&/2026[-\\/]12[-\\/]2[67]|12\\/2[67]/.test(e.textContent));
return hs.map(e=>[e.textContent.trim().slice(0,30),Math.round(e.getBoundingClientRect().top+scrollY)])}"""
    )
    sh = page.evaluate("document.documentElement.scrollHeight")
    first_y = ys[0][1] if ys else None
    page.click("text=最近行程要去哪")
    time.sleep(1.5)
    modal = page.evaluate(
        "!!document.querySelector('.adv-modal,[role=dialog],.adv-sheet')"
    )
    page.screenshot(path=str(out / "scenB_hero_btn.png"))
    return {
        "status": "run",
        "steps_on_default_tab": 0,
        "steps_via_hero_button": 1,
        "default_tab": tab,
        "confirmed_dates_y": ys[:6],
        "first_confirmed_screen": round(first_y / VIEWPORT_H, 2)
        if first_y is not None
        else None,
        "page_screens": round(sh / VIEWPORT_H, 2),
        "hero_button_opens_modal": modal,
    }


def scenario_b_new(page: Page, out: Path) -> dict[str, Any]:
    """情境 B（新版）：看這週已定案行程。

    步驟：底部「計畫」（沒有提案時直接進行程）；記錄第一個未來日子的位置，再點 Hero「最近行程要去哪」。

    Args:
        page: 剛載入的頁面（停在開場分頁）。
        out: 截圖資料夾。

    Returns:
        步驟數與第一個未來行程的位置。
    """
    steps: list[str] = []
    start_tab = page.evaluate(
        "document.querySelector('#adv-app-root').dataset.activeTab"
    )
    page.click("[data-group-target=plan]")
    steps.append("tap 計畫")
    time.sleep(0.8)
    if (
        page.evaluate("document.querySelector('#adv-app-root').dataset.activeTab")
        != "itinerary"
    ):
        page.click("#adv-subnav [data-tab-target=itinerary]")
        steps.append("tap 行程")
        time.sleep(0.8)
    page.evaluate("window.scrollTo(0,0)")
    time.sleep(0.3)
    day = page.evaluate(
        """()=>{const h=[...document.querySelectorAll('#adv-section-itinerary .adv-day-header')].filter(e=>e.offsetParent!==null)[0];
  if(!h)return null;const b=h.getBoundingClientRect();return {text:h.textContent.trim().slice(0,24),y:Math.round(b.top)}}"""
    )
    tabbar_top = page.evaluate(
        "Math.round(document.querySelector('#adv-tabbar')?.getBoundingClientRect().top ?? innerHeight)"
    )
    page.screenshot(path=str(out / "scenB_new.png"))
    page.click("text=最近行程要去哪")
    time.sleep(1.5)
    modal = page.evaluate(
        "!!document.querySelector('.adv-modal,[role=dialog],.adv-sheet')"
    )
    return {
        "status": "run",
        "steps": len(steps),
        "step_list": steps,
        "start_tab": start_tab,
        "first_upcoming_day": day,
        "first_day_in_first_screen": bool(day) and day["y"] + 40 <= tabbar_top,
        "steps_via_hero_button": 1,
        "hero_button_opens_modal": modal,
    }


def run_scenario(
    fn: Callable[[Page, Path], Any],
    pw: Any,
    base: str,
    out: Path,
    places: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """用全新頁面跑一個情境；函式為殼（回 None）時標 not-run，失敗時記錄錯誤。

    Args:
        fn: 情境函式。
        pw: sync_playwright 實例。
        base: 破關地圖網址。
        out: 截圖資料夾。
        places: 假地點；省略時用 build_places()。

    Returns:
        情境結果 dict，含 status。
    """
    browser, page, _ = new_page(pw, base, places)
    try:
        result = fn(page, out)
    except Exception as exc:  # noqa: BLE001 - 記錄失敗而不中斷整份稽核
        return {"status": "failed", "error": str(exc)[:300]}
    finally:
        browser.close()
    return result if result is not None else {"status": "not-run"}


def run_audit(base: str, out: Path) -> dict[str, Any]:
    """跑完整稽核。

    Args:
        base: 破關地圖網址。
        out: 輸出資料夾。

    Returns:
        完整結果 dict。
    """
    res: dict[str, Any] = {"viewport": "390x844", "base": base}
    with sync_playwright() as pw:
        browser, page, errors = new_page(pw, base)
        try:
            t0 = time.time()
            page.reload(wait_until="domcontentloaded")
            wait_ready(page)
            res["reload_to_ready_ms"] = round((time.time() - t0) * 1000)
            res["perf"] = page.evaluate(
                "()=>{const n=performance.getEntriesByType('navigation')[0];return {dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd)}}"
            )
            tabs, notes = list_tab_steps(page)
            res["notes"] = notes
            res["tabs"] = {}
            for t in tabs:
                start = len(errors)
                try:
                    for sel in t["clicks"]:
                        page.click(sel)
                        time.sleep(1.2)
                    res["tabs"][t["key"]] = measure_page(
                        page, t["key"], out, errors, start
                    )
                    if t.get("after"):
                        page.click(t["after"])
                        time.sleep(1)
                except Exception as exc:  # noqa: BLE001 - 單一分頁失敗只記錄
                    res["tabs"][t["key"]] = {"error": str(exc)[:200]}
                    res["notes"].append(f"分頁 {t['key']} 量測失敗，已跳過")
            if "idea" in res["tabs"] and "error" not in res["tabs"]["idea"]:
                page.click(".adv-tab[data-tab-target=idea]")
                time.sleep(1)
            res["console_errors_total"] = list(errors)
        finally:
            browser.close()
        res["scenarios"] = {
            "A_legacy": run_scenario(scenario_a_legacy, pw, base, out),
            "B_legacy": run_scenario(scenario_b_legacy, pw, base, out),
            "A_new": run_scenario(scenario_a_new, pw, base, out, build_places_baobao()),
            "B_new": run_scenario(scenario_b_new, pw, base, out),
        }
    return res


def render_report(res: dict[str, Any]) -> str:
    """把結果轉成 Markdown。

    Args:
        res: run_audit 的結果。

    Returns:
        report.md 內容。
    """
    L = [
        "# 破關地圖手機版稽核（390x844，假資料 idea 3,459 / done 26 / confirmed 2）",
        "",
    ]
    L += [f"網址：{res['base']}", ""] + [f"- {n}" for n in res.get("notes", [])] + [""]
    perf = res.get("perf", {})
    L += [
        f"DOMContentLoaded {perf.get('dcl')}ms、load {perf.get('load')}ms、重載到就緒 {res.get('reload_to_ready_ms')}ms（本機零延遲，是下限）",
        "",
    ]
    L += [
        "## 各分頁",
        "",
        "| 分頁 | 首屏第一個可操作 y | 內容起點 y（Hero＋橫幅之後） | 頁高(屏) | DOM 節點 | <44px 觸控 | 主控台錯誤 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for k, v in res.get("tabs", {}).items():
        if "error" in v:
            L.append(f"| {k} | 失敗：{v['error']} | | | | | |")
            continue
        L.append(
            f"| {k} | {v['first_actionable_label']} @{v['first_actionable_y']} | {v['first_non_hero_label']} @{v['first_non_hero_y']} "
            f"| {v['screens']} | {v['nodes']} | {v['small_targets']} | {len(v['console_errors'])} |"
        )
    L += ["", "## 情境", ""]
    for name, s in res.get("scenarios", {}).items():
        if s.get("status") == "run":
            body = ", ".join(
                f"{k}={v}" for k, v in s.items() if k not in ("status", "step_list")
            )
            L.append(f"- {name}：run；{body}")
            if s.get("step_list"):
                L.append(f"  - 步驟：{' → '.join(s['step_list'])}")
        elif s.get("status") == "failed":
            L.append(f"- {name}：failed；{s.get('error')}")
        else:
            L.append(f"- {name}：not-run（UI 改版後補上）")
    errs = res.get("console_errors_total", [])
    L += ["", f"## 主控台錯誤（{len(errs)}）", ""] + [f"- {e}" for e in errs[:20]]
    L += [
        "",
        "截圖：tab_<分頁>_viewport.png、tab_<分頁>_full.png、scenA_group_open.png、scenB_hero_btn.png",
    ]
    return "\n".join(L) + "\n"


def main() -> int:
    """進入點：起 hugo、跑稽核、寫報告，結束時一定停掉自己啟動的 hugo。

    Returns:
        行程結束代碼。
    """
    parser = argparse.ArgumentParser(description="破關地圖手機版稽核")
    parser.add_argument(
        "--out",
        default="logs/mobile-audit",
        help="輸出資料夾（預設 logs/mobile-audit）",
    )
    args = parser.parse_args()
    out = Path(args.out)
    if not out.is_absolute():
        out = REPO_ROOT / out
    out.mkdir(parents=True, exist_ok=True)
    port = find_free_port()
    proc: subprocess.Popen[bytes] | None = None
    try:
        proc = start_hugo(port)
        res = run_audit(f"http://localhost:{port}/adventure-map/", out)
        (out / "audit.json").write_text(
            json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8"
        )
        (out / "report.md").write_text(render_report(res), encoding="utf-8")
        print(f"完成：{out}")
        return 0
    finally:
        stop_hugo(proc)


if __name__ == "__main__":
    sys.exit(main())

"""破關地圖端到端驗證：靜態檢查、打包，再用假資料實際操作畫面並想辦法弄壞它。

執行（repo 根目錄）：
    uv run --with playwright python -I .claude/skills/verify-map/scripts/verify_map.py

選項：
    --only checks|ui   只跑一半
    --skip-build       不重新打包（只在確定 bundle 是最新時用）
    --scenario 名稱    只跑指定的畫面情境，可重複

所有對外連線都會被攔截，不會讀寫正式資料。假資料與 hugo 啟停沿用 scripts/mobile-ia-audit.py。
結果與截圖在 logs/verify-map/；有任何一項失敗時結束碼是 1。
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import ModuleType
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import Page, Route, expect, sync_playwright

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / "logs" / "verify-map"
UI_WORKERS = 3
CHECK_WORKERS = 4
TAIPEI = timezone(timedelta(hours=8))
XSS_NAME = '"><img src=x onerror="window.__xss=1">' + "超長店名" * 60


def load_module(name: str, path: Path) -> ModuleType:
    """用檔案路徑載入模組（檔名有連字號，不能直接 import）。"""
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"載入不了 {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


audit = load_module("mobile_ia_audit", ROOT / "scripts" / "mobile-ia-audit.py")


@dataclass
class Result:
    """一項檢查的結果。"""

    name: str
    ok: bool
    seconds: float
    command: str
    detail: str = ""


# ─── 靜態檢查 ───


def run_command(name: str, args: list[str], cwd: Path = ROOT) -> Result:
    """跑一個指令，完整輸出存檔，失敗時把結尾帶進報告。"""
    start = time.time()
    exe = shutil.which(args[0]) or args[0]
    env = {**os.environ, "NO_COLOR": "1", "PYTHONUTF8": "1"}
    try:
        proc = subprocess.run(
            [exe, *args[1:]], cwd=cwd, env=env, capture_output=True, timeout=300
        )
        code = proc.returncode
        text = (proc.stdout + proc.stderr).decode("utf-8", errors="replace")
    except (OSError, subprocess.TimeoutExpired) as exc:
        code, text = -1, str(exc)
    (OUT / f"{re.sub(r'[^A-Za-z0-9_-]+', '-', name)}.log").write_text(
        text, encoding="utf-8"
    )
    lines = [line for line in text.strip().splitlines() if line.strip()]
    detail = "\n".join(lines[-15:]) if code else (lines[-1].strip() if lines else "")
    return Result(name, code == 0, time.time() - start, " ".join(args), detail)


def check_jobs() -> list[tuple[str, list[str], Path]]:
    """列出互不相依、可以同時跑的檢查。"""
    npx = ["npx", "-y"]
    tsc = (
        "tsc --noEmit --strict --target es2020 --module esnext --moduleResolution bundler "
        "--lib es2022,dom,dom.iterable --allowImportingTsExtensions --skipLibCheck "
        "src/apps/adventure-map/index.ts"
    )
    deno = "deno test --no-lock --node-modules-dir=none --allow-env ."
    jobs = [
        ("types", ["npx", *tsc.split()], ROOT),
        (
            "deno-test",
            [*npx, *deno.split()],
            ROOT / "supabase/functions/line-webhook",
        ),
    ]
    for path in sorted((ROOT / "scripts").glob("check-*.ts")):
        jobs.append((path.stem, [*npx, "tsx", f"scripts/{path.name}"], ROOT))
    return jobs


def check_bundle() -> Result:
    """用 pre-commit 的同一套規則檢查工作區裡的 bundle（原本只看 git index）。"""
    start = time.time()
    hook = load_module("check_bundle", ROOT / ".githooks" / "check-bundle.py")

    def disk_git(*args: str) -> str:
        if args[0] != "ls-files":
            return ""
        return "\n".join(
            f"static/assets/{p.name}" for p in (ROOT / "static/assets").glob("*")
        )

    def disk_text(path: str) -> str | None:
        file = ROOT / path
        return (
            file.read_text(encoding="utf-8", errors="replace")
            if file.exists()
            else None
        )

    hook.git, hook.staged = disk_git, disk_text
    os.environ["CHECK_BUNDLE_ALL"] = "1"
    missing = disk_text(hook.ENTRY) is None
    ok = not missing and hook.main() == 0
    detail = "找不到入口 bundle" if missing else ("" if ok else "細節見上方 stderr")
    return Result(
        "bundle", ok, time.time() - start, ".githooks/check-bundle.py（工作區）", detail
    )


# ─── 假的 Supabase ───


def day(offset: int) -> str:
    """台北今天加減幾天，YYYY-MM-DD。"""
    return (datetime.now(TAIPEI) + timedelta(days=offset)).strftime("%Y-%m-%d")


def fake_places() -> list[dict[str, Any]]:
    """沿用稽核腳本的 3,487 筆，定案日期改成今天與明天，免得日子過了測不到。"""
    rows = audit.build_places()
    confirmed = [r for r in rows if r["status"] == "confirmed"]
    for i, row in enumerate(confirmed):
        row["visit_date"] = day(i)
    return rows


GUIDE = {
    "id": 1,
    "title": "測試懶人包",
    "summary": "測試用路線",
    "region": "north",
    "source": "測試",
    "source_url": None,
    "tags": [],
    "seasons": [],
    "scenes": ["city"],
    "occasions": [],
    "duration": "day",
    "trip_key": None,
    "sort_order": 0,
    "created_at": "2026-01-01T00:00:00Z",
}


@dataclass
class FakeApi:
    """可以切換壞法的假後端。"""

    places: list[dict[str, Any]] = field(default_factory=fake_places)
    guides: list[dict[str, Any]] = field(default_factory=lambda: [dict(GUIDE)])
    password_ok: bool = True
    offline: bool = False
    places_status: int = 200
    categories: list[dict[str, Any]] = field(default_factory=list)
    proposals: list[dict[str, Any]] = field(default_factory=list)

    def handle(self, route: Route) -> None:
        """回應一個 REST 請求；沒有特別規則的交給稽核腳本的 handler。"""
        req = route.request
        path = urlparse(req.url).path
        if self.offline:
            route.abort("internetdisconnected")
        elif req.method == "OPTIONS":
            audit.make_handler(self.places)(route)
        elif path.endswith("/rpc/dating_map_check_passphrase"):
            self.reply(route, self.password_ok)
        elif path.endswith("/rpc/dating_map_propose"):
            body = req.post_data_json
            self.proposals.append(body)
            row = {
                **self.places[0],
                "id": 90000 + len(self.proposals),
                "name": body["p_name"],
                "category": body["p_category"],
                "note": body["p_note"],
                "address": body["p_address"],
                "status": "proposed",
                "visit_date": None,
            }
            self.places = [*self.places, row]
            self.reply(route, row)
        elif path.endswith("/dating_map_places") and self.places_status != 200:
            self.reply(route, {"message": "壞掉了"}, self.places_status)
        elif path.endswith("/dating_map_categories"):
            self.reply(route, self.categories)
        elif path.endswith("/dating_map_guides"):
            self.reply(route, self.guides if self.password_ok else [])
        else:
            # 真的後端在密碼不對時靠 RLS 回空的
            audit.make_handler(self.places if self.password_ok else [])(route)

    @staticmethod
    def reply(route: Route, data: Any, status: int = 200) -> None:
        """回 JSON。"""
        route.fulfill(
            status=status,
            headers={
                "access-control-allow-origin": "*",
                "access-control-allow-headers": "*",
            },
            content_type="application/json",
            body=json.dumps(data, ensure_ascii=False),
        )


# ─── 瀏覽器 ───

WATCH_TOASTS = """window.__toasts=[];new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{
if(n.nodeType===1&&n.parentNode===document.body&&!n.className&&n.style.position==='fixed')window.__toasts.push(n.textContent)
}))).observe(document,{childList:true,subtree:true});"""


@dataclass
class Session:
    """一個情境用的頁面，加上收集到的錯誤。"""

    page: Page
    api: FakeApi
    base: str
    name: str
    errors: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def open(self, ready: bool = True) -> None:
        """打開破關地圖；ready 時等分頁設定好。"""
        self.page.goto(self.base, wait_until="domcontentloaded")
        if ready:
            self.wait_ready()

    def wait_ready(self) -> None:
        """等到 App 決定開場分頁。"""
        self.page.wait_for_selector(
            "#adv-app-root[data-active-tab]", state="attached", timeout=20000
        )

    def shot(self, label: str) -> None:
        """截目前畫面。"""
        self.page.screenshot(path=str(OUT / f"{self.name}-{label}.png"))

    def toast(self, text: str, timeout: int = 15000) -> None:
        """等到出現過含這段文字的 toast。"""
        self.page.wait_for_function(
            "t=>window.__toasts.some(x=>x.includes(t))", arg=text, timeout=timeout
        )

    def no_errors(self) -> None:
        """沒有未處理的例外、主控台錯誤與本機缺檔。"""
        assert not self.errors, "頁面有錯誤：" + "；".join(self.errors[:5])

    def no_overflow(self, where: str) -> None:
        """頁面不能左右捲。"""
        wide, view = self.page.evaluate(
            "()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]"
        )
        assert wide <= view + 1, f"{where} 橫向超出：內容 {wide}px、畫面 {view}px"


@contextmanager
def session(base: str, name: str, api: FakeApi, mobile: bool = True):
    """開一個隔離的瀏覽器；連到本機以外的請求全部擋掉。"""
    host = urlparse(base).netloc
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        try:
            options: dict[str, Any] = (
                {
                    "viewport": {"width": 390, "height": 844},
                    "is_mobile": True,
                    "has_touch": True,
                }
                if mobile
                else {"viewport": {"width": 1440, "height": 900}}
            )
            # Service Worker 發的請求攔不到，整個關掉才能保證不碰正式站
            ctx = browser.new_context(service_workers="block", **options)
            ctx.add_init_script(audit.INIT_SCRIPT + WATCH_TOASTS)
            ctx.route(
                "**/*",
                lambda r: (
                    r.continue_()
                    if urlparse(r.request.url).netloc == host
                    or urlparse(r.request.url).scheme in ("data", "blob")
                    else r.abort()
                ),
            )
            ctx.route("**/rest/v1/**", api.handle)
            ctx.route_web_socket("**/*", lambda ws: None)
            page = ctx.new_page()
            page.set_default_timeout(10000)
            s = Session(page, api, base, name)
            page.on("pageerror", lambda e: s.errors.append(f"例外 {str(e)[:200]}"))
            # 被我們擋掉的外部連線會印 Failed to load resource；本機缺檔由 response 那條抓
            page.on(
                "console",
                lambda m: (
                    s.errors.append(f"console {m.text[:200]}")
                    if m.type == "error" and "Failed to load resource" not in m.text
                    else None
                ),
            )
            page.on(
                "response",
                lambda r: (
                    s.errors.append(f"HTTP {r.status} {r.url}")
                    if r.status >= 400 and urlparse(r.url).netloc == host
                    else None
                ),
            )
            try:
                yield s
            except Exception:
                s.shot("FAILED")
                raise
        finally:
            browser.close()


# ─── 情境：正常走一遍 ───


def mobile_tabs(base: str) -> list[str]:
    """手機：四個群組的每個子畫面都打得開。"""
    with session(base, "mobile_tabs", FakeApi()) as s:
        s.open()
        seen: list[str] = []
        for group in ("explore", "plan", "memories", "ledger"):
            s.page.click(f"#adv-tabbar [data-group-target={group}]")
            subs = s.page.eval_on_selector_all(
                "#adv-subnav [data-tab-target]",
                "els=>els.filter(e=>e.offsetParent).map(e=>e.dataset.tabTarget)",
            )
            for tab in subs or ["ledger"]:
                if subs:
                    s.page.click(f"#adv-subnav [data-tab-target={tab}]")
                s.page.wait_for_selector(f"#adv-app-root[data-active-tab={tab}]")
                s.page.wait_for_timeout(500)
                s.no_overflow(f"手機 {tab}")
                s.shot(tab)
                seen.append(tab)
        assert len(seen) == 9, f"應該有 9 個畫面，實際 {seen}"
        s.no_errors()
        return [f"走過 {'、'.join(seen)}"]


def desktop_tabs(base: str) -> list[str]:
    """桌面：主題列每一頁都打得開。"""
    with session(base, "desktop_tabs", FakeApi(), mobile=False) as s:
        s.open()
        targets = s.page.eval_on_selector_all(
            "#adv-deskbar [data-desk-target]",
            "els=>els.map(e=>e.dataset.deskTarget)",
        )
        assert len(targets) == 6, f"主題列應該有 6 頁，實際 {targets}"
        for target in targets:
            s.page.click(f"#adv-deskbar [data-desk-target={target}]")
            s.page.wait_for_timeout(500)
            s.no_overflow(f"桌面 {target}")
            s.shot(target)
        s.no_errors()
        return [f"走過 {'、'.join(targets)}"]


# ─── 情境：想辦法弄壞它 ───


def wrong_password(base: str) -> list[str]:
    """記住的密碼不對：要重問密碼，而且看不到任何地點。"""
    with session(base, "wrong_password", FakeApi(password_ok=False)) as s:
        s.open(ready=False)
        expect(s.page.locator(".adv-modal-error")).to_contain_text("密碼錯誤")
        assert "測試地點" not in s.page.inner_text("body"), "密碼錯誤卻看得到地點"
        s.page.fill("#adv-pw-input", "still-wrong")
        s.page.press("#adv-pw-input", "Enter")
        expect(s.page.locator(".adv-modal-error")).to_contain_text("密碼錯誤")
        s.api.password_ok = True
        s.page.fill("#adv-pw-input", "right")
        s.page.press("#adv-pw-input", "Enter")
        s.wait_ready()
        s.no_errors()
        return ["錯兩次後輸入正確密碼可以進站"]


def password_backdrop(base: str) -> list[str]:
    """點到密碼框外面：要留下「輸入密碼」按鈕，不能卡在空白頁。"""
    # 手機版密碼框是全螢幕、點不到背景，所以用桌面版
    with session(
        base, "password_backdrop", FakeApi(password_ok=False), mobile=False
    ) as s:
        s.open(ready=False)
        s.page.wait_for_selector("#adv-pw-input")
        hit = s.page.evaluate("()=>document.elementFromPoint(5,5).className")
        assert hit == "adv-modal-backdrop", f"沒點到背景，點到的是 {hit}"
        s.page.mouse.click(5, 5)
        s.page.wait_for_timeout(500)
        s.shot("after")
        usable = s.page.locator("#adv-pw-input, .adv-locked button").count()
        assert usable, "點密碼框外面後，沒有密碼框也沒有「輸入密碼」按鈕，只能重新整理"
        return []


def offline_first(base: str) -> list[str]:
    """沒有離線版又連不上：要說連線失敗，不能一片空白。"""
    with session(base, "offline_first", FakeApi(offline=True)) as s:
        s.open(ready=False)
        expect(s.page.locator(".adv-modal-error")).to_contain_text(
            "連線失敗", timeout=20000
        )
        s.shot("after")
        return []


def offline_snapshot(base: str) -> list[str]:
    """正常開過一次再斷線：要看到離線行程與今天的地點。"""
    with session(base, "offline_snapshot", FakeApi()) as s:
        s.open()
        s.page.wait_for_function(
            "()=>localStorage.getItem('adv-offline-snapshot')", timeout=15000
        )
        s.no_errors()
        s.api.offline = True
        s.page.reload(wait_until="domcontentloaded")
        s.page.wait_for_selector(".adv-offline", timeout=20000)
        today = next(p for p in s.api.places if p["visit_date"] == day(0))
        expect(s.page.locator(".adv-offline")).to_contain_text(today["name"])
        s.shot("after")
        return []


def empty_data(base: str) -> list[str]:
    """全新、一筆資料都沒有：每個手機群組照樣打得開。"""
    with session(base, "empty_data", FakeApi(places=[], guides=[])) as s:
        s.open()
        for group in ("plan", "memories", "ledger", "explore"):
            s.page.click(f"#adv-tabbar [data-group-target={group}]")
            s.page.wait_for_selector(f"#adv-app-root[data-active-group={group}]")
            s.page.wait_for_timeout(400)
            s.no_overflow(f"空資料 {group}")
        s.shot("after")
        s.no_errors()
        return []


def server_error(base: str) -> list[str]:
    """讀地點回 500：要跳出讀取失敗的提示。"""
    with session(base, "server_error", FakeApi(places_status=500)) as s:
        s.open(ready=False)
        s.toast("資料讀取失敗", timeout=25000)
        s.wait_ready()
        s.shot("after")
        return []


def propose_abuse(base: str) -> list[str]:
    """提案表單：空白、中途 Esc、超長加 HTML 的店名、連按兩次送出。"""
    with session(base, "propose_abuse", FakeApi(), mobile=False) as s:
        page = s.page
        s.open()
        page.click("#adv-fab")
        page.click("#adv-pf-submit")
        expect(page.locator("#adv-pf-error")).to_contain_text("不能空白")

        page.fill("#adv-pf-name", "打到一半")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
        assert not s.api.proposals, "按 Esc 卻送出了提案"
        if page.locator("#adv-pf-name").count():
            s.notes.append("按 Esc 不會關表單（內容保留、沒有送出）")
            page.click("#adv-pf-cancel")

        page.click("#adv-fab")
        page.fill("#adv-pf-name", XSS_NAME)
        page.fill("#adv-pf-note", "<b>備註</b>" * 50)
        page.eval_on_selector("#adv-pf-submit", "b=>{b.click();b.click()}")
        s.toast("提案送出啦")
        page.wait_for_timeout(1500)
        assert len(s.api.proposals) == 1, f"連按兩次送出 {len(s.api.proposals)} 筆"
        assert s.api.proposals[0]["p_name"] == XSS_NAME, "送出的店名被改掉了"
        assert "超長店名" in page.inner_text("#adv-app-root"), "送出後畫面看不到新提案"
        s.shot("after")
        assert not page.evaluate("window.__xss"), "店名裡的 HTML 被執行了（XSS）"
        s.no_overflow("超長店名")
        s.no_errors()
        return s.notes


def html_everywhere(base: str) -> list[str]:
    """每個文字欄位都塞 HTML：清單、卡片與各種視窗都只能當文字顯示。"""
    bad = '"><img src=x onerror="window.__xss=1">'
    fields = ("name", "note", "address", "mrt_station", "proposed_by", "description")
    row = {
        **fake_places()[30],
        **{f: f"{bad}{f}" for f in fields},
        "area": f"台北市{bad}",
    }
    statuses = ("idea", "proposed", "proposed", "confirmed", "confirmed", "done")
    places = [
        {
            **row,
            "id": i,
            "status": status,
            "category": "custom",
            "visit_date": day(0) if status in ("confirmed", "done") else None,
        }
        for i, status in enumerate(statuses, 1)
    ]
    api = FakeApi(
        places=places,
        guides=[{**GUIDE, "title": f"{bad}懶人包", "summary": bad}],
        categories=[{"key": "custom", "label": f"{bad}分類", "color": "#ff0000"}],
    )
    with session(base, "html_everywhere", api, mobile=False) as s:
        page = s.page
        s.open()

        def check(where: str, selector: str) -> None:
            """這個畫面真的打開了、看得到原文，而且沒有變成標籤。"""
            expect(page.locator(selector).first).to_contain_text("<img src=x")
            page.wait_for_timeout(200)
            assert not page.locator("img[src=x]").count(), f"{where} 把文字當成 HTML"
            assert not page.evaluate("window.__xss"), f"{where} 執行了欄位裡的程式"

        page.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
        check("願望清單", ".adv-row-name")
        check("提案卡", ".adv-card--proposed .adv-card-name")
        check("行程卡", ".adv-card--draggable .adv-card-name")
        check("分類篩選", "#adv-filter-mount")

        page.click("#adv-pk-btn")
        check("PK", ".adv-pk-card")
        page.click("#adv-pk-cancel")
        page.click("#adv-swipe-btn")
        check("滑卡", ".adv-swipe-card")
        page.click("#adv-swipe-close")
        page.click("#adv-next-trip-btn")
        check("最近行程", ".adv-next-trip-name")
        page.click("#adv-next-trip-close")
        page.click("#adv-category-manage-btn")
        check("分類管理", "#adv-cat-list")
        page.click("#adv-cat-close")
        page.click(".adv-card--proposed [data-action=toggle-actions]")
        page.click(".adv-card--proposed [data-action=edit]")
        page.wait_for_selector("#adv-pf-name")
        assert page.input_value("#adv-pf-name") == places[1]["name"], (
            "修改表單的店名跟原本不同"
        )
        check("修改表單", "#adv-pf-category")
        page.click("#adv-pf-cancel")
        page.click(".adv-row-delete")
        check("刪除確認", ".adv-modal")
        page.click("#adv-confirm-cancel")
        page.click("#adv-deskbar [data-desk-target=guides]")
        page.wait_for_timeout(500)
        assert not page.locator("img[src=x]").count(), "懶人包把文字當成 HTML"
        s.no_errors()
        return ["走過清單、卡片、篩選、PK、滑卡、最近行程、分類、修改、刪除、懶人包"]


def modal_backdrop(base: str) -> list[str]:
    """點視窗外面等於取消：身分不能被清掉，之後還能照常操作。"""
    with session(base, "modal_backdrop", FakeApi(), mobile=False) as s:
        s.open()
        for opener, inside in (
            ("#adv-identity-badge", "[data-name]"),
            ("#adv-fab", "#adv-pf-name"),
        ):
            s.page.click(opener)
            s.page.wait_for_selector(f".adv-modal {inside}")
            s.page.mouse.click(5, 5)
            expect(s.page.locator(".adv-modal")).to_have_count(0)
        expect(s.page.locator("#adv-identity-badge")).to_have_text("你是：阿康")
        assert not s.api.proposals, "點視窗外面卻送出了提案"
        s.no_errors()
        return []


SCENARIOS: list[Callable[[str], list[str]]] = [
    mobile_tabs,
    desktop_tabs,
    propose_abuse,
    html_everywhere,
    modal_backdrop,
    offline_snapshot,
    server_error,
    wrong_password,
    password_backdrop,
    offline_first,
    empty_data,
]


def run_scenario(fn: Callable[[str], list[str]], base: str) -> Result:
    """跑一個情境；任何例外都算失敗並寫進報告。"""
    start = time.time()
    title = (fn.__doc__ or "").strip()
    try:
        ok, detail = True, "；".join(fn(base))
    except Exception as exc:  # noqa: BLE001 - 一個情境壞掉不能擋住其他的
        ok, detail = False, f"{type(exc).__name__}: {str(exc)[:600]}"
    return Result(f"ui:{fn.__name__}", ok, time.time() - start, title, detail)


# ─── 主流程 ───


def report(results: list[Result], seconds: float) -> str:
    """組出報告文字。"""
    failed = [r for r in results if not r.ok]
    lines = [
        f"# verify-map：{'FAIL' if failed else 'PASS'}"
        f"（{len(results) - len(failed)}/{len(results)} 通過，{seconds:.0f} 秒）",
        "",
    ]
    for r in results:
        lines.append(
            f"- {'✅' if r.ok else '❌'} {r.name}（{r.seconds:.1f}s）`{r.command}`"
        )
        if r.detail:
            lines += [f"    {line}" for line in r.detail.splitlines()]
    return "\n".join(lines) + "\n"


def main() -> int:
    """進入點。"""
    names = [fn.__name__ for fn in SCENARIOS]
    parser = argparse.ArgumentParser(description="破關地圖端到端驗證")
    parser.add_argument("--only", choices=["checks", "ui"])
    parser.add_argument("--skip-build", action="store_true")
    parser.add_argument("--scenario", action="append", choices=names)
    args = parser.parse_args()

    started = time.time()
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()

    results: list[Result] = []
    with ThreadPoolExecutor(CHECK_WORKERS) as pool:
        jobs = [] if args.only == "ui" else check_jobs()
        futures = [pool.submit(run_command, *job) for job in jobs]
        # 打包跟其他檢查互不相依，一起跑；畫面情境要等它
        build = None if args.skip_build else run_command("build", ["yarn", "build"])
        results += [f.result() for f in futures]
    if build:
        results.append(build)
    results.append(check_bundle())

    if args.only != "checks" and all(
        r.ok for r in results if r.name in ("build", "bundle")
    ):
        port = audit.find_free_port()
        proc = None
        try:
            proc = audit.start_hugo(port)
            base = f"http://localhost:{port}/adventure-map/"
            chosen = [
                fn
                for fn in SCENARIOS
                if not args.scenario or fn.__name__ in args.scenario
            ]
            with ThreadPoolExecutor(UI_WORKERS) as pool:
                results += pool.map(lambda fn: run_scenario(fn, base), chosen)
        finally:
            audit.stop_hugo(proc)
    elif args.only != "checks":
        results.append(Result("ui", False, 0, "畫面情境", "打包沒過，沒有執行"))

    text = report(results, time.time() - started)
    (OUT / "report.md").write_text(text, encoding="utf-8")
    print(text)
    print(f"報告與截圖：{OUT}")
    return 0 if all(r.ok for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())

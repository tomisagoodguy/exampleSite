# /// script
# requires-python = ">=3.10"
# dependencies = ["pypdf", "cryptography", "pymupdf"]
# ///
"""拿中信信用卡電子帳單 PDF 對公帳的刷卡支出（中信卡每一筆都是公帳）。

    uv run scripts/reconcile-ctbc.py <帳單.pdf> [<帳單.pdf> ...]            # 只比對、不寫入
    uv run scripts/reconcile-ctbc.py <帳單.pdf> --png                      # 另存明細頁圖片看店名
    uv run scripts/reconcile-ctbc.py <帳單.pdf> --apply                    # 對上的打勾
    uv run scripts/reconcile-ctbc.py <帳單.pdf> --apply --add-missing      # 再把漏記的補成刷卡支出

帳單 PDF 來自 Gmail「中國信託信用卡電子帳單 <民國年月>」的附件 CTBC_card_Estatement_*.pdf
（腳本不連 Gmail，請先下載）。

需要 .env：
    CTBC_PDF_PASSWORD      PDF 密碼（身分證字號，英文大寫）
    DATING_MAP_PASSPHRASE  破關地圖密碼

比對規則：金額相同、消費日相差 3 天內，一對一、日期最近的優先；已核對的帳也拿來配，
所以重跑同一期不會把它當成漏記。三種結果：
    ✅ 對上        --apply 時把還沒勾的打勾（dating_map_set_expense_checked）
    ⚠️ 帳單有公帳沒有  漏記；--add-missing 時補一筆 method=card、已核對、分類「其他」、
                       誰付＝阿康（持卡人）、備註「帳單補記（待確認）」，之後到網頁改分類
    ❓ 公帳有帳單沒有  帳單期間內、還沒勾的刷卡支出（可能下期才入帳，或金額記錯）
最後核對「公帳刷卡合計 = 本期帳款」。

防呆：
    ⛔ 抽出的明細合計 ≠ 本期帳款（格式改了、少抓列）→ 不打勾、不補記，exit code 2
    ⏸️ 漏記的那筆前後 HOLD_DAY_GAP 天內有對不上、還沒勾的公帳刷卡 → 那筆先不補
       （多半是同一筆消費金額記得不一樣，例如外幣用估計匯率），改好金額再重跑

限制：PDF 的中文字型沒有文字對照，抽得出日期與金額但**抽不出店名**；要店名用 --png，
圖存在 ledger-backups/statements/（已 gitignore，帳單有個資不能 commit）。
外幣交易只比台幣金額；公帳記的是估算匯率時會落在 ⚠️／❓，改成帳單實際金額再重跑。
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import pymupdf
import pypdf

ROOT = Path(__file__).resolve().parent.parent
PNG_DIR = ROOT / "ledger-backups" / "statements"

# 與 layouts/adventure-map/list.html 相同的 publishable key，設計上可公開
SUPABASE_URL = "https://ugjqncbaaeghujjpkvnv.supabase.co"
SUPABASE_KEY = "sb_publishable_9ollFNeSr2qtQy_B1RVUig_aFuGWpk-"
ACTOR = "阿康"
MAX_DAY_GAP = 3
HOLD_DAY_GAP = 7

ROC = r"\d{3}/\d{2}/\d{2}"
# 消費日 入帳日 ↵ [行動支付代號] 金額 卡號末四碼 消費地 [外幣欄位…]
TXN_RE = re.compile(
    rf"({ROC})\s+({ROC})\s*\n\s*(?:([A-Z])\s+)?(-?[\d,]+)\s+(\d{{4}})\s+([A-Z]{{2}})([^\n]*)"
)
# 結帳日 上期 本期帳款 利息 已繳 調整 應繳
SUMMARY_RE = re.compile(rf"({ROC})((?:\s+[+-]?[\d,]+){{6}})")


@dataclass
class BillTxn:
    spent_on: date
    posted_on: date
    amount: int
    card: str
    extra: str
    statement: str


@dataclass
class Statement:
    name: str
    closing: date
    new_charges: int
    txns: list[BillTxn]

    @property
    def complete(self) -> bool:
        """抽出的明細合計等於本期帳款＝沒有漏抓的列。"""
        return sum(t.amount for t in self.txns) == self.new_charges


def read_env(key: str) -> str:
    """環境變數優先，其次讀專案根目錄 .env。"""
    if os.environ.get(key):
        return os.environ[key]
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            k, _, v = line.partition("=")
            if k.strip() == key:
                return v.strip().strip("\"'")
    sys.exit(f"缺少 {key}：請寫進 .env")


def roc(s: str) -> date:
    y, m, d = (int(x) for x in s.split("/"))
    return date(y + 1911, m, d)


def num(s: str) -> int:
    return int(s.replace(",", "").replace("+", ""))


def parse_statement(path: Path, password: str) -> Statement:
    """解密帳單並抽出結帳日、本期帳款與每筆消費。"""
    reader = pypdf.PdfReader(path)
    if reader.is_encrypted and not reader.decrypt(password):
        sys.exit(f"{path.name}：密碼不對，打不開")
    raw = "\n".join(page.extract_text() or "" for page in reader.pages)
    # 中信的字型把 ASCII 寫成 /UNIC00XX 字形名稱
    text = re.sub(r"/UNIC([0-9A-F]{4})", lambda m: chr(int(m.group(1), 16)), raw)

    summary = SUMMARY_RE.search(text)
    if not summary:
        sys.exit(f"{path.name}：找不到帳單摘要列（結帳日／本期帳款），格式可能改了")
    fields = summary.group(2).split()
    txns = [
        BillTxn(roc(a), roc(b), num(amt), card, extra.strip(), path.stem)
        for a, b, _wallet, amt, card, _country, extra in TXN_RE.findall(text)
    ]
    st = Statement(path.stem, roc(summary.group(1)), num(fields[1]), txns)
    if not st.complete:
        print(
            f"⚠️  {st.name}：抽出的消費合計 {sum(t.amount for t in txns):,} ≠ 本期帳款 "
            f"{st.new_charges:,}，可能有沒抓到的列，請用 --png 看原圖"
        )
    return st


def save_png(path: Path, password: str) -> list[Path]:
    """把每一頁存成圖片（中文店名只能看圖）。"""
    PNG_DIR.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(path)
    doc.authenticate(password)
    out = []
    for i, page in enumerate(doc):
        p = PNG_DIR / f"{path.stem}-p{i + 1}.png"
        page.get_pixmap(dpi=130).save(p)
        out.append(p)
    return out


class Api:
    def __init__(self, passphrase: str) -> None:
        self.passphrase = passphrase
        self.headers = {
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "x-dating-map-pass": passphrase,
            # 改帳紀錄的「誰改的」：header 不能放中文，用 UTF-8 的 base64
            "x-dating-map-who": base64.b64encode(ACTOR.encode()).decode(),
        }

    def _call(self, path: str, body: dict | None = None) -> object:
        req = urllib.request.Request(
            f"{SUPABASE_URL}/rest/v1/{path}",
            data=None if body is None else json.dumps(body).encode(),
            method="GET" if body is None else "POST",
            headers=self.headers,
        )
        with urllib.request.urlopen(req) as r:
            data = r.read()
        return json.loads(data) if data else None

    def card_expenses(self, start: date, end: date) -> list[dict]:
        q = urllib.parse.urlencode(
            [
                ("select", "id,spent_on,amount,category,paid_by,note,checked"),
                ("kind", "eq.expense"),
                ("method", "eq.card"),
                ("spent_on", f"gte.{start}"),
                ("spent_on", f"lte.{end}"),
                ("order", "spent_on,id"),
            ]
        )
        rows = self._call(f"dating_map_ledger?{q}")
        assert isinstance(rows, list)
        return rows

    def set_checked(self, ids: list[int]) -> None:
        self._call(
            "rpc/dating_map_set_expense_checked",
            {"p_passphrase": self.passphrase, "p_ids": ids, "p_checked": True},
        )

    def add_card_expense(self, t: BillTxn) -> int:
        new_id = self._call(
            "rpc/dating_map_save_expense",
            {
                "p_passphrase": self.passphrase,
                "p_id": None,
                "p_spent_on": str(t.spent_on),
                "p_kind": "expense",
                "p_amount": t.amount,
                "p_category": "other",
                "p_method": "card",
                "p_paid_by": ACTOR,
                "p_note": "帳單補記（待確認）",
                "p_place_id": None,
                "p_trip_slug": None,
                "p_is_special": False,
                "p_created_by": ACTOR,
                "p_orig_amount": None,
                "p_orig_currency": None,
                "p_is_drink": False,
            },
        )
        return int(new_id)  # type: ignore[arg-type]


def match(
    txns: list[BillTxn], ledger: list[dict]
) -> tuple[list[tuple[BillTxn, dict]], list[BillTxn]]:
    """金額相同、日期差 MAX_DAY_GAP 天內，一對一配對，日期差小的優先。"""
    pairs = sorted(
        (
            (abs((t.spent_on - date.fromisoformat(r["spent_on"])).days), i, j)
            for i, t in enumerate(txns)
            for j, r in enumerate(ledger)
            if r["amount"] == t.amount
            and abs((t.spent_on - date.fromisoformat(r["spent_on"])).days)
            <= MAX_DAY_GAP
        )
    )
    used_t: set[int] = set()
    used_r: set[int] = set()
    matched = []
    for _gap, i, j in pairs:
        if i in used_t or j in used_r:
            continue
        used_t.add(i)
        used_r.add(j)
        matched.append((txns[i], ledger[j]))
    matched.sort(key=lambda p: p[0].spent_on)
    missing = [t for i, t in enumerate(txns) if i not in used_t]
    return matched, missing


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("pdfs", nargs="+", type=Path, help="中信電子帳單 PDF")
    ap.add_argument("--png", action="store_true", help="把各頁存成圖片看店名")
    ap.add_argument("--apply", action="store_true", help="對上的打勾")
    ap.add_argument(
        "--add-missing",
        action="store_true",
        help="帳單有、公帳沒有的補記（需搭配 --apply）",
    )
    args = ap.parse_args()
    if args.add_missing and not args.apply:
        ap.error("--add-missing 要搭配 --apply")

    pdf_pw = read_env("CTBC_PDF_PASSWORD")
    api = Api(read_env("DATING_MAP_PASSPHRASE"))

    statements = [parse_statement(p, pdf_pw) for p in args.pdfs]
    if args.png:
        for p in args.pdfs:
            for img in save_png(p, pdf_pw):
                print(f"🖼️  {img}")

    txns = [t for s in statements for t in s.txns]
    if not txns:
        sys.exit("帳單裡沒有消費明細")
    start = min(t.spent_on for t in txns) - timedelta(days=HOLD_DAY_GAP)
    end = max(
        max(t.spent_on for t in txns) + timedelta(days=HOLD_DAY_GAP),
        max(s.closing for s in statements),
    )
    ledger = api.card_expenses(start, end)
    matched, missing = match(txns, ledger)
    matched_ids = {r["id"] for _t, r in matched}
    last_closing = max(s.closing for s in statements)
    unmatched = [r for r in ledger if r["id"] not in matched_ids and not r["checked"]]
    extra = [r for r in unmatched if date.fromisoformat(r["spent_on"]) <= last_closing]
    # 漏記的那筆附近有對不上的公帳：多半是同一筆、金額記得不一樣，補了會重複
    held: dict[int, list[dict]] = {}
    for t in missing:
        near = [
            r
            for r in unmatched
            if abs((t.spent_on - date.fromisoformat(r["spent_on"])).days)
            <= HOLD_DAY_GAP
        ]
        if near:
            held[id(t)] = near
    to_add = [t for t in missing if id(t) not in held]
    incomplete = [s for s in statements if not s.complete]

    print(f"\n✅ 對上 {len(matched)} 筆")
    for t, r in matched:
        mark = "（已勾）" if r["checked"] else ""
        print(
            f"   {t.spent_on:%m/%d}  {t.amount:>7,}  #{r['id']} {r['note'] or r['category']}{mark}"
        )
    print(
        f"\n⚠️  帳單有、公帳沒有 {len(missing)} 筆，共 {sum(t.amount for t in missing):,}"
    )
    for t in missing:
        hold = ""
        if id(t) in held:
            ids = "、".join(f"#{r['id']} {r['amount']:,}" for r in held[id(t)])
            hold = f"  ⏸️ 先不補：附近有對不上的公帳 {ids}"
        print(f"   {t.spent_on:%m/%d}  {t.amount:>7,}  {t.statement} {t.extra}{hold}")
    print(
        f"\n❓ 公帳有、帳單沒有（{last_closing:%m/%d} 結帳前、未核對）{len(extra)} 筆"
    )
    for r in extra:
        print(
            f"   {r['spent_on'][5:].replace('-', '/')}  {r['amount']:>7,}  #{r['id']} {r['note'] or r['category']}"
        )

    added = False
    if args.apply and incomplete:
        names = "、".join(s.name for s in incomplete)
        print(
            f"\n⛔ {names}：抽出的明細合計 ≠ 本期帳款，帳單可能改了格式或少抓了列。"
            "這次不打勾、不補記，請用 --png 看原圖"
        )
    elif args.apply:
        to_check = [r["id"] for _t, r in matched if not r["checked"]]
        if to_check:
            api.set_checked(to_check)
        print(f"\n✔️  打勾 {len(to_check)} 筆")
        if args.add_missing and to_add:
            new_ids = [api.add_card_expense(t) for t in to_add]
            api.set_checked(new_ids)
            added = True
            print(
                f"➕ 補記 {len(new_ids)} 筆：{', '.join(f'#{i}' for i in new_ids)}（分類「其他」，請到網頁改）"
            )
        if args.add_missing and held:
            print(
                f"⏸️  {len(held)} 筆先不補：附近有金額對不上的公帳，可能是同一筆記了不同金額"
                "（例如外幣估計匯率）。把公帳那筆改成帳單金額後重跑"
            )

    # 驗收：每期帳單的消費，公帳裡都要有對應的刷卡支出
    print()
    missing_ids = {id(t) for t in missing}
    added_ids = {id(t) for t in to_add} if added else set()
    for s in statements:
        covered = sum(
            t.amount for t in s.txns if id(t) not in missing_ids or id(t) in added_ids
        )
        ok = "✅" if covered == s.new_charges else "❌"
        print(
            f"{ok} {s.name}（{s.closing:%Y/%m/%d} 結帳）本期帳款 {s.new_charges:,}，公帳對得上 {covered:,}"
        )
    if args.apply and incomplete:
        sys.exit(2)


if __name__ == "__main__":
    main()

# /// script
# requires-python = ">=3.10"
# dependencies = ["pymupdf"]
# ///
"""銀行／證券月對帳單：解密 PDF、驗算整理好的交易、產生寫入 SQL。

    uv run scripts/bank-statements.py extract <對帳單.pdf> --bank <機構> [--png <資料夾>]
    uv run scripts/bank-statements.py check <整理好的.json> --out <寫入.sql>
    uv run scripts/bank-statements.py price --date <YYYY-MM-DD> <股票代號…>

分工：腳本不讀對帳單的版面；extract、check 不連網路，只有 price 會查證交所／櫃買中心收盤價。Claude 讀 `extract` 印出的文字
（中信存款帳戶中文抽不出來，要看 --png 的圖）整理成下面的 JSON，`check` 驗算
「期初＋存入−支出＝期末」，對得上的帳戶才寫進 SQL，再由 Claude 用 Supabase 連接器
執行（只有 INSERT … ON CONFLICT DO NOTHING，重跑不會重複）。

機構代號：mega 兆豐、fubon 台北富邦、rakuten 樂天、nextbank 將來、esun 玉山、
ctbc 中信存款帳戶、fubon_sec 富邦證券（只有餘額，沒有交易）。

密碼（環境變數優先，其次專案根目錄 .env）：
    CTBC_PDF_PASSWORD        身分證字號，英文大寫（富邦證券以外都用這個）
    FUBON_SEC_PDF_PASSWORD   富邦證券：身分證字號＋生日月日 4 碼，共 14 碼

JSON 格式：
{
  "statements": [{
    "institution": "mega",
    "account": "活儲 *1234",            # 帳號最多留末四碼，6 位以上數字會被遮成 *末四碼
    "statement_month": "2026-11",
    "opening": 1000,                    # 上期結餘（整數台幣）
    "closing": 49900,                  # 本期結餘
    "tx": [{                            # 依對帳單順序；列序就是唯一鍵的 seq
      "date": "2026-11-02",
      "time": "11:33",                  # 沒有就 null
      "summary": "繳稅費",               # 對帳單的摘要原文
      "memo": "中華電信",                 # 對方／備註
      "amount": -500,                   # 存入正、支出負
      "balance_after": 500,            # 對帳單有印才填，沒有 null；有填就一起驗
      "flow": "expense", "kind": "bills"  # 選填：兩個都給才覆寫自動分類
    }]
  }],
  "balances": [{
    "institution": "rakuten", "account": "信貸 *5678",
    "kind": "loan",                     # deposit 存款／securities 證券市值／loan 貸款（存正數）
    "as_of": "2026-11-30", "balance": 150000
  }],
  "holdings": [{                        # 選填：沒有證券對帳單時，用庫存×收盤價估市值（寫成 securities 餘額）
    "institution": "esun", "account": "證券", "as_of": "2026-11-30",
    "positions": [{"code": "0050", "shares": 1000, "close": 20.5}],
    "unsettled": -5000                  # 月底已成交未交割的淨收付，買進為負；沒有填 0
  }],
  "loans": [{                           # 選填：沒有餘額通知的貸款，照本息平均攤還推算剩餘本金
    "institution": "ctbc", "account": "信貸", "as_of": "2026-11-30",
    "principal": 120000, "annual_rate": 12, "months": 12, "first_payment": "2026-02-15"
  }]
}

holdings 的庫存已含未交割的股票、錢卻還在存款裡，所以要加 unsettled 才不會重複算。
price 每檔印一行 JSON（code、date、close），取該月不晚於指定日的最後一個收盤價；有代號查不到就 exit 1。

自動分類（摘要先去掉空白與全形空白）：
    薪資→income/salary  利息→income/interest  回饋→income/cashback
    繳稅費、繳費→expense/bills  手續費→expense/fee
    信用卡→transfer/card_payment（繳卡費，消費已記在個人卡／公帳）
    電支轉、備註含「連加」→transfer/own（連加錢包算自己的帳戶）
    存入且對方銀行代碼 824（LINE Bank）或 013（國泰）→transfer/own（阿康自己沒匯入的帳戶；
        轉出到這兩家仍算 unknown，可能是轉給別人）
    同一次 check 的其他帳戶有金額相同、方向相反、日期差 3 天內的 unknown → 兩邊都 transfer/own
    其餘→unknown/unknown：不算收入也不算支出，報告列出來請阿康確認，確認後用 SQL 改 flow/kind

驗算不過的帳戶整組不寫（⛔），其他照寫；全部帳戶都不過時 exit code 2。
帳單檔案與圖片只能放 repo 外面（repo 公開）。
"""

from __future__ import annotations

import argparse
import calendar
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

TX_INSTITUTIONS = ("mega", "fubon", "rakuten", "nextbank", "esun", "ctbc")
BALANCE_INSTITUTIONS = (*TX_INSTITUTIONS, "fubon_sec")
LABEL = {
    "mega": "兆豐",
    "fubon": "台北富邦",
    "rakuten": "樂天",
    "nextbank": "將來",
    "esun": "玉山",
    "ctbc": "中信存款",
    "fubon_sec": "富邦證券",
}
KIND_FLOW = {
    "salary": "income",
    "interest": "income",
    "cashback": "income",
    "other_income": "income",
    "bills": "expense",
    "fee": "expense",
    "other_expense": "expense",
    "own": "transfer",
    "card_payment": "transfer",
    "loan": "transfer",
    "unknown": "unknown",
}
BALANCE_KINDS = ("deposit", "securities", "loan")
MATCH_DAYS = 3
OWN_UNTRACKED_BANKS = re.compile(r"(?<!\d)(?:824|013)(?:-|\d{4,})")
LONG_DIGITS = re.compile(r"\d{6,}")


def read_env(key: str) -> str | None:
    """環境變數優先，其次讀專案根目錄 .env；找不到回 None。"""
    if os.environ.get(key):
        return os.environ[key]
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            k, _, v = line.partition("=")
            if k.strip() == key:
                return v.strip().strip("\"'") or None
    return None


def cmd_extract(args: argparse.Namespace) -> int:
    """解密對帳單並印出每頁文字，--png 時另存每頁圖片。"""
    import pymupdf

    key = "FUBON_SEC_PDF_PASSWORD" if args.bank == "fubon_sec" else "CTBC_PDF_PASSWORD"
    doc = pymupdf.open(args.pdf)
    if doc.needs_pass:
        password = read_env(key)
        if not password:
            print(f"缺少 {key}：請寫進 .env 或環境變數", file=sys.stderr)
            return 1
        if not doc.authenticate(password):
            print(f"{key} 打不開這份 PDF：檢查密碼是否正確", file=sys.stderr)
            return 1
    out = Path(args.png) if args.png else None
    if out:
        out.mkdir(parents=True, exist_ok=True)
    for i, page in enumerate(doc, start=1):
        print(f"=== 第 {i} 頁 ===")
        print(page.get_text())
        if out:
            path = out / f"{Path(args.pdf).stem}-p{i}.png"
            page.get_pixmap(dpi=130).save(path)
            print(f"[圖] {path}")
    return 0


def mask(text: str) -> str:
    """6 位以上的數字只留末四碼。"""
    return LONG_DIGITS.sub(lambda m: "*" + m.group(0)[-4:], text)


def norm(text: str) -> str:
    return re.sub(r"\s+", "", text.replace("　", ""))


@dataclass
class Tx:
    seq: int
    tx_date: date
    tx_time: str | None
    summary: str
    memo: str
    amount: int
    balance_after: int | None
    raw_memo: str = ""  # 遮罩前的備註，只拿來判斷銀行代碼
    flow: str = ""
    kind: str = ""


@dataclass
class Statement:
    institution: str
    account: str
    month: str
    opening: int
    closing: int
    txs: list[Tx] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    @property
    def name(self) -> str:
        return f"{LABEL.get(self.institution, self.institution)} {self.account} {self.month}"


def as_int(value: object, what: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{what} 要是整數，拿到 {value!r}")
    return value


def parse_statement(raw: dict) -> Statement:
    """把一份帳戶對帳單 JSON 轉成 Statement；格式錯誤記在 errors，不丟例外。"""
    st = Statement(
        institution=str(raw.get("institution", "")),
        account=mask(str(raw.get("account", "")).strip()),
        month=str(raw.get("statement_month", "")),
        opening=0,
        closing=0,
    )
    try:
        if st.institution not in TX_INSTITUTIONS:
            raise ValueError(
                f"機構代號 {st.institution!r} 不在 {', '.join(TX_INSTITUTIONS)}"
            )
        if not st.account:
            raise ValueError("account 是空的")
        if not re.fullmatch(r"\d{4}-\d{2}", st.month):
            raise ValueError(f"statement_month 要是 YYYY-MM，拿到 {st.month!r}")
        st.opening = as_int(raw.get("opening"), "opening")
        st.closing = as_int(raw.get("closing"), "closing")
        for i, t in enumerate(raw.get("tx") or [], start=1):
            time = t.get("time")
            if time is not None and not re.fullmatch(r"[0-2]\d:[0-5]\d", str(time)):
                raise ValueError(f"第 {i} 筆 time 要是 HH:MM，拿到 {time!r}")
            tx = Tx(
                seq=i,
                tx_date=date.fromisoformat(str(t.get("date"))),
                tx_time=time,
                summary=str(t.get("summary", "")).strip(),
                memo=mask(str(t.get("memo", "")).strip()),
                raw_memo=str(t.get("memo", "")).strip(),
                amount=as_int(t.get("amount"), f"第 {i} 筆 amount"),
                balance_after=None
                if t.get("balance_after") is None
                else as_int(t.get("balance_after"), f"第 {i} 筆 balance_after"),
            )
            if not tx.summary:
                raise ValueError(f"第 {i} 筆 summary 是空的")
            if tx.amount == 0:
                raise ValueError(f"第 {i} 筆金額是 0")
            if tx.tx_date.strftime("%Y-%m") != st.month:
                raise ValueError(f"第 {i} 筆日期 {tx.tx_date} 不在 {st.month}")
            flow, kind = t.get("flow"), t.get("kind")
            if flow is not None or kind is not None:
                if KIND_FLOW.get(str(kind)) != flow:
                    raise ValueError(f"第 {i} 筆 flow/kind 組合不合法：{flow}/{kind}")
                tx.flow, tx.kind = str(flow), str(kind)
            st.txs.append(tx)
    except (ValueError, TypeError) as e:
        st.errors.append(f"格式錯誤：{e}")
    return st


def verify(st: Statement) -> None:
    """期初＋存入−支出＝期末；有印餘額的列也逐筆核對。"""
    running = st.opening
    first_gap = ""
    for tx in st.txs:
        running += tx.amount
        if (
            not first_gap
            and tx.balance_after is not None
            and tx.balance_after != running
        ):
            first_gap = (
                f"第 {tx.seq} 筆後餘額算出 {running:,}，對帳單印 {tx.balance_after:,}"
            )
    if first_gap:
        st.errors.append(first_gap)
    deposits = sum(t.amount for t in st.txs if t.amount > 0)
    withdrawals = -sum(t.amount for t in st.txs if t.amount < 0)
    if running != st.closing:
        st.errors.append(
            f"期初 {st.opening:,}＋存入 {deposits:,}−支出 {withdrawals:,}＝{running:,}，對帳單期末 {st.closing:,}"
        )


def classify_by_rule(tx: Tx) -> tuple[str, str]:
    s = norm(tx.summary)
    if "薪資" in s:
        return "income", "salary"
    if "利息" in s:
        return "income", "interest"
    if "回饋" in s:
        return "income", "cashback"
    if "繳稅費" in s or "繳費" in s:
        return "expense", "bills"
    if "手續費" in s:
        return "expense", "fee"
    if "信用卡" in s:
        return "transfer", "card_payment"
    if "電支轉" in s or "連加" in tx.raw_memo:
        return "transfer", "own"
    if tx.amount > 0 and OWN_UNTRACKED_BANKS.search(tx.raw_memo):
        return "transfer", "own"
    return "unknown", "unknown"


def classify(statements: list[Statement]) -> None:
    """先套規則，再把不同帳戶間金額相反的 unknown 配成自己帳戶互轉。"""
    for st in statements:
        for tx in st.txs:
            if not tx.flow:
                tx.flow, tx.kind = classify_by_rule(tx)
    pool = [(st, tx) for st in statements for tx in st.txs if tx.flow == "unknown"]
    for st, tx in pool:
        if tx.flow != "unknown":
            continue
        best: tuple[int, Tx] | None = None
        for other_st, other in pool:
            if other_st is st or other.flow != "unknown" or other.amount != -tx.amount:
                continue
            gap = abs((other.tx_date - tx.tx_date).days)
            if gap <= MATCH_DAYS and (best is None or gap < best[0]):
                best = (gap, other)
        if best:
            tx.flow, tx.kind = "transfer", "own"
            best[1].flow, best[1].kind = "transfer", "own"


@dataclass
class Balance:
    institution: str
    account: str
    kind: str
    as_of: date
    balance: int


def parse_balance(raw: dict) -> Balance:
    inst = str(raw.get("institution", ""))
    if inst not in BALANCE_INSTITUTIONS:
        raise ValueError(f"機構代號 {inst!r} 不合法")
    kind = str(raw.get("kind", ""))
    if kind not in BALANCE_KINDS:
        raise ValueError(f"kind {kind!r} 要是 {', '.join(BALANCE_KINDS)}")
    account = mask(str(raw.get("account", "")).strip())
    if not account:
        raise ValueError("account 是空的")
    balance = as_int(raw.get("balance"), "balance")
    if kind == "loan" and balance < 0:
        raise ValueError("貸款餘額要存正數")
    return Balance(
        inst, account, kind, date.fromisoformat(str(raw.get("as_of"))), balance
    )


def round_ntd(value: Decimal) -> int:
    return int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def parse_holding(raw: dict) -> Balance:
    """庫存股數×收盤價，加上未交割款，得到一筆 securities 餘額。"""
    positions = raw.get("positions") or []
    if not positions:
        raise ValueError("positions 是空的")
    total = as_int(raw.get("unsettled", 0), "unsettled")
    for pos in positions:
        code = str(pos.get("code", "")).strip()
        shares = as_int(pos.get("shares"), f"{code} shares")
        close = Decimal(str(pos.get("close")))
        if not code or shares <= 0 or not close.is_finite() or close <= 0:
            raise ValueError(f"{code or '（沒有代號）'} 的股數與收盤價都要大於 0")
        total += round_ntd(shares * close)
    return parse_balance({**raw, "kind": "securities", "balance": total})


def payments_due(first: date, as_of: date) -> int:
    """到 as_of 為止已到期的期數；繳款日超過當月天數就算月底。"""
    months = (as_of.year - first.year) * 12 + as_of.month - first.month
    if months < 0:
        return 0
    due_day = min(first.day, calendar.monthrange(as_of.year, as_of.month)[1])
    return months + (1 if as_of.day >= due_day else 0)


def parse_loan(raw: dict) -> Balance:
    """本息平均攤還，算 as_of 當天的剩餘本金。"""
    principal = as_int(raw.get("principal"), "principal")
    months = as_int(raw.get("months"), "months")
    rate = Decimal(str(raw.get("annual_rate"))) / 1200
    if principal <= 0 or months <= 0 or rate < 0:
        raise ValueError("principal、months 要大於 0，annual_rate 不能是負的")
    paid = min(
        payments_due(
            date.fromisoformat(str(raw.get("first_payment"))),
            date.fromisoformat(str(raw.get("as_of"))),
        ),
        months,
    )
    if rate == 0:
        left = Decimal(principal) * (months - paid) / months
    else:
        growth = (1 + rate) ** paid
        payment = principal * rate / (1 - (1 + rate) ** -months)
        left = principal * growth - payment * (growth - 1) / rate
    return parse_balance({**raw, "kind": "loan", "balance": max(0, round_ntd(left))})


def q(value: object) -> str:
    if value is None:
        return "null"
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def build_sql(statements: list[Statement], balances: list[Balance]) -> str:
    parts: list[str] = []
    rows = [
        "("
        + ", ".join(
            q(v)
            for v in (
                st.institution,
                st.account,
                f"{st.month}-01",
                tx.seq,
                tx.tx_date.isoformat(),
                tx.tx_time,
                tx.summary,
                tx.memo,
                tx.amount,
                tx.balance_after,
                tx.flow,
                tx.kind,
            )
        )
        + ")"
        for st in statements
        for tx in st.txs
    ]
    if rows:
        parts.append(
            "with ins as (\n  insert into public.dating_map_bank_tx "
            "(institution, account, statement_month, seq, tx_date, tx_time, summary, memo, amount, balance_after, flow, kind) values\n  "
            + ",\n  ".join(rows)
            + "\n  on conflict (institution, account, statement_month, seq) do nothing\n  returning id\n)\n"
            "select 'dating_map_bank_tx' as table_name, count(*) as inserted from ins;"
        )
    brows = [
        f"({q(b.institution)}, {q(b.account)}, {q(b.kind)}, {q(b.as_of.isoformat())}, {b.balance})"
        for b in balances
    ]
    if brows:
        parts.append(
            "with ins as (\n  insert into public.dating_map_bank_balances (institution, account, kind, as_of, balance) values\n  "
            + ",\n  ".join(brows)
            + "\n  on conflict (institution, account, as_of) do nothing\n  returning id\n)\n"
            "select 'dating_map_bank_balances' as table_name, count(*) as inserted from ins;"
        )
    return "\n\n".join(parts) + "\n"


def cmd_check(args: argparse.Namespace) -> int:
    data = json.loads(Path(args.json).read_text(encoding="utf-8"))
    statements = [parse_statement(raw) for raw in data.get("statements") or []]
    seen: set[tuple[str, str, str]] = set()
    for st in statements:
        key = (st.institution, st.account, st.month)
        if key in seen:
            st.errors.append("同一帳戶同一期出現兩次")
        seen.add(key)
        if not st.errors:
            verify(st)
    ok = [st for st in statements if not st.errors]
    classify(ok)

    balances: list[Balance] = []
    bad_balances: list[str] = []
    for key, label, parse in (
        ("balances", "餘額", parse_balance),
        ("holdings", "庫存", parse_holding),
        ("loans", "貸款", parse_loan),
    ):
        for i, raw in enumerate(data.get(key) or [], start=1):
            try:
                balances.append(parse(raw))
            except (ValueError, TypeError, ArithmeticError) as e:
                bad_balances.append(f"⛔ {label}第 {i} 筆：{e}")

    print("## 各帳戶驗算")
    for st in statements:
        if st.errors:
            print(f"⛔ {st.name}：" + "；".join(st.errors) + "（這個帳戶這期不寫入）")
            continue
        totals: dict[str, int] = {}
        for tx in st.txs:
            totals[tx.flow] = totals.get(tx.flow, 0) + tx.amount
        detail = (
            "、".join(f"{k} {v:+,}" for k, v in sorted(totals.items())) or "沒有交易"
        )
        print(f"✅ {st.name}：{len(st.txs)} 筆，期末 {st.closing:,}（{detail}）")

    if ok:
        income = sum(t.amount for st in ok for t in st.txs if t.flow == "income")
        expense = -sum(t.amount for st in ok for t in st.txs if t.flow == "expense")
        print(
            f"\n## 合計（只算 ✅ 的帳戶）\n收入 {income:,}；刷卡以外的支出 {expense:,}"
        )
        unknown = [(st, t) for st in ok for t in st.txs if t.flow == "unknown"]
        if unknown:
            print(f"\n## ❓ 待確認 {len(unknown)} 筆（不算收入也不算支出）")
            for st, t in unknown:
                print(
                    f"- {t.tx_date} {LABEL[st.institution]} {t.summary} {t.memo} {t.amount:+,}"
                )

    print("\n## 月底餘額")
    for b in balances:
        print(f"- {LABEL[b.institution]} {b.account} {b.kind} {b.as_of} {b.balance:,}")
    for line in bad_balances:
        print(line)

    Path(args.out).write_text(build_sql(ok, balances), encoding="utf-8")
    print(
        f"\nSQL 已寫到 {args.out}（{sum(len(st.txs) for st in ok)} 筆交易、{len(balances)} 筆餘額）"
    )
    if statements and not ok:
        print("⛔ 所有帳戶都沒通過驗算", file=sys.stderr)
        return 2
    return 0


def fetch_json(url: str, params: dict[str, str]) -> dict:
    req = urllib.request.Request(
        f"{url}?{urllib.parse.urlencode(params)}", headers={"User-Agent": "Mozilla/5.0"}
    )
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.load(res)


def closing_price(code: str, on: date) -> tuple[date, str] | None:
    """該月不晚於 on 的最後一個收盤價；證交所查無再查櫃買中心。"""
    month = on.replace(day=1)
    twse = fetch_json(
        "https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY",
        {"date": f"{month:%Y%m%d}", "stockNo": code, "response": "json"},
    )
    rows = twse.get("data") or []
    if not rows:
        tpex = fetch_json(
            "https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock",
            {"code": code, "date": f"{month:%Y/%m/%d}", "response": "json"},
        )
        rows = (tpex.get("tables") or [{}])[0].get("data") or []
    found: tuple[date, str] | None = None
    for row in rows:
        y, m, d = (int(x) for x in re.findall(r"\d+", row[0])[:3])
        day, close = date(y + 1911, m, d), row[6].replace(",", "")
        if day <= on and re.fullmatch(r"\d+(\.\d+)?", close):  # 沒成交的日子是 "--"
            found = (day, close)
    return found


def cmd_price(args: argparse.Namespace) -> int:
    on = date.fromisoformat(args.date)
    missing: list[str] = []
    for i, code in enumerate(args.codes):
        if i:
            time.sleep(3)  # 證交所限制查詢頻率
        try:
            hit = closing_price(code, on)
        except (OSError, ValueError) as e:
            print(f"{code} 查詢失敗：{e}", file=sys.stderr)
            hit = None
        if hit:
            print(
                json.dumps(
                    {"code": code, "date": hit[0].isoformat(), "close": float(hit[1])}
                )
            )
        else:
            missing.append(code)
    if missing:
        print(f"⛔ 查不到收盤價：{'、'.join(missing)}", file=sys.stderr)
        return 1
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="cmd", required=True)
    ex = sub.add_parser("extract", help="解密對帳單並印出文字")
    ex.add_argument("pdf")
    ex.add_argument("--bank", required=True, choices=BALANCE_INSTITUTIONS)
    ex.add_argument("--png", help="另存每頁圖片的資料夾（放 repo 外面）")
    ck = sub.add_parser("check", help="驗算整理好的 JSON 並產生寫入 SQL")
    ck.add_argument("json")
    ck.add_argument("--out", required=True)
    pr = sub.add_parser("price", help="查股票收盤價")
    pr.add_argument("codes", nargs="+")
    pr.add_argument(
        "--date", required=True, help="YYYY-MM-DD，取該月不晚於這天的最後收盤價"
    )
    args = parser.parse_args()
    return {"extract": cmd_extract, "check": cmd_check, "price": cmd_price}[args.cmd](
        args
    )


if __name__ == "__main__":
    sys.exit(main())

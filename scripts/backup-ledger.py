# /// script
# requires-python = ">=3.10"
# ///
"""把破關地圖的公帳整份備份到本機（repo 是公開的，備份檔不能 commit）。

    uv run scripts/backup-ledger.py                 # 存到 ledger-backups/（已 gitignore）
    uv run scripts/backup-ledger.py --out D:/OneDrive/公帳備份

    uv run scripts/backup-ledger.py --all           # 所有讀得到的表，存到 D:/adventure-map-backups/日期-時間/

--all 每張表一個 JSON，另有 manifest.json 記筆數，並附上 repo 的 schema.sql、cron.sql；
讀不到的表（UNREADABLE）也列在裡面。
新增資料表時要補進 ALL_TABLES。還原用 scripts/restore-backup.py。

不加 --all 時輸出兩個檔，檔名帶日期，同一天重跑會覆蓋：
    公帳-YYYYMMDD.json  流水、分類、餘額核對點、改帳紀錄四張表的原始資料（要還原時用）
    公帳-YYYYMMDD.csv   流水，Excel 直接開

要在 .env 設 DATING_MAP_PASSPHRASE。想每月自動跑，用 Windows「工作排程器」排
`uv run scripts/backup-ledger.py --out <雲端硬碟資料夾>`，起始位置設成 repo 根目錄。
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import shutil
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "ledger-backups"
SQL_DIR = ROOT / "supabase" / "sql"
# 和 repo 不同顆硬碟；內容有公帳與行程，不能放進公開 repo
DEFAULT_ALL_OUT = Path("D:/adventure-map-backups")

# 與 layouts/adventure-map/list.html 相同的 publishable key，設計上可公開
SUPABASE_URL = "https://ugjqncbaaeghujjpkvnv.supabase.co"
SUPABASE_KEY = "sb_publishable_9ollFNeSr2qtQy_B1RVUig_aFuGWpk-"
PAGE = 1000

# 表名 → 排序欄位
TABLES = {
    "dating_map_ledger": "id",
    "dating_map_ledger_categories": "sort_order",
    "dating_map_ledger_balances": "id",
    "dating_map_ledger_history": "id",
}

# --all 用：表名（省略 dating_map_）→ 主鍵。分頁要照唯一的欄位排，才不會漏或重複
ALL_TABLES = {
    **dict.fromkeys(
        [
            "achievements",
            "bank_balances",
            "bank_tx",
            "event_signals",
            "events",
            "feast_shops",
            "food_awards",
            "food_list_cache",
            "food_shops",
            "google_saved",
            "guide_articles",
            "guide_stops",
            "guides",
            "job_alerts",
            "job_runs",
            "ledger",
            "ledger_balances",
            "ledger_history",
            "occasions",
            "outing_log",
            "personal_spend",
            "photos",
            "places",
            "rain_checks",
            "rain_swaps",
            "taste_votes",
            "threads_posts",
            "vitals",
            "votes",
        ],
        "id",
    ),
    "achievement_places": "achievement_id,place_id",
    "categories": "key",
    "county_stamps": "county",
    "docs": "slug",
    "event_taste_cache": "kind,key",
    "feast_reactions": "shop_key,person",
    "food_shop_google": "shop_id",
    "guide_stories": "guide_id",
    "job_expectations": "job",
    "ledger_categories": "key",
    "night_checks": "target_date,plan_key",
    "outing_visits": "log_id,place_id",
    "place_stories": "place_id",
    "rain_keeps": "target_date,plan_key",
    "settings": "key",
    "sync": "tbl",
}

# 進站密碼刻意讀不到的表，這支腳本備份不了
UNREADABLE = [
    "food_dirty",
    "guide_shares",
    "line_food_state",
    "line_saves",
    "maps_usage",
    "outing_matches",
    "reminder_phrases",
    "reminder_runs",
    "reminders",
    "secret",
]

CSV_FIELDS = [
    "id",
    "spent_on",
    "kind",
    "category",
    "amount",
    "orig_currency",
    "orig_amount",
    "method",
    "paid_by",
    "note",
    "place_id",
    "trip_slug",
    "checked",
    "created_by",
    "created_at",
]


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


def check_passphrase(passphrase: str) -> bool:
    """密碼錯時 RLS 只會回空陣列，備份出來是空的卻看不出來，所以先驗一次。"""
    req = urllib.request.Request(
        f"{SUPABASE_URL}/rest/v1/rpc/dating_map_check_passphrase",
        data=json.dumps({"p_passphrase": passphrase}).encode(),
        headers={"apikey": SUPABASE_KEY, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=15) as res:
        return json.load(res) is True


def fetch_all(passphrase: str, table: str, order: str) -> list[dict]:
    """分頁讀完整張表（PostgREST 單次上限 1000 筆）；讀的途中有人增刪、筆數對不上就重讀。"""
    for _ in range(3):
        rows: list[dict] = []
        while True:
            sort = ",".join(f"{col}.asc" for col in order.split(","))
            qs = urllib.parse.urlencode({"select": "*", "order": sort, "limit": PAGE, "offset": len(rows)})
            req = urllib.request.Request(
                f"{SUPABASE_URL}/rest/v1/{table}?{qs}",
                headers={"apikey": SUPABASE_KEY, "x-dating-map-pass": passphrase, "Prefer": "count=exact"},
            )
            with urllib.request.urlopen(req, timeout=30) as res:
                page = json.load(res)
                total = int(res.headers["Content-Range"].rpartition("/")[2])
            rows.extend(page)
            if len(page) < PAGE:
                break
        if len(rows) == total:
            return rows
    raise RuntimeError(f"{table} 讀了三次筆數都對不上（讀到 {len(rows)}、應有 {total}），沒有寫入備份")


def unlisted_tables() -> set[str]:
    """schema.sql 有、但這支腳本沒列到的表。"""
    schema = (SQL_DIR / "schema.sql").read_text(encoding="utf-8")
    known = {f"dating_map_{t}" for t in [*ALL_TABLES, *UNREADABLE]}
    return set(re.findall(r"^create table public\.(\w+)", schema, re.MULTILINE)) - known


def emptied_tables(out: Path, rows: dict[str, int]) -> list[str]:
    """上次備份有資料、這次變 0 筆的表：可能是讀取權限壞了，RLS 不會報錯。"""
    previous = sorted(out.glob("*/manifest.json"))
    if not previous:
        return []
    before = json.loads(previous[-1].read_text(encoding="utf-8"))["rows"]
    return [t for t, count in rows.items() if count == 0 and before.get(t)]


def backup_all(passphrase: str, out: Path) -> int:
    """備份所有讀得到的表；每次一個新資料夾，不覆蓋舊備份。"""
    if out.resolve().is_relative_to(ROOT) and not out.resolve().is_relative_to(DEFAULT_OUT):
        print("✗ repo 是公開的，備份不能放在裡面")
        return 1
    if missing := unlisted_tables():
        print(f"✗ 這些表還沒加進 ALL_TABLES 或 UNREADABLE：{'、'.join(sorted(missing))}")
        return 1
    with ThreadPoolExecutor(4) as pool:
        fetched = pool.map(lambda item: fetch_all(passphrase, f"dating_map_{item[0]}", item[1]), ALL_TABLES.items())
        data = {f"dating_map_{t}": rows for t, rows in zip(ALL_TABLES, fetched, strict=True)}
    if not data["dating_map_places"] or not data["dating_map_ledger"]:
        print("✗ 地點或流水是空的，沒有寫入備份（密碼或權限可能有問題）")
        return 1

    counts = {table: len(rows) for table, rows in data.items()}
    emptied = emptied_tables(out, counts)
    now = datetime.now()
    folder = out / now.strftime("%Y%m%d-%H%M%S")
    # 全部寫完才改成正式名稱，中斷時不會留下看起來完整的備份
    partial = folder.with_suffix(".partial")
    partial.mkdir(parents=True)
    for table, rows in data.items():
        (partial / f"{table}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    for name in ("schema.sql", "cron.sql"):
        shutil.copy(SQL_DIR / name, partial / name)
    manifest = {
        "backed_up_at": now.isoformat(timespec="seconds"),
        "rows": counts,
        "not_included": [f"dating_map_{t}" for t in UNREADABLE],
    }
    (partial / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    partial.rename(folder)
    print(f"✓ 已備份 {len(data)} 張表、{sum(counts.values())} 筆到 {folder}；未包含 {len(UNREADABLE)} 張鎖住的表")
    if emptied:
        print(f"✗ 上次有資料、這次是 0 筆，請確認讀取權限：{'、'.join(emptied)}")
        return 1
    return 0


def main() -> int:
    """備份公帳四張表，或加 --all 備份所有讀得到的表。"""
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--all", action="store_true", help="備份所有讀得到的表")
    parser.add_argument("--out", type=Path, help=f"備份資料夾（預設 ledger-backups/；--all 是 {DEFAULT_ALL_OUT}）")
    args = parser.parse_args()

    passphrase = load_passphrase()
    if not passphrase:
        print("✗ 請在 .env 設 DATING_MAP_PASSPHRASE=<破關地圖密碼>")
        return 1
    if not check_passphrase(passphrase):
        print("✗ .env 的 DATING_MAP_PASSPHRASE 不對")
        return 1
    if args.all:
        return backup_all(passphrase, args.out or DEFAULT_ALL_OUT)

    out = args.out or DEFAULT_OUT
    data = {table: fetch_all(passphrase, table, order) for table, order in TABLES.items()}
    if not data["dating_map_ledger"]:
        print("✗ 流水是空的，沒有寫入備份（密碼或權限可能有問題）")
        return 1

    out.mkdir(parents=True, exist_ok=True)
    stamp = date.today().strftime("%Y%m%d")
    json_path = out / f"公帳-{stamp}.json"
    json_path.write_text(
        json.dumps({"backed_up_on": date.today().isoformat(), **data}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )
    csv_path = out / f"公帳-{stamp}.csv"
    # utf-8-sig：Excel 才會用 UTF-8 開
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_FIELDS, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(data["dating_map_ledger"])

    counts = "、".join(f"{t.removeprefix('dating_map_')} {len(rows)} 筆" for t, rows in data.items())
    print(f"✓ 已備份到 {out}（{counts}）")
    return 0


if __name__ == "__main__":
    sys.exit(main())

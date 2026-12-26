# /// script
# requires-python = ">=3.10"
# dependencies = ["psycopg[binary]>=3.2"]
# ///
"""把 backup-ledger.py --all 的備份還原到一個空的 Postgres，並逐筆核對內容。

    uv run scripts/restore-backup.py D:/adventure-map-backups/20261226 --db postgresql://…

目標資料庫的 public 已經有任何資料表時會拒絕執行，不會動到正式資料。
備份不含的東西要自己補：manifest.json 的 not_included（含進站密碼）、vault 密鑰、cron.sql 定時工作。
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import psycopg
from psycopg import sql

SCHEMA = Path(__file__).resolve().parent.parent / "supabase" / "sql" / "schema.sql"
# 一般 Postgres 沒有的 Supabase 擴充套件；--plain 測試還原時略過
SUPABASE_ONLY = re.compile(
    r"^create extension .*\b(pg_net|pg_cron|supabase_vault|pg_stat_statements)\b.*$", re.MULTILINE
)
PLAIN_SETUP = """
do $$ begin
  create role anon; create role authenticated; create role service_role bypassrls;
exception when duplicate_object then null; end $$;
create schema extensions; create schema vault;
create view vault.decrypted_secrets as select ''::text as name, ''::text as decrypted_secret where false;
create publication supabase_realtime;
"""


def load_table(cur: psycopg.Cursor, table: str, rows: list[dict]) -> list[str]:
    """寫入一張表，回傳與備份不同的地方。"""
    cur.execute(
        "select attname from pg_attribute where attrelid = %s::regclass and attnum > 0"
        " and not attisdropped and attgenerated = ''",
        (table,),
    )
    writable = [name for (name,) in cur.fetchall()]
    name, cols = sql.Identifier(table), sql.SQL(",").join(map(sql.Identifier, writable))
    cur.execute(
        sql.SQL(
            "insert into {t} ({c}) overriding system value select {c} from json_populate_recordset(null::{t}, %s::json)"
        ).format(t=name, c=cols),
        (json.dumps(rows),),
    )
    cur.execute(sql.SQL("select to_json(t) from {} t").format(name))
    key = lambda row: json.dumps(row, sort_keys=True, ensure_ascii=False)
    restored = sorted(key(row) for (row,) in cur.fetchall())
    if restored == sorted(map(key, rows)):
        return []
    return [f"{table} 內容與備份不同（備份 {len(rows)} 筆、還原 {len(restored)} 筆）"]


def fix_identities(cur: psycopg.Cursor) -> None:
    """序列接到最大的 id 之後，不然新增資料會撞號。"""
    cur.execute(
        "select attrelid::regclass::text, attname from pg_attribute a join pg_class c on c.oid = a.attrelid"
        " where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and attnum > 0"
        " and not attisdropped and pg_get_serial_sequence(attrelid::regclass::text, attname) is not null"
    )
    for table, col in cur.fetchall():
        cur.execute(
            sql.SQL(
                "select setval(pg_get_serial_sequence(%s, %s), max({c})) from {t} having max({c}) is not null"
            ).format(c=sql.Identifier(col), t=sql.Identifier(table)),
            (table, col),
        )


def check_foreign_keys(cur: psycopg.Cursor) -> list[str]:
    """寫入時關掉了外鍵檢查，這裡重建一次，讓資料庫重新檢查。"""
    cur.execute(
        "select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint"
        " where contype = 'f' and connamespace = 'public'::regnamespace"
    )
    problems = []
    for table, name, definition in cur.fetchall():
        try:
            with cur.connection.transaction():
                cur.execute(
                    sql.SQL("alter table {t} drop constraint {n}, add constraint {n} {d}").format(
                        t=sql.Identifier(table), n=sql.Identifier(name), d=sql.SQL(definition)
                    )
                )
        except psycopg.errors.ForeignKeyViolation as exc:
            problems.append(f"{table}.{name}：{exc.diag.message_detail}")
    return problems


def main() -> int:
    """還原並核對；有任何不符就全部取消。"""
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", type=Path, help="備份資料夾（裡面有 manifest.json）")
    parser.add_argument("--db", required=True, help="目標資料庫連線字串，必須是空的")
    parser.add_argument("--schema", type=Path, help="結構檔（預設用備份資料夾裡的，沒有就用 repo 的）")
    parser.add_argument("--plain", action="store_true", help="目標是一般 Postgres（測試還原），不是 Supabase")
    args = parser.parse_args()

    manifest = json.loads((args.folder / "manifest.json").read_text(encoding="utf-8"))
    bundled = args.folder / "schema.sql"
    schema = (args.schema or (bundled if bundled.exists() else SCHEMA)).read_text(encoding="utf-8")
    if args.plain:
        schema = PLAIN_SETUP + SUPABASE_ONLY.sub("", schema)

    with psycopg.connect(args.db) as conn, conn.cursor() as cur:
        cur.execute("select count(*) from pg_tables where schemaname = 'public'")
        if cur.fetchone()[0]:
            print(f"✗ {conn.info.host} 的 {conn.info.dbname} 已經有資料表，拒絕執行")
            return 1
        cur.execute(schema)
        cur.execute(
            "set search_path = public, extensions; set timezone = 'UTC'; set session_replication_role = replica"
        )
        problems = []
        for table, count in manifest["rows"].items():
            rows = json.loads((args.folder / f"{table}.json").read_text(encoding="utf-8"))
            if len(rows) != count:
                problems.append(f"{table}.json 有 {len(rows)} 筆，manifest 寫 {count} 筆")
            problems += load_table(cur, table, rows)
        cur.execute("set session_replication_role = origin")
        fix_identities(cur)
        problems += check_foreign_keys(cur)
        if problems:
            conn.rollback()
            print("✗ 還原結果有問題，已全部取消：\n  " + "\n  ".join(problems))
            return 1
    print(f"✓ 還原 {len(manifest['rows'])} 張表、{sum(manifest['rows'].values())} 筆，逐筆內容與外鍵都相符")
    print("  還要自己補：vault 的 line_reminder_key、cron.sql，以及這些空表（dating_map_secret 沒補就不能登入）：")
    print("  " + "、".join(manifest["not_included"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())

# /// script
# requires-python = ">=3.10"
# ///
"""把回憶照片備份到本機，只下載還沒有的（repo 是公開的，備份不能 commit）。

    uv run scripts/backup-photos.py                 # 存到 photo-backups/（已 gitignore）
    uv run scripts/backup-photos.py --out D:/OneDrive/照片備份

輸出：
    <uuid>.jpg、<uuid>.thumb.jpg   檔名跟 R2 上的物件相同，要還原時直接放回去
    照片紀錄-YYYYMMDD.json          當天全部紀錄（掛在哪、說明、誰上傳），同一天重跑會覆蓋

本機檔案永遠不刪，網站上刪掉的照片這裡還在。有任何一個檔案抓不到就回傳 1，下次執行會補抓。
要在 .env 設 DATING_MAP_PASSPHRASE。
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path

from photo_store import ROOT, PhotoStore, PhotoStoreError, Store

DEFAULT_OUT = ROOT / "photo-backups"


def write_whole(path: Path, data: bytes) -> None:
    """先寫暫存檔再改名：中途斷掉不會留下半個檔案，讓下次以為已經備份過。"""
    part = path.with_name(path.name + ".part")
    part.write_bytes(data)
    part.replace(path)


def run(store: Store, out: Path, stamp: str) -> int:
    """備份到 out；stamp 是紀錄檔的日期。全部成功回 0。"""
    out.mkdir(parents=True, exist_ok=True)
    records = store.records()
    write_whole(out / f"照片紀錄-{stamp}.json", json.dumps(records, ensure_ascii=False, indent=2).encode())

    names = [f"{r['object_key']}{suffix}" for r in records for suffix in (".jpg", ".thumb.jpg")]
    missing = [name for name in names if not (out / name).exists()]
    failed = 0
    for name in missing:
        try:
            write_whole(out / name, store.download(name))
        except (PhotoStoreError, OSError) as err:
            print(f"  ✗ {name}：{err}")
            failed += 1
    print(f"照片紀錄 {len(records)} 筆；這次下載 {len(missing) - failed} 個檔案，失敗 {failed} 個 → {out}")
    return 1 if failed else 0


def main() -> int:
    # Windows 終端預設 cp950，印 ✗ 會 UnicodeEncodeError
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="備份回憶照片到本機")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="備份資料夾")
    args = parser.parse_args()
    try:
        return run(PhotoStore.from_env(), args.out, f"{date.today():%Y%m%d}")
    except (PhotoStoreError, OSError) as err:
        print(f"✗ 備份失敗：{err}")
        return 1


if __name__ == "__main__":
    sys.exit(main())

# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10"]
# ///
"""一次性：把 repo 裡的舊照片（static/adventure-map/photos/）複製到 R2，並逐張核對。

    uv run scripts/migrate-photos.py

只複製、不刪 repo 檔案。可以重跑：搬過的不再上傳，只重新下載核對。
核對雜湊、掛在哪、說明，全部一致才回傳 0。
"""

from __future__ import annotations

import hashlib
import io
import re
import sys
from pathlib import Path

from photo_store import (
    ROOT,
    EncodedImage,
    PhotoStore,
    PhotoStoreError,
    Store,
    Target,
    Upload,
    stable_id,
    strip_metadata,
)
from PIL import Image

PHOTO_ROOT = ROOT / "static" / "adventure-map" / "photos"


def read_captions(folder: Path) -> dict[str, str]:
    """captions.txt：每行「檔名 說明」，只有檔名代表沒說明。"""
    path = folder / "captions.txt"
    if not path.exists():
        return {}
    pairs = (line.strip().partition(" ") for line in path.read_text(encoding="utf-8-sig").splitlines())
    return {name: caption.strip() for name, _, caption in pairs if name}


def collect(root: Path) -> list[Upload]:
    """依資料夾、檔名排序，搬過去的順序就跟原本一樣。"""
    uploads: list[Upload] = []
    folders = sorted(p for p in root.iterdir() if p.is_dir() and re.fullmatch(r"(ach-)?\d+", p.name))
    for folder in folders:
        captions = read_captions(folder)
        for path in sorted(p for p in folder.glob("*.jpg") if not p.name.endswith(".thumb.jpg")):
            full = strip_metadata(path.read_bytes())
            thumb = strip_metadata(path.with_name(f"{path.stem}.thumb.jpg").read_bytes())
            with Image.open(io.BytesIO(full)) as img:
                width, height = img.size
            legacy_path = f"{folder.name}/{path.name}"
            uploads.append(
                Upload(
                    id=stable_id("legacy", legacy_path),
                    target=Target.from_key(folder.name),
                    image=EncodedImage(full, thumb, width, height),
                    caption=captions.get(path.name, ""),
                    legacy_path=legacy_path,
                )
            )
    return uploads


def differences(store: Store, upload: Upload, row: dict) -> list[str]:
    """下載回來跟本機比，回傳不一致的項目。"""
    wrong = []
    for name, local in ((f"{upload.id}.jpg", upload.image.full), (f"{upload.id}.thumb.jpg", upload.image.thumb)):
        if hashlib.sha256(store.download(name)).digest() != hashlib.sha256(local).digest():
            wrong.append("縮圖內容" if "thumb" in name else "照片內容")
    if (row["target_kind"], row["target_id"]) != (upload.target.kind, upload.target.id):
        wrong.append("掛的地方")
    if row["caption"] != upload.caption:
        wrong.append("說明")
    if row["deleted_at"]:
        wrong.append("在垃圾桶裡")
    return wrong


def run(store: Store, root: Path) -> int:
    uploads = collect(root)
    done = {r["legacy_path"]: r for r in store.records() if r.get("legacy_path")}
    failed = 0
    for upload in uploads:
        path = upload.legacy_path or ""
        try:
            fresh = path not in done
            row = store.upload(upload) if fresh else done[path]
            wrong = differences(store, upload, row)
        except PhotoStoreError as err:
            print(f"  ✗ {path}：{err}")
            failed += 1
            continue
        if wrong:
            print(f"  ✗ {path}：不一致：{'、'.join(wrong)}")
            failed += 1
        else:
            print(f"  ✓ {path}（{'剛搬好' if fresh else '之前搬過'}）{upload.caption}")
    print(f"共 {len(uploads)} 張，{len(uploads) - failed} 張核對一致，{failed} 張有問題")
    return 1 if failed else 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        return run(PhotoStore.from_env(), PHOTO_ROOT)
    except (PhotoStoreError, OSError) as err:
        print(f"✗ 搬移失敗：{err}")
        return 1


if __name__ == "__main__":
    sys.exit(main())

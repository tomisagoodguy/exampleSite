# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10", "pillow-heif>=0.16"]
# ///
"""把電腦裡的手機照片上傳到破關地圖（跟網頁上的「📷 加照片」存到同一個地方）。

平常用法（收件匣）：照片丟進 photos-inbox/<地點名稱>/，然後
    uv run scripts/add-photos.py
資料夾名稱用地點名稱就好；同名地點有好幾個時改成「361 小油坑」直接指定 id。
要直接掛在成就上（沒有對應地點）就用「ach-18 奇美博物館」，數字是成就 id。
說明寫在同資料夾的 說明.txt，每行「原檔名 說明」，例如「IMG_1234.HEIC 霧太大」。
整個資料夾都成功後，原圖移到 photos-inbox/_done/（不會刪除，也不會進 git）；
有失敗就留在收件匣並寫 處理失敗.txt，直接重跑即可，已上傳的不會變兩張。

直接指定（不經收件匣）：
    uv run scripts/add-photos.py 361 a.heic b.jpg --caption "霧太大" --caption "硫磺味好重"

每張會縮成長邊 1600px 與 400px 兩個 JPEG，EXIF 全部去掉（包含 GPS）。上傳後立刻出現在網站，不用 commit。
要在 .env 設 DATING_MAP_PASSPHRASE。
"""

from __future__ import annotations

import argparse
import glob
import hashlib
import re
import shutil
import sys
from collections.abc import Callable
from pathlib import Path

from photo_store import (
    ROOT,
    PhotoStore,
    PhotoStoreError,
    Store,
    Target,
    Upload,
    encode_image,
    stable_id,
)
from pillow_heif import register_heif_opener

register_heif_opener()

INBOX = ROOT / "photos-inbox"
DONE_NAME = "_done"
INBOX_CAPTIONS = "說明.txt"
FAILURE_NOTE = "處理失敗.txt"
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"}


def add_photos(store: Store, key: int | str, sources: list[Path], captions: list[str]) -> list[str]:
    """逐張上傳到 key（地點 id 或 ach-<成就 id>），captions 依序對應；回傳失敗原因，空的代表全部成功。"""
    failures: list[str] = []
    for i, src in enumerate(sources):
        caption = captions[i] if i < len(captions) else ""
        try:
            # 編號由原檔內容與掛的地方決定：重跑不會重複，同一張掛兩個地方則是兩筆
            digest = hashlib.sha256(src.read_bytes()).hexdigest()
            row = store.upload(Upload(stable_id("inbox", str(key), digest), Target.from_key(key), encode_image(src), caption))
        except (PhotoStoreError, OSError) as err:
            print(f"  ✗ {src.name}：{err}")
            failures.append(f"{src.name}：{err}")
            continue
        note = "（之前傳過，現在在垃圾桶裡，要到網頁救回）" if row.get("deleted_at") else ""
        print(f"  ✓ {src.name} {caption}{note}")
    return failures


def parse_key(text: str) -> int | str:
    """命令列的資料夾代號：地點 id（361）或成就（ach-18）。"""
    if re.fullmatch(r"ach-\d+", text):
        return text
    if text.isdigit():
        return int(text)
    raise argparse.ArgumentTypeError("要是地點 id（361）或 ach-<成就 id>（ach-18）")


def resolve_place(store: PhotoStore, folder_name: str) -> int | str:
    """用名稱查地點 id；失敗時回傳原因文字。"""

    def query(name_filter: str) -> list[dict]:
        return store.select("dating_map_places", {"select": "id,name,area,status", "name": name_filter})

    hits = query(f"eq.{folder_name}") or query(f"ilike.*{folder_name}*")
    if len(hits) == 1:
        print(f"  → {hits[0]['name']}（id {hits[0]['id']}，{hits[0].get('area') or '無地區'}）")
        return int(hits[0]["id"])
    if not hits:
        return "資料庫找不到這個地點，請確認名稱，或先在破關地圖新增"
    lines = [f"  {h['id']} {h['name']}（{h.get('area') or '無地區'}）" for h in hits[:10]]
    return "符合的地點不只一個，把資料夾改名成「id 名稱」（例如「361 小油坑」）：\n" + "\n".join(lines)


def read_inbox_captions(folder: Path) -> dict[str, str]:
    """讀收件匣資料夾的 說明.txt：每行「原檔名 說明」。"""
    path = folder / INBOX_CAPTIONS
    if not path.exists():
        return {}
    result: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        name, _, caption = line.strip().partition(" ")
        if name and caption.strip():
            result[name.lower()] = caption.strip()
    return result


def unique_dest(path: Path) -> Path:
    """_done 裡已有同名資料夾時加上編號，避免覆蓋上次的原圖。"""
    candidate, i = path, 2
    while candidate.exists():
        candidate = path.with_name(f"{path.name} ({i})")
        i += 1
    return candidate


def run_inbox(store: Store, inbox: Path, resolve: Callable[[str], int | str]) -> int:
    """處理收件匣底下每個資料夾；resolve 把資料夾名稱變成地點 id，查不到回傳原因文字。"""
    inbox.mkdir(exist_ok=True)
    done = inbox / DONE_NAME
    folders = sorted((p for p in inbox.iterdir() if p.is_dir() and p != done), key=lambda p: p.name)
    if not folders:
        print(f"收件匣是空的：把照片放進 {inbox}\\<地點名稱>\\ 再執行一次")
        return 0

    failed = 0
    for folder in folders:
        images = sorted(p for p in folder.iterdir() if p.suffix.lower() in IMAGE_EXT)
        print(f"📁 {folder.name}（{len(images)} 張）")
        if not images:
            continue
        # 開頭是數字或 ach-數字就直接當 id，其餘用名稱查
        direct = re.match(r"^(ach-\d+|\d+)\b", folder.name)
        note = folder / FAILURE_NOTE
        try:
            key = direct.group(1) if direct else resolve(folder.name)
        except PhotoStoreError as err:
            key = str(err)
        if not direct and isinstance(key, str):
            print("  ✗ " + key)
            failures = [key]
        else:
            captions = read_inbox_captions(folder)
            failures = add_photos(store, key, images, [captions.get(p.name.lower(), "") for p in images])
        if failures:
            # 寫進資料夾裡，打開收件匣就看得到為什麼沒處理
            note.write_text("\n".join(failures) + "\n", encoding="utf-8")
            failed += 1
            continue
        note.unlink(missing_ok=True)
        done.mkdir(exist_ok=True)
        shutil.move(str(folder), str(unique_dest(done / folder.name)))

    print(f"處理完 {len(folders) - failed} 個資料夾" + (f"，⚠️ {failed} 個留在收件匣，修正後再執行一次" if failed else ""))
    return 1 if failed else 0


def expand(patterns: list[str]) -> list[Path]:
    """展開萬用字元（PowerShell 不會自己展開）。"""
    paths: list[Path] = []
    for pat in patterns:
        hits = sorted(glob.glob(pat)) or [pat]
        paths.extend(Path(h) for h in hits)
    return paths


def main() -> int:
    # Windows 終端預設 cp950，印 ✓ 會 UnicodeEncodeError
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="把照片上傳到破關地圖；不帶參數就處理 photos-inbox/")
    parser.add_argument("place_id", type=parse_key, nargs="?", help="地點 id，或 ach-<成就 id>")
    parser.add_argument("images", nargs="*", help="照片路徑，可用 *.jpg")
    parser.add_argument("--caption", action="append", default=[], help="依序對應每張照片的說明")
    args = parser.parse_args()
    if args.place_id is not None and not args.images:
        parser.error("指定地點 id 時要給照片路徑")
    sources = expand(args.images)
    missing = [p for p in sources if not p.is_file()]
    if missing:
        print("找不到檔案：" + "、".join(map(str, missing)), file=sys.stderr)
        return 1

    try:
        store = PhotoStore.from_env()
    except PhotoStoreError as err:
        print(f"✗ {err}", file=sys.stderr)
        return 1
    if args.place_id is None:
        return run_inbox(store, INBOX, lambda name: resolve_place(store, name))
    return 1 if add_photos(store, args.place_id, sources, args.caption) else 0


if __name__ == "__main__":
    sys.exit(main())

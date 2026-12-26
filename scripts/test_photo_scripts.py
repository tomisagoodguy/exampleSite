# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10", "pillow-heif>=0.16"]
# ///
"""照片備份、收件匣、搬移腳本的測試：uv run scripts/test_photo_scripts.py"""

from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import ModuleType

import photo_store
from PIL import Image


def load(name: str) -> ModuleType:
    """檔名有連字號，不能直接 import。"""
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), Path(__file__).with_name(f"{name}.py"))
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


backup = load("backup-photos")
inbox = load("add-photos")
migrate = load("migrate-photos")


def jpeg(size: tuple[int, int] = (60, 40), color: str = "red", exif: bool = False) -> bytes:
    out = io.BytesIO()
    extra = {}
    if exif:
        tags = Image.Exif()
        tags[0x010F] = "TestPhone"
        extra["exif"] = tags
    Image.new("RGB", size, color).save(out, "JPEG", **extra)
    return out.getvalue()


class FakeStore:
    """記憶體裡的 R2 與資料表；同一個 uuid 重送回傳原紀錄，跟正式的一樣。"""

    def __init__(self) -> None:
        self.rows: list[dict] = []
        self.files: dict[str, bytes] = {}
        self.downloads: list[str] = []
        self.uploads = 0
        self.fail: set[str] = set()

    def records(self) -> list[dict]:
        return list(self.rows)

    def download(self, name: str) -> bytes:
        self.downloads.append(name)
        if name in self.fail or name not in self.files:
            raise photo_store.PhotoStoreError("下載失敗")
        return self.files[name]

    def upload(self, upload: photo_store.Upload) -> dict:
        self.uploads += 1
        if upload.caption in self.fail:
            raise photo_store.PhotoStoreError("連線中斷")
        self.files[f"{upload.id}.jpg"] = upload.image.full
        self.files[f"{upload.id}.thumb.jpg"] = upload.image.thumb
        for row in self.rows:
            if row["object_key"] == upload.id:
                return row
        row = {
            "id": len(self.rows) + 1,
            "object_key": upload.id,
            "target_kind": upload.target.kind,
            "target_id": upload.target.id,
            "caption": upload.caption,
            "legacy_path": upload.legacy_path,
            "deleted_at": None,
        }
        self.rows.append(row)
        return row

    def seed(self, key: str) -> None:
        self.rows.append({"id": len(self.rows) + 1, "object_key": key, "deleted_at": None})
        self.files[f"{key}.jpg"] = jpeg()
        self.files[f"{key}.thumb.jpg"] = jpeg((10, 10))


class TempCase(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        self.store = FakeStore()
        quiet = contextlib.redirect_stdout(io.StringIO())
        self.out = quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)


class Backup(TempCase):
    def test_only_downloads_missing(self) -> None:
        for i in range(26):
            self.store.seed(f"k{i}")
        for i in range(24):
            for suffix in ("jpg", "thumb.jpg"):
                (self.dir / f"k{i}.{suffix}").write_bytes(b"\xff\xd8local")
        self.assertEqual(backup.run(self.store, self.dir, "20261226"), 0)
        self.assertEqual(sorted(self.store.downloads), ["k24.jpg", "k24.thumb.jpg", "k25.jpg", "k25.thumb.jpg"])
        self.assertEqual((self.dir / "k25.jpg").read_bytes(), self.store.files["k25.jpg"])
        saved = json.loads((self.dir / "照片紀錄-20261226.json").read_text(encoding="utf-8"))
        self.assertEqual(len(saved), 26)

    def test_never_deletes_local(self) -> None:
        self.store.seed("gone")
        self.assertEqual(backup.run(self.store, self.dir, "20261226"), 0)
        self.store.rows.clear()
        self.store.files.clear()
        self.assertEqual(backup.run(self.store, self.dir, "20270102"), 0)
        self.assertTrue((self.dir / "gone.jpg").exists())
        self.assertTrue((self.dir / "照片紀錄-20261226.json").exists())

    def test_failure_is_reported_and_retried(self) -> None:
        self.store.seed("a")
        self.store.seed("b")
        self.store.fail = {"a.jpg"}
        self.assertEqual(backup.run(self.store, self.dir, "20261226"), 1)
        self.assertEqual(sorted(p.name for p in self.dir.glob("*.jpg")), ["a.thumb.jpg", "b.jpg", "b.thumb.jpg"])
        self.assertEqual(list(self.dir.glob("*.part")), [], "失敗不能留下半個檔案")
        self.assertTrue((self.dir / "照片紀錄-20261226.json").exists())
        self.store.fail = set()
        self.store.downloads.clear()
        self.assertEqual(backup.run(self.store, self.dir, "20261226"), 0)
        self.assertEqual(self.store.downloads, ["a.jpg"])


class Inbox(TempCase):
    def folder(self, name: str, photos: dict[str, bytes], captions: str = "") -> Path:
        path = self.dir / name
        path.mkdir()
        for file, data in photos.items():
            (path / file).write_bytes(data)
        if captions:
            (path / "說明.txt").write_text(captions, encoding="utf-8")
        return path

    def run_inbox(self) -> int:
        return inbox.run_inbox(self.store, self.dir, lambda name: 361 if name == "小油坑" else "找不到這個地點")

    def test_uploads_and_moves_to_done(self) -> None:
        self.folder("小油坑", {"A.jpg": jpeg((4000, 3000), exif=True), "b.png": jpeg()}, "a.jpg 霧太大\n")
        self.folder("ach-18 奇美博物館", {"c.jpg": jpeg(color="blue")})
        self.assertEqual(self.run_inbox(), 0)
        self.assertEqual(
            [(r["target_kind"], r["target_id"], r["caption"]) for r in self.store.rows],
            [("achievement", 18, ""), ("place", 361, "霧太大"), ("place", 361, "")],
        )
        self.assertTrue((self.dir / "_done" / "小油坑" / "A.jpg").exists())
        self.assertFalse((self.dir / "小油坑").exists())
        for name, data in self.store.files.items():
            with Image.open(io.BytesIO(data)) as img:
                self.assertLessEqual(max(img.size), 400 if "thumb" in name else 1600)
                self.assertFalse(img.getexif())

    def test_partial_failure_then_rerun_has_no_duplicates(self) -> None:
        photos = {"1.jpg": jpeg(color="red"), "2.jpg": jpeg(color="green"), "3.jpg": jpeg(color="blue")}
        path = self.folder("小油坑", photos, "1.jpg 一\n2.jpg 二\n3.jpg 三\n")
        self.store.fail = {"二"}
        self.assertEqual(self.run_inbox(), 1)
        self.assertEqual([r["caption"] for r in self.store.rows], ["一", "三"], "一張失敗不影響其他張")
        self.assertIn("2.jpg", (path / "處理失敗.txt").read_text(encoding="utf-8"))
        self.assertIn("連線中斷", (path / "處理失敗.txt").read_text(encoding="utf-8"))
        self.store.fail = set()
        self.assertEqual(self.run_inbox(), 0)
        self.assertEqual(sorted(r["caption"] for r in self.store.rows), ["一", "三", "二"])
        self.assertFalse((self.dir / "_done" / "小油坑" / "處理失敗.txt").exists())

    def test_unknown_place_and_broken_file_stay(self) -> None:
        unknown = self.folder("不存在", {"1.jpg": jpeg()})
        broken = self.folder("小油坑", {"x.jpg": b"nope"})
        self.assertEqual(self.run_inbox(), 1)
        self.assertEqual(self.store.rows, [])
        self.assertTrue((unknown / "處理失敗.txt").exists())
        self.assertIn("x.jpg", (broken / "處理失敗.txt").read_text(encoding="utf-8"))

    def test_same_photo_in_two_places_is_two_records(self) -> None:
        self.folder("小油坑", {"1.jpg": jpeg()})
        self.folder("ach-18", {"1.jpg": jpeg()})
        self.assertEqual(self.run_inbox(), 0)
        self.assertEqual(len({r["object_key"] for r in self.store.rows}), 2)


class Migrate(TempCase):
    def setUp(self) -> None:
        super().setUp()
        for key, count in (("361", 2), ("ach-18", 1)):
            folder = self.dir / key
            folder.mkdir()
            for n in range(1, count + 1):
                (folder / f"{n:02d}.jpg").write_bytes(jpeg((60 + n, 40)))
                (folder / f"{n:02d}.thumb.jpg").write_bytes(jpeg((20 + n, 10)))
        (self.dir / "361" / "captions.txt").write_text("01.jpg 冒煙\n02.jpg\n", encoding="utf-8")

    def test_twice_is_still_one_each_and_bytes_match(self) -> None:
        self.assertEqual(migrate.run(self.store, self.dir), 0)
        self.assertEqual(migrate.run(self.store, self.dir), 0)
        self.assertEqual(
            [(r["legacy_path"], r["target_kind"], r["target_id"], r["caption"]) for r in self.store.rows],
            [("361/01.jpg", "place", 361, "冒煙"), ("361/02.jpg", "place", 361, ""), ("ach-18/01.jpg", "achievement", 18, "")],
        )
        self.assertEqual(self.store.uploads, 3, "已搬過的不再上傳")
        key = self.store.rows[0]["object_key"]
        self.assertEqual(self.store.files[f"{key}.jpg"], (self.dir / "361" / "01.jpg").read_bytes())

    def test_strips_exif_first(self) -> None:
        (self.dir / "ach-18" / "01.jpg").write_bytes(jpeg(exif=True))
        self.assertEqual(migrate.run(self.store, self.dir), 0)
        self.assertNotIn(b"Exif", self.store.files[f"{self.store.rows[-1]['object_key']}.jpg"])

    def test_corrupted_copy_is_reported(self) -> None:
        self.assertEqual(migrate.run(self.store, self.dir), 0)
        self.store.files[f"{self.store.rows[1]['object_key']}.thumb.jpg"] = b"\xff\xd8bad"
        self.assertEqual(migrate.run(self.store, self.dir), 1)

    def test_failed_upload_is_reported(self) -> None:
        self.store.fail = {"冒煙"}
        self.assertEqual(migrate.run(self.store, self.dir), 1)
        self.assertEqual(len(self.store.rows), 2)


class Encode(unittest.TestCase):
    def test_sizes(self) -> None:
        for source, full, thumb in (
            ((4000, 3000), (1600, 1200), (400, 300)),
            ((3000, 4000), (1200, 1600), (300, 400)),
            ((800, 600), (800, 600), (400, 300)),
            ((300, 200), (300, 200), (300, 200)),
        ):
            image = photo_store.encode_image(io.BytesIO(jpeg(source)))
            self.assertEqual((image.width, image.height), full)
            with Image.open(io.BytesIO(image.full)) as f, Image.open(io.BytesIO(image.thumb)) as t:
                self.assertEqual((f.size, t.size), (full, thumb))

    def test_taken_at_is_read_but_not_kept_in_file(self) -> None:
        for text, expected in (("2026:10:03 14:05:09", "2026-10-03T14:05:09"), ("0000:00:00 00:00:00", None)):
            tags = Image.Exif()
            tags.get_ifd(0x8769)[0x9003] = text
            out = io.BytesIO()
            Image.new("RGB", (60, 40)).save(out, "JPEG", exif=tags)
            image = photo_store.encode_image(out)
            self.assertEqual(image.taken_at, expected)
            self.assertNotIn(b"Exif", image.full + image.thumb)
        self.assertIsNone(photo_store.encode_image(io.BytesIO(jpeg())).taken_at)

    def test_noisy_photo_fits_limit(self) -> None:
        noise = Image.effect_noise((1600, 1600), 200).convert("RGB")
        out = io.BytesIO()
        noise.save(out, "PNG")
        self.assertLessEqual(len(photo_store.encode_image(out).full), photo_store.FULL_MAX_BYTES)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    unittest.main()

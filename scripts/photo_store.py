"""回憶照片的共用函式：讀紀錄、下載、上傳（經 Cloudflare Worker）、縮圖與去除拍攝資訊。

給 backup-photos.py、add-photos.py、migrate-photos.py 用。只有縮圖需要 Pillow，用到才載入。
"""

from __future__ import annotations

import base64
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import IO, Protocol

ROOT = Path(__file__).resolve().parent.parent

# 與 layouts/adventure-map/list.html 相同；publishable key 設計上可公開
SUPABASE_URL = "https://ugjqncbaaeghujjpkvnv.supabase.co"
SUPABASE_KEY = "sb_publishable_9ollFNeSr2qtQy_B1RVUig_aFuGWpk-"
PHOTO_API = "https://adventure-map-photos.tom890108159.workers.dev"
# 預設的 Python-urllib 會被 Cloudflare 擋
USER_AGENT = "adventure-map-photos-cli"

FULL_EDGE = 1600
THUMB_EDGE = 400
# 跟 workers/photo-store/src/rules.ts 的上限一致
FULL_MAX_BYTES = 1_000_000
THUMB_MAX_BYTES = 200_000
PAGE = 1000

# 固定值：同一張原檔重跑要算出同一個編號，改掉會讓重跑變成兩張
_NAMESPACE = uuid.UUID("6f0c2b52-6a0e-5b8e-9d0a-1f4b6b7c2f11")


class PhotoStoreError(Exception):
    """可以直接顯示給使用者的錯誤。"""


@dataclass(frozen=True)
class Target:
    """照片掛在哪：kind 是 place 或 achievement。"""

    kind: str
    id: int

    @classmethod
    def from_key(cls, key: int | str) -> Target:
        """地點 id（361）或成就代號（ach-18）。"""
        text = str(key)
        if text.startswith("ach-"):
            return cls("achievement", int(text[4:]))
        return cls("place", int(text))


@dataclass(frozen=True)
class EncodedImage:
    full: bytes
    thumb: bytes
    width: int
    height: int
    # 拍照當地時間 YYYY-MM-DDTHH:MM:SS；照片沒寫就是 None
    taken_at: str | None = None


@dataclass(frozen=True)
class Upload:
    id: str
    target: Target
    image: EncodedImage
    caption: str = ""
    legacy_path: str | None = None


class Store(Protocol):
    """腳本只依賴這三個動作，測試用記憶體版替換。"""

    def records(self) -> list[dict]: ...
    def download(self, name: str) -> bytes: ...
    def upload(self, upload: Upload) -> dict: ...


def stable_id(*parts: str) -> str:
    """由內容算出固定的上傳編號。"""
    return str(uuid.uuid5(_NAMESPACE, "\n".join(parts)))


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


def _request(url: str, headers: dict[str, str], data: bytes | None = None, method: str | None = None) -> bytes:
    req = urllib.request.Request(url, data=data, method=method, headers={"User-Agent": USER_AGENT, **headers})
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            return res.read()
    except urllib.error.HTTPError as err:
        body = err.read()
        try:
            detail = json.loads(body)
            message = detail.get("error") or detail.get("message")
        except (ValueError, AttributeError):
            message = None
        raise PhotoStoreError(f"{message or '伺服器回應錯誤'}（{err.code}）") from err
    except OSError as err:
        raise PhotoStoreError(f"連線失敗：{err}") from err


class PhotoStore:
    """正式的照片空間；建立時就換通行碼，密碼錯會馬上丟錯，不會拿到空清單還以為沒照片。"""

    def __init__(self, passphrase: str, who: str = "阿康") -> None:
        self._pass = passphrase
        self._who = base64.b64encode(who.encode()).decode()
        session = json.loads(_request(f"{PHOTO_API}/session", {"x-dating-map-pass": passphrase}, b"", "POST"))
        self._token = session["token"]

    @classmethod
    def from_env(cls) -> PhotoStore:
        passphrase = load_passphrase()
        if not passphrase:
            raise PhotoStoreError("請在 .env 設 DATING_MAP_PASSPHRASE=<破關地圖密碼>")
        return cls(passphrase)

    def select(self, table: str, query: dict[str, str]) -> list[dict]:
        """查資料表（單次最多 1000 筆）。"""
        url = f"{SUPABASE_URL}/rest/v1/{table}?{urllib.parse.urlencode(query)}"
        return json.loads(_request(url, {"apikey": SUPABASE_KEY, "x-dating-map-pass": self._pass}))

    def records(self) -> list[dict]:
        """全部照片紀錄，含垃圾桶。"""
        rows: list[dict] = []
        while True:
            after = rows[-1]["id"] if rows else 0
            page = self.select("dating_map_photos", {"select": "*", "id": f"gt.{after}", "order": "id.asc", "limit": str(PAGE)})
            rows.extend(page)
            if len(page) < PAGE:
                return rows

    def download(self, name: str) -> bytes:
        """name 是 <uuid>.jpg 或 <uuid>.thumb.jpg。"""
        data = _request(f"{PHOTO_API}/photos/{name}?t={urllib.parse.quote(self._token)}", {})
        if not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
            raise PhotoStoreError("下載的檔案不完整")
        return data

    def upload(self, upload: Upload) -> dict:
        """上傳一張；同一個編號重送回傳原紀錄。"""
        fields = {
            "id": upload.id,
            "targetKind": upload.target.kind,
            "targetId": str(upload.target.id),
            "caption": upload.caption,
            "width": str(upload.image.width),
            "height": str(upload.image.height),
        }
        if upload.legacy_path:
            fields["legacyPath"] = upload.legacy_path
        if upload.image.taken_at:
            fields["takenAt"] = upload.image.taken_at
        boundary = uuid.uuid4().hex
        parts = [
            f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
            for name, value in fields.items()
        ]
        for name, data in (("full", upload.image.full), ("thumb", upload.image.thumb)):
            head = f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{name}.jpg"\r\n'
            parts.append(head.encode() + b"Content-Type: image/jpeg\r\n\r\n" + data + b"\r\n")
        parts.append(f"--{boundary}--\r\n".encode())
        headers = {
            "x-dating-map-pass": self._pass,
            "x-dating-map-who": self._who,
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        }
        return json.loads(_request(f"{PHOTO_API}/photos", headers, b"".join(parts), "POST"))


def strip_metadata(data: bytes) -> bytes:
    """拿掉 JPEG 的 APP1（EXIF、XMP）與 APP13（IPTC），影像資料一個位元組都不動。"""
    if not data.startswith(b"\xff\xd8"):
        raise PhotoStoreError("不是 JPEG")
    out = bytearray(data[:2])
    pos = 2
    while pos + 4 <= len(data) and data[pos] == 0xFF and data[pos + 1] != 0xDA:
        end = pos + 2 + int.from_bytes(data[pos + 2 : pos + 4], "big")
        if data[pos + 1] not in (0xE1, 0xED):
            out += data[pos:end]
        pos = end
    return bytes(out + data[pos:])


def read_taken_at(exif: Mapping[int, object]) -> str | None:
    """EXIF 的拍照時間（快門，其次數位化）；沒設時間或不存在的日期回 None。跟 photo-encode.ts readTakenAt 一致。"""
    for tag in (0x9003, 0x9004):
        try:
            taken = datetime.strptime(str(exif.get(tag, ""))[:19], "%Y:%m:%d %H:%M:%S")
        except ValueError:
            continue
        if taken.year >= 1900:
            return taken.isoformat()
    return None


def encode_image(source: Path | IO[bytes]) -> EncodedImage:
    """轉正、縮成長邊 1600 與 400 兩張不含拍攝資訊的 JPEG；比原圖小時不放大。"""
    import io

    from PIL import Image, ImageOps

    def save(img: Image.Image, edge: int, quality: int, limit: int) -> tuple[bytes, tuple[int, int]]:
        copy = img.copy()
        copy.thumbnail((edge, edge), Image.Resampling.LANCZOS)
        for q in range(quality, 20, -8):
            out = io.BytesIO()
            copy.save(out, "JPEG", quality=q, optimize=True, progressive=True)
            if out.tell() <= limit:
                return out.getvalue(), copy.size
        raise PhotoStoreError("照片壓縮後還是太大")

    try:
        with Image.open(source) as raw:
            taken_at = read_taken_at(raw.getexif().get_ifd(0x8769))
            # 先依 EXIF 方向轉正，之後存檔不帶 EXIF，方向資訊才不會遺失
            img = ImageOps.exif_transpose(raw).convert("RGB")
    except OSError as err:
        raise PhotoStoreError("照片讀不了，檔案可能壞掉或格式不支援") from err
    # convert 後的 info 可能還留著原圖的 exif，存檔時會被寫回去
    img.info = {}
    full, (width, height) = save(img, FULL_EDGE, 82, FULL_MAX_BYTES)
    thumb, _ = save(img, THUMB_EDGE, 75, THUMB_MAX_BYTES)
    return EncodedImage(full, thumb, width, height, taken_at)

"""產生全站用的 Font Awesome 子集：只含版型裡真的用到的圖示。

原本每頁從 cdnjs 載 Font Awesome 6.0.0 的 all.min.css（約 90 KB）加 fa-solid-900.woff2（124 KB），
全站只用到四十幾個圖示。這支掃 layouts/ 與 themes/liva-hugo/（版型與主題 JS）裡的 `fa-*`，
從 cdnjs 下載同一版的 CSS 與字型，用 fonttools 切出子集，輸出：

- static/css/fa-subset.css
- static/fonts/fa-solid-900.subset.woff2、fa-regular-400.subset.woff2、fa-brands-400.subset.woff2

新增圖示（版型裡寫了新的 `fas fa-xxx`）後重跑：

    uv run --with fonttools --with brotli python scripts/build-fa-subset.py

Font Awesome Free：圖示 CC BY 4.0、字型 SIL OFL 1.1、CSS MIT（https://fontawesome.com/license/free），
輸出的 CSS 開頭保留授權說明。
"""

from __future__ import annotations

import io
import re
import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

VERSION = "6.0.0"
CDN = f"https://cdnjs.cloudflare.com/ajax/libs/font-awesome/{VERSION}"
ROOT = Path(__file__).resolve().parent.parent
SCAN_DIRS = [ROOT / "layouts", ROOT / "themes" / "liva-hugo" / "layouts", ROOT / "themes" / "liva-hugo" / "assets" / "js"]
SCAN_EXT = {".html", ".ts", ".js"}
OUT_CSS = ROOT / "static" / "css" / "fa-subset.css"
OUT_FONTS = ROOT / "static" / "fonts"

# 樣式 class → (字型檔名, font-weight, font-family)
STYLES = {
    "solid": ("fa-solid-900", 900, "Font Awesome 6 Free"),
    "regular": ("fa-regular-400", 400, "Font Awesome 6 Free"),
    "brands": ("fa-brands-400", 400, "Font Awesome 6 Brands"),
}
STYLE_OF_PREFIX = {"fa": "solid", "fas": "solid", "fa-solid": "solid", "far": "regular", "fa-regular": "regular", "fab": "brands", "fa-brands": "brands"}
# 尺寸等修飾 class：不是圖示，版型有用到的才把對應 CSS 帶進輸出（值與 6.0.0 all.css 相同）
MODIFIERS = {
    "fa-xs": "font-size:.75em;line-height:.0833333337em;vertical-align:.125em",
    "fa-sm": "font-size:.875em;line-height:.0714285718em;vertical-align:.0535714295em",
    "fa-lg": "font-size:1.25em;line-height:.05em;vertical-align:-.075em",
    "fa-xl": "font-size:1.5em;line-height:.0416666682em;vertical-align:-.125em",
    "fa-2xl": "font-size:2em;line-height:.03125em;vertical-align:-.1875em",
    **{f"fa-{n}x": f"font-size:{n}em" for n in range(1, 11)},
    "fa-fw": "text-align:center;width:1.25em",
}
NOT_ICONS = {"fa-solid", "fa-regular", "fa-brands", *MODIFIERS}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "build-fa-subset"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def scan_used() -> tuple[dict[str, set[str]], set[str]]:
    """回傳 ({樣式: {圖示名}}, {用到的修飾 class})，圖示名不含 fa- 前綴。"""
    used: dict[str, set[str]] = {k: set() for k in STYLES}
    mods: set[str] = set()
    pat = re.compile(r"\b(fa[srb]?|fa-solid|fa-regular|fa-brands)\s+((?:fa-[a-z0-9-]+\s*)+)")
    for d in SCAN_DIRS:
        for f in d.rglob("*"):
            if f.suffix not in SCAN_EXT or not f.is_file():
                continue
            for m in pat.finditer(f.read_text(encoding="utf-8", errors="ignore")):
                style = STYLE_OF_PREFIX[m.group(1)]
                for name in m.group(2).split():
                    if name in MODIFIERS:
                        mods.add(name)
                    elif name not in NOT_ICONS:
                        used[style].add(name[3:])
    return used, mods


def parse_codepoints(css: str) -> dict[str, str]:
    """all.css 的 `.fa-xxx:before, .fa-yyy:before { content: "\\f000"; }` → {名稱: 十六進位碼}。
    6.0.0 的別名（fa-calendar-alt 等）與正式名稱寫在同一條規則裡。"""
    out: dict[str, str] = {}
    for sels, code in re.findall(r"([^{}]+)\{\s*content:\s*\"\\([0-9a-f]+)\"\s*;?\s*\}", css):
        for name in re.findall(r"\.fa-([a-z0-9-]+):+before", sels):
            out.setdefault(name, code)
    return out


def make_subset(ttf: bytes, codes: list[str]) -> bytes:
    font = TTFont(io.BytesIO(ttf))
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=[int(c, 16) for c in codes])
    sub.subset(font)
    buf = io.BytesIO()
    font.flavor = "woff2"
    font.save(buf)
    return buf.getvalue()


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    used, mods = scan_used()
    css_all = fetch(f"{CDN}/css/all.css").decode("utf-8")
    cps = parse_codepoints(css_all)

    missing = sorted(f"{s}:{n}" for s, names in used.items() for n in names if n not in cps)
    if missing:
        sys.exit(f"Font Awesome {VERSION} 找不到這些圖示：{', '.join(missing)}")

    OUT_FONTS.mkdir(parents=True, exist_ok=True)
    faces, sizes = [], []
    for style, names in used.items():
        if not names:
            continue
        file, weight, family = STYLES[style]
        codes = sorted({cps[n] for n in names})
        data = make_subset(fetch(f"{CDN}/webfonts/{file}.ttf"), codes)
        (OUT_FONTS / f"{file}.subset.woff2").write_bytes(data)
        sizes.append(f"{file}: {len(names)} 個圖示、{len(data) / 1024:.1f} KB")
        faces.append(
            f'@font-face{{font-family:"{family}";font-style:normal;font-weight:{weight};font-display:block;'
            f'src:url(../fonts/{file}.subset.woff2) format("woff2")}}'
        )

    names_all = sorted({n for names in used.values() for n in names})
    rules = "".join(f'.fa-{n}:before{{content:"\\{cps[n]}"}}' for n in names_all)
    rules += "".join(f".{m}{{{MODIFIERS[m]}}}" for m in sorted(mods))
    base = (
        ".fa,.fas,.far,.fab,.fa-solid,.fa-regular,.fa-brands{-moz-osx-font-smoothing:grayscale;"
        "-webkit-font-smoothing:antialiased;display:inline-block;font-style:normal;font-variant:normal;"
        "line-height:1;text-rendering:auto}"
        '.fa,.fas,.fa-solid{font-family:"Font Awesome 6 Free";font-weight:900}'
        '.far,.fa-regular{font-family:"Font Awesome 6 Free";font-weight:400}'
        '.fab,.fa-brands{font-family:"Font Awesome 6 Brands";font-weight:400}'
    )
    header = (
        f"/*! Font Awesome Free {VERSION} 子集（scripts/build-fa-subset.py 產生，不要手改）"
        " | https://fontawesome.com License - https://fontawesome.com/license/free"
        " (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License) */\n"
    )
    OUT_CSS.write_text(header + "".join(faces) + base + rules + "\n", encoding="utf-8")
    print(f"{len(names_all)} 個圖示 → {OUT_CSS.relative_to(ROOT)}（{OUT_CSS.stat().st_size / 1024:.1f} KB）")
    for s in sizes:
        print("  " + s)


if __name__ == "__main__":
    main()

# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow"]
# ///
"""產生 LINE 圖文選單的圖：4 欄 × 3 列，順序要跟 supabase/functions/line-webhook/richmenu.ts 的 cells() 一致。

用法（Windows，用系統的微軟正黑體與 Segoe UI Emoji）：uv run scripts/build-richmenu.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "static/adventure-map/line/richmenu.png"
FONTS = Path("C:/Windows/Fonts")
W, H, COLS, ROWS = 2500, 1686, 4, 3
INK, SOFT, PAPER = "#3E3A39", "#6F6764", "#FAF8F3"

CELLS: list[tuple[str, str, str, str]] = [
    ("📝", "記一筆", "開記帳表單", "#FFEBD6"),
    ("📒", "帳本", "這個月流水", "#FFE2E2"),
    ("💰", "餘額", "公帳剩多少", "#FFF2C6"),
    ("↩️", "復原", "刪最後一筆", "#E8E8F0"),
    ("🗺️", "去哪玩", "推薦路線", "#DBF0E0"),
    ("🍴", "找吃的", "附近餐廳", "#FFE6CC"),
    ("📍", "附近有什麼", "清單和名店", "#D7ECF9"),
    ("🎪", "最近活動", "展覽和市集", "#FBE3DC"),
    ("📌", "我的收藏", "收藏的路線", "#F0E0F7"),
    ("🎒", "今天行程", "下一站和打卡", "#E3F0D3"),
    ("🌐", "開破關地圖", "打開網頁", "#E2E7FF"),
    ("📋", "全部功能", "不知道按這個", "#FFD76E"),
]


def main() -> None:
    """畫出 12 格並存成 PNG（LINE 上限 1 MB）。"""
    img = Image.new("RGB", (W, H), PAPER)
    draw = ImageDraw.Draw(img)
    emoji = ImageFont.truetype(str(FONTS / "seguiemj.ttf"), 190)
    title = ImageFont.truetype(str(FONTS / "msjhbd.ttc"), 100)
    sub = ImageFont.truetype(str(FONTS / "msjh.ttc"), 62)
    for i, (icon, label, hint, color) in enumerate(CELLS):
        x0, x1 = (i % COLS) * W / COLS, (i % COLS + 1) * W / COLS
        y0, y1 = (i // COLS) * H / ROWS, (i // COLS + 1) * H / ROWS
        draw.rounded_rectangle((x0 + 13, y0 + 13, x1 - 13, y1 - 13), radius=44, fill=color)
        cx = (x0 + x1) / 2
        # 變體選擇字 U+FE0F 會被算進寬度，圖示會偏左
        draw.text((cx, y0 + 175), icon.replace("\ufe0f", ""), font=emoji, anchor="mm", embedded_color=True)
        draw.text((cx, y0 + 365), label, font=title, anchor="mm", fill=INK)
        draw.text((cx, y0 + 470), hint, font=sub, anchor="mm", fill=SOFT)
    img.quantize(256).save(OUT, optimize=True)
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()

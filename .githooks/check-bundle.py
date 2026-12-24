"""pre-commit 檢查破關地圖 bundle：檢查的是這次要 commit 的內容（git index），不是工作區。

擋下三種出過事的狀況：
1. 入口 bundle 或分包引用的 static/assets 檔案不在 commit 裡
   （hugo server 開著時 yarn build 失敗，舊分包被刪、新的沒搬進來，推上去立體小島 404）
2. 分包引用入口 adventure-map.bundle.js（網址沒有 ?v=，App 初始化兩次）
3. layouts/adventure-map/list.html 的 bundle 網址少了 ?v=（部署後瀏覽器吃快取舊版）

只在這次 commit 動到 static/js、static/css、static/assets 或 list.html 時才檢查。
設 CHECK_BUNDLE_ALL=1 可不看改了什麼、直接檢查。
"""

import os
import re
import subprocess
import sys

ENTRY = "static/js/adventure-map.bundle.js"
LIST_HTML = "layouts/adventure-map/list.html"
WATCH = ("static/js/", "static/css/", "static/assets/", LIST_HTML)


def git(*args: str) -> str:
    """跑 git 指令，回傳 UTF-8 文字輸出。"""
    out = subprocess.run(["git", *args], capture_output=True, check=True)
    return out.stdout.decode("utf-8", errors="replace")


def staged(path: str) -> str | None:
    """讀 index 裡的檔案內容；不在 index 回 None。"""
    out = subprocess.run(["git", "show", f":{path}"], capture_output=True)
    return out.stdout.decode("utf-8", errors="replace") if out.returncode == 0 else None


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    changed = git("diff", "--cached", "--name-only").splitlines()
    if os.environ.get("CHECK_BUNDLE_ALL") != "1" and not any(p.startswith(WATCH) for p in changed):
        return 0

    errors: list[str] = []
    in_index = set(git("ls-files", "static/assets").splitlines())

    # 1. 從入口一路追引用到的分包，每個都要在 index 裡
    entry = staged(ENTRY)
    if entry is not None:
        seen: set[str] = set()
        queue = [(ENTRY, entry)]
        while queue:
            src, text = queue.pop()
            names = set(re.findall(r"assets/([\w.-]+\.(?:js|css))", text))
            if src != ENTRY:
                names |= set(re.findall(r"[\"'`]\./([\w.-]+\.(?:js|css))", text))
            for name in sorted(names - seen):
                seen.add(name)
                path = f"static/assets/{name}"
                if path not in in_index:
                    errors.append(f"{src} 引用的 {path} 不在這次 commit 裡（yarn build 失敗過？關掉 hugo server 再 build 一次）")
                elif name.endswith(".js"):
                    queue.append((path, staged(path) or ""))

    # 2. 分包不能引用入口
    for path in sorted(in_index):
        if path.endswith(".js") and "adventure-map.bundle.js" in (staged(path) or ""):
            errors.append(f"{path} 引用了入口 adventure-map.bundle.js（App 會初始化兩次；分包只能 import type，資料由呼叫端傳入）")

    # 3. list.html 的 bundle 網址要帶 ?v=
    html = staged(LIST_HTML)
    if html is not None:
        for asset in ("js/adventure-map.bundle.js", "css/adventure-map.bundle.css"):
            if not re.search(re.escape(asset) + r"[^\n]*\?v=", html):
                errors.append(f"{LIST_HTML} 的 {asset} 網址少了 ?v={{{{ $assetVersion }}}}（部署後瀏覽器會吃舊版）")

    if errors:
        print("❌ pre-commit 擋下：破關地圖 bundle 有問題", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        print("  確定沒問題要跳過：git commit --no-verify", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

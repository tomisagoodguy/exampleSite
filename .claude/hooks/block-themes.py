"""PreToolUse hook：擋下對 themes/liva-hugo/ 的修改，要改請在 layouts/ 建同名檔覆寫。

exit 2 會擋下這次工具呼叫，stderr 的文字回給 Claude。
"""

import json
import sys


def main() -> int:
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    except ValueError as err:
        print(f"block-themes: 讀不到工具參數（{err}），不檢查", file=sys.stderr)
        return 0
    tool_input = data.get("tool_input") or {}
    path = str(tool_input.get("file_path") or tool_input.get("notebook_path") or "")
    if "themes/liva-hugo/" in path.replace("\\", "/"):
        print(
            "不要直接修改 themes/liva-hugo/（主題更新會蓋掉）。"
            "在 layouts/ 建立同路徑的檔案覆寫，例如 themes/liva-hugo/layouts/partials/x.html → layouts/partials/x.html。",
            file=sys.stderr,
        )
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())

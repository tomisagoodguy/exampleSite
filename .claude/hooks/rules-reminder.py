"""UserPromptSubmit hook：提示裡出現特定關鍵字時，提醒先讀對應的 .claude/rules 檔。

這些規則檔是 paths-scoped，只在碰到相關檔案時自動載入；排旅行、畫架構圖、跑 spectra、
開 hugo server 測畫面這類工作常常不碰 repo 檔案，所以用關鍵字補提醒。
沒有命中就不輸出。
"""

import json
import re
import sys

RULES: list[tuple[str, str, str]] = [
    (r"要去|排行程|排.{0,4}旅行|旅遊|出去玩|景點|連假|幾天幾夜", "travel-skills.md", "旅遊 skill 怎麼選、新旅行一條龍"),
    (r"archify|架構圖|流程圖|時序圖|\bERD\b", "archify.md", "archify 的用法、安裝與輸出位置"),
    (r"spectra|openspec", "spectra.md", "Spectra 設定與 CLI 陷阱"),
    (r"hugo\s*server|hugo\.exe|yarn build|playwright|localhost|本機預覽|本地預覽", "local-dev-build.md", "hugo server 陷阱、換 port、分包檢查"),
    (r"playwright|測\s*UI|截圖|畫面", "adventure-map-ui.md", "分頁與版面、測 UI 的篩選列陷阱、不知道密碼也能測"),
    (r"補座標|座標|匯入.{0,6}地點|大批匯入|批次匯入", "adventure-map-data.md", "補座標與大批匯入（檔尾那段）"),
    (r"line-webhook|部署.{0,6}(webhook|LINE)|推播|排程", "adventure-map-line-schedules.md", "LINE bot、排程、部署 line-webhook"),
]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        prompt = json.loads(sys.stdin.buffer.read().decode("utf-8")).get("prompt", "")
    except (ValueError, AttributeError) as err:
        print(f"rules-reminder: 讀不到提示內容（{err}）", file=sys.stderr)
        return 0
    hits = [(f, why) for pat, f, why in RULES if re.search(pat, prompt, re.IGNORECASE)]
    if not hits:
        return 0
    lines = [f"- `.claude/rules/{f}`：{why}" for f, why in dict(hits).items()]
    context = "這個請求可能用到下面的規則檔，這次對話還沒讀過的話先 Read：\n" + "\n".join(lines)
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": context}}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())

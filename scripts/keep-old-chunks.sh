#!/usr/bin/env bash
# 部署時把最近被換掉的破關地圖分包補回網站輸出（.github/workflows/deploy.yml 呼叫）。
#
# 手機的 sw.js 會先打開上次存的舊頁面，舊頁面再去抓當時的公帳等分包；每次部署若把舊分包刪光，
# 就會 404 並跳「載入失敗，請檢查網路」。檔名帶 hash、內容不會變，新舊並存沒有衝突。
#
# 用法：scripts/keep-old-chunks.sh <輸出資料夾，如 public> [保留天數，預設 30]
set -euo pipefail

out="$1/assets"
days="${2:-30}"
mkdir -p "$out"

# 每行「blob 檔名」，新的在前；只看 static/assets 這一層
list="$(git log --since="$days days ago" --format= --raw --no-abbrev --no-renames --diff-filter=D -- static/assets |
  awk '{ name = $6; sub("^static/assets/", "", name); if (name !~ /\// && !seen[name]++) print $3, name }')"
if [ -z "$list" ]; then
  echo "最近 $days 天沒有被換掉的分包"
  exit 0
fi

# CI 是 partial clone（沒有舊檔內容）：一次抓齊，不要讓 git 一個一個抓
if [ "$(git config --get remote.origin.promisor || true)" = "true" ]; then
  awk '{ print $1 }' <<<"$list" | sort -u |
    git fetch --quiet --no-tags --no-write-fetch-head --recurse-submodules=no --filter=blob:none --stdin origin
fi

kept=0
while read -r blob name; do
  [ -e "$out/$name" ] && continue
  git cat-file blob "$blob" >"$out/$name"
  kept=$((kept + 1))
done <<<"$list"
echo "補回 $kept 個舊分包（最近 $days 天）"

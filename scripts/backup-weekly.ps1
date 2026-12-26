# 由 Windows 工作排程器「破關地圖每週備份」執行：備份整個資料庫，記錄結果，失敗時跳視窗。
# 手動備份直接跑 uv run scripts/backup-ledger.py --all
param(
    [string]$Out = 'D:\adventure-map-backups',
    [string]$Log = 'D:\adventure-map-backups\backup.log',
    [int]$PopupSeconds = 0  # 0＝等使用者按掉
)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path $PSScriptRoot)

try {
    $output = (& uv run scripts/backup-ledger.py --all --out $Out 2>&1 | Out-String).Trim()
    $code = $LASTEXITCODE
} catch {
    $output = "$_"
    $code = 1
}

try {
    Add-Content -Path $Log -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') exit=$code`n$output`n" -Encoding utf8 -ErrorAction Stop
} catch {
    $output += "`n記錄檔寫不進去：$_"
    if ($code -eq 0) { $code = 1 }
}

if ($code -ne 0) {
    $tail = $output.Substring([Math]::Max(0, $output.Length - 600))
    [void](New-Object -ComObject WScript.Shell).Popup("$tail`n`n記錄檔：$Log", $PopupSeconds, '破關地圖備份有問題', 48)
}
exit $code

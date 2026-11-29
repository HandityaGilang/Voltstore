$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:PORT = '8787'
$env:DB_PATH = Join-Path $PSScriptRoot 'data\voltstore.sqlite'
$nodePath = (Get-Command node -ErrorAction Stop).Source
$logFolder = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force -Path $logFolder | Out-Null
# Jalankan satu instance melalui Task Scheduler. Node tetap hanya bind ke loopback.
while ($true) {
    $logFile = Join-Path $logFolder ('server-' + (Get-Date -Format 'yyyy-MM-dd-HHmmss') + '.log')
    $serverScript = Join-Path $PSScriptRoot 'server.mjs'
    Start-Process -FilePath $nodePath -ArgumentList ('"' + $serverScript + '"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -Wait -RedirectStandardOutput $logFile -RedirectStandardError ($logFile + '.error')
    Start-Sleep -Seconds 10
}

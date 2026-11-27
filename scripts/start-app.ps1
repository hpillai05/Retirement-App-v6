param([int]$PreferredPort = 5173, [switch]$Open)
$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$LogPath = Join-Path $ProjectRoot 'vite-run.log'
$ErrorLogPath = Join-Path $ProjectRoot 'vite-run.error.log'
$StatusPath = Join-Path $ProjectRoot '.vite-status.json'
function Test-App($Port) {
  try { return (Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 1).StatusCode -eq 200 } catch { return $false }
}
$port = $PreferredPort
while ($port -lt ($PreferredPort + 20) -and -not (Test-App $port)) {
  if (-not (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) { break }
  $port++
}
if (Test-App $port) {
  $url = "http://127.0.0.1:$port/"; Write-Host "App is already running: $url"; if ($Open) { Start-Process $url }; exit 0
}
if (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw "No free port found between $PreferredPort and $($PreferredPort + 19)." }
Remove-Item $LogPath, $ErrorLogPath -Force -ErrorAction SilentlyContinue
$process = Start-Process npm.cmd -ArgumentList @('run','dev','--','--port',$port) -WorkingDirectory $ProjectRoot -RedirectStandardOutput $LogPath -RedirectStandardError $ErrorLogPath -WindowStyle Hidden -PassThru
$ready = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) { Start-Sleep -Milliseconds 250; if (Test-App $port) { $ready = $true; break }; if ($process.HasExited) { break } }
if (-not $ready) { $details = if (Test-Path $ErrorLogPath) { Get-Content $ErrorLogPath -Raw } else { Get-Content $LogPath -Raw }; throw "Vite did not become ready. Check $LogPath`n$details" }
@{ pid=$process.Id; port=$port; url="http://127.0.0.1:$port/"; project=$ProjectRoot } | ConvertTo-Json | Set-Content $StatusPath
$url = "http://127.0.0.1:$port/"; Write-Host "App started: $url"; Write-Host "Logs: $LogPath"; if ($Open) { Start-Process $url }

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$envPath = Join-Path $ProjectRoot '.env'
if (Test-Path $envPath) { Get-Content $envPath | ForEach-Object { if ($_ -match '^\s*([^#=][^=]*)=(.*)$' -and -not (Get-Item "Env:$($matches[1].Trim())" -ErrorAction SilentlyContinue)) { Set-Item "Env:$($matches[1].Trim())" $matches[2].Trim().Trim('"').Trim("'") } } }
$existing = Test-NetConnection -ComputerName 127.0.0.1 -Port 8787 -InformationLevel Quiet -WarningAction SilentlyContinue
if ($existing) {
  try { $health = Invoke-RestMethod http://127.0.0.1:8787/api/health -TimeoutSec 3; if ($health.version -eq 'hybrid-v8' -and $health.authenticated) { Write-Host "Content Studio backend is already running with hybrid discovery enabled."; exit 0 } } catch {}
  $pidPath = Join-Path $ProjectRoot '.content-studio\backend.pid'
  if (Test-Path $pidPath) { $knownPid = [int](Get-Content $pidPath); if (Get-Process -Id $knownPid -ErrorAction SilentlyContinue) { Stop-Process -Id $knownPid -Force; Start-Sleep -Milliseconds 400 } }
  if (Test-NetConnection -ComputerName 127.0.0.1 -Port 8787 -InformationLevel Quiet -WarningAction SilentlyContinue) { throw 'Port 8787 is occupied by an unidentified process; it was not stopped.' }
}
$envKeys = @('CONTENT_STUDIO_ADMIN_TOKEN','BRAVE_SEARCH_API_KEY'); foreach ($key in $envKeys) { if (-not (Get-Item "Env:$key" -ErrorAction SilentlyContinue)) { throw "$key is not configured. Add it to .env or this PowerShell session." } }
$log = Join-Path $ProjectRoot 'content-studio-server.log'
$err = Join-Path $ProjectRoot 'content-studio-server.error.log'
$process = Start-Process node.exe -ArgumentList 'scripts/content-studio-server.mjs' -WorkingDirectory $ProjectRoot -RedirectStandardOutput $log -RedirectStandardError $err -WindowStyle Hidden -PassThru
Start-Sleep -Milliseconds 700
if ($process.HasExited) { throw "Content Studio backend exited. See $err" }
Write-Host "Content Studio backend started on http://127.0.0.1:8787 (PID $($process.Id))."
Write-Host "Health: http://127.0.0.1:8787/api/health"

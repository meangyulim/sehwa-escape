# Game server keeper: runs `npm run start` and restarts it 5 s after it exits.
# Started at logon by the scheduled task from install-tasks.ps1 (docs/DEPLOY.md). Only one copy runs at a time (named mutex).
# Env: TEACHER_PIN (required, user env var - never in code, re-read before every start), PORT (optional, default 8787).
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
function Write-Log([string]$msg) {
  $log = Join-Path $logDir ('server-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Add-Content -Path $log -Value ('[' + (Get-Date -Format o) + '] ' + $msg)
}

$mutex = New-Object System.Threading.Mutex($false, 'Local\SehwaEscape-server')
try { $owned = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
if (-not $owned) { Write-Log 'another start-server.ps1 is already running; exiting'; exit 0 }

Set-Location $root
while ($true) {
  Get-ChildItem $logDir -Filter 'server-*.log' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force -ErrorAction SilentlyContinue
  # User env vars are read again each time, so a new PIN takes effect at the next restart without logging off.
  $pin = [Environment]::GetEnvironmentVariable('TEACHER_PIN', 'User'); if ($pin) { $env:TEACHER_PIN = $pin }
  $p = [Environment]::GetEnvironmentVariable('PORT', 'User'); if ($p) { $env:PORT = $p }
  $port = if ($env:PORT) { $env:PORT } else { '8787' }
  # Something else (a server started by hand, or a node left behind by a killed copy) already listens: wait instead of crash-looping.
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Write-Log "port $port is busy; checking again in 30 s"
    Start-Sleep -Seconds 30
    continue
  }
  $log = Join-Path $logDir ('server-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Write-Log 'start'
  if (-not $env:TEACHER_PIN) { Write-Log 'WARN TEACHER_PIN is not set: teacher logins will be refused' }
  cmd.exe /c "npm run start >> `"$log`" 2>&1"
  Write-Log "exit $LASTEXITCODE, restarting in 5 s"
  Start-Sleep -Seconds 5
}

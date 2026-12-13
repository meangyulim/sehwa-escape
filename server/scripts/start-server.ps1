# Game server keeper: runs `npm run start` and restarts it 5 s after it exits.
# Started at logon by the scheduled task from install-tasks.ps1 (docs/DEPLOY.md); watchdog.ps1 starts it again if it is gone.
# Only one copy runs at a time (named mutex). Ignores Ctrl+C, and the server runs in its own hidden console, so a Ctrl+C
# aimed at node (a tool stopping it) ends only node - this keeper restarts it (T3-60).
# Env: TEACHER_PIN (required, user env var - never in code, re-read before every start), PORT (optional, default 8787).
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
. (Join-Path $PSScriptRoot 'common.ps1')
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
function Write-Log([string]$msg) {
  $log = Join-Path $logDir ('server-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Add-Content -Path $log -Value ('[' + (Get-Date -Format o) + '] ' + $msg)
}

$mutex = New-Object System.Threading.Mutex($false, 'Local\SehwaEscape-server')
try { $owned = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
if (-not $owned) { Write-Log 'another start-server.ps1 is already running; exiting'; exit 0 }
Disable-ConsoleCtrlC

Set-Location $root
$busy = $false
while ($true) {
  Get-ChildItem $logDir -Filter 'server-*.log' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force -ErrorAction SilentlyContinue
  # User env vars are read again each time, so a new PIN takes effect at the next restart without logging off.
  $pin = [Environment]::GetEnvironmentVariable('TEACHER_PIN', 'User'); if ($pin) { $env:TEACHER_PIN = $pin }
  $p = [Environment]::GetEnvironmentVariable('PORT', 'User'); if ($p) { $env:PORT = $p }
  $port = if ($env:PORT) { $env:PORT } else { '8787' }
  # Something else (a server started by hand, or a node left behind by a killed keeper) already listens: wait instead of crash-looping.
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    if (-not $busy) { Write-Log "port $port is busy; checking again every 30 s" }
    $busy = $true
    Start-Sleep -Seconds 30
    continue
  }
  $busy = $false
  $log = Join-Path $logDir ('server-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Write-Log 'start'
  if (-not $env:TEACHER_PIN) { Write-Log 'WARN TEACHER_PIN is not set: teacher logins will be refused' }
  $proc = Start-Process -FilePath 'cmd.exe' -ArgumentList "/d /c npm run start >> `"$log`" 2>&1" -WorkingDirectory $root -WindowStyle Hidden -PassThru
  $null = $proc.Handle   # keep the handle so ExitCode is readable after exit
  $proc.WaitForExit()
  Write-Log "exit $($proc.ExitCode), restarting in 5 s"
  Start-Sleep -Seconds 5
}

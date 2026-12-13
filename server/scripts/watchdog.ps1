# Watchdog (T3-60). The SehwaEscape-watchdog task (install-tasks.ps1) runs this every 5 minutes; each run is a new short process.
#  1) A keeper (start-server.ps1 / start-tunnel.ps1) that is not running -> start its scheduled task again.
#     (The tasks' own "restart on failure" only covers a failed launch, not a script that ended - 12/13.)
#  2) localhost:<PORT> does not answer twice in a row -> stop the node listening there (the server keeper restarts it).
#  3) The live tunnel address does not answer 426 twice in a row while the server is fine -> stop cloudflared
#     (the tunnel keeper starts a new one and publishes the new address).
#  4) Quick tunnel: the live address differs from client/public/config.json (a publish failed) -> publish it again.
# Every action is one line in logs/watchdog-<date>.log. Nothing is logged while all is well.
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
. (Join-Path $PSScriptRoot 'common.ps1')
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
function Write-Log([string]$msg) {
  $log = Join-Path $logDir ('watchdog-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Add-Content -Path $log -Value ('[' + (Get-Date -Format o) + '] ' + $msg)
}
Get-ChildItem $logDir -Filter 'watchdog-*.log' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force -ErrorAction SilentlyContinue

# Failure counts carried between runs.
$stateFile = Join-Path $logDir 'watchdog.state'
$state = @{ server = 0; tunnel = 0 }
if (Test-Path $stateFile) { foreach ($l in Get-Content $stateFile) { $k, $v = $l -split '=', 2; if ($state.ContainsKey($k)) { $state[$k] = [int]$v } } }

function Start-Keeper([string]$name) {
  try { Start-ScheduledTask -TaskName "SehwaEscape-$name" -ErrorAction Stop; return 'task' } catch {
    $script = Join-Path $PSScriptRoot "start-$name.ps1"
    Start-Process -FilePath 'powershell.exe' -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`"" -WindowStyle Hidden
    return 'direct'
  }
}

$started = @{}
foreach ($n in @('server', 'tunnel')) {
  if (-not (Test-Keeper $n)) {
    $how = Start-Keeper $n
    $started[$n] = $true
    $state[$n] = 0
    Write-Log "$n keeper was not running -> started ($how)"
  }
}

$port = Get-ServerPort
$serverOk = (Get-HttpStatus "http://127.0.0.1:$port/" 10) -ne 0
if ($serverOk) { $state.server = 0 }
elseif (-not $started.server) {
  $state.server++
  if ($state.server -ge 2) {
    $ids = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
    foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
    Write-Log "server on port $port not answering twice -> stopped pid $($ids -join ',') (keeper restarts it)"
    $state.server = 0
  } else { Write-Log "server on port $port not answering (1/2)" }
}

$cf = Get-TunnelProcess $root
$live = Get-LiveTunnelUrl $root
$age = if ($cf) { ((Get-Date) - $cf.StartTime).TotalMinutes } else { 0 }
if ($serverOk -and -not $started.tunnel -and $cf -and $age -ge 3 -and $live -match '^wss://') {
  $code = Get-HttpStatus ($live -replace '^wss://', 'https://') 15
  if ($code -eq 426) {
    $state.tunnel = 0
    $named = $env:TUNNEL_NAME; if (-not $named) { $named = [Environment]::GetEnvironmentVariable('TUNNEL_NAME', 'User') }
    $cfg = Get-ConfigUrl (Join-Path $root 'client\public\config.json')
    if (-not $named -and $cfg -ne $live) {
      Write-Log "config.json does not match the live tunnel -> publishing it again"
      & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'start-tunnel.ps1') -SetUrl $live | Out-Null
    }
  } else {
    $state.tunnel++
    if ($state.tunnel -ge 2) {
      Stop-Process -Id $cf.Id -Force -ErrorAction SilentlyContinue
      Write-Log "tunnel answered $code twice (want 426) -> stopped cloudflared $($cf.Id) (keeper starts a new one)"
      $state.tunnel = 0
    } else { Write-Log "tunnel answered $code (want 426) (1/2)" }
  }
}

Set-Content -Path $stateFile -Value @("server=$($state.server)", "tunnel=$($state.tunnel)")

# Cloudflare tunnel keeper (docs/DEPLOY.md). Two modes:
#  A) Fixed address (recommended): user env var TUNNEL_NAME set -> `cloudflared tunnel run <name>`.
#     client/public/config.json is set once by hand to wss://<your hostname>.
#  B) Quick tunnel (no domain): TUNNEL_NAME empty -> `cloudflared tunnel --url http://localhost:<PORT>`,
#     reads https://*.trycloudflare.com from the log, writes wss://... into client/public/config.json,
#     commits and pushes only that file -> GitHub Pages redeploys (1-2 min). -NoPush skips git.
# Restarts cloudflared 5 s after it exits. Only one copy runs at a time (named mutex). watchdog.ps1 starts it again if it is gone.
# Ignores Ctrl+C; cloudflared runs in its own hidden console (T3-60).
# -SetUrl wss://...  : publish that address once (pull, write config.json, commit, push) and exit.
param([switch]$NoPush, [string]$SetUrl)
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
. (Join-Path $PSScriptRoot 'common.ps1')
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$config = Join-Path $root 'client\public\config.json'
$configRel = 'client/public/config.json'
# The task runs in a hidden window: git must never wait for a password prompt or a credential window.
$env:GIT_TERMINAL_PROMPT = '0'
$env:GCM_INTERACTIVE = 'never'

$port = $env:PORT
if (-not $port) { $port = [Environment]::GetEnvironmentVariable('PORT', 'User') }
if (-not $port) { $port = '8787' }
$name = $env:TUNNEL_NAME
if (-not $name) { $name = [Environment]::GetEnvironmentVariable('TUNNEL_NAME', 'User') }

function Write-Log([string]$msg) {
  $log = Join-Path $logDir ('tunnel-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Add-Content -Path $log -Value ('[' + (Get-Date -Format o) + '] ' + $msg)
}

# Runs git in the repo, logs the exit code and the last lines of output, returns the exit code.
function Invoke-Git([string[]]$gitArgs) {
  $out = & git -C $root @gitArgs 2>&1
  $code = $LASTEXITCODE
  $tail = (@($out) | Select-Object -Last 2 | ForEach-Object { "$_" }) -join ' | '
  Write-Log ('git ' + ($gitArgs -join ' ') + " -> $code $tail")
  return $code
}

# Brings the clone up to date. A stuck rebase is aborted; if pulling conflicts, the remote wins (local commits are dropped) and it is logged.
function Sync-Remote {
  if ((Test-Path (Join-Path $root '.git\rebase-merge')) -or (Test-Path (Join-Path $root '.git\rebase-apply'))) {
    Write-Log 'aborting a rebase left over from before'
    Invoke-Git @('rebase', '--abort') | Out-Null
  }
  if ((Invoke-Git @('fetch', '--quiet', 'origin')) -ne 0) { return $false }
  if ((Invoke-Git @('pull', '--rebase', '--autostash', '--quiet')) -eq 0) { return $true }
  Invoke-Git @('rebase', '--abort') | Out-Null
  Write-Log 'pull --rebase failed: taking the remote branch (local config.json commits dropped)'
  Invoke-Git @('checkout', '--', $configRel) | Out-Null
  return (Invoke-Git @('reset', '--keep', '@{u}')) -eq 0
}

# Writes {"serverUrl": url} (UTF-8, no BOM). Returns $true if the file changed.
function Write-Config([string]$url) {
  $json = '{ "serverUrl": "' + $url + '" }' + "`n"
  $old = if (Test-Path $config) { [IO.File]::ReadAllText($config) } else { '' }
  if ($old -eq $json) { return $false }
  [IO.File]::WriteAllText($config, $json, (New-Object Text.UTF8Encoding($false)))
  Write-Log "config.json -> $url"
  return $true
}

# Pull first, then write and commit only config.json, then push. A push race is retried on top of the new remote.
function Publish-Url([string]$url) {
  if ($NoPush) { Write-Config $url | Out-Null; return }
  for ($try = 1; $try -le 3; $try++) {
    if (-not (Sync-Remote)) { Write-Log 'git sync failed; config.json not published (next try when the tunnel restarts)'; return }
    if (Write-Config $url) {
      if ((Invoke-Git @('add', '--', $configRel)) -ne 0) { return }
      if ((Invoke-Git @('commit', '--quiet', '-m', "chore(deploy): point client at tunnel $url", '--', $configRel)) -ne 0) { return }
    }
    $ahead = (& git -C $root rev-list --count '@{u}..HEAD' 2>$null) | Select-Object -First 1
    if ("$ahead".Trim() -eq '0') { Write-Log "remote already points at $url"; return }
    if ((Invoke-Git @('push', '--quiet')) -eq 0) { Write-Log "pushed $url"; return }
  }
  Write-Log "push failed 3 times; config.json not published"
}

if ($SetUrl) { Publish-Url $SetUrl; exit 0 }

# One copy only: a second start (by hand, or the task restarting) exits right away.
$mutex = New-Object System.Threading.Mutex($false, 'Local\SehwaEscape-tunnel')
try { $owned = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
if (-not $owned) { Write-Log 'another start-tunnel.ps1 is already running; exiting'; exit 0 }
Disable-ConsoleCtrlC

# A cloudflared left behind by a killed copy of this script would keep its own quick tunnel and URL.
$pidFile = Join-Path $logDir 'cloudflared.pid'
if (Test-Path $pidFile) {
  $old = Get-Process -Id ([int](Get-Content $pidFile -Raw)) -ErrorAction SilentlyContinue
  if ($old -and $old.ProcessName -eq 'cloudflared') { Write-Log "stopping leftover cloudflared $($old.Id)"; Stop-Process -Id $old.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item -Force -ErrorAction SilentlyContinue $pidFile
}

while ($true) {
  Get-ChildItem $logDir -Filter 'tunnel-*.log' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force -ErrorAction SilentlyContinue
  if ($name) {
    Write-Log "named tunnel $name"
    $proc = Start-Process -FilePath 'cloudflared' -ArgumentList @('tunnel', '--no-autoupdate', 'run', $name) `
      -RedirectStandardError (Join-Path $logDir 'cloudflared-named.err.log') -RedirectStandardOutput (Join-Path $logDir 'cloudflared-named.out.log') -PassThru -WindowStyle Hidden
    Set-Content -Path $pidFile -Value $proc.Id
    $proc.WaitForExit()
    Remove-Item -Force -ErrorAction SilentlyContinue $pidFile
  } else {
    $err = Join-Path $logDir 'cloudflared-quick.err.log'
    $out = Join-Path $logDir 'cloudflared-quick.out.log'
    Remove-Item -Force -ErrorAction SilentlyContinue $err, $out
    Write-Log "quick tunnel -> http://localhost:$port"
    $proc = Start-Process -FilePath 'cloudflared' -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://localhost:$port") `
      -RedirectStandardError $err -RedirectStandardOutput $out -PassThru -WindowStyle Hidden
    Set-Content -Path $pidFile -Value $proc.Id
    $url = $null
    for ($i = 0; $i -lt 90 -and -not $url -and -not $proc.HasExited; $i++) {
      Start-Sleep -Seconds 1
      foreach ($f in @($err, $out)) {
        if (-not $url -and (Test-Path $f)) {
          $m = Select-String -Path $f -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
          if ($m) { $url = $m.Matches[0].Value }
        }
      }
    }
    if ($url) { Publish-Url ($url -replace '^https://', 'wss://') } else { Write-Log 'no trycloudflare URL within 90 s' }
    $proc.WaitForExit()
    Remove-Item -Force -ErrorAction SilentlyContinue $pidFile
  }
  Write-Log 'cloudflared exited, restarting in 5 s'
  Start-Sleep -Seconds 5
}

# Cloudflare tunnel keeper (docs/DEPLOY.md). Two modes:
#  A) Fixed address (recommended): user env var TUNNEL_NAME set -> `cloudflared tunnel run <name>`.
#     client/public/config.json is set once by hand to wss://<your hostname>.
#     If %USERPROFILE%\.cloudflared\<name>-tunnel-key exists (a tunnel made on the Cloudflare page), it runs with that key file instead.
#  B) Quick tunnel (no domain): TUNNEL_NAME empty -> `cloudflared tunnel --url http://localhost:<PORT>`,
#     reads https://*.trycloudflare.com from the log, writes wss://... into client/public/config.json,
#     commits and pushes only that file -> GitHub Pages redeploys (1-2 min).
# Restarts cloudflared 5 s after it exits. Only one copy runs at a time (named mutex). watchdog.ps1 starts it again if it is gone.
# Ignores Ctrl+C; cloudflared runs in its own hidden console (T3-60).
# -SetUrl wss://...  : publish that address once (pull, write config.json, commit, push) and exit (exit code 1 if not published).
# -NoPush            : test run (T3-15). Writes config.json only, no git. Uses its own mutex, pid file and logs so it never
#                      blocks or disturbs the real keeper, does not restart cloudflared, and stops by itself after -Minutes (default 30).
# env CLOUDFLARED    : path of cloudflared.exe (default: found on PATH). Only for tests.
param([switch]$NoPush, [string]$SetUrl, [double]$Minutes = 30)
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
$keyFile = if ($name) { Join-Path $env:USERPROFILE ".cloudflared\$name-tunnel-key" } else { '' }
$cloudflared = if ($env:CLOUDFLARED) { $env:CLOUDFLARED } else { 'cloudflared' }
# A test run keeps its files apart from the real keeper's (watchdog/check read cloudflared.pid and cloudflared-quick.*.log).
$tag = if ($NoPush) { '-test' } else { '' }

function Write-Log([string]$msg) {
  $log = Join-Path $logDir ('tunnel' + $tag + '-' + (Get-Date -Format 'yyyyMMdd') + '.log')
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

# serverUrl of config.json on the remote branch (@{u}, i.e. origin/main) after a fetch, $null if unreadable.
function Get-RemoteUrl {
  $text = (& git -C $root show "@{u}:$configRel" 2>$null) -join "`n"
  if ($LASTEXITCODE -ne 0 -or -not $text) { return $null }
  try { return ($text | ConvertFrom-Json).serverUrl } catch { return $null }
}

# Puts config.json back to the last commit (index and work tree): a failed publish must not leave a changed file behind,
# or the next run (and watchdog.ps1, which reads the work tree) would take it for published.
function Restore-Config {
  Invoke-Git @('checkout', 'HEAD', '--', $configRel) | Out-Null
  Write-Log 'config.json restored to HEAD'
}

function Get-Ahead {
  $n = (& git -C $root rev-list --count '@{u}..HEAD' 2>$null) | Select-Object -First 1
  return [int]("0" + "$n".Trim())
}

# Pull first, compare with the remote's config.json (not the work tree), then commit only config.json and push.
# A push race is retried on top of the new remote. Returns $true when the remote points at $url.
function Publish-Url([string]$url) {
  if ($NoPush) { Write-Config $url | Out-Null; return $true }
  for ($try = 1; $try -le 3; $try++) {
    if (-not (Sync-Remote)) { Write-Log 'git sync failed; config.json not published (next try when the tunnel restarts)'; return $false }
    if ((Get-RemoteUrl) -eq $url) {
      Write-Log "remote already points at $url"
      if ((Get-Ahead) -eq 0) { Restore-Config }
      return $true
    }
    Write-Config $url | Out-Null
    & git -C $root diff --quiet HEAD -- $configRel 2>$null
    if ($LASTEXITCODE -ne 0) {
      if ((Invoke-Git @('add', '--', $configRel)) -ne 0) { Restore-Config; return $false }
      if ((Invoke-Git @('commit', '--quiet', '-m', "chore(deploy): point client at tunnel $url", '--', $configRel)) -ne 0) {
        Write-Log 'commit failed (git user.name/user.email set?); config.json not published'
        Restore-Config
        return $false
      }
    }
    if ((Get-Ahead) -eq 0) { Write-Log "nothing to push for $url"; return $false }
    if ((Invoke-Git @('push', '--quiet')) -eq 0) { Write-Log "pushed $url"; return $true }
  }
  Write-Log "push failed 3 times; config.json not published (committed locally, next run pushes it)"
  return $false
}

if ($SetUrl) { if (Publish-Url $SetUrl) { exit 0 } else { exit 1 } }

# One copy only: a second start (by hand, or the task restarting) exits right away.
# The real keeper's mutex is the one watchdog.ps1/check.ps1 look for; a -NoPush test run takes a different one.
$mutex = New-Object System.Threading.Mutex($false, ('Local\SehwaEscape-tunnel' + $tag))
try { $owned = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
if (-not $owned) {
  $holders = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe' OR Name='pwsh.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match 'start-tunnel\.ps1' -and $_.CommandLine -notmatch '-SetUrl' -and (($_.CommandLine -match '-NoPush') -eq [bool]$NoPush) } |
    ForEach-Object { "pid $($_.ProcessId) since $($_.CreationDate): $($_.CommandLine)" })
  Write-Log ('another start-tunnel.ps1 is already running; exiting. holder: ' + ($(if ($holders) { $holders -join ' ; ' } else { 'unknown' })))
  exit 0
}
Disable-ConsoleCtrlC
Write-Log "keeper pid $PID started from $root$(if ($NoPush) { " (test run, stops after $Minutes min)" })"

# A cloudflared left behind by a killed copy of this script would keep its own quick tunnel and URL.
$pidFile = Join-Path $logDir ('cloudflared' + $tag + '.pid')
if (Test-Path $pidFile) {
  $old = Get-Process -Id ([int](Get-Content $pidFile -Raw)) -ErrorAction SilentlyContinue
  if ($old -and $old.ProcessName -eq 'cloudflared') { Write-Log "stopping leftover cloudflared $($old.Id)"; Stop-Process -Id $old.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item -Force -ErrorAction SilentlyContinue $pidFile
}

# A test run waits for cloudflared at most until its deadline, then stops it and ends (releasing its mutex).
$deadline = if ($NoPush -and $Minutes -gt 0) { (Get-Date).AddMinutes($Minutes) } else { $null }
function Wait-Cloudflared($proc) {
  if (-not $deadline) { $proc.WaitForExit(); return }
  $ms = [int][Math]::Max(0, ($deadline - (Get-Date)).TotalMilliseconds)
  if (-not $proc.WaitForExit($ms)) {
    Write-Log "test run reached $Minutes min; stopping cloudflared $($proc.Id)"
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  }
}

while ($true) {
  Get-ChildItem $logDir -Filter 'tunnel-*.log' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force -ErrorAction SilentlyContinue
  if ($name) {
    $useKey = Test-Path $keyFile
    $runArgs = @('tunnel', '--no-autoupdate', 'run') + $(if ($useKey) { @('--token-file', "`"$keyFile`"") } else { @($name) })
    Write-Log "named tunnel $name$(if ($useKey) { ' (key file)' })"
    $proc = Start-Process -FilePath $cloudflared -ArgumentList $runArgs `
      -RedirectStandardError (Join-Path $logDir "cloudflared-named$tag.err.log") -RedirectStandardOutput (Join-Path $logDir "cloudflared-named$tag.out.log") -PassThru -WindowStyle Hidden
    Set-Content -Path $pidFile -Value $proc.Id
    Wait-Cloudflared $proc
    Remove-Item -Force -ErrorAction SilentlyContinue $pidFile
  } else {
    $err = Join-Path $logDir "cloudflared-quick$tag.err.log"
    $out = Join-Path $logDir "cloudflared-quick$tag.out.log"
    Remove-Item -Force -ErrorAction SilentlyContinue $err, $out
    Write-Log "quick tunnel -> http://localhost:$port"
    $proc = Start-Process -FilePath $cloudflared -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://localhost:$port") `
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
    if ($url) { Publish-Url ($url -replace '^https://', 'wss://') | Out-Null } else { Write-Log 'no trycloudflare URL within 90 s' }
    Wait-Cloudflared $proc
    Remove-Item -Force -ErrorAction SilentlyContinue $pidFile
  }
  if ($NoPush) { Write-Log 'test run: cloudflared ended, not restarting'; break }
  Write-Log 'cloudflared exited, restarting in 5 s'
  Start-Sleep -Seconds 5
}
$mutex.ReleaseMutex()

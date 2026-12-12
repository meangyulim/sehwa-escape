# Cloudflare tunnel keeper (docs/DEPLOY.md). Two modes:
#  A) Fixed address (recommended): user env var TUNNEL_NAME set -> `cloudflared tunnel run <name>`.
#     client/public/config.json is set once by hand to wss://<your hostname>.
#  B) Quick tunnel (no domain): TUNNEL_NAME empty -> `cloudflared tunnel --url http://localhost:<PORT>`,
#     reads https://*.trycloudflare.com from the log, writes wss://... into client/public/config.json,
#     commits and pushes only that file -> GitHub Pages redeploys (1-2 min). -NoPush skips git.
# Restarts cloudflared 5 s after it exits.
param([switch]$NoPush)
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$config = Join-Path $root 'client\public\config.json'

$port = $env:PORT
if (-not $port) { $port = [Environment]::GetEnvironmentVariable('PORT', 'User') }
if (-not $port) { $port = '8787' }
$name = $env:TUNNEL_NAME
if (-not $name) { $name = [Environment]::GetEnvironmentVariable('TUNNEL_NAME', 'User') }

function Write-Log([string]$msg) {
  $log = Join-Path $logDir ('tunnel-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Add-Content -Path $log -Value ('[' + (Get-Date -Format o) + '] ' + $msg)
}

# Writes {"serverUrl": url} (UTF-8, no BOM) and pushes it. Returns early when nothing changed.
function Set-ServerUrl([string]$url) {
  $json = '{ "serverUrl": "' + $url + '" }' + "`n"
  $old = if (Test-Path $config) { [IO.File]::ReadAllText($config) } else { '' }
  if ($old -eq $json) { Write-Log "config.json already $url"; return }
  [IO.File]::WriteAllText($config, $json, (New-Object Text.UTF8Encoding($false)))
  Write-Log "config.json -> $url"
  if ($NoPush) { return }
  git -C $root add -- client/public/config.json
  git -C $root commit -m "chore(deploy): point client at tunnel $url" -- client/public/config.json
  git -C $root pull --rebase --autostash
  git -C $root push
  Write-Log "pushed (exit $LASTEXITCODE)"
}

while ($true) {
  if ($name) {
    Write-Log "named tunnel $name"
    cmd.exe /c "cloudflared tunnel --no-autoupdate run $name >> `"$(Join-Path $logDir 'cloudflared.log')`" 2>&1"
  } else {
    $err = Join-Path $logDir 'cloudflared-quick.err.log'
    $out = Join-Path $logDir 'cloudflared-quick.out.log'
    Remove-Item -Force -ErrorAction SilentlyContinue $err, $out
    Write-Log "quick tunnel -> http://localhost:$port"
    $proc = Start-Process -FilePath 'cloudflared' -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://localhost:$port") `
      -RedirectStandardError $err -RedirectStandardOutput $out -PassThru -WindowStyle Hidden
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
    if ($url) { Set-ServerUrl ($url -replace '^https://', 'wss://') } else { Write-Log 'no trycloudflare URL within 90 s' }
    $proc.WaitForExit()
  }
  Write-Log 'cloudflared exited, restarting in 5 s'
  Start-Sleep -Seconds 5
}

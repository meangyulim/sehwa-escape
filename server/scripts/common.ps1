# Shared helpers for the keeper, watchdog and check scripts (T3-60). Dot-source: . (Join-Path $PSScriptRoot 'common.ps1')
# ASCII only (Windows PowerShell 5.1 reads BOM-less scripts in the ANSI code page).

# Ctrl+C / Ctrl+Break sent to this console no longer end this process. A tool that stops a process by attaching to its
# console and sending Ctrl+C (GenerateConsoleCtrlEvent to group 0) hits every process on that console - that is how both
# keepers ended with 0xC000013A on 12/13. The ignore flag is inherited by children. Closing the console still ends it.
function Disable-ConsoleCtrlC {
  if (-not ('SehwaCtrl' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class SehwaCtrl {
  public delegate bool Handler(uint type);
  [DllImport("kernel32.dll")] static extern bool SetConsoleCtrlHandler(Handler h, bool add);
  static readonly Handler keep = Swallow;
  static bool Swallow(uint type) { return type <= 1; }   // 0 = CTRL_C, 1 = CTRL_BREAK; close/logoff/shutdown go on
  public static bool Install() { SetConsoleCtrlHandler(null, true); return SetConsoleCtrlHandler(keep, true); }
}
'@
  }
  [void][SehwaCtrl]::Install()
}

# $true while the keeper for 'server' or 'tunnel' runs (it holds the named mutex for its whole life).
function Test-Keeper([string]$name) {
  try { $m = [System.Threading.Mutex]::OpenExisting("Local\SehwaEscape-$name"); $m.Dispose(); return $true } catch { return $false }
}

# HTTP status of a GET (any status counts: the game server answers 426 to a plain request), 0 if nothing answered.
function Get-HttpStatus([string]$url, [int]$timeoutSec = 10) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  try {
    $req = [Net.HttpWebRequest]::Create($url)
    $req.Timeout = $timeoutSec * 1000
    $req.ReadWriteTimeout = $timeoutSec * 1000
    $req.AllowAutoRedirect = $true
    $res = $req.GetResponse()
    $code = [int]$res.StatusCode
    $res.Close()
    return $code
  } catch [Net.WebException] {
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode; $_.Exception.Response.Close(); return $code }
    return 0
  } catch { return 0 }
}

# GET a small text body, $null on failure.
function Get-HttpText([string]$url, [int]$timeoutSec = 10) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  try {
    $req = [Net.HttpWebRequest]::Create($url)
    $req.Timeout = $timeoutSec * 1000
    $res = $req.GetResponse()
    $sr = New-Object IO.StreamReader($res.GetResponseStream(), [Text.Encoding]::UTF8)
    $text = $sr.ReadToEnd()
    $sr.Close(); $res.Close()
    return $text
  } catch { return $null }
}

# serverUrl from a config.json file, $null if missing.
function Get-ConfigUrl([string]$path) {
  if (-not (Test-Path $path)) { return $null }
  try { return ([IO.File]::ReadAllText($path) | ConvertFrom-Json).serverUrl } catch { return $null }
}

# The address cloudflared serves right now: quick tunnel -> read from its log; named tunnel -> config.json.
function Get-LiveTunnelUrl([string]$root) {
  $named = $env:TUNNEL_NAME
  if (-not $named) { $named = [Environment]::GetEnvironmentVariable('TUNNEL_NAME', 'User') }
  if ($named) { return Get-ConfigUrl (Join-Path $root 'client\public\config.json') }
  foreach ($f in @('cloudflared-quick.err.log', 'cloudflared-quick.out.log')) {
    $p = Join-Path $root "logs\$f"
    if (Test-Path $p) {
      $m = Select-String -Path $p -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
      if ($m) { return ($m.Matches[0].Value -replace '^https://', 'wss://') }
    }
  }
  return $null
}

# The cloudflared started by the tunnel keeper (logs/cloudflared.pid), $null if it is not running.
function Get-TunnelProcess([string]$root) {
  $pidFile = Join-Path $root 'logs\cloudflared.pid'
  if (-not (Test-Path $pidFile)) { return $null }
  $p = Get-Process -Id ([int](Get-Content $pidFile -Raw)) -ErrorAction SilentlyContinue
  if ($p -and $p.ProcessName -eq 'cloudflared') { return $p }
  return $null
}

function Get-ServerPort {
  $port = $env:PORT
  if (-not $port) { $port = [Environment]::GetEnvironmentVariable('PORT', 'User') }
  if (-not $port) { $port = '8787' }
  return $port
}

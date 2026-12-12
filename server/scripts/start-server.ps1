# Game server keeper: runs `npm run start` and restarts it 5 s after it exits.
# Started at logon by the scheduled task from install-tasks.ps1 (docs/DEPLOY.md).
# Env: TEACHER_PIN (required, user env var - never in code), PORT (optional, default 8787).
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null

if (-not $env:TEACHER_PIN) { $env:TEACHER_PIN = [Environment]::GetEnvironmentVariable('TEACHER_PIN', 'User') }
if (-not $env:PORT) { $p = [Environment]::GetEnvironmentVariable('PORT', 'User'); if ($p) { $env:PORT = $p } }

Set-Location $root
while ($true) {
  $log = Join-Path $logDir ('server-' + (Get-Date -Format 'yyyyMMdd') + '.log')
  Add-Content -Path $log -Value ('[' + (Get-Date -Format o) + '] start')
  if (-not $env:TEACHER_PIN) { Add-Content -Path $log -Value 'WARN TEACHER_PIN is not set: teacher logins will be refused' }
  cmd.exe /c "npm run start >> `"$log`" 2>&1"
  Add-Content -Path $log -Value ('[' + (Get-Date -Format o) + '] exit ' + $LASTEXITCODE + ', restarting in 5 s')
  Start-Sleep -Seconds 5
}

# Registers two scheduled tasks that start at logon of the current user (docs/DEPLOY.md):
#   SehwaEscape-server -> start-server.ps1, SehwaEscape-tunnel -> start-tunnel.ps1
# Run once in PowerShell on the mini PC:  powershell -ExecutionPolicy Bypass -File server\scripts\install-tasks.ps1
# Remove:  Unregister-ScheduledTask -TaskName SehwaEscape-server,SehwaEscape-tunnel -Confirm:$false
$ErrorActionPreference = 'Stop'
$ps = (Get-Command powershell.exe).Source
foreach ($n in @('server', 'tunnel')) {
  $script = Join-Path $PSScriptRoot "start-$n.ps1"
  $action = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
  Register-ScheduledTask -TaskName "SehwaEscape-$n" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
  Write-Output "registered SehwaEscape-$n"
}

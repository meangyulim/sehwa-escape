# Registers the scheduled tasks for the current user (docs/DEPLOY.md). No admin rights needed.
#   SehwaEscape-server   -> start-server.ps1  (at logon)
#   SehwaEscape-tunnel   -> start-tunnel.ps1  (at logon)
#   SehwaEscape-watchdog -> watchdog.ps1      (at logon, then every 5 minutes; starts a dead keeper again - T3-60)
# Run once in PowerShell on the mini PC:  powershell -ExecutionPolicy Bypass -File server\scripts\install-tasks.ps1
# Running it again replaces the tasks; keepers that are running keep running (the watchdog brings back any that are not).
# Remove:  Unregister-ScheduledTask -TaskName SehwaEscape-server,SehwaEscape-tunnel,SehwaEscape-watchdog -Confirm:$false
$ErrorActionPreference = 'Stop'
$ps = (Get-Command powershell.exe).Source
$conhost = Join-Path $env:WINDIR 'System32\conhost.exe'
foreach ($n in @('server', 'tunnel')) {
  $script = Join-Path $PSScriptRoot "start-$n.ps1"
  $action = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName "SehwaEscape-$n" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
  Write-Output "registered SehwaEscape-$n"
}

# The watchdog runs every 5 minutes, so it starts through a headless console (no window flashing on the desktop).
$script = Join-Path $PSScriptRoot 'watchdog.ps1'
$action = New-ScheduledTaskAction -Execute $conhost -Argument "--headless `"$ps`" -NoProfile -ExecutionPolicy Bypass -File `"$script`""
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$logon.Delay = 'PT1M'
$every = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 4) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'SehwaEscape-watchdog' -Action $action -Trigger @($logon, $every) -Settings $settings -Force | Out-Null
Write-Output 'registered SehwaEscape-watchdog'

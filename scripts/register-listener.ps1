# Registers the resident Telegram bot as a Windows scheduled task, started at
# logon. Run: powershell -ExecutionPolicy Bypass -File scripts\register-listener.ps1 [-Hidden]
#
# -Hidden starts it through start-bot-hidden.ps1, so no console window shows and
# the output goes to data\bot.log instead. Registering the task itself needs no
# administrator rights either way.
param([switch]$Hidden)

$ErrorActionPreference = "Stop"

$taskName = "JobFinder Telegram Listener"
$projectDir = Split-Path -Parent $PSScriptRoot
$nodeExe = (Get-Command node).Source

if ($Hidden) {
  $launcher = Join-Path $PSScriptRoot "start-bot-hidden.ps1"
  $arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`" -NodeExe `"$nodeExe`""
  $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $arguments -WorkingDirectory $projectDir
} else {
  # --env-file is not optional: the app reads its secrets from process.env and
  # no longer parses .env itself, so a bare `node src\telegram-listener.ts`
  # starts a bot with no token.
  $action = New-ScheduledTaskAction -Execute $nodeExe -Argument "--env-file=.env src\telegram-listener.ts" -WorkingDirectory $projectDir
}

$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME

# -AllowStartIfOnBatteries and -DontStopIfGoingOnBatteries are not optional on a
# laptop: Windows otherwise kills the task the moment the charger comes out and
# refuses to start it again until it goes back in. The bot then looks like it is
# running while doing nothing, with no error anywhere.
$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -MultipleInstances IgnoreNew `
  -RestartCount 10 `
  -RestartInterval (New-TimeSpan -Minutes 5)

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Description "Job Finder: approval buttons in Telegram, mail monitoring, job search every 2 hours" -Force | Out-Null

Start-ScheduledTask -TaskName $taskName

if ($Hidden) {
  Write-Host "Bot registered with no console window; log: $projectDir\data\bot.log"
} else {
  Write-Host "Bot registered and started; its console window shows the log."
}

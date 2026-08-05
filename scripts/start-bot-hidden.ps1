# Starts the bot with no visible console window and appends everything it prints
# to data\bot.log. Registered as the scheduled-task action by
# register-listener.ps1 -Hidden; not meant to be run by hand.
#
# The window is hidden by the -WindowStyle Hidden flag on the PowerShell that
# runs this file: cmd and node then attach to that already-hidden console
# instead of creating one of their own. cmd does the redirect because its
# operators capture a native program's output exactly as written, streams and
# crashes included.
$ErrorActionPreference = "Stop"

$projectDir = Split-Path -Parent $PSScriptRoot
$nodeExe = (Get-Command node).Source
$logFile = Join-Path $projectDir "data\bot.log"

New-Item -ItemType Directory -Force (Split-Path $logFile) | Out-Null
Set-Location $projectDir

& cmd.exe /c "`"$nodeExe`" --env-file=.env src\telegram-listener.ts >> `"$logFile`" 2>&1"

# Hand the bot's exit code back to Task Scheduler. Without this the script ends
# with 0 whatever happened, the scheduler records a clean finish, and its
# restart-on-failure never fires — a crashed bot then simply stays dead.
exit $LASTEXITCODE

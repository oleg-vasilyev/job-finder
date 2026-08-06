# Starts the bot with no visible console window and appends everything it prints
# to data\bot.log. Registered as the scheduled-task action by
# register-listener.ps1 -Hidden; not meant to be run by hand.
#
# The window is hidden by the -WindowStyle Hidden flag on the PowerShell that
# runs this file: cmd and node then attach to that already-hidden console
# instead of creating one of their own. cmd does the redirect because its
# operators capture a native program's output exactly as written, streams and
# crashes included.
param([string]$NodeExe)

$ErrorActionPreference = "Stop"

$projectDir = Split-Path -Parent $PSScriptRoot
$logFile = Join-Path $projectDir "data\bot.log"

New-Item -ItemType Directory -Force (Split-Path $logFile) | Out-Null
Set-Location $projectDir

# The path is baked in at registration, the way the visible variant does it.
# At logon the task can start before the user PATH is built, so resolving node
# here failed before the redirect below existed: the task recorded exit 1 and
# bot.log held no trace of why. Falling back to PATH keeps a hand-run working.
#
# Keep this file ASCII. Windows PowerShell 5.1 reads a BOM-less script as ANSI,
# and the second byte of a UTF-8 em dash is a closing quote in CP1252 - one
# dash in a string ends it and the rest of the file stops parsing.
if (-not $NodeExe -or -not (Test-Path $NodeExe)) {
  $found = Get-Command node -ErrorAction SilentlyContinue
  if (-not $found) {
    $reason = "node not found on PATH - reinstall Node, then run: npm run tools -- autostart"
    "$(Get-Date -Format o) ERROR listener: $reason" |
      Out-File -FilePath $logFile -Append -Encoding utf8
    exit 1
  }

  $NodeExe = $found.Source
}

& cmd.exe /c "`"$NodeExe`" --env-file=.env src\telegram-listener.ts >> `"$logFile`" 2>&1"

# Hand the bot's exit code back to Task Scheduler. Without this the script ends
# with 0 whatever happened, the scheduler records a clean finish, and its
# restart-on-failure never fires: a crashed bot then simply stays dead.
exit $LASTEXITCODE

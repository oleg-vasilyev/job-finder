# Регистрирует резидентный Telegram-листенер (кнопки апрува + Gmail-монитор каждые 20 мин).
# Запуск: powershell -ExecutionPolicy Bypass -File scripts\register-listener.ps1

$projectDir = Split-Path -Parent $PSScriptRoot
$nodeExe = (Get-Command node).Source

$action = New-ScheduledTaskAction -Execute $nodeExe -Argument "src\telegram-listener.ts" -WorkingDirectory $projectDir
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 10 -RestartInterval (New-TimeSpan -Minutes 5)

Register-ScheduledTask -TaskName "JobFinder Telegram Listener" -Action $action -Trigger $trigger -Settings $settings -Description "Автопоиск работы: кнопки апрува в Telegram + мониторинг почты" -Force

Start-ScheduledTask -TaskName "JobFinder Telegram Listener"
Write-Host "Листенер зарегистрирован (автозапуск при логоне) и запущен."

# Регистрирует задачу Windows Task Scheduler: конвейер каждые 2 часа.
# Запуск: powershell -ExecutionPolicy Bypass -File scripts\register-schedule.ps1

$projectDir = Split-Path -Parent $PSScriptRoot
$nodeExe = (Get-Command node).Source

$action = New-ScheduledTaskAction -Execute $nodeExe -Argument "src\run.ts" -WorkingDirectory $projectDir
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 2) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 45) -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName "JobFinder Pipeline" -Action $action -Trigger $trigger -Settings $settings -Description "Автопоиск работы: сбор вакансий, скоринг, борда, дайджест" -Force

Write-Host "Задача 'JobFinder Pipeline' зарегистрирована: каждые 2 часа."

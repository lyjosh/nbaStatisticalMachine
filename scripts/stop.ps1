$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$processFile = Join-Path $projectRoot '.tools\dev-processes.json'
if (-not (Test-Path -LiteralPath $processFile)) { Write-Output 'No recorded development processes.'; return }
$records = Get-Content -LiteralPath $processFile -Raw | ConvertFrom-Json
foreach ($record in $records) {
    $process = Get-Process -Id $record.processId -ErrorAction SilentlyContinue
    # Match creation time as well as PID to avoid stopping a later unrelated process.
    if ($process -and $process.StartTime.ToUniversalTime().ToString('o') -eq $record.started) {
        Stop-Process -Id $process.Id
    }
}
Remove-Item -LiteralPath $processFile
Write-Output 'Stopped the recorded CourtVision development processes.'

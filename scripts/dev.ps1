param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$pythonPath = Join-Path $projectRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) { throw 'Run the setup instructions in README.md first.' }
$nodePath = (Get-Command node -ErrorAction Stop).Source
New-Item -ItemType Directory -Path (Join-Path $projectRoot '.tools') -Force | Out-Null
$apiProcess = Start-Process -FilePath $pythonPath -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000') -WorkingDirectory (Join-Path $projectRoot 'backend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $projectRoot '.tools\api.log') -RedirectStandardError (Join-Path $projectRoot '.tools\api-error.log') -PassThru
$webProcess = Start-Process -FilePath $nodePath -ArgumentList @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--strictPort') -WorkingDirectory (Join-Path $projectRoot 'frontend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $projectRoot '.tools\web.log') -RedirectStandardError (Join-Path $projectRoot '.tools\web-error.log') -PassThru
@($apiProcess, $webProcess) | ForEach-Object { @{ processId = $_.Id; started = $_.StartTime.ToUniversalTime().ToString('o') } } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $projectRoot '.tools\dev-processes.json')
Write-Output 'CourtVision: http://127.0.0.1:5173 | API docs: http://127.0.0.1:8000/docs'
if (-not $NoBrowser) { Start-Process 'http://127.0.0.1:5173' }

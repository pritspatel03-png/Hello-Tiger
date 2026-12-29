# Run by Windows twice a day: starts Docker if it is off, saves a backup, writes to log.txt in the backup folder. Set up: kit/BACKUPS.md
param([Parameter(Mandatory)][string]$Project, [Parameter(Mandatory)][string]$Folder)
Set-Location (Split-Path $PSScriptRoot)
$env:NODE_OPTIONS = '--use-system-ca --no-deprecation'
$log = Join-Path $Folder 'log.txt'
function Test-Docker { cmd /c "docker info >nul 2>&1"; $LASTEXITCODE -eq 0 }
"--- $(Get-Date -Format 'yyyy-MM-dd HH:mm')" | Out-File $log -Append -Encoding ascii
$started = -not (Test-Docker)
if ($started) {
  Start-Process "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
  for ($i = 0; $i -lt 60 -and -not (Test-Docker); $i++) { Start-Sleep 5 }
}
cmd /c "node supabase\backup.mjs save $Project `"$Folder`" >> `"$log`" 2>&1"
$code = $LASTEXITCODE
if ($code) { "FAILED ($code)" | Out-File $log -Append -Encoding ascii }
if ($started) { cmd /c "docker desktop stop >nul 2>&1" } # it was off, so leave it off
exit $code

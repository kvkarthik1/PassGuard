$ErrorActionPreference="Continue"
$State=Join-Path $PSScriptRoot ".passguard-processes.json"
if (!(Test-Path $State)) { Write-Host "No PassGuard-managed process record found."; exit 0 }
try { $s=Get-Content $State -Raw | ConvertFrom-Json } catch { Write-Host "Process record unreadable; nothing stopped."; exit 1 }
foreach ($n in @("FrontendPid","BackendPid")) {
  $id=$s.$n
  if ($id) {
    & taskkill.exe /PID ([int]$id) /T /F 2>$null | Out-Null
    Write-Host "Stopped $n ($id), if it was running."
  }
}
Remove-Item $State -Force -ErrorAction SilentlyContinue
Write-Host "PassGuard stop completed."

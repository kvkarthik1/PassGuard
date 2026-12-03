$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$EnvFile = Join-Path $Root ".env"
$Python = Join-Path $Root ".venv\Scripts\python.exe"
$Frontend = Join-Path $Root "frontend"
$Logs = Join-Path $Root "logs"
$State = Join-Path $Root ".passguard-processes.json"
$Agent = "http://192.168.56.101:8765"

function Stop-Launch($m) { throw $m }
function EnvValue($key) {
  $line = Get-Content -LiteralPath $EnvFile | Where-Object { $_ -match "^\s*$([regex]::Escape($key))\s*=" } | Select-Object -Last 1
  if (-not $line) { return "" }
  $v = ($line -replace "^\s*$([regex]::Escape($key))\s*=", "").Trim()
  if ($v.Length -ge 2 -and (($v[0] -eq '"' -and $v[-1] -eq '"') -or ($v[0] -eq "'" -and $v[-1] -eq "'"))) { $v = $v.Substring(1,$v.Length-2) }
  return $v
}
function HttpCode($url, $headers = $null) {
  try { $r = Invoke-WebRequest -Uri $url -Headers $headers -TimeoutSec 4 -UseBasicParsing; return [int]$r.StatusCode }
  catch { try { return [int]$_.Exception.Response.StatusCode } catch { return 0 } }
}
function WaitHealthy($url,$seconds) {
  $until=(Get-Date).AddSeconds($seconds)
  do { if ((HttpCode $url) -eq 200) { return $true }; Start-Sleep -Milliseconds 700 } while ((Get-Date) -lt $until)
  return $false
}
function PortListening($port) { return [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1) }
try {
  Write-Host "PassGuard startup checks..." -ForegroundColor Cyan
  if (!(Test-Path $EnvFile)) { Stop-Launch "Project .env is missing." }
  if (!(Test-Path $Python)) { Stop-Launch "Python virtual environment is missing." }
  if (!(Test-Path (Join-Path $Frontend "package.json")) -or !(Test-Path (Join-Path $Frontend "node_modules"))) { Stop-Launch "Frontend package/dependencies missing. Install frontend dependencies once." }
  $token=EnvValue "PASSGUARD_KALI_AGENT_TOKEN"
  $url=(EnvValue "PASSGUARD_KALI_AGENT_URL").TrimEnd("/")
  if ($token.Length -lt 40) { Stop-Launch "Saved Kali token is missing or malformed. Token was not displayed." }
  if ($url -ne $Agent) { Stop-Launch "Kali agent URL in .env does not match $Agent. No configuration was changed." }
  New-Item -ItemType Directory -Force $Logs | Out-Null

  if ((HttpCode "$Agent/health") -ne 200) { Stop-Launch "Kali agent is unreachable. Start Kali and run ~/start-passguard-agent.sh first." }
  $auth=HttpCode "$Agent/jobs/00000000-0000-4000-8000-000000000000" @{Authorization="Bearer $token"}
  if ($auth -ne 404) { Stop-Launch "Kali authentication preflight failed (HTTP $auth). Token was not displayed or changed." }
  Write-Host "[OK] Kali agent and token verified." -ForegroundColor Green

  $pids=@{}
  if (PortListening 8000) {
    if ((HttpCode "http://127.0.0.1:8000/api/health") -ne 200) { Stop-Launch "Port 8000 is occupied by an unexpected service." }
    Write-Host "[OK] Existing PassGuard backend reused."
  } else {
    $p=Start-Process -FilePath $Python -ArgumentList @("-m","uvicorn","backend.app.main:app","--host","127.0.0.1","--port","8000") -WorkingDirectory $Root -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $Logs "backend.log") -RedirectStandardError (Join-Path $Logs "backend-error.log")
    $pids.BackendPid=$p.Id
    if (!(WaitHealthy "http://127.0.0.1:8000/api/health" 40)) { Stop-Launch "Backend failed health check. Inspect logs\backend-error.log." }
    Write-Host "[OK] Backend started."
  }

  if (PortListening 5173) {
    if ((HttpCode "http://127.0.0.1:5173/") -ne 200) { Stop-Launch "Port 5173 is occupied by an unexpected service." }
    Write-Host "[OK] Existing frontend reused."
  } else {
    $p=Start-Process -FilePath $env:ComSpec -ArgumentList @("/d","/c","npm.cmd run dev") -WorkingDirectory $Frontend -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $Logs "frontend.log") -RedirectStandardError (Join-Path $Logs "frontend-error.log")
    $pids.FrontendPid=$p.Id
    if (!(WaitHealthy "http://127.0.0.1:5173/" 50)) { Stop-Launch "Frontend failed health check. Inspect logs\frontend-error.log." }
    Write-Host "[OK] Frontend started."
  }
  if ($pids.Count -gt 0) { $pids | ConvertTo-Json | Set-Content -LiteralPath $State -Encoding UTF8 }
  Write-Host "`nPassGuard ready: http://localhost:5173" -ForegroundColor Green
  Write-Host "Logs: $Logs"
  Start-Process "http://localhost:5173"
} catch {
  Write-Host "STARTUP STOPPED: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Existing .env and token files were not modified." -ForegroundColor Yellow
  exit 1
}

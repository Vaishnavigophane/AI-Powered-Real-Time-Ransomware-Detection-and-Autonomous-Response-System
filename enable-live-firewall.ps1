#Requires -RunAsAdministrator
<#
.SYNOPSIS
  Switches Sentra Security AI from safe simulation mode to authorized live Windows Defender Firewall mode.
  Run ONLY from an elevated (Administrator) PowerShell terminal.
#>
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$EnvFile = Join-Path $ProjectRoot "backend\.env"

if (-not (Test-Path $EnvFile)) {
    throw "Missing backend\.env"
}

Write-Host "WARNING: This enables REAL Windows Defender Firewall rule creation via netsh advfirewall." -ForegroundColor Yellow
Write-Host "Every live rule change will still require typing: APPLY WINDOWS FIREWALL RULE" -ForegroundColor Yellow
$confirm = Read-Host "Type YES to enable live firewall mode in backend\.env"
if ($confirm -ne "YES") {
    Write-Host "Cancelled. Simulation mode remains active." -ForegroundColor Green
    exit 0
}

$content = Get-Content $EnvFile -Raw
$content = $content -replace "(?m)^FIREWALL_SIMULATION=.*$", "FIREWALL_SIMULATION=false"
$content = $content -replace "(?m)^FIREWALL_ENABLE_REAL=.*$", "FIREWALL_ENABLE_REAL=true"
Set-Content -Path $EnvFile -Value $content -NoNewline

Write-Host "Updated backend\.env: FIREWALL_SIMULATION=false, FIREWALL_ENABLE_REAL=true" -ForegroundColor Green
Write-Host "Restart the NestJS backend (or run .\start-sentra.ps1) from an Administrator terminal." -ForegroundColor Cyan

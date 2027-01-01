#Requires -RunAsAdministrator
<#
.SYNOPSIS
  Switches Sentra Security AI between safe simulation mode (default) and
  authorized live Windows Defender Firewall mode.
  Run ONLY from an elevated (Administrator) PowerShell terminal.
  Does NOT disable Windows Defender Firewall and does NOT remove existing rules.
#>
param(
    [switch]$Disable
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$EnvFile = Join-Path $ProjectRoot "backend\.env"

if (-not (Test-Path $EnvFile)) {
    throw "Missing backend\.env"
}

if ($Disable) {
    $content = Get-Content $EnvFile -Raw
    if ($content -match "(?m)^FIREWALL_SIMULATION=") {
        $content = $content -replace "(?m)^FIREWALL_SIMULATION=.*$", "FIREWALL_SIMULATION=true"
    } else {
        $content = $content.TrimEnd() + "`r`nFIREWALL_SIMULATION=true`r`n"
    }
    if ($content -match "(?m)^FIREWALL_ENABLE_REAL=") {
        $content = $content -replace "(?m)^FIREWALL_ENABLE_REAL=.*$", "FIREWALL_ENABLE_REAL=false"
    } else {
        $content = $content.TrimEnd() + "`r`nFIREWALL_ENABLE_REAL=false`r`n"
    }
    Set-Content -Path $EnvFile -Value $content -NoNewline
    Write-Host "Restored safe SIMULATION mode in backend\.env (FIREWALL_SIMULATION=true, FIREWALL_ENABLE_REAL=false)." -ForegroundColor Green
    exit 0
}

Write-Host "WARNING: This enables REAL Windows Defender Firewall rule creation via netsh advfirewall." -ForegroundColor Yellow
Write-Host "Only rules prefixed with SentraBlock_ / SentraAllow_ will ever be created or deleted." -ForegroundColor Yellow
Write-Host "Every live rule change will still require typing: APPLY WINDOWS FIREWALL RULE" -ForegroundColor Yellow
$confirm = Read-Host "Type YES to enable live firewall mode in backend\.env"
if ($confirm -ne "YES") {
    Write-Host "Cancelled. Simulation mode remains active." -ForegroundColor Green
    exit 0
}

$content = Get-Content $EnvFile -Raw
if ($content -match "(?m)^FIREWALL_SIMULATION=") {
    $content = $content -replace "(?m)^FIREWALL_SIMULATION=.*$", "FIREWALL_SIMULATION=false"
} else {
    $content = $content.TrimEnd() + "`r`nFIREWALL_SIMULATION=false`r`n"
}
if ($content -match "(?m)^FIREWALL_ENABLE_REAL=") {
    $content = $content -replace "(?m)^FIREWALL_ENABLE_REAL=.*$", "FIREWALL_ENABLE_REAL=true"
} else {
    $content = $content.TrimEnd() + "`r`nFIREWALL_ENABLE_REAL=true`r`n"
}
Set-Content -Path $EnvFile -Value $content -NoNewline

Write-Host "Updated backend\.env: FIREWALL_SIMULATION=false, FIREWALL_ENABLE_REAL=true" -ForegroundColor Green
Write-Host "To revert anytime, run: .\enable-live-firewall.ps1 -Disable" -ForegroundColor Cyan
Write-Host "Restart the NestJS backend (or run .\start-sentra.ps1) from an Administrator terminal." -ForegroundColor Cyan

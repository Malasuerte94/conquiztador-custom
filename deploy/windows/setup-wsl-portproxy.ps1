# Run this from an elevated Windows PowerShell.
# It forwards public Windows ports 80/443 into the current WSL VM.

$ErrorActionPreference = "Stop"
$netsh = "$env:WINDIR\System32\netsh.exe"

$wslIp = (wsl.exe hostname -I).Trim().Split(" ")[0]
if (-not $wslIp) {
    throw "Could not detect WSL IP with 'wsl.exe hostname -I'."
}

Write-Host "Detected WSL IP: $wslIp"

foreach ($port in @(80, 443)) {
    & $netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=$port 2>$null | Out-Null
    & $netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=$port connectaddress=$wslIp connectport=$port
}

if (-not (Get-NetFirewallRule -DisplayName "Conquizitdor HTTP 80" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "Conquizitdor HTTP 80" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 80 | Out-Null
}

if (-not (Get-NetFirewallRule -DisplayName "Conquizitdor HTTPS 443" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "Conquizitdor HTTPS 443" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 443 | Out-Null
}

Write-Host ""
Write-Host "Current Windows portproxy rules:"
& $netsh interface portproxy show v4tov4

Write-Host ""
Write-Host "Done. Router must forward TCP 80 and 443 to the Windows LAN IP."

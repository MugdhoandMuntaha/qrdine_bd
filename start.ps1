param(
    [switch]$SeparateWindows,
    [switch]$Tunnel,
    [switch]$NoKill
)

$ErrorActionPreference = "Stop"

$apps = @(
    @{ Name = "API Gateway";      Dir = "api";         Port = 3000; Script = "dev:api" },
    @{ Name = "Customer Site";    Dir = "customer";    Port = 3001; Script = "dev:customer" },
    @{ Name = "Restaurant Admin"; Dir = "admin";       Port = 3002; Script = "dev:admin" },
    @{ Name = "Staff POS";        Dir = "staff";       Port = 3003; Script = "dev:staff" },
    @{ Name = "Kitchen KDS";      Dir = "kitchen";     Port = 3004; Script = "dev:kitchen" },
    @{ Name = "Super Admin";      Dir = "super-admin"; Port = 3005; Script = "dev:super-admin" }
)

function Get-PreferredLanIp {
    try {
        $addrs = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object {
                $_.IPAddress -notlike "127.*" -and
                $_.IPAddress -notlike "169.254.*" -and
                $_.PrefixOrigin -ne "WellKnown"
            } |
            Sort-Object @{ Expression = { if ($_.InterfaceAlias -match "Wi-?Fi|WLAN|Wireless") { 0 } else { 1 } } },
                        @{ Expression = { if ($_.IPAddress -like "192.168.56.*") { 1 } else { 0 } } }
        $first = $addrs | Select-Object -First 1
        if ($first) { return $first.IPAddress }
    } catch {
        # Safe fallback below
    }
    try {
        $ips = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
            Where-Object {
                $_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
                $_.IPAddressToString -notlike "127.*" -and
                $_.IPAddressToString -notlike "169.254.*"
            }
        $first = $ips | Select-Object -First 1
        if ($first) { return $first.IPAddressToString }
    } catch {
        # Ignore if offline
    }
    return $null
}

Push-Location -Path $PSScriptRoot
try {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Write-Error "Node.js is not installed or not in PATH."
        exit 1
    }

    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        Write-Error "npm is not installed or not in PATH."
        exit 1
    }

    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot "node_modules"))) {
        Write-Host "node_modules not found. Running npm install..." -ForegroundColor Yellow
        & npm install
        if ($LASTEXITCODE -ne 0) {
            Write-Error "npm install failed with exit code $LASTEXITCODE."
            exit $LASTEXITCODE
        }
    }

    # Ensure API has local environment file if root .env.local exists
    $rootEnv = Join-Path $PSScriptRoot ".env.local"
    $apiEnv = Join-Path $PSScriptRoot "apps\api\.env.local"
    if ((Test-Path -LiteralPath $rootEnv) -and -not (Test-Path -LiteralPath $apiEnv)) {
        Copy-Item -LiteralPath $rootEnv -Destination $apiEnv -Force
        Write-Host "Copied .env.local to apps\api\.env.local for API Gateway." -ForegroundColor Yellow
    }

    # Free ports 3000-3005 and remove stale Next.js 16 dev locks
    if (-not $NoKill) {
        $ports = @($apps | ForEach-Object { [int]$_.Port })
        $conns = Get-NetTCPConnection -LocalPort $ports -State Listen -ErrorAction SilentlyContinue
        if ($conns) {
            $ownerPids = $conns.OwningProcess | Sort-Object -Unique
            foreach ($ownerPid in $ownerPids) {
                if ($ownerPid -and $ownerPid -ne $PID) {
                    Write-Host "Stopping existing process PID $ownerPid on ports 3000-3005..." -ForegroundColor DarkYellow
                    Stop-Process -Id $ownerPid -Force -ErrorAction SilentlyContinue
                }
            }
            for ($i = 0; $i -lt 10; $i++) {
                Start-Sleep -Milliseconds 300
                $still = Get-NetTCPConnection -LocalPort $ports -State Listen -ErrorAction SilentlyContinue
                if (-not $still) { break }
            }
        }

        foreach ($app in $apps) {
            $lockFile = Join-Path $PSScriptRoot ("apps\{0}\.next\dev\lock" -f $app.Dir)
            if (Test-Path -LiteralPath $lockFile) {
                Remove-Item -LiteralPath $lockFile -Force -ErrorAction SilentlyContinue
            }
        }
    }

    # Detect LAN IP so phones and QR links can reach the dev servers
    $lanIp = Get-PreferredLanIp
    if ($lanIp) {
        if (-not $env:DEV_LAN_IP) {
            $env:DEV_LAN_IP = $lanIp
        }
        if (-not $env:NEXT_PUBLIC_LAN_CUSTOMER_URL) {
            $env:NEXT_PUBLIC_LAN_CUSTOMER_URL = "http://${lanIp}:3001"
        }
    }

    Write-Host ""
    Write-Host "==================================================================" -ForegroundColor Cyan
    Write-Host "  QR Dine Monorepo - Starting 6 Next.js Apps (0.0.0.0:3000-3005)  " -ForegroundColor Cyan
    Write-Host "==================================================================" -ForegroundColor Cyan
    foreach ($app in $apps) {
        $localUrl = "http://localhost:$($app.Port)"
        $netUrl = if ($lanIp) { "http://${lanIp}:$($app.Port)" } else { "(no LAN IP detected)" }
        Write-Host ("  {0,-18} {1,-24} |  {2}" -f $app.Name, $localUrl, $netUrl) -ForegroundColor White
    }
    Write-Host "==================================================================" -ForegroundColor Cyan
    Write-Host ""

    if ($Tunnel) {
        $tunnelCmd = "`$Host.UI.RawUI.WindowTitle = 'QR Dine - HTTPS Tunnel (3001)'; npx --yes cloudflared tunnel --url http://localhost:3001"
        Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $tunnelCmd) -WorkingDirectory $PSScriptRoot | Out-Null
        Write-Host "Launched Cloudflare HTTPS tunnel in a separate window (for phone camera QR scanner)." -ForegroundColor Green
        Write-Host ""
    }

    if ($SeparateWindows) {
        $nextBin = Join-Path $PSScriptRoot "node_modules\next\dist\bin\next"
        if (-not (Test-Path -LiteralPath $nextBin)) {
            Write-Error "Next.js binary not found at $nextBin. Run npm install first."
            exit 1
        }
        $escapedNextBin = $nextBin.Replace("'", "''")
        $escapedLanIp = if ($env:DEV_LAN_IP) { $env:DEV_LAN_IP.Replace("'", "''") } else { "" }
        $escapedLanCustomer = if ($env:NEXT_PUBLIC_LAN_CUSTOMER_URL) { $env:NEXT_PUBLIC_LAN_CUSTOMER_URL.Replace("'", "''") } else { "" }

        foreach ($app in $apps) {
            $appDir = Join-Path $PSScriptRoot ("apps\" + $app.Dir)
            $escapedAppDir = $appDir.Replace("'", "''")
            $title = "QR Dine - $($app.Name) ($($app.Port))"
            $cmd = "`$Host.UI.RawUI.WindowTitle = '$title'; " +
                   "`$env:DEV_LAN_IP = '$escapedLanIp'; " +
                   "`$env:NEXT_PUBLIC_LAN_CUSTOMER_URL = '$escapedLanCustomer'; " +
                   "Set-Location -LiteralPath '$escapedAppDir'; " +
                   "& node '$escapedNextBin' dev -H 0.0.0.0 -p $($app.Port)"
            Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $cmd) -WorkingDirectory $appDir | Out-Null
            Write-Host "Launched $($app.Name) in a new window (http://localhost:$($app.Port))" -ForegroundColor Green
        }
        Write-Host ""
        Write-Host "All 6 apps launched in separate PowerShell windows." -ForegroundColor Green
    } else {
        Write-Host "Running all 6 apps in this terminal. Press Ctrl+C to stop all." -ForegroundColor Gray
        Write-Host ""
        & node (Join-Path $PSScriptRoot "scripts\dev-all.mjs")
        if ($LASTEXITCODE -ne 0) {
            exit $LASTEXITCODE
        }
    }
} finally {
    Pop-Location
}

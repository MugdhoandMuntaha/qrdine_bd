param(
    [switch]$SeparateWindows
)

$ErrorActionPreference = "Stop"

$apps = @(
    @{ Name = "API Gateway";     Script = "dev:api";         Url = "http://localhost:3000" },
    @{ Name = "Customer Site";   Script = "dev:customer";    Url = "http://localhost:3001" },
    @{ Name = "Restaurant Admin";Script = "dev:admin";       Url = "http://localhost:3002" },
    @{ Name = "Staff POS";       Script = "dev:staff";       Url = "http://localhost:3003" },
    @{ Name = "Kitchen KDS";     Script = "dev:kitchen";     Url = "http://localhost:3004" },
    @{ Name = "Super Admin";     Script = "dev:super-admin"; Url = "http://localhost:3005" }
)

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

    Write-Host ""
    Write-Host "==================================================" -ForegroundColor Cyan
    Write-Host "  QR Dine Monorepo - Starting 6 Next.js Projects  " -ForegroundColor Cyan
    Write-Host "==================================================" -ForegroundColor Cyan
    foreach ($app in $apps) {
        Write-Host ("  {0,-18} {1}" -f $app.Name, $app.Url) -ForegroundColor White
    }
    Write-Host "==================================================" -ForegroundColor Cyan
    Write-Host ""

    if ($SeparateWindows) {
        $escapedRoot = $PSScriptRoot.Replace("'", "''")
        foreach ($app in $apps) {
            $title = "QR Dine - $($app.Name)"
            $cmd = "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location -LiteralPath '$escapedRoot'; npm run $($app.Script)"
            Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoExit", "-Command", $cmd) -WorkingDirectory $PSScriptRoot | Out-Null
            Write-Host "Launched $($app.Name) in a new window ($($app.Url))" -ForegroundColor Green
        }
        Write-Host ""
        Write-Host "All 6 apps launched in separate PowerShell windows." -ForegroundColor Green
    } else {
        Write-Host "Running all apps in this terminal. Press Ctrl+C to stop all." -ForegroundColor Gray
        Write-Host ""
        & node (Join-Path $PSScriptRoot "scripts\dev-all.mjs")
        if ($LASTEXITCODE -ne 0) {
            exit $LASTEXITCODE
        }
    }
} finally {
    Pop-Location
}

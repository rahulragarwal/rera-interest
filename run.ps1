<#
.SYNOPSIS
  Install, test, build and run the RERA delay interest calculator.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\run.ps1              # install deps, run tests, start the app
  powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode test   # tests + type check only
  powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode dev    # start the app only
  powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode build  # production build into .\dist
  powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode update-mclr # refresh the built-in SBI MCLR copy
  powershell -ExecutionPolicy Bypass -File .\run.ps1 -InstallNode # install Node.js LTS with winget if missing
  (The running app also checks SBI for new MCLR rates every time the page opens.)
#>
param(
    [ValidateSet('all', 'test', 'dev', 'build', 'preview', 'update-mclr')]
    [string]$Mode = 'all',
    [switch]$InstallNode
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Write-Step([string]$msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

function Initialize-Node {
    if (Get-Command node -ErrorAction SilentlyContinue) { return }
    $default = Join-Path $env:ProgramFiles 'nodejs'
    if (Test-Path (Join-Path $default 'node.exe')) {
        $env:Path = "$default;$env:Path"
        return
    }
    if (-not $InstallNode) {
        Write-Host 'Node.js was not found.' -ForegroundColor Yellow
        Write-Host 'Re-run with -InstallNode to install Node.js LTS via winget, or install it from https://nodejs.org'
        exit 1
    }
    Write-Step 'Installing Node.js LTS with winget'
    winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
    if ($LASTEXITCODE -ne 0) { throw 'winget install of Node.js failed.' }
    $env:Path = "$default;$env:Path"
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw 'Node.js installed but not on PATH. Open a new PowerShell window and run this script again.'
    }
}

function Invoke-Npm([string[]]$npmArgs) {
    & npm @npmArgs
    if ($LASTEXITCODE -ne 0) { throw "npm $($npmArgs -join ' ') failed (exit $LASTEXITCODE)." }
}

function Install-Deps {
    $stamp = 'node_modules\.package-lock.json'
    $stale = -not (Test-Path $stamp) -or ((Get-Item 'package.json').LastWriteTime -gt (Get-Item $stamp).LastWriteTime)
    if ($stale) {
        Write-Step 'Installing dependencies (npm install)'
        Invoke-Npm @('install', '--no-fund', '--no-audit')
    }
}

Initialize-Node
Write-Host "Node $(node -v), npm $(npm -v)"
Install-Deps

switch ($Mode) {
    'update-mclr' {
        Write-Step 'Fetching the latest MCLR from SBI'
        & node scripts/sbi-mclr.mjs --write
        if ($LASTEXITCODE -ne 0) { throw 'Could not update the MCLR data.' }
    }
    'test' {
        Write-Step 'Running unit tests'; Invoke-Npm @('test')
        Write-Step 'Type checking'; Invoke-Npm @('run', 'typecheck')
        Write-Host "`nAll checks passed." -ForegroundColor Green
    }
    'build' {
        Write-Step 'Building'; Invoke-Npm @('run', 'build')
        Write-Host "`nBuilt into .\dist" -ForegroundColor Green
    }
    'preview' {
        Write-Step 'Building'; Invoke-Npm @('run', 'build')
        Write-Step 'Serving the build at http://localhost:4173 (Ctrl+C to stop)'; Invoke-Npm @('run', 'preview', '--', '--open')
    }
    'dev' {
        Write-Step 'Starting the app at http://localhost:5173 (Ctrl+C to stop)'; Invoke-Npm @('run', 'dev')
    }
    'all' {
        Write-Step 'Running unit tests'; Invoke-Npm @('test')
        Write-Step 'Type checking'; Invoke-Npm @('run', 'typecheck')
        Write-Host "`nAll checks passed." -ForegroundColor Green
        Write-Step 'Starting the app at http://localhost:5173 (Ctrl+C to stop)'; Invoke-Npm @('run', 'dev')
    }
}

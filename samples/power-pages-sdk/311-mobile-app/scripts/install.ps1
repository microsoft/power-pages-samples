# Installs the 311 Service Requests mobile template into a Power Pages environment.
#
#   .\scripts\install.ps1 -EnvironmentUrl https://yourorg.crm.dynamics.com
#
# Before you run it:
#   - Power Platform CLI (pac) signed in:   pac auth create
#   - Azure CLI signed in (same account):    az login
#   - Node.js 20 or later
#
# What it does:
#   1. Packs and imports the data tables (solution "311Portal")
#   2. Loads sample categories, service types, requests and status updates
#   3. Builds the website and uploads it
#
# Uploading the website needs .js files allowed in the environment, and Dataverse blocks them by
# default. That's one setting for the whole environment, so if they're blocked the script explains
# what allowing them means and asks first, before it changes anything. -AllowJsUploads answers yes
# in advance; saying no stops the install with nothing changed.
# Next steps (see README.md): activate-site.mjs, then connect-mobile-app.mjs.

param(
    [Parameter(Mandatory = $true)][string]$EnvironmentUrl,
    [string]$ContactEmail,
    [switch]$AllowJsUploads,
    [switch]$SkipSolution,
    [switch]$SkipSeed,
    [switch]$SkipSite
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'out'
$jsScript = Join-Path $PSScriptRoot 'allow-js-uploads.mjs'
New-Item -ItemType Directory -Force $out | Out-Null

function Invoke-Step($title, [scriptblock]$block) {
    Write-Host "`n== $title" -ForegroundColor Cyan
    $global:LASTEXITCODE = 0
    & $block | Out-Host
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "Step failed: $title (exit $LASTEXITCODE)" }
}

Invoke-Step 'Selecting environment' { pac org select --environment $EnvironmentUrl }

$unblockJs = $false
if (-not $SkipSite) {
    Write-Host "`n== Checking that this environment accepts .js files (needed to upload the website)" -ForegroundColor Cyan
    node $jsScript --env $EnvironmentUrl --check | Out-Host
    switch ($LASTEXITCODE) {
        0 { }
        3 {
            if (-not $AllowJsUploads) {
                $canAsk = [Environment]::UserInteractive -and -not [Console]::IsInputRedirected
                $answer = if ($canAsk) { Read-Host "`nAllow .js files in this environment? (y/N)" } else { '' }
                if ($answer -notmatch '^\s*y(es)?\s*$') {
                    Write-Host "`nNothing was changed. To install, run again with -AllowJsUploads, or allow .js files yourself as described above. To set up only the data tables and sample data, add -SkipSite." -ForegroundColor Yellow
                    exit 1
                }
            }
            $unblockJs = $true
        }
        default { throw "Could not check which file types this environment blocks (exit $LASTEXITCODE)" }
    }
}

if (-not $SkipSolution) {
    $zip = Join-Path $out '311Portal.zip'
    Invoke-Step 'Packing data tables' {
        pac solution pack --zipfile $zip --folder (Join-Path $root 'solution\311Portal') --packagetype Unmanaged
    }
    Invoke-Step 'Importing data tables (takes a few minutes)' {
        pac solution import --path $zip --environment $EnvironmentUrl --publish-changes --async --max-async-wait-time 30
    }
}

if (-not $SkipSeed) {
    $seedArgs = @((Join-Path $PSScriptRoot 'seed.mjs'), '--env', $EnvironmentUrl)
    if ($ContactEmail) { $seedArgs += @('--contact-email', $ContactEmail) }
    Invoke-Step 'Loading sample data' { node @seedArgs }
}

if (-not $SkipSite) {
    Push-Location (Join-Path $root 'site')
    try {
        Invoke-Step 'Installing website packages' { npm ci --no-audit --no-fund }
        Invoke-Step 'Building website' { npm run build }
        if ($unblockJs) {
            Invoke-Step 'Allowing .js files in this environment' { node $jsScript --env $EnvironmentUrl --yes }
        }
        Invoke-Step 'Uploading website' { pac pages upload-code-site --rootPath . }
    } finally { Pop-Location }
}

Write-Host "`nDone. Next: node scripts/activate-site.mjs, then node scripts/connect-mobile-app.mjs (README.md, steps 3-4)." -ForegroundColor Green

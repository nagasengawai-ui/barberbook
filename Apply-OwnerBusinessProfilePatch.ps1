$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (!(Test-Path (Join-Path $root "package.json"))) {
    throw "Run this script from the BarberBook project root."
}

$patchRoot = Join-Path $PSScriptRoot "patch"
if (!(Test-Path $patchRoot)) {
    throw "Patch folder not found. Extract the complete patch ZIP into the project root first."
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupRoot = Join-Path $root ".deploy-backups\owner-business-profile-$stamp"
New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null

$files = @(
    "server\app.js",
    "server\routes\public.js",
    "server\routes\owner\profile.js",
    "server\db\migrations\marketplace-upgrade\20261206_owner_business_profile.sql",
    "scripts\apply-owner-business-profile-migration.mjs",
    "src\pages\owner\OwnerAdmin.jsx",
    "src\pages\public\ShopHomePage.jsx",
    "src\features\business-profile\OwnerProfileManager.jsx",
    "src\styles\business-profile.css"
)

foreach ($relative in $files) {
    $source = Join-Path $patchRoot $relative
    if (!(Test-Path $source)) { throw "Patch file missing: $relative" }

    $destination = Join-Path $root $relative
    if (Test-Path $destination) {
        $backup = Join-Path $backupRoot $relative
        New-Item -ItemType Directory -Force -Path (Split-Path $backup) | Out-Null
        Copy-Item -LiteralPath $destination -Destination $backup -Force
    }

    New-Item -ItemType Directory -Force -Path (Split-Path $destination) | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination -Force
    Write-Host "Applied: $relative" -ForegroundColor Green
}

Write-Host "`nPatch applied. Backups: $backupRoot" -ForegroundColor Cyan
Write-Host "Next: back up PostgreSQL, then run node .\scripts\apply-owner-business-profile-migration.mjs" -ForegroundColor Yellow
Write-Host "Finally run npm run build." -ForegroundColor Yellow

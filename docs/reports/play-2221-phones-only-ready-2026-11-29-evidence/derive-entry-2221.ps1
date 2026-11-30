# Derives ExpectEntry for 1.0.0 (2221): the helper's exact web-bundle env and command, in the helper's build tree.
param([string]$Tree = 'C:\rw\play-2219', [string]$Version = '1.0.0', [string]$Build = '2221')
$ErrorActionPreference = 'Stop'
. (Join-Path $env:LOCALAPPDATA 'Programs\rora-toolchain\rora-android-env.ps1')
$front = Join-Path $Tree 'rora-frontend'
Write-Host "tree: $(git -C $Tree rev-parse HEAD)"
# Same block as build-play-aab.ps1 (lines 112-121).
Get-ChildItem env: | Where-Object { $_.Name -match '^(VITE_|RORA_)' } | ForEach-Object { Remove-Item "env:$($_.Name)" }
$env:RORA_RELEASE_CHANNEL = 'release'
$env:VITE_BACKEND_URL = 'https://api.rorasocial.com'
$env:VITE_MOBILE_SITE_ORIGIN = 'https://app.rorasocial.com'
$env:RORA_APP_ID = 'com.rorasocial.app'
$env:RORA_APP_NAME = 'Rora'
$env:RORA_LINK_HOST = 'app.rorasocial.com'
$env:RORA_APP_VERSION = $Version
$env:RORA_APP_BUILD = $Build
$env:RORA_MOBILE_ALLOW_PLACEHOLDERS = '0'
Push-Location $front
try { node scripts/mobile/build.mjs; $code = $LASTEXITCODE } finally { Pop-Location }
if ($code -ne 0) { Write-Host "WEB-BUNDLE EXIT $code"; exit 11 }
$entry = [regex]::Match((Get-Content -Raw -LiteralPath (Join-Path $front 'dist-mobile\index.html')), 'index-[A-Za-z0-9_-]+\.js').Value
$file = Join-Path $front "dist-mobile\assets\$entry"
Write-Host "ENTRY $entry"
Write-Host "ENTRY-SHA256 $((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash)"
Write-Host "BUILD-VALUE-IN-ENTRY $((Select-String -LiteralPath $file -Pattern ('\b' + $Build + '\b') -AllMatches).Matches.Count)"
Write-Host "STATUS-LINES $((git -C $Tree status --porcelain | Measure-Object -Line).Lines)"

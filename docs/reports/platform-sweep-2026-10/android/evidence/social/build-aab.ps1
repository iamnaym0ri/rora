$ErrorActionPreference = 'Stop'
# Phase 1 local artifact only. check_go(android-build) required before invocation.
# User-scope signing inputs enter this process only; never persist or echo them.
. "$env:LOCALAPPDATA/Programs/rora-toolchain/rora-android-env.ps1"
foreach ($signingName in @('RORA_ANDROID_KEYSTORE','RORA_ANDROID_KEYSTORE_PASSWORD','RORA_ANDROID_KEY_ALIAS','RORA_ANDROID_KEY_PASSWORD')) {
    $signingValue = [Environment]::GetEnvironmentVariable($signingName, 'User')
    if ([string]::IsNullOrWhiteSpace($signingValue)) { throw "Missing User-scope signing input: $signingName" }
    [Environment]::SetEnvironmentVariable($signingName, $signingValue, 'Process')
}
$signingValue = $null
$env:RORA_REQUIRE_SIGNING = '1'
$env:RORA_RELEASE_CHANNEL = 'release'
$env:RORA_APP_ID = 'com.rorasocial.app'
$env:RORA_APP_NAME = 'Rora'
$env:RORA_APP_VERSION = '1.0.0'
$env:RORA_APP_BUILD = '2'
$env:RORA_LINK_HOST = 'rorasocial.com'
$env:VITE_BACKEND_URL = 'https://api.rorasocial.com'
$env:VITE_MOBILE_SITE_ORIGIN = 'https://app.rorasocial.com'
$env:RORA_MOBILE_ALLOW_PLACEHOLDERS = '0'
Push-Location (Join-Path $PSScriptRoot '../../../../../../rora-frontend')
try {
    node scripts/mobile/build.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Mobile build failed' }
    node node_modules/@capacitor/cli/bin/capacitor sync android
    if ($LASTEXITCODE -ne 0) { throw 'Android asset sync failed' }
    Push-Location android
    try {
        & ./gradlew.bat bundleRelease --no-daemon
        if ($LASTEXITCODE -ne 0) { throw 'bundleRelease failed' }
    } finally { Pop-Location }
} finally {
    Pop-Location
    foreach ($signingName in @('RORA_ANDROID_KEYSTORE','RORA_ANDROID_KEYSTORE_PASSWORD','RORA_ANDROID_KEY_ALIAS','RORA_ANDROID_KEY_PASSWORD')) {
        [Environment]::SetEnvironmentVariable($signingName, $null, 'Process')
    }
}

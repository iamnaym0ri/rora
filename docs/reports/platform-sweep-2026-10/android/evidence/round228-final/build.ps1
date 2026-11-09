param([ValidateSet('mobile','android')][string]$Step)
$ErrorActionPreference = 'Stop'
$workspace = 'C:/rw/main-b4'
$source = 'ef83b7cad45c6f2c4220c6bd21aa9478545f00d6'
$evidence = "$workspace/docs/reports/platform-sweep-2026-10/android/evidence/round228-final"
$output = "$workspace/output/round228-final"
Set-Location $workspace
if ((git rev-parse HEAD).Trim() -ne $source) { throw 'Expected incorporated source head' }
if (git diff --name-only -- rora-frontend backend-logic shared) { throw 'Dirty build input' }
git diff --exit-code 1813399ec330a78223034c69073ac228effcea32 HEAD -- rora-frontend/package-lock.json backend-logic/package-lock.json
if ($LASTEXITCODE -ne 0) { throw 'Dependency locks differ from the previously installed exact-lock release dependencies' }
. "$env:LOCALAPPDATA/Programs/rora-toolchain/rora-android-env.ps1"
$npm = "$env:LOCALAPPDATA/Programs/rora-toolchain/node-v24.11.1-win-x64/node_modules/npm/bin/npm-cli.js"
$env:npm_config_script_shell = 'C:/Program Files/Git/bin/bash.exe'
# Existing approved public profile in this child process only.
$env:RORA_RELEASE_CHANNEL = 'release'
$env:RORA_APP_ID = 'com.rorasocial.app'
$env:RORA_APP_NAME = 'Rora'
$env:RORA_APP_VERSION = '1.0.0'
$env:RORA_APP_BUILD = '2'
$env:RORA_LINK_HOST = 'rorasocial.com'
$env:VITE_BACKEND_URL = 'https://api.rorasocial.com'
$env:VITE_MOBILE_SITE_ORIGIN = 'https://app.rorasocial.com'
$env:VITE_RORA_REALTIME = '1'
$env:RORA_MOBILE_ALLOW_PLACEHOLDERS = '0'
New-Item -ItemType Directory -Force -Path $evidence,$output | Out-Null
$locks = @('rora-frontend/package-lock.json','backend-logic/package-lock.json') | ForEach-Object {
    @{ path=$_; sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $_).Hash.ToLowerInvariant() }
}
Set-Location "$workspace/rora-frontend"
if ($Step -eq 'mobile') {
    node --input-type=module -e "import {resolveProfile,describeProfile} from './scripts/mobile/releaseProfile.mjs'; process.stdout.write(JSON.stringify(describeProfile(resolveProfile()),null,2));" > "$evidence/profile.json"
    if ($LASTEXITCODE -ne 0) { throw 'Profile validation failed' }
    node $npm run build:mobile *> "$output/mobile-build.log"
    if ($LASTEXITCODE -ne 0) { throw 'Guarded mobile build failed; inspect output/round228-final/mobile-build.log' }
    Write-Output 'Guarded ordinary mobile build passed'
} else {
    node node_modules/@capacitor/cli/bin/capacitor copy android *> "$output/cap-copy.log"
    if ($LASTEXITCODE -ne 0) { throw 'Android asset copy failed' }
    $cacheRoot = (Resolve-Path -LiteralPath "$workspace/rora-frontend/.cache").Path
    $preview = [IO.Path]::GetFullPath((Join-Path $cacheRoot 'call-preview'))
    $preserved = [IO.Path]::GetFullPath((Join-Path $cacheRoot 'call-preview-preserved-android-mw8k0k4x-dr9wg'))
    if (-not $preview.StartsWith($cacheRoot + [IO.Path]::DirectorySeparatorChar) -or
        -not $preserved.StartsWith($cacheRoot + [IO.Path]::DirectorySeparatorChar)) { throw 'Preview move outside verified workspace cache' }
    $previewHashes = @()
    $moved = $false
    try {
        if (Test-Path -LiteralPath $preview) {
            if (Test-Path -LiteralPath $preserved) { throw 'Preserved preview already exists; inspect before retry' }
            $previewHashes = @(Get-ChildItem -LiteralPath $preview -Recurse -File | ForEach-Object {
                @{ path=$_.FullName.Substring($preview.Length); sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash }
            })
            Move-Item -LiteralPath $preview -Destination $preserved
            $moved = $true
        }
        Set-Location "$workspace/rora-frontend/android"
        ./gradlew.bat assembleDebug --console=plain *> "$output/gradle.log"
        if ($LASTEXITCODE -ne 0) { throw 'Android assembleDebug failed; inspect output/round228-final/gradle.log' }
        Copy-Item -LiteralPath 'app/build/outputs/apk/debug/app-debug.apk' -Destination "$output/rora-228-ef83b7ca-debug.apk"
        Copy-Item -LiteralPath 'app/build/outputs/apk/debug/output-metadata.json' -Destination "$evidence/output-metadata.json"
    } finally {
        if ($moved) { Move-Item -LiteralPath $preserved -Destination $preview }
        Set-Location $workspace
    }
    foreach ($item in $previewHashes) {
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath ($preview + $item.path)).Hash -ne $item.sha256) { throw 'Preview preservation mismatch' }
    }
    $previewHashes | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$evidence/preview-preservation.json" -Encoding utf8
    $apk = Get-Item -LiteralPath "$output/rora-228-ef83b7ca-debug.apk"
    @{ source=$source; apk=$apk.FullName; bytes=$apk.Length; sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $apk.FullName).Hash.ToLowerInvariant(); installed=$false; signing='ordinary development'; optionalPreviewRestored=$moved } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$evidence/build-result.json" -Encoding utf8
    Write-Output 'Android development artifact built; not installed'
}
Set-Location $workspace
foreach ($lock in $locks) {
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $lock.path).Hash.ToLowerInvariant() -ne $lock.sha256) { throw 'Build changed a lockfile' }
}
$locks | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$evidence/exact-locks.json" -Encoding utf8

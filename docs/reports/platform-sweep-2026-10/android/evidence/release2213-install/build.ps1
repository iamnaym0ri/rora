$ErrorActionPreference = 'Stop'
$release = 'c1e0562f607591bb36cc0bd63363f01a8894f86e'
$workspace = 'C:/rw/main-b4'
$evidence = "$workspace/docs/reports/platform-sweep-2026-10/android/evidence/release2213-install"
$artifactDirectory = "$workspace/output/release2213-install"
Set-Location $workspace
if ((git rev-parse HEAD).Trim() -ne $release) { throw 'Build requires exact release HEAD' }
if (git diff --name-only -- rora-frontend/src rora-frontend/public rora-frontend/android shared backend-logic) {
    throw 'Build input differs from exact release'
}
. "$env:LOCALAPPDATA/Programs/rora-toolchain/rora-android-env.ps1"
$npm = "$env:LOCALAPPDATA/Programs/rora-toolchain/node-v24.11.1-win-x64/node_modules/npm/bin/npm-cli.js"
$env:npm_config_script_shell = 'C:/Program Files/Git/bin/bash.exe'
# Process-local approved native profile. No machine/user/production setting changes.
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
New-Item -ItemType Directory -Force -Path $evidence,$artifactDirectory | Out-Null
$locksBefore = @('rora-frontend/package-lock.json','backend-logic/package-lock.json') | ForEach-Object {
    @{ path=$_; sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $_).Hash.ToLowerInvariant() }
}
node $npm --prefix backend-logic ci --ignore-scripts --no-audit --no-fund *> "$evidence/backend-ci.log"
if ($LASTEXITCODE -ne 0) { throw 'Backend exact-lock dependency install failed; inspect local log' }
Write-Output 'Backend exact-lock dependencies ready'
node $npm --prefix rora-frontend ci --no-audit --no-fund *> "$evidence/frontend-ci.log"
if ($LASTEXITCODE -ne 0) { throw 'Frontend exact-lock dependency install failed; inspect local log' }
Write-Output 'Frontend exact-lock dependencies ready'
Set-Location "$workspace/rora-frontend"
node --input-type=module -e "import {resolveProfile,describeProfile} from './scripts/mobile/releaseProfile.mjs'; process.stdout.write(JSON.stringify(describeProfile(resolveProfile()),null,2));" > "$evidence/profile.json"
if ($LASTEXITCODE -ne 0) { throw 'Profile validation failed' }
node $npm run build:mobile *> "$evidence/mobile-build.log"
if ($LASTEXITCODE -ne 0) { throw 'Guarded ordinary mobile build failed; inspect local log' }
Write-Output 'Guarded ordinary mobile build passed'
node node_modules/@capacitor/cli/bin/capacitor copy android *> "$evidence/cap-copy.log"
if ($LASTEXITCODE -ne 0) { throw 'Capacitor Android copy failed' }
# Debug signing upgrades the installed app. Keep old optional preview assets
# out of this ordinary artifact and restore them without deleting any evidence.
$cacheRoot = (Resolve-Path -LiteralPath "$workspace/rora-frontend/.cache").Path
$preview = Join-Path $cacheRoot 'call-preview'
$preservedPreview = Join-Path $cacheRoot 'call-preview-preserved-android-mwa3wxqr-unuiw'
if (-not $preview.StartsWith($cacheRoot + [IO.Path]::DirectorySeparatorChar) -or
    -not $preservedPreview.StartsWith($cacheRoot + [IO.Path]::DirectorySeparatorChar)) { throw 'Preview paths outside workspace cache' }
$moved = $false
try {
    if (Test-Path -LiteralPath $preview) {
        if (Test-Path -LiteralPath $preservedPreview) { throw 'Preserved preview already exists; inspect before retry' }
        Move-Item -LiteralPath $preview -Destination $preservedPreview
        $moved = $true
    }
    Set-Location "$workspace/rora-frontend/android"
    ./gradlew.bat assembleDebug --console=plain *> "$evidence/gradle.log"
    if ($LASTEXITCODE -ne 0) { throw 'Android assembleDebug failed; inspect local log' }
    Copy-Item -LiteralPath 'app/build/outputs/apk/debug/app-debug.apk' -Destination "$artifactDirectory/rora-c1e0562f-debug.apk"
    Copy-Item -LiteralPath 'app/build/outputs/apk/debug/output-metadata.json' -Destination "$evidence/output-metadata.json"
} finally {
    if ($moved) { Move-Item -LiteralPath $preservedPreview -Destination $preview }
    Set-Location $workspace
}
foreach ($lock in $locksBefore) {
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $lock.path).Hash.ToLowerInvariant() -ne $lock.sha256) { throw 'Lockfile changed during build' }
}
$locksBefore | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath "$evidence/exact-locks.json" -Encoding utf8
$apk = Get-Item -LiteralPath "$artifactDirectory/rora-c1e0562f-debug.apk"
@{ source=$release; apk=$apk.FullName; bytes=$apk.Length; sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $apk.FullName).Hash.ToLowerInvariant(); installed=$false; signing='ordinary development'; optionalPreviewRestored=$moved } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath "$evidence/build-result.json" -Encoding utf8
Write-Output 'Android artifact built; not installed'

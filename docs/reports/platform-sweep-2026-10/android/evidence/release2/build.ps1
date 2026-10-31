param([switch]$Resume)
$ErrorActionPreference='Stop'
$out='C:/rw/main-b4/output/release2-a1'
$work=Join-Path $out 'source'
. "$env:LOCALAPPDATA/Programs/rora-toolchain/rora-android-env.ps1"
$nodeDir='C:/rw/main-b4/output/ps-release-ci-a1/toolchain/node_modules/node-win-x64/bin'
$env:PATH=$nodeDir+';'+$env:PATH
$npm='C:/rw/main-b4/output/ps-release-ci-a1/toolchain/node_modules/npm/bin/npm-cli.js'
$env:npm_config_script_shell='C:/Program Files/Git/bin/bash.exe'
$env:RORA_RELEASE_CHANNEL='release'
$env:RORA_APP_ID='com.rorasocial.app'
$env:RORA_APP_NAME='Rora'
$env:RORA_APP_VERSION='1.0.0'
$env:RORA_APP_BUILD='2'
$env:RORA_LINK_HOST='rorasocial.com'
$env:VITE_BACKEND_URL='https://api.rorasocial.com'
$env:VITE_MOBILE_SITE_ORIGIN='https://app.rorasocial.com'
$env:VITE_RORA_REALTIME='1'
Set-Location $work
if(-not $Resume) {
 node $npm --prefix backend-logic ci --ignore-scripts --no-audit --no-fund *> "$out/backend-ci.log"
 if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
 Write-Output 'backend exact-lock ci passed'
}
node $npm --prefix rora-frontend ci --no-audit --no-fund *> "$out/frontend-ci.log"
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
Write-Output 'frontend exact-lock ci passed'
Set-Location "$work/rora-frontend"
node $npm run build:mobile *> "$out/mobile-build.log"
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
Write-Output 'ordinary mobile build passed'
node node_modules/@capacitor/cli/bin/capacitor sync android *> "$out/cap-sync.log"
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
Set-Location android
./gradlew.bat assembleDebug --console=plain *> "$out/gradle.log"
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
Copy-Item -LiteralPath 'app/build/outputs/apk/debug/app-debug.apk' -Destination "$out/rora-85b10e22-debug.apk"
Get-FileHash "$out/rora-85b10e22-debug.apk"

# Explicit isolated proof APK. Call relay check_go(android-build) first.
param([string]$Tag='cp0607-fixture')
$ErrorActionPreference='Stop'
. "$env:LOCALAPPDATA/Programs/rora-toolchain/rora-android-env.ps1"
$env:RORA_RELEASE_CHANNEL='release'
$env:RORA_APP_ID='com.rorasocial.app'
$env:RORA_APP_NAME='Rora'
$env:RORA_APP_VERSION='1.0.0'
$env:RORA_APP_BUILD='2'
$env:RORA_LINK_HOST='rorasocial.com'
$env:VITE_BACKEND_URL='https://api.rorasocial.com'
$env:VITE_MOBILE_SITE_ORIGIN='https://app.rorasocial.com'
$env:VITE_MOBILE_BUNDLED='1'
Set-Location C:/rw/main-b4/rora-frontend
node node_modules/vite/bin/vite.js build --mode native-trial --outDir dist-mobile --config tests/fixtures/verse-cp0607-family.vite.mjs
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
$entry = Get-ChildItem -LiteralPath dist-mobile/assets -Filter '*.js' | Select-String -SimpleMatch '__CP0607_FIXTURE__'
if(!$entry){throw 'Refuse stale fixture: CP05 marker missing from the cap webDir'}
npx cap sync android
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
# Generated file only. The ordinary cap sync restores localhost.
$capPath='android/app/src/main/assets/capacitor.config.json'
$cap=Get-Content $capPath -Raw|ConvertFrom-Json
$cap.server.hostname='b6-reader-fixture.local'
$cap|ConvertTo-Json -Depth 20|Set-Content $capPath
Push-Location android
./gradlew.bat assembleDebug --quiet
$buildExit=$LASTEXITCODE
Pop-Location
if($buildExit -ne 0){exit $buildExit}
Copy-Item -LiteralPath android/app/build/outputs/apk/debug/app-debug.apk -Destination "C:/rw/verse-s2-out/s2-$Tag.apk"
git checkout -- android/capacitor.settings.gradle
Get-FileHash "C:/rw/verse-s2-out/s2-$Tag.apk" -Algorithm SHA256

$ErrorActionPreference = 'Stop'
$releaseCommit = '9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc'
Set-Location 'C:/rw/main-b4'
if ((git rev-parse HEAD) -ne $releaseCommit) { throw 'Release HEAD mismatch' }
git diff --exit-code HEAD -- rora-frontend backend-logic shared
if ($LASTEXITCODE -ne 0) { throw 'Tracked source differs from R' }
. "$env:LOCALAPPDATA/Programs/rora-toolchain/rora-android-env.ps1"
$env:RORA_RELEASE_CHANNEL='release'
$env:RORA_APP_ID='com.rorasocial.app'
$env:RORA_APP_NAME='Rora'
$env:RORA_APP_VERSION='1.0.0'
$env:RORA_APP_BUILD='2'
$env:RORA_LINK_HOST='rorasocial.com'
$env:VITE_BACKEND_URL='https://api.rorasocial.com'
$env:VITE_MOBILE_SITE_ORIGIN='https://app.rorasocial.com'
Set-Location 'C:/rw/main-b4/rora-frontend'
npm run build:mobile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx cap sync android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location android
./gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Copy-Item -LiteralPath 'app/build/outputs/apk/debug/app-debug.apk' -Destination 'C:/rw/main-b4/output/b6-release-9a2ca7cc.apk'
Get-FileHash 'C:/rw/main-b4/output/b6-release-9a2ca7cc.apk'

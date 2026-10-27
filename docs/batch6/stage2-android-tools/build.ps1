# Stage 2 Android build: the ordinary release profile (Stage 1 release-stage1/build.ps1 minus its HEAD==R assertion),
# used for every realtime round R1-R10 (s2-r*.apk). Handed over from the laptop's Track A to the android role.
# Usage: pwsh -File build.ps1 [-Worktree C:/rw/main-b4] [-OutDir C:/rw/verse-s2-out] [-Tag <label>]
#   -> <OutDir>/s2-<tag>.apk and its sha256. Build only; installing is install.sh.
param(
  [string]$Worktree = 'C:/rw/main-b4',
  [string]$OutDir = 'C:/rw/verse-s2-out',
  [string]$Tag = (Get-Date -Format 'MMdd-HHmm')
)
$ErrorActionPreference = 'Stop'
. "$env:LOCALAPPDATA/Programs/rora-toolchain/rora-android-env.ps1"   # JDK21 + Android SDK environment
$env:RORA_RELEASE_CHANNEL='release'
$env:RORA_APP_ID='com.rorasocial.app'
$env:RORA_APP_NAME='Rora'
$env:RORA_APP_VERSION='1.0.0'
$env:RORA_APP_BUILD='2'
$env:RORA_LINK_HOST='rorasocial.com'
$env:VITE_BACKEND_URL='https://api.rorasocial.com'
$env:VITE_MOBILE_SITE_ORIGIN='https://app.rorasocial.com'
New-Item -ItemType Directory -Force $OutDir | Out-Null
$t0 = Get-Date
$head = (git -C $Worktree rev-parse --short=12 HEAD)
$dirty = (git -C $Worktree status --porcelain -- rora-frontend/src | Measure-Object -Line).Lines
Write-Host "BUILD worktree=$Worktree head=$head dirtySrcFiles=$dirty tag=$Tag"
Set-Location "$Worktree/rora-frontend"
# build:mobile = the command-freeze prebuild gate (9603) + CP contract (18) + vite + bundle guard (0 findings).
# A freeze failure is a server reconciliation (contract-request), never a regeneration or a bypass.
npm run build:mobile
if ($LASTEXITCODE -ne 0) { Write-Host 'BUILD FAILED at build:mobile (freeze gate, vite or bundle guard)'; exit $LASTEXITCODE }
$t1 = Get-Date
npx cap sync android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location android
./gradlew.bat assembleDebug --quiet
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$out = "$OutDir/s2-$Tag.apk"
Copy-Item -LiteralPath 'app/build/outputs/apk/debug/app-debug.apk' -Destination $out -Force
# cap sync rewrites this generated file with junction-resolved paths; never commit that change.
git -C $Worktree checkout -- rora-frontend/android/capacitor.settings.gradle
$h = (Get-FileHash $out -Algorithm SHA256).Hash.ToLower()
$t2 = Get-Date
Write-Host ("APK {0} sha256 {1} bytes {2}" -f $out, $h, (Get-Item $out).Length)
Write-Host ("TIME web {0:n0}s, sync+gradle {1:n0}s, total {2:n0}s" -f ($t1-$t0).TotalSeconds, ($t2-$t1).TotalSeconds, ($t2-$t0).TotalSeconds)

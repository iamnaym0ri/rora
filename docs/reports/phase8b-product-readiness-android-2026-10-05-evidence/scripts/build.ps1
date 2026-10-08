[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$SourceRoot,
  [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$ExpectedSha,
  [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$Tag,
  [Parameter(Mandatory)][string]$ArtifactRoot,
  [string]$BuildNumber = '2',
  [switch]$ValidateOnly
)
# Build only. install.ps1 independently verifies the artifact and installed signer.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'artifact.ps1')
$source = (Resolve-Path -LiteralPath $SourceRoot).Path
Assert-RoraSource $source $ExpectedSha
if ($ValidateOnly) {
  [ordered]@{ sourceRoot = $source; sourceSha = $ExpectedSha; validated = $true; installed = $false } | ConvertTo-Json
  return
}
$output = Join-Path ([IO.Path]::GetFullPath($ArtifactRoot)) $Tag
if (Test-Path -LiteralPath $output) { throw "Artifact directory already exists: $output" }
New-Item -ItemType Directory -Path $output | Out-Null
. "$env:LOCALAPPDATA\Programs\rora-toolchain\rora-android-env.ps1"
. "$env:LOCALAPPDATA\Programs\rora-toolchain\rora-release-profile.ps1" -Build $BuildNumber
$receipt = [ordered]@{
  schema = 'rora-android-build/1'; tag = $Tag
  builtAtUtc = (Get-Date).ToUniversalTime().ToString('o')
  sourceRoot = $source; sourceSha = $ExpectedSha
  frontendTree = (Invoke-RoraGit $source @('rev-parse', 'HEAD:rora-frontend')).Trim()
  buildScriptSha256 = (Get-FileHash -LiteralPath $PSCommandPath -Algorithm SHA256).Hash.ToLower()
  toolchain = @{ node = (& node --version); javaHome = $env:JAVA_HOME; profile = 'release origins, debug APK'; buildNumber = $BuildNumber }
  installed = $false
}
Push-Location (Join-Path $source 'rora-frontend')
try {
  & npm.cmd run build:mobile *> (Join-Path $output 'build-mobile.log')
  if ($LASTEXITCODE -ne 0) { throw "Mobile build failed; see $output\build-mobile.log" }
  & npx.cmd cap sync android *> (Join-Path $output 'cap-sync.log')
  if ($LASTEXITCODE -ne 0) { throw "Capacitor sync failed; see $output\cap-sync.log" }
  Normalize-RoraCapacitorSettings $source
  Assert-RoraSource $source $ExpectedSha
  Push-Location android
  try {
    & .\gradlew.bat clean assembleDebug --console=plain *> (Join-Path $output 'gradle-debug.log')
    if ($LASTEXITCODE -ne 0) { throw "Gradle failed; see $output\gradle-debug.log" }
  } finally { Pop-Location }
  Assert-RoraSource $source $ExpectedSha
  $apk = Join-Path $output 'app-debug.apk'
  Copy-Item -LiteralPath 'android\app\build\outputs\apk\debug\app-debug.apk' -Destination $apk
  $receipt.artifact = Get-RoraApk $apk
  $receipt.assets = Get-RoraWebAssets $apk (Join-Path $source 'rora-frontend\android\app\src\main\assets\public')
  if (-not $receipt.assets.apkMatchesSynced) { throw 'APK web assets differ from the synced source' }
  if ($receipt.artifact.package -ne 'com.rorasocial.app' -or -not $receipt.artifact.debuggable) { throw 'Wrong package or build profile' }
  if ($receipt.artifact.signerSha256 -ne $RoraDebugSigner) { throw 'Debug signer changed' }
  $receipt.finishedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
  $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $output 'build-receipt.json') -Encoding utf8
  $receipt | ConvertTo-Json -Depth 6
} finally { Pop-Location }

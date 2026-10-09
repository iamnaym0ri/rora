[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$BuildReceipt,
  [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$ExpectedSha,
  [Parameter(Mandatory)][string]$Serial,
  [switch]$Install
)
# Verification is the default. -Install is a separate, explicit device action;
# use only for the current coordinator candidate after checking its receipt.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'artifact.ps1')
. "$env:LOCALAPPDATA\Programs\rora-toolchain\rora-android-env.ps1"
$receiptPath = (Resolve-Path -LiteralPath $BuildReceipt).Path
$build = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json
if ($build.schema -ne 'rora-android-build/1' -or $build.sourceSha -cne $ExpectedSha) { throw 'Build receipt does not name the intended source SHA' }
$artifact = Get-RoraApk $build.artifact.path
if ($artifact.sha256 -cne $build.artifact.sha256 -or $artifact.signerSha256 -cne $build.artifact.signerSha256) { throw 'Artifact differs from its build receipt' }
if ($artifact.package -ne 'com.rorasocial.app' -or -not $artifact.debuggable -or $artifact.signerSha256 -ne $RoraDebugSigner) { throw 'Unexpected app identity or debug signer' }
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
function Invoke-Device([string[]]$Arguments) {
  $result = & $adb -s $Serial @Arguments
  if ($LASTEXITCODE -ne 0) { throw "ADB failed: $($Arguments[0])" }
  return $result
}
if ((Invoke-Device @('get-state')).Trim() -ne 'device') { throw 'Device is not authorized' }
$remoteApk = (Invoke-Device @('shell', 'pm', 'path', 'com.rorasocial.app')).Trim()
if (-not $remoteApk.StartsWith('package:') -or $remoteApk.Contains("`n")) { throw 'Expected the existing single APK installation' }
$scratch = Join-Path $env:TEMP ('rora-install-verify-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $scratch | Out-Null
$beforePath = Join-Path $scratch 'before.apk'
Invoke-Device @('pull', $remoteApk.Substring(8), $beforePath) | Out-Null
$before = Get-RoraApk $beforePath
if ($before.signerSha256 -cne $artifact.signerSha256) { throw 'Installed signer differs; refuse an identity change' }
$result = [ordered]@{ sourceSha = $ExpectedSha; serial = $Serial; artifact = $artifact; previousApkSha256 = $before.sha256; signerMatched = $true; installed = $false }
if ($Install) {
  if ((Get-FileHash -LiteralPath $artifact.path -Algorithm SHA256).Hash.ToLower() -cne $artifact.sha256) { throw 'APK changed after verification' }
  $answer = Invoke-Device @('install', '-r', $artifact.path)
  if (($answer -join "`n") -notmatch '(?m)^Success\s*$') { throw 'Installation did not report success' }
  $remoteAfter = (Invoke-Device @('shell', 'pm', 'path', 'com.rorasocial.app')).Trim().Substring(8)
  $afterPath = Join-Path $scratch 'after.apk'
  Invoke-Device @('pull', $remoteAfter, $afterPath) | Out-Null
  $after = Get-RoraApk $afterPath
  if ($after.sha256 -cne $artifact.sha256) { throw 'Installed APK differs from the verified build' }
  $result.installed = $true
  $result.installedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
  $result.dataPreservation = 'adb install -r; no uninstall/data clear; session requires separate app preflight'
  $result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path (Split-Path -Parent $receiptPath) 'install-receipt.json') -Encoding utf8
}
$result | ConvertTo-Json -Depth 6

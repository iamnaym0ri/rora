# Builds Rora's Google Play bundle (AAB), signed with YOUR upload key, and checks it before you upload it.
# Run it yourself, in your own PowerShell window (type it there, not through an agent):
#   pwsh -File %USERPROFILE%\rora-coordinator\refine\tools\build-play-aab.ps1
# It asks for the upload key password once. The password lives only in this PowerShell process (and the Gradle build
# it starts) for the length of the build; it is never printed, logged or written to disk. Build output goes to a log
# file beside the AAB; the screen shows only the path, size, SHA-256 and each check's PASS/FAIL.
# Takes about 5-10 minutes. Works in PowerShell 7 (pwsh) and Windows PowerShell 5.1.
param(
  [string]$Tree = 'C:\rw\play-2219',
  [string]$KeyStore = (Join-Path $env:USERPROFILE 'rora-keys\rora-upload.jks'),
  [string]$Alias = 'rora-upload',
  [string]$OutDir = (Join-Path $env:USERPROFILE 'rora-keys\play-upload'),
  [string]$Version = '1.0.0',
  [string]$Build = '2221',
  [string]$ExpectCommit = 'be1e6211feb7d443891c09ba38aa9addb20904b4',  # android/refine: main 6c0ea6a9b (2.2.19z.15) + phones only (telephony, 91c7899f5) + its freeze record (f57dae3cc) + receipt
  [string]$ExpectFreeze = '91c7899f51c88b5d48357dfc90d49a9ba9ec9009',  # the freeze reference recorded for the telephony change (2220 was release/2.2.19z.7)
  [string]$ExpectEntry = 'index-CAyH5qIR.js'  # 1.0.0 (2221); 1.0.0 (2220) was index-BVByNAE5.js; 2.2.19 (2219) was index-CD6VQJ1y.js
)
$ErrorActionPreference = 'Continue'
$signingVars = @('RORA_ANDROID_KEYSTORE', 'RORA_ANDROID_KEYSTORE_PASSWORD', 'RORA_ANDROID_KEY_ALIAS', 'RORA_ANDROID_KEY_PASSWORD', 'RORA_REQUIRE_SIGNING')
$checkVar = 'RORA_UPLOAD_KEY_PASSWORD_ONCE'
$checks = New-Object System.Collections.Generic.List[object]

function ConvertTo-PlainText([Security.SecureString]$secure) {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}
function Get-PemSha256([string]$pem) {
  $match = [regex]::Match($pem, '-----BEGIN CERTIFICATE-----(.+?)-----END CERTIFICATE-----', 'Singleline')
  if (-not $match.Success) { return $null }
  $der = [Convert]::FromBase64String(($match.Groups[1].Value -replace '\s', ''))
  $sha = [Security.Cryptography.SHA256]::Create()
  try { return (($sha.ComputeHash($der) | ForEach-Object { $_.ToString('X2') }) -join ':') } finally { $sha.Dispose() }
}
function Add-Check([string]$name, [bool]$pass, [string]$detail) {
  $checks.Add([pscustomobject]@{ Name = $name; Pass = $pass; Detail = $detail })
  $word = 'FAIL'; if ($pass) { $word = 'PASS' }
  Write-Host ("  {0}  {1}  {2}" -f $word, $name, $detail)
}
# Runs a command through cmd with all its output appended to the log (never to the screen); returns its exit code.
function Invoke-Logged([string]$label, [string]$command, [string]$cwd) {
  Add-Content -LiteralPath $script:log -Value ("`r`n=== {0}: {1} ({2})" -f $label, $command, (Get-Date -Format o))
  Push-Location -LiteralPath $cwd
  try { cmd /c "$command >> `"$($script:log)`" 2>&1"; return $LASTEXITCODE } finally { Pop-Location }
}
function Get-BundletoolClasspath {
  $cache = Join-Path $env:USERPROFILE '.gradle\caches\modules-2\files-2.1'
  $coordinates = @(
    'com.android.tools.build/bundletool/1.18.1', 'com.android.tools.build/aapt2-proto/8.13.0-13719691',
    'com.google.guava/guava/33.3.1-jre', 'com.google.guava/failureaccess/1.0.2', 'com.google.protobuf/protobuf-java/3.25.5',
    'com.google.protobuf/protobuf-java-util/3.25.5', 'com.google.dagger/dagger/2.28.3', 'javax.inject/javax.inject/1',
    'org.bitbucket.b_c/jose4j/0.9.5', 'com.google.auto.value/auto-value-annotations/1.6.2', 'com.google.code.gson/gson/2.11.0',
    'com.google.errorprone/error_prone_annotations/2.30.0', 'org.slf4j/slf4j-api/1.7.30')
  $jars = @()
  foreach ($coordinate in $coordinates) {
    $group, $artifact, $version = $coordinate -split '/'
    $jar = Get-ChildItem -Path (Join-Path $cache "$group\$artifact\$version") -Recurse -Filter "$artifact-$version.jar" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $jar) { return $null }
    $jars += $jar.FullName
  }
  return ($jars -join ';')
}
function Remove-SigningEnv { foreach ($name in $signingVars + $checkVar) { Remove-Item -Path "env:$name" -ErrorAction SilentlyContinue } }

# ── Before asking for anything ──────────────────────────────────────────────
$front = Join-Path $Tree 'rora-frontend'
$android = Join-Path $front 'android'
# By full path: a shell with NoDefaultCurrentDirectoryInExePath set doesn't run programs from the current folder.
$gradlew = Join-Path $android 'gradlew.bat'
if (-not (Test-Path -LiteralPath $android)) { Write-Host "The build worktree is missing: $Tree"; exit 2 }
if ($Tree -match '\s') { Write-Host "The build worktree path must not contain spaces: $Tree"; exit 2 }
$KeyStore = [IO.Path]::GetFullPath($KeyStore)
if (-not (Test-Path -LiteralPath $KeyStore)) { Write-Host "No upload keystore at $KeyStore. Run make-upload-key.ps1 first."; exit 2 }
$head = (& git -C $Tree rev-parse HEAD 2>$null | Out-String).Trim()
if ($head -ne $ExpectCommit) { Write-Host "The worktree is at $head, not $ExpectCommit. Nothing was built."; exit 2 }
$dirty = (& git -C $Tree status --porcelain 2>$null | Out-String).Trim()
if ($dirty) { Write-Host "The worktree $Tree has local changes. Nothing was built:"; Write-Host $dirty; exit 2 }
if (Get-Process -Name studio64, studio -ErrorAction SilentlyContinue) { Write-Host 'Android Studio is running. Close it (it can hold the build folders), then run this again.'; exit 2 }
. (Join-Path $env:LOCALAPPDATA 'Programs\rora-toolchain\rora-android-env.ps1')
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
$jarsigner = Join-Path $env:JAVA_HOME 'bin\jarsigner.exe'
$java = Join-Path $env:JAVA_HOME 'bin\java.exe'
$bundletool = Get-BundletoolClasspath
if (-not $bundletool) { Write-Host 'bundletool was not found in the Gradle cache (it arrives with any earlier Android build).'; exit 3 }
if (-not (Test-Path -LiteralPath $OutDir)) { $null = New-Item -ItemType Directory -Path $OutDir }
$script:log = Join-Path $OutDir "build-$Version-$Build.log"
Set-Content -LiteralPath $script:log -Value "Rora Play bundle build $Version ($Build), tree $Tree at $head, $(Get-Date -Format o)"

# ── The password: asked once, checked against the keystore before the long build ──
$secure = Read-Host -Prompt "Upload key password for $([IO.Path]::GetFileName($KeyStore))" -AsSecureString
$plain = ConvertTo-PlainText $secure
$secure.Dispose()
$script:exitCode = 1
$aab = Join-Path $android 'app\build\outputs\bundle\release\app-release.aab'
# The whole build; an early `return` ends only this function, so the exit code below still holds.
function Invoke-PlayBuild {
  Set-Item -Path "env:$checkVar" -Value $plain
  $pem = & $keytool -exportcert -rfc -keystore $KeyStore -alias $Alias -storepass:env $checkVar 2>$null | Out-String
  Remove-Item -Path "env:$checkVar" -ErrorAction SilentlyContinue
  $keyFingerprint = Get-PemSha256 $pem
  if (-not $keyFingerprint) { Write-Host "That password doesn't open $KeyStore (alias $Alias). Nothing was built."; $script:exitCode = 4; return }
  Write-Host "Upload certificate SHA-256: $keyFingerprint"
  Write-Host "Building $Version ($Build) from $Tree. This takes about 5-10 minutes; the log is $($script:log)"

  # ── Build: the release recipe's steps (scripts/mobile/release.mjs --android-bundle) ──
  $code = Invoke-Logged 'freeze check' 'npm run phone:freeze-check' $front
  $freezeLine = (Select-String -LiteralPath $script:log -Pattern 'PHONE UI FREEZE: \w+.*' -AllMatches | Select-Object -Last 1).Matches.Value
  Add-Check 'Phone freeze check' ($code -eq 0 -and $freezeLine -like "PHONE UI FREEZE: PASS against $ExpectFreeze *") "$freezeLine"
  if ($code -ne 0) { return }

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
  if (Test-Path -LiteralPath $aab) { Remove-Item -LiteralPath $aab -Force }
  $code = Invoke-Logged 'web bundle' 'node scripts/mobile/build.mjs' $front
  if ($code -ne 0) { Add-Check 'Web bundle build' $false "exit $code (see the log)"; return }
  $code = Invoke-Logged 'cap sync' 'node node_modules/@capacitor/cli/bin/capacitor sync android' $front
  if ($code -ne 0) { Add-Check 'Capacitor sync' $false "exit $code (see the log)"; return }
  $built = [regex]::Match((Get-Content -Raw -LiteralPath (Join-Path $front 'dist-mobile\index.html')), 'index-[A-Za-z0-9_-]+\.js').Value
  $synced = [regex]::Match((Get-Content -Raw -LiteralPath (Join-Path $android 'app\src\main\assets\public\index.html')), 'index-[A-Za-z0-9_-]+\.js').Value
  if ($built -ne $synced) { Add-Check 'Phone entry synced' $false "built $built, synced $synced (a locked assets folder; close what holds it)"; return }

  # The signing inputs exist only for the Gradle run, in this process and its children. No Gradle daemon is kept,
  # and no Kotlin daemon is started, so nothing outlives the build holding them.
  try {
    $env:RORA_ANDROID_KEYSTORE = $KeyStore
    $env:RORA_ANDROID_KEYSTORE_PASSWORD = $plain
    $env:RORA_ANDROID_KEY_ALIAS = $Alias
    $env:RORA_ANDROID_KEY_PASSWORD = $plain
    $env:RORA_REQUIRE_SIGNING = '1'
    $code = Invoke-Logged 'gradle bundleRelease' "$gradlew bundleRelease --no-daemon --no-configuration-cache --console=plain -Pkotlin.compiler.execution.strategy=in-process" $android
  } finally { Remove-SigningEnv }
  # cap sync rewrites plugin paths through the node_modules junction; put the tracked file back.
  & git -C $Tree checkout -- rora-frontend/android/capacitor.settings.gradle 2>$null
  if ($code -ne 0 -or -not (Test-Path -LiteralPath $aab)) { Add-Check 'Gradle bundleRelease' $false "exit $code (see the log)"; return }

  # ── Checks on the AAB itself ─────────────────────────────────────────────
  $verify = & $jarsigner -verify $aab 2>&1 | Out-String
  $verified = ($LASTEXITCODE -eq 0 -and $verify -match 'jar verified')
  $signerPem = & $keytool -printcert -rfc -jarfile $aab 2>$null | Out-String
  $signer = Get-PemSha256 $signerPem
  Add-Check 'Signed by the upload key' ($verified -and $signer -eq $keyFingerprint) ("jarsigner verified: $verified; signer SHA-256 " + $(if ($signer -eq $keyFingerprint) { 'matches the keystore' } else { "is $signer" }))

  $manifestText = & $java -cp $bundletool com.android.tools.build.bundletool.BundleToolMain dump manifest --bundle $aab 2>$null | Out-String
  $ns = 'http://schemas.android.com/apk/res/android'
  try { $manifest = [xml]$manifestText } catch { $manifest = $null }
  if (-not $manifest) {
    Add-Check 'Manifest readable' $false 'bundletool dump manifest failed'
  } else {
    $root = $manifest.manifest
    $sdk = $root.SelectSingleNode('uses-sdk')
    $package = $root.GetAttribute('package')
    $versionCode = $root.GetAttribute('versionCode', $ns)
    $versionName = $root.GetAttribute('versionName', $ns)
    $minSdk = $sdk.GetAttribute('minSdkVersion', $ns)
    $targetSdk = $sdk.GetAttribute('targetSdkVersion', $ns)
    $permissions = @($root.SelectNodes('uses-permission|uses-permission-sdk-23') | ForEach-Object { $_.GetAttribute('name', $ns) })
    Add-Check 'Package and version' ($package -eq 'com.rorasocial.app' -and $versionCode -eq $Build -and $versionName -eq $Version) "package $package, versionCode $versionCode, versionName $versionName"
    Add-Check 'SDK levels' ($minSdk -eq '24' -and $targetSdk -eq '36') "minSdk $minSdk, targetSdk $targetSdk"
    Add-Check 'No advertising ID permission' (-not ($permissions -contains 'com.google.android.gms.permission.AD_ID')) "AD_ID absent: $(-not ($permissions -contains 'com.google.android.gms.permission.AD_ID')) ($($permissions.Count) permissions)"
    Add-Check 'FOREGROUND_SERVICE_MICROPHONE present' ($permissions -contains 'android.permission.FOREGROUND_SERVICE_MICROPHONE') ''
    # Phones only (owner, 29 Nov 2026): Play hides Rora from devices without telephony (Wi-Fi tablets, Chromebooks).
    $telephony = @($root.SelectNodes('uses-feature') | Where-Object { $_.GetAttribute('name', $ns) -eq 'android.hardware.telephony' })
    $telephonyRequired = ''
    if ($telephony.Count -eq 1) { $telephonyRequired = $telephony[0].GetAttribute('required', $ns) }
    Add-Check 'Phones only: android.hardware.telephony required' ($telephony.Count -eq 1 -and $telephonyRequired -eq 'true') "uses-feature telephony: $($telephony.Count), required=$telephonyRequired"
  }

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [IO.Compression.ZipFile]::OpenRead($aab)
  try {
    $indexEntry = $zip.GetEntry('base/assets/public/index.html')
    $reader = New-Object IO.StreamReader($indexEntry.Open())
    try { $indexHtml = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $packagedEntry = [regex]::Match($indexHtml, 'index-[A-Za-z0-9_-]+\.js').Value
    $hasScript = [bool]$zip.GetEntry("base/assets/public/assets/$ExpectEntry")
  } finally { $zip.Dispose() }
  Add-Check 'Phone entry' ($packagedEntry -eq $ExpectEntry -and $hasScript -and $built -eq $ExpectEntry) "packaged $packagedEntry (expected $ExpectEntry)"

  # The repo's own artifact inspector: 16 KB-aligned native libraries, web assets equal to the built bundle,
  # no forbidden private-data findings.
  $probe = Join-Path $env:TEMP "rora-play-inspect-$PID.mjs"
  $inspector = ([Uri](Join-Path $front 'scripts\mobile\verifyArtifact.mjs')).AbsoluteUri
  Set-Content -LiteralPath $probe -Encoding ASCII -Value @"
import { inspectArtifact } from '$inspector';
const r = inspectArtifact(process.argv[2], { assetsDir: process.argv[3] });
console.log(JSON.stringify({ libs: r.nativeLibraries.length, aligned: r.nativeLibraries.every((l) => l.segmentAligned), issues: r.issues }));
"@
  $inspection = & node $probe $aab (Join-Path $front 'dist-mobile') 2>$null | Out-String
  Remove-Item -LiteralPath $probe -ErrorAction SilentlyContinue
  try { $report = $inspection | ConvertFrom-Json } catch { $report = $null }
  if ($report) {
    Add-Check 'Artifact inspector' ($report.issues.Count -eq 0 -and $report.aligned) "$($report.libs) native libraries 16 KB aligned: $($report.aligned); issues: $($report.issues.Count)"
  } else { Add-Check 'Artifact inspector' $false 'could not run' }

  # ── Hand-over ───────────────────────────────────────────────────────────
  $failed = @($checks | Where-Object { -not $_.Pass })
  if ($failed.Count) {
    Write-Host ''
    Write-Host "$($failed.Count) check(s) FAILED. Nothing was copied for upload. The bundle stays at $aab; the log is $($script:log)"
    $script:exitCode = 1
    return
  }
  $target = Join-Path $OutDir "rora-$Version-$Build.aab"
  Copy-Item -LiteralPath $aab -Destination $target -Force
  $file = Get-Item -LiteralPath $target
  Write-Host ''
  Write-Host "Ready for Play: $target"
  Write-Host "Size:          $($file.Length) bytes"
  Write-Host "SHA-256:       $((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash)"
  Write-Host "All $($checks.Count) checks PASS."
  $script:exitCode = 0
}
try { Invoke-PlayBuild }
finally {
  Remove-SigningEnv
  $plain = $null
  # No Gradle daemon should be left, but stop any this Gradle version kept, so none outlives the build.
  if (Test-Path -LiteralPath $gradlew) { $null = Invoke-Logged 'gradle --stop' "$gradlew --stop" $android }
  [GC]::Collect()
}
exit $script:exitCode

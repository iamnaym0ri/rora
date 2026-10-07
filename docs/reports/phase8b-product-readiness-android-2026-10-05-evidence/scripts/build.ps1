param([string]$Tag = 'mc-build')
# Product readiness build (Main-closure build.ps1, scratchpad path only changed): clean release-profile web bundle, cap sync, gradlew clean assembleDebug (laptop debug
# signer), install in place (-r keeps data), then provenance read back from the device and the APK itself.
$ErrorActionPreference = 'Stop'
$sp = 'C:\Users\Joshua\AppData\Local\Temp\claude\C--Users-Joshua-projects-rora-android-testing\dbc22706-541f-4f88-a65a-da97f6c6ba2e\scratchpad\build'
. "$env:LOCALAPPDATA\Programs\rora-toolchain\rora-android-env.ps1" | Out-Null
. "$env:LOCALAPPDATA\Programs\rora-toolchain\rora-release-profile.ps1" -Build 2
Set-Location C:\Users\Joshua\projects\rora-android-testing\rora-frontend
$out = [ordered]@{ tag = $Tag; builtAtUtc = (Get-Date).ToUniversalTime().ToString('o') }
$out.head = (git rev-parse HEAD).Trim()
$out.appTreeChangesBefore = @(git status --porcelain -- . ../shared).Count
$ErrorActionPreference = 'Continue'
npm run build:mobile *> "$sp\build-mobile-$Tag.log"; if ($LASTEXITCODE) { throw "build:mobile failed ($LASTEXITCODE), see build-mobile-$Tag.log" }
$out.legalGate = [bool](Select-String -Path "$sp\build-mobile-$Tag.log" -Pattern 'legal' -Quiet)
npx cap sync android *> "$sp\cap-sync-$Tag.log"; if ($LASTEXITCODE) { throw "cap sync failed" }
Set-Location android
.\gradlew.bat clean assembleDebug --console=plain *> "$sp\gradle-debug-$Tag.log"; if ($LASTEXITCODE) { Get-Content "$sp\gradle-debug-$Tag.log" | Select-String 'error' | Select-Object -First 10; throw "gradle failed" }
$apk = (Resolve-Path app\build\outputs\apk\debug\app-debug.apk).Path
. "C:\Users\Joshua\Downloads\roraDev\2026-09-30-phase8b-android-device-testing\tools\rora-device.ps1" | Out-Null
$ErrorActionPreference = 'Continue'
$out.install = "$(adbx install -r $apk | Select-Object -Last 1)".Trim()
$out.apkSha256 = (Get-FileHash $apk -Algorithm SHA256).Hash.ToLower()
$out.apkBytes = (Get-Item $apk).Length
$signer = Get-RoraInstalledSigner
$out.installedApkSha256 = $signer.installedApkSha256
$out.installedMatchesBuilt = ($signer.installedApkSha256 -eq $out.apkSha256)
$out.signer = $signer.signer
$pkg = adbx shell dumpsys package com.rorasocial.app
$out.versionName = ((($pkg | Select-String 'versionName=' | Select-Object -First 1).Line) -replace '.*versionName=', '').Trim()
$out.versionCode = ((($pkg | Select-String 'versionCode=' | Select-Object -First 1).Line) -replace '.*versionCode=(\d+).*', '$1').Trim()
$out.lastUpdateTime = ((($pkg | Select-String 'lastUpdateTime=' | Select-Object -First 1).Line) -replace '.*lastUpdateTime=', '').Trim()
$out.debuggable = [bool]($pkg | Select-String 'pkgFlags=.*DEBUGGABLE' -Quiet)
# Packaged web assets: the APK's assets/public against the synced copy in the source tree (sorted path + sha256).
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($apk)
$sha = [Security.Cryptography.SHA256]::Create()
$apkLines = foreach ($e in ($zip.Entries | Where-Object { $_.FullName -like 'assets/public/*' -and -not $_.FullName.EndsWith('/') } | Sort-Object { $_.FullName.Substring('assets/public/'.Length) })) {
  $s = $e.Open(); $h = ($sha.ComputeHash($s) | ForEach-Object { $_.ToString('x2') }) -join ''; $s.Dispose()
  "$($e.FullName.Substring('assets/public/'.Length)) $h"
}
$zip.Dispose()
$srcRoot = (Resolve-Path app\src\main\assets\public).Path
$srcLines = foreach ($f in (Get-ChildItem $srcRoot -Recurse -File | Sort-Object { $_.FullName.Substring($srcRoot.Length + 1).Replace('\', '/') })) {
  "$($f.FullName.Substring($srcRoot.Length + 1).Replace('\', '/')) $((Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLower())"
}
$digest = { param($lines) ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes(($lines -join "`n"))) | ForEach-Object { $_.ToString('x2') }) -join '' }
$out.assets = [ordered]@{
  apkFiles = @($apkLines).Count; apkDigest = (& $digest $apkLines)
  syncedFiles = @($srcLines).Count; syncedDigest = (& $digest $srcLines)
  indexHtmlSha256 = (($apkLines | Where-Object { $_ -like 'index.html *' }) -split ' ')[1]
}
$out.assets.apkMatchesSynced = ($out.assets.apkDigest -eq $out.assets.syncedDigest)
# Firebase identity, from the resources the google-services plugin generated for this build and from the APK.
$values = Get-Content app\build\generated\res\processDebugGoogleServices\values\values.xml -Raw
$pick = { param($n) ([regex]::Match($values, "name=`"$n`"[^>]*>([^<]+)<")).Groups[1].Value }
$out.firebase = [ordered]@{ project_id = (& $pick 'project_id'); google_app_id = (& $pick 'google_app_id'); gcm_defaultSenderId = (& $pick 'gcm_defaultSenderId') }
$aapt2 = Join-Path $env:LOCALAPPDATA 'Android\Sdk\build-tools\36.0.0\aapt2.exe'
$dump = & $aapt2 dump resources $apk 2>$null
$i = [array]::FindIndex([string[]]$dump, [Predicate[string]]{ param($l) $l -match 'string/google_app_id' })
$out.firebase.apkGoogleAppId = if ($i -ge 0) { ($dump[$i + 1] -replace '.*"(.+)".*', '$1').Trim() } else { 'not found' }
Set-Location ..
$out.appTreeChangesAfter = @(git status --porcelain -- . ../shared).Count
$out | ConvertTo-Json -Depth 4 | Set-Content "$sp\private\$Tag-provenance.json" -Encoding utf8
$out | ConvertTo-Json -Depth 4

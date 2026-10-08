# Local artifact helpers. Dot-sourcing does not build, install, or contact a phone.
$RoraDebugSigner = '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'

function Invoke-RoraGit([string]$Root, [string[]]$Arguments) {
  $result = & git -C $Root @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Git failed: $($Arguments[0])" }
  return $result
}

function Assert-RoraSource([string]$Root, [string]$ExpectedSha) {
  $top = (Invoke-RoraGit $Root @('rev-parse', '--show-toplevel')).Trim()
  if ([IO.Path]::GetFullPath($top) -ne [IO.Path]::GetFullPath($Root)) { throw 'SourceRoot must be the repository root' }
  $head = (Invoke-RoraGit $Root @('rev-parse', 'HEAD')).Trim()
  if ($head -cne $ExpectedSha) { throw "Source SHA mismatch: expected $ExpectedSha; found $head" }
  $dirty = @(Invoke-RoraGit $Root @('status', '--porcelain', '--untracked-files=normal', '--', 'rora-frontend', 'shared', 'backend-logic'))
  if ($dirty.Count) { throw 'Runtime source is dirty; commit the intended candidate before building' }
  foreach ($path in @('rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json')) {
    $guard = Get-Content -LiteralPath (Join-Path $Root $path) -Raw | ConvertFrom-Json
    if ($guard.git.deploymentEnabled -ne $false) { throw "Deployment guard missing: $path" }
  }
}

function Get-RoraApk([string]$Path) {
  $apk = (Resolve-Path -LiteralPath $Path).Path
  $buildTools = Join-Path $env:LOCALAPPDATA 'Android\Sdk\build-tools\36.0.0'
  $cert = & (Join-Path $buildTools 'apksigner.bat') verify --print-certs $apk
  if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed' }
  $signers = @($cert | Select-String '^Signer #\d+ certificate SHA-256 digest:')
  if ($signers.Count -ne 1) { throw 'Expected exactly one APK signer' }
  $badging = & (Join-Path $buildTools 'aapt2.exe') dump badging $apk
  if ($LASTEXITCODE -ne 0) { throw 'APK manifest inspection failed' }
  $packageLine = @($badging | Select-String '^package:')[0].Line
  $identity = [regex]::Match($packageLine, "name='([^']+)' versionCode='([^']+)' versionName='([^']+)'")
  if (-not $identity.Success) { throw 'APK identity could not be read' }
  return [ordered]@{
    path = $apk; sha256 = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLower()
    bytes = (Get-Item -LiteralPath $apk).Length
    signerSha256 = ($signers[0].Line -replace '^.*digest: ', '').Trim().ToLower()
    package = $identity.Groups[1].Value; versionCode = $identity.Groups[2].Value; versionName = $identity.Groups[3].Value
    debuggable = [bool]($badging | Select-String '^application-debuggable')
  }
}

function Normalize-RoraCapacitorSettings([string]$Root) {
  # Capacitor resolves dependency junctions to their physical location. Permit
  # only that generated path spelling difference, proving each target equal.
  # Any dependency/content change is rejected rather than restored blindly.
  & node --input-type=module -e @'
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = process.argv[1];
const relative = 'rora-frontend/android/capacitor.settings.gradle';
const file = path.join(root, relative);
const expected = execFileSync('git', ['-C', root, 'show', `HEAD:${relative}`], { encoding: 'utf8' });
const generated = fs.readFileSync(file, 'utf8');
const paths = [...expected.matchAll(/new File\('([^']+)'\)/g)];
let index = 0;
const normalized = generated.replace(/new File\('([^']+)'\)/g, (whole, actual) => {
  const wanted = paths[index++];
  if (!wanted || fs.realpathSync.native(path.resolve(path.dirname(file), actual)) !== fs.realpathSync.native(path.resolve(path.dirname(file), wanted[1]))) {
    throw new Error('Capacitor dependency target changed; review before building');
  }
  return wanted[0];
});
if (index !== paths.length || normalized.replaceAll('\r\n', '\n') !== expected.replaceAll('\r\n', '\n')) {
  throw new Error('Capacitor generated content changed beyond equivalent dependency paths');
}
fs.writeFileSync(file, expected);
'@ $Root
  if ($LASTEXITCODE -ne 0) { throw 'Capacitor source equivalence check failed' }
}

function Get-RoraWebAssets([string]$Apk, [string]$SyncedRoot) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [IO.Compression.ZipFile]::OpenRead($Apk)
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    $apkLines = @(foreach ($entry in ($zip.Entries | Where-Object { $_.FullName.StartsWith('assets/public/') -and -not $_.FullName.EndsWith('/') } | Sort-Object { $_.FullName.Substring(14) })) {
      $stream = $entry.Open()
      try { $hash = ($sha.ComputeHash($stream) | ForEach-Object { $_.ToString('x2') }) -join '' } finally { $stream.Dispose() }
      $entry.FullName.Substring(14) + ' ' + $hash
    })
    $root = (Resolve-Path -LiteralPath $SyncedRoot).Path
    $syncedLines = @(foreach ($file in (Get-ChildItem -LiteralPath $root -Recurse -File | Sort-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') })) {
      $file.FullName.Substring($root.Length + 1).Replace('\', '/') + ' ' + (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLower()
    })
    $digest = { param($lines) ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes(($lines -join "`n"))) | ForEach-Object { $_.ToString('x2') }) -join '' }
    $apkDigest = & $digest $apkLines
    $syncedDigest = & $digest $syncedLines
    return @{ apkFiles = $apkLines.Count; apkDigest = $apkDigest; syncedFiles = $syncedLines.Count; syncedDigest = $syncedDigest; apkMatchesSynced = ($apkLines.Count -gt 0 -and $apkDigest -eq $syncedDigest) }
  } finally { $zip.Dispose(); $sha.Dispose() }
}

param([string]$Apk = 'C:\Users\Joshua\projects\rora-android-testing\rora-frontend\android\app\build\outputs\apk\debug\app-debug.apk',
      [string]$Synced = 'C:\Users\Joshua\projects\rora-android-testing\rora-frontend\android\app\src\main\assets\public')
# Packaged web assets of an APK against the synced copy: every file (zero-byte placeholders included), sorted by
# path with the same ordinal comparison on both sides, "path sha256" lines, one SHA-256 over the joined lines.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$sha = [Security.Cryptography.SHA256]::Create()
$zip = [IO.Compression.ZipFile]::OpenRead($Apk)
$apkPairs = foreach ($e in $zip.Entries) {
  if ($e.FullName -notlike 'assets/public/*' -or $e.FullName.EndsWith('/')) { continue }
  $s = $e.Open(); $h = ($sha.ComputeHash($s) | ForEach-Object { $_.ToString('x2') }) -join ''; $s.Dispose()
  [pscustomobject]@{ p = $e.FullName.Substring('assets/public/'.Length); h = $h }
}
$zip.Dispose()
$root = (Resolve-Path $Synced).Path
$srcPairs = foreach ($f in (Get-ChildItem $root -Recurse -File)) {
  [pscustomobject]@{ p = $f.FullName.Substring($root.Length + 1).Replace('\', '/'); h = (Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLower() }
}
$lines = { param($pairs) $sorted = [System.Collections.Generic.List[object]]::new(); $sorted.AddRange([object[]]$pairs); $sorted.Sort([Comparison[object]]{ param($a, $b) [string]::CompareOrdinal($a.p, $b.p) }); $sorted | ForEach-Object { "$($_.p) $($_.h)" } }
$apkLines = & $lines $apkPairs
$srcLines = & $lines $srcPairs
$digest = { param($l) ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes(($l -join "`n"))) | ForEach-Object { $_.ToString('x2') }) -join '' }
[ordered]@{
  apkFiles = @($apkLines).Count; syncedFiles = @($srcLines).Count
  apkDigest = (& $digest $apkLines); syncedDigest = (& $digest $srcLines)
  apkMatchesSynced = ((& $digest $apkLines) -eq (& $digest $srcLines))
  emptyFiles = (@($apkPairs | Where-Object { $_.h -eq 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' } | ForEach-Object { $_.p }) -join ', ')
  indexHtmlSha256 = ($apkPairs | Where-Object { $_.p -eq 'index.html' }).h
} | ConvertTo-Json

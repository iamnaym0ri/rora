[CmdletBinding()]
param([Parameter(Mandatory)][string]$CleanSourceRoot)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'artifact.ps1')
$checks = [Collections.Generic.List[string]]::new()
foreach ($name in @('build.ps1', 'artifact.ps1', 'install.ps1')) {
  $tokens = $null; $parseErrors = $null
  $null = [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $name), [ref]$tokens, [ref]$parseErrors)
  if ($parseErrors.Count) { throw "$name has parse errors: $parseErrors" }
  $checks.Add("$name parses")
}
$head = (Invoke-RoraGit $CleanSourceRoot @('rev-parse', 'HEAD')).Trim()
$result = & (Join-Path $PSScriptRoot 'build.ps1') -SourceRoot $CleanSourceRoot -ExpectedSha $head -Tag verify -ArtifactRoot $env:TEMP -ValidateOnly | ConvertFrom-Json
if ($result.sourceSha -cne $head -or $result.installed -ne $false) { throw 'Validation did not name the requested source' }
$checks.Add('explicit clean source SHA accepted without building or installing')
try {
  & (Join-Path $PSScriptRoot 'build.ps1') -SourceRoot $CleanSourceRoot -ExpectedSha ('0' * 40) -Tag verify -ArtifactRoot $env:TEMP -ValidateOnly
  throw 'Wrong SHA accepted'
} catch { if ($_.Exception.Message -notlike 'Source SHA mismatch:*') { throw } }
$checks.Add('wrong source SHA rejected before build')
try {
  Assert-RoraSource (Join-Path $CleanSourceRoot 'rora-frontend') $head
  throw 'Non-root source accepted'
} catch { if ($_.Exception.Message -ne 'SourceRoot must be the repository root') { throw } }
$checks.Add('nested source directory rejected')
Normalize-RoraCapacitorSettings $CleanSourceRoot
$checks.Add('unchanged Capacitor settings accepted')
$settings = Join-Path $CleanSourceRoot 'rora-frontend/android/capacitor.settings.gradle'
$originalSettings = [IO.File]::ReadAllBytes($settings)
try {
  foreach ($kind in @('dependency', 'content')) {
    $fixture = [Text.Encoding]::UTF8.GetString($originalSettings)
    if ($kind -eq 'dependency') {
      $fixture = $fixture.Replace('../node_modules/@capacitor/app/android', '../node_modules/@capacitor/camera/android')
    } else { $fixture += "`n// unexpected generated change`n" }
    [IO.File]::WriteAllText($settings, $fixture)
    try { Normalize-RoraCapacitorSettings $CleanSourceRoot 2>$null; throw 'Changed settings accepted' }
    catch { if ($_.Exception.Message -ne 'Capacitor source equivalence check failed') { throw } }
    if ([IO.File]::ReadAllText($settings) -cne $fixture) { throw 'Rejected settings were silently overwritten' }
    $checks.Add("changed Capacitor $kind rejected without overwriting it")
  }
} finally { [IO.File]::WriteAllBytes($settings, $originalSettings) }
# This temporary file is created only in the explicitly supplied clean tree,
# then removed by its exact path. Existing files are never overwritten.
$probe = Join-Path $CleanSourceRoot ('rora-frontend/c7-build-guard-' + [guid]::NewGuid().ToString('N') + '.txt')
try {
  [IO.File]::WriteAllText($probe, 'temporary build source guard fixture')
  try { Assert-RoraSource $CleanSourceRoot $head; throw 'Dirty source accepted' }
  catch { if ($_.Exception.Message -notlike 'Runtime source is dirty*') { throw } }
  $checks.Add('uncommitted runtime source rejected')
} finally { if (Test-Path -LiteralPath $probe) { Remove-Item -LiteralPath $probe } }
$tempReceipt = Join-Path $env:TEMP ('rora-wrong-build-' + [guid]::NewGuid().ToString('N') + '.json')
try {
  @{ schema = 'rora-android-build/1'; sourceSha = ('0' * 40) } | ConvertTo-Json | Set-Content -LiteralPath $tempReceipt
  try {
    & (Join-Path $PSScriptRoot 'install.ps1') -BuildReceipt $tempReceipt -ExpectedSha $head -Serial 'NO-DEVICE-MUST-BE-ACCESSED'
    throw 'Wrong receipt accepted'
  } catch { if ($_.Exception.Message -ne 'Build receipt does not name the intended source SHA') { throw } }
  $checks.Add('install rejects wrong source receipt before accessing device')
} finally { if (Test-Path -LiteralPath $tempReceipt) { Remove-Item -LiteralPath $tempReceipt } }
[ordered]@{ passed = $checks.Count; checks = $checks; built = $false; installed = $false } | ConvertTo-Json -Depth 3

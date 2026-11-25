# Dry run of the two Play helpers with a THROWAWAY keystore and password (agent's own process; never the owner's key).
# Read-Host is answered by this function, so the helpers run unchanged. Paths: C:\rw\play-dry only.
param([string]$Only = 'all', [string]$KeyName = 'rora-upload-test.jks')
$ErrorActionPreference = 'Continue'
$tools = 'C:\Users\Joshua\rora-coordinator\refine\tools'
$data = 'C:\rw\play-dry'
$ks = Join-Path (Join-Path $data 'keys') $KeyName
$out = Join-Path $data 'out'
$testPw = '<throwaway test password, masked here>'
$global:dryAnswers = @()
$global:dryCalls = 0
function global:Read-Host {
  param([Parameter(Position = 0)][string]$Prompt, [switch]$AsSecureString)
  $value = $global:dryAnswers[$global:dryCalls]
  $global:dryCalls++
  Write-Host "  [dry-run answers Read-Host '$Prompt' (SecureString: $AsSecureString)]"
  return (ConvertTo-SecureString $value -AsPlainText -Force)
}
function Invoke-Case([string]$label, [string[]]$answers, [scriptblock]$body) {
  $global:dryAnswers = $answers
  $global:dryCalls = 0
  Write-Host ''
  Write-Host "===== $label"
  & $body
  $code = $LASTEXITCODE
  $left = @(Get-ChildItem env: | Where-Object { $_.Name -match '^RORA_ANDROID_|^RORA_REQUIRE_SIGNING$|^RORA_UPLOAD_KEY_' } | ForEach-Object { $_.Name })
  Write-Host "----- $label -> exit $code; Read-Host calls $global:dryCalls; signing/password env vars left: $($left.Count) $($left -join ',')"
}
if ($Only -in 'all', 'key') {
  if (-not (Test-Path $data)) { $null = New-Item -ItemType Directory -Path $data }
  Invoke-Case 'key: passwords differ' @('Different-one-1', 'Different-one-2') { & "$tools\make-upload-key.ps1" -KeyStore $ks }
  Write-Host "  keystore exists after: $(Test-Path $ks)"
  Invoke-Case 'key: too short' @('short7x', 'short7x') { & "$tools\make-upload-key.ps1" -KeyStore $ks }
  Write-Host "  keystore exists after: $(Test-Path $ks)"
  Invoke-Case 'key: create' @($testPw, $testPw) { & "$tools\make-upload-key.ps1" -KeyStore $ks }
  Write-Host "  keystore exists after: $(Test-Path $ks); bytes $((Get-Item $ks -ErrorAction SilentlyContinue).Length)"
  $before = (Get-FileHash $ks).Hash
  Invoke-Case 'key: refuse overwrite' @($testPw, $testPw) { & "$tools\make-upload-key.ps1" -KeyStore $ks }
  Write-Host "  keystore unchanged: $((Get-FileHash $ks).Hash -eq $before)"
  Invoke-Case 'key: inside a repository' @($testPw, $testPw) { & "$tools\make-upload-key.ps1" -KeyStore 'C:\rw\refine\rora-test-should-not-exist.jks' }
  Write-Host "  file in repo exists: $(Test-Path 'C:\rw\refine\rora-test-should-not-exist.jks')"
}
if ($Only -in 'all', 'wrong') {
  Invoke-Case 'aab: wrong password' @('Wrong-password-0000') { & "$tools\build-play-aab.ps1" -KeyStore $ks -OutDir $out }
}
if ($Only -in 'all', 'build') {
  Invoke-Case 'aab: full build' @($testPw) { & "$tools\build-play-aab.ps1" -KeyStore $ks -OutDir $out }
}
Write-Host ''
Write-Host "DRYRUN-DONE $Only"

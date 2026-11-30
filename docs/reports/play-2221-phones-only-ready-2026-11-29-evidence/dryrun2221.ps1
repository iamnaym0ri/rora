# #2913 dry run of build-play-aab.ps1 for 1.0.0 (2221) with a THROWAWAY keystore and password (agent's own process;
# never the owner's key, never %USERPROFILE%\rora-keys). Read-Host is answered by this function, so the helpers run
# unchanged. Everything goes to $data, which the caller deletes afterwards. The password is random, in memory only.
param([string]$Data = 'C:\rw\play-dry-2221')
$ErrorActionPreference = 'Continue'
$tools = '%USERPROFILE%\rora-coordinator\refine\tools'
$ks = Join-Path (Join-Path $Data 'keys') 'rora-upload-test.jks'
$out = Join-Path $Data 'out'
$testPw = 'Dry-' + [guid]::NewGuid().ToString('N')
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
if (Test-Path $Data) { Write-Host "$Data exists already; stop."; exit 9 }
$null = New-Item -ItemType Directory -Path $Data
Invoke-Case 'key: create (throwaway)' @($testPw, $testPw) { & "$tools\make-upload-key.ps1" -KeyStore $ks }
Write-Host "  keystore exists: $(Test-Path $ks)"
Invoke-Case 'aab: wrong password' @('Wrong-password-0000') { & "$tools\build-play-aab.ps1" -KeyStore $ks -OutDir $out }
Invoke-Case 'aab: full build (defaults except -KeyStore/-OutDir)' @($testPw) { & "$tools\build-play-aab.ps1" -KeyStore $ks -OutDir $out }

# Sweep: the throwaway password must not be on disk in the build tree, the output folder or Gradle's daemon logs.
$roots = @('C:\rw\play-2219\rora-frontend\android', $out, (Join-Path $env:USERPROFILE '.gradle\daemon'))
$files = @(foreach ($r in $roots) { if (Test-Path $r) { Get-ChildItem -LiteralPath $r -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Length -lt 64MB } } })
$hits = @($files | Where-Object { Select-String -LiteralPath $_.FullName -SimpleMatch -Pattern $testPw -Quiet -ErrorAction SilentlyContinue })
Write-Host ''
Write-Host "PASSWORD SWEEP: $($files.Count) files under $($roots -join ', '); hits: $($hits.Count) $(($hits | ForEach-Object { $_.FullName }) -join ', ')"
$testPw = $null
Write-Host 'DRYRUN-DONE'

# Creates Rora's Google Play UPLOAD key. You keep it; Play App Signing holds the key that signs what users install.
# Run it yourself, in your own PowerShell window (type it there, not through an agent):
#   pwsh -File C:\Users\Joshua\rora-coordinator\refine\tools\make-upload-key.ps1
# It asks for a new password twice. The password is never printed, logged or saved anywhere except inside the keystore.
# It refuses to overwrite an existing keystore. Works in PowerShell 7 (pwsh) and Windows PowerShell 5.1.
param(
  [string]$KeyStore = (Join-Path $env:USERPROFILE 'rora-keys\rora-upload.jks'),
  [string]$Alias = 'rora-upload'
)
$ErrorActionPreference = 'Continue'
$passVar = 'RORA_UPLOAD_KEY_PASSWORD_ONCE'

function Find-Keytool {
  $candidates = @('C:\Program Files\Amazon Corretto\jdk25.0.3_9\bin\keytool.exe')
  $candidates += @(Get-ChildItem 'C:\Program Files\Amazon Corretto' -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'bin\keytool.exe' })
  $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\rora-toolchain\jdk-21.0.12.1+1\bin\keytool.exe')
  foreach ($candidate in $candidates) { if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate } }
  $command = Get-Command keytool.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  return $null
}

function ConvertTo-PlainText([Security.SecureString]$secure) {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

# The certificate's SHA-256 fingerprint (AA:BB:...), from the PEM keytool exports. Not secret.
function Get-PemSha256([string]$pem) {
  $match = [regex]::Match($pem, '-----BEGIN CERTIFICATE-----(.+?)-----END CERTIFICATE-----', 'Singleline')
  if (-not $match.Success) { return $null }
  $der = [Convert]::FromBase64String(($match.Groups[1].Value -replace '\s', ''))
  $sha = [Security.Cryptography.SHA256]::Create()
  try { return (($sha.ComputeHash($der) | ForEach-Object { $_.ToString('X2') }) -join ':') } finally { $sha.Dispose() }
}

$KeyStore = [IO.Path]::GetFullPath($KeyStore)
if (Test-Path -LiteralPath $KeyStore) {
  Write-Host "A keystore already exists at $KeyStore. Nothing was changed."
  Write-Host "This helper never overwrites one: an upload key that is replaced can't sign updates any more."
  exit 2
}
$folder = Split-Path -Parent $KeyStore
$inRepo = $false
$existing = $folder
while ($existing -and -not (Test-Path -LiteralPath $existing)) { $existing = Split-Path -Parent $existing }
if ($existing -and (Get-Command git -ErrorAction SilentlyContinue)) {
  $null = & git -C $existing rev-parse --is-inside-work-tree 2>$null
  $inRepo = ($LASTEXITCODE -eq 0)
}
if ($inRepo) { Write-Host "$folder is inside a git repository. Choose a folder outside every repository."; exit 2 }
$keytool = Find-Keytool
if (-not $keytool) { Write-Host 'keytool.exe was not found (it comes with a Java JDK, for example Amazon Corretto).'; exit 3 }

Write-Host 'Choose a password for the upload key (at least 8 characters; a long passphrase is best).'
Write-Host 'Nothing shows while you type.'
$first = Read-Host -Prompt 'New upload key password' -AsSecureString
$second = Read-Host -Prompt 'Type it again' -AsSecureString
$plain = ConvertTo-PlainText $first
$again = ConvertTo-PlainText $second
$first.Dispose(); $second.Dispose()
$exitCode = 0
try {
  if (-not [string]::Equals($plain, $again, [StringComparison]::Ordinal)) {
    Write-Host 'The two passwords are different. Nothing was created; run the helper again.'
    $exitCode = 4
  } elseif ($plain.Length -lt 8) {
    Write-Host 'That password is shorter than 8 characters. Nothing was created; run the helper again.'
    $exitCode = 4
  } else {
    if (-not (Test-Path -LiteralPath $folder)) { $null = New-Item -ItemType Directory -Path $folder }
    # keytool reads the password from an environment variable of this process only (never the command line).
    Set-Item -Path "env:$passVar" -Value $plain
    $made = & $keytool -genkeypair -noprompt -storetype PKCS12 -keystore $KeyStore -alias $Alias `
      -keyalg RSA -keysize 4096 -validity 10000 -dname 'CN=Rora' `
      -storepass:env $passVar -keypass:env $passVar 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $KeyStore)) {
      Write-Host "keytool could not create the keystore (exit $LASTEXITCODE):"
      Write-Host ($made.Trim())
      $exitCode = 5
    } else {
      $pem = & $keytool -exportcert -rfc -keystore $KeyStore -alias $Alias -storepass:env $passVar 2>$null | Out-String
      $fingerprint = Get-PemSha256 $pem
      if (-not $fingerprint) {
        Write-Host 'The keystore was created, but its certificate could not be read back.'
        $exitCode = 6
      } else {
        Write-Host ''
        Write-Host "Upload keystore:            $KeyStore"
        Write-Host "Alias:                      $Alias"
        Write-Host "Upload certificate SHA-256: $fingerprint"
        Write-Host ''
        Write-Host 'Back up this file and its password (USB or a password manager).'
      }
    }
  }
}
finally {
  Remove-Item -Path "env:$passVar" -ErrorAction SilentlyContinue
  $plain = $null; $again = $null; $made = $null
  [GC]::Collect()
}
exit $exitCode

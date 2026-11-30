# Parse check of build-play-aab.ps1, and its new telephony check run against saved bundletool manifest dumps.
$helper = '%USERPROFILE%\rora-coordinator\refine\tools\build-play-aab.ps1'
$tokens = $null; $errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($helper, [ref]$tokens, [ref]$errors)
$params = ($ast.ParamBlock.Parameters | ForEach-Object { "$($_.Name.VariablePath.UserPath)=$($_.DefaultValue.Extent.Text)" }) -join '; '
Write-Host "PowerShell $($PSVersionTable.PSVersion) parse errors: $($errors.Count)"
Write-Host "defaults: $params"
$ns = 'http://schemas.android.com/apk/res/android'
$evidence = 'C:\rw\refine\docs\reports\android-phones-only-telephony-2026-11-29-evidence'
foreach ($name in 'manifest-before-2220-uploaded.xml', 'manifest-after-2221-local.xml') {
  $manifest = [xml](Get-Content -Raw -LiteralPath (Join-Path $evidence $name))
  $root = $manifest.manifest
  # The helper's lines, verbatim:
  $telephony = @($root.SelectNodes('uses-feature') | Where-Object { $_.GetAttribute('name', $ns) -eq 'android.hardware.telephony' })
  $telephonyRequired = ''
  if ($telephony.Count -eq 1) { $telephonyRequired = $telephony[0].GetAttribute('required', $ns) }
  $pass = ($telephony.Count -eq 1 -and $telephonyRequired -eq 'true')
  Write-Host ("{0}: {1}  uses-feature telephony: {2}, required={3}" -f $name, $(if ($pass) { 'PASS' } else { 'FAIL' }), $telephony.Count, $telephonyRequired)
}

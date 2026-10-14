param([Parameter(Mandatory)][string]$EvidenceName, [string]$ProbeName='modal-probe')
$ErrorActionPreference='Stop'
$taskRoot=(Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
$taskFrontend=Join-Path $taskRoot 'rora-frontend'
$taskLog=Join-Path $taskFrontend ('output/playwright/service-errors/'+$EvidenceName+'.log')
$taskResult=Join-Path $PSScriptRoot ($EvidenceName+'.json')
$taskProbe=Join-Path $PSScriptRoot ($ProbeName+'.cjs')
if (Test-Path -LiteralPath $taskResult) { throw 'Preserve previous evidence' }
Push-Location $taskFrontend
try {
  npx.cmd --yes --package '@playwright/cli' playwright-cli -s=service-errors open --config=output/playwright/service-errors/cli-webkit.config.json > $null
  npx.cmd --yes --package '@playwright/cli' playwright-cli -s=service-errors run-code --filename=$taskProbe > $taskLog
  $taskText=Get-Content -LiteralPath $taskLog -Raw
  if ($LASTEXITCODE -ne 0 -or $taskText.Contains('### Error') -or -not $taskText.Contains('### Result')) { throw $taskText.Substring(0,[Math]::Min(3000,$taskText.Length)) }
  $taskJson=($taskText -split '### Result\r?\n',2)[1] -split '\r?\n### Ran',2 | Select-Object -First 1
  $taskJson | ConvertFrom-Json | ConvertTo-Json -Depth 15 | Set-Content -LiteralPath $taskResult -Encoding utf8
  $taskJson
} finally {
  npx.cmd --yes --package '@playwright/cli' playwright-cli -s=service-errors close > $null
  Pop-Location
}

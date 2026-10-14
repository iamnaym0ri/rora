param([Parameter(Mandatory=$true)][string]$Name)
$ErrorActionPreference = 'Stop'
$batchRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$probePath = Join-Path $PSScriptRoot ('probes/' + $Name + '.cjs')
$probeLog = Join-Path $batchRoot ('rora-frontend/output/playwright/feed-batch2/' + $Name + '.log')
$bootPath = Join-Path $batchRoot 'rora-frontend/output/playwright/feed-batch2/boot.cjs'
$combinedPath = Join-Path $batchRoot ('rora-frontend/output/playwright/feed-batch2/' + $Name + '-isolated.cjs')
$combined = 'async page => { await (' + (Get-Content -LiteralPath $bootPath -Raw) + ')(page); return await (' + (Get-Content -LiteralPath $probePath -Raw) + ')(page); }'
[System.IO.File]::WriteAllText($combinedPath, $combined)
Push-Location (Join-Path $batchRoot 'rora-frontend')
try {
  npx --yes --package '@playwright/cli' playwright-cli -s=feed2 close > $null
  npx --yes --package '@playwright/cli' playwright-cli -s=feed2 open --config=output/playwright/feed-batch2/cli.config.json > $null
  npx --yes --package '@playwright/cli' playwright-cli -s=feed2 run-code --filename=$combinedPath > $probeLog
  $resultText = Get-Content -LiteralPath $probeLog -Raw
  if ($LASTEXITCODE -ne 0 -or $resultText.Contains('### Error') -or -not $resultText.Contains('### Result')) { throw $resultText.Substring(0, [Math]::Min(3000, $resultText.Length)) }
  $jsonText = ($resultText -split '### Result\r?\n',2)[1] -split '\r?\n### Ran',2 | Select-Object -First 1
  $jsonText | ConvertFrom-Json | ConvertTo-Json -Depth 25 | Set-Content -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot ('evidence/' + $Name + '.json'))
  Write-Output ($Name + ': PASS; structured evidence saved.')
} finally { Pop-Location }

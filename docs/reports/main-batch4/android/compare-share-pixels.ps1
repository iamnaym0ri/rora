$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$workspace = (Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
$captureRoot = Join-Path $workspace 'rora-frontend/output/playwright/main-batch4-share-search'
$results = @()
foreach ($engine in @('chromium', 'webkit')) {
  $before = [System.Drawing.Bitmap]::FromFile((Join-Path $captureRoot "$engine-before.png"))
  $after = [System.Drawing.Bitmap]::FromFile((Join-Path $captureRoot "$engine-after.png"))
  try {
    $scale = $before.Width / 414
    $changed = 0; $maximum = 0; $rows = @()
    for ($y = 134 * $scale; $y -lt 226 * $scale; $y++) {
      $rowChanged = 0; $rowMaximum = 0
      for ($x = 30 * $scale; $x -lt 384 * $scale; $x++) {
        $a = $before.GetPixel($x, $y); $b = $after.GetPixel($x, $y)
        $delta = [Math]::Max([Math]::Abs($a.R - $b.R), [Math]::Max([Math]::Abs($a.G - $b.G), [Math]::Abs($a.B - $b.B)))
        if ($delta -gt 0) { $changed++; $rowChanged++ }
        $maximum = [Math]::Max($maximum, $delta); $rowMaximum = [Math]::Max($rowMaximum, $delta)
      }
      if ($y -lt 138 * $scale) { $rows += @{ row = $y; changedPixels = $rowChanged; maxChannelDelta = $rowMaximum } }
    }
    $results += @{ engine = $engine; width = $before.Width; height = $before.Height; scale = $scale; cssCrop = @(30,134,384,226); changedHeaderPixels = $changed; maxChannelDelta = $maximum; edgeRows = $rows }
  } finally { $before.Dispose(); $after.Dispose() }
}
@{ browserOnly = $true; results = $results } | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'unit-5-pixels.json') -Encoding utf8
$results | ConvertTo-Json -Depth 8
if (@($results | Where-Object { $_.changedHeaderPixels -gt 0 }).Count) { throw 'Header pixels changed; see unit-5-pixels.json' }

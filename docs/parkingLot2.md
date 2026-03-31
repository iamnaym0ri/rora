$base = $env:EMBED_WORKER_URL.TrimEnd('/')
$headers = @{}
if ($env:EMBED_WORKER_TOKEN) {
  $headers["Authorization"] = "Bearer $env:EMBED_WORKER_TOKEN"
}

do {
  try {
    $resp = Invoke-RestMethod `
      -Method Post `
      -Uri "$base/process?max_jobs=10&max_seconds=30" `
      -Headers $headers

    $resp
  } catch {
    Write-Host "Timed out waiting for response; sleeping 5s and checking again..."
    Start-Sleep -Seconds 5
    $resp = [pscustomobject]@{ claimed = 1 }
  }
} while ($resp.claimed -gt 0)

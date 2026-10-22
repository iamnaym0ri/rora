$ErrorActionPreference='Stop'
$root='C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-de-final'
foreach($layout in @('switchboard','stage_forward_rail','community_map')) {
 foreach($palette in @('foundry','porcelain')) {
  if($layout -eq 'switchboard' -and $palette -eq 'foundry'){continue}
  node "$root/capture-d.mjs" $palette $layout *> "$root/D-$layout-$palette-run.txt"
  if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
 }
}
foreach($layout in @('homeRail','promenade','cabinet')) {
 foreach($palette in @('whiteCube','mossAtelier')) {
  node "$root/capture-e.mjs" $layout $palette *> "$root/E-$layout-$palette-run.txt"
  if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
 }
}

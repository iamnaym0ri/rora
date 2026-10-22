$ErrorActionPreference='Stop'
$root='C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-de-final'
foreach($layout in @('homeRail','promenade','cabinet')) {
 foreach($palette in @('whiteCube','mossAtelier')) {
  if($layout -eq 'homeRail' -or ($layout -eq 'promenade' -and $palette -eq 'whiteCube')){continue}
  node "$root/capture-e.mjs" $layout $palette *> "$root/E-$layout-$palette-final-run.txt"
  if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
  if(Test-Path "$root/pause-after-case"){exit 0}
 }
}
foreach($version in @('V1','unbound')) {
 foreach($palette in @('whiteCube','mossAtelier')) {
  node "$root/capture-e-extras.mjs" $palette $version *> "$root/E-extra-$palette-$version-run.txt"
  if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
 }
}

node "$root/capture-e-secondary.mjs" *> "$root/E-secondary-run.txt"
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
node "$root/capture-e-public.mjs" *> "$root/E-public-run.txt"
exit $LASTEXITCODE

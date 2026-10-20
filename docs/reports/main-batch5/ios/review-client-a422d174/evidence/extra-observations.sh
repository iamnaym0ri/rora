set -eu
E=.b5-builds/client-a422d174-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" '[data-fixture-kind]' 'Fixture uncertain' 'outside-open'
python3 "$E/outside.py"
$W "$(cat "$E/inspect-modal.js")" > "$E/outside-closed.json"
$I screenshot "$E/outside-closed.png" > "$E/outside-capture.json"
python3 "$E/tap-safe.py" '[data-fixture-kind]' 'Fixture uncertain' 'interruption-open'
$W 'const d=document.querySelector(".rora-service-dialog");if(!d)throw Error("No notice");const e=document.createElement("input");e.type="text";e.autocomplete="off";e.setAttribute("aria-label","Diagnostic empty field");e.style.cssText="display:block;width:100%;height:44px;box-sizing:border-box;font-size:16px;background:black;color:white;border:1px solid white";d.prepend(e);return {method:"Temporary diagnostic DOM input inside notice, no handlers, no typing or storage",fieldCreated:true};' > "$E/diagnostic-input.json"
python3 "$E/tap-safe.py" 'input[aria-label="Diagnostic empty field"]' 'Diagnostic empty field' 'interruption-focus' record
$W "$(cat "$E/inspect-modal.js")" > "$E/interruption-closed.json"
$I screenshot "$E/interruption-closed.png" > "$E/interruption-capture.json"
$W 'return {diagnosticFields:document.querySelectorAll("input[aria-label=\"Diagnostic empty field\"]").length,layer:document.querySelectorAll(".rora-service-layer").length};' > "$E/diagnostic-cleanup.json"
python3 "$E/tap-safe.py" '[data-service-notice-fixture] button' 'Hide fixtures' 'hide-fixtures'
$W "$(cat "$E/inspect-modal.js")" > "$E/final-ui.json"
$I screenshot "$E/final-feed.png" > "$E/final-capture.json"
$W "$(cat "$E/preservation.js")" > "$E/final-preservation.json"
$I app-state > "$E/final-app-state.json"

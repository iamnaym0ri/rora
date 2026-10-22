#!/bin/zsh
# Run after the fixture sweep under the exclusive phone hold. Read-only copy.
set -eu
umask 077
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-33140e42
A=/Users/josh/Projects/rora-main-b4/.b6-builds/containment-33140-artifacts/private
xcrun devicectl device copy from --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --domain-type appDataContainer --domain-identifier com.rorasocial.app --source Library/WebKit --destination "$A/webkit-before-restore" --json-output "$E/copy-before-restore.json"
python3 "$E/verify-storage-copy.py" > "$E/fresh-real-preservation.json"
xcrun devicectl device info lockState --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output "$E/restore-lock-state.json"
/Users/josh/.local/share/rora-ios-device/bin/iphone screenshot "$E/fixture-safe-surface.png"

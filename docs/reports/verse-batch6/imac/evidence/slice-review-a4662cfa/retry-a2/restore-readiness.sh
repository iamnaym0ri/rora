#!/bin/zsh
set -eu
umask 077
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-a4662cfa/retry-a2
A=/Users/josh/Projects/rora-main-b4/.b6-builds/colors-a4662-artifacts/private
mkdir -p "$A"
xcrun devicectl device copy from --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --domain-type appDataContainer --domain-identifier com.rorasocial.app --source Library/WebKit --destination "$A/webkit-before-restore-a2" --json-output "$E/copy-before-restore.json"
python3 "$E/verify-storage-copy.py" > "$E/fresh-real-preservation.json"
xcrun devicectl device info lockState --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output "$E/restore-lock-state.json"
/Users/josh/.local/share/rora-ios-device/bin/iphone screenshot "$E/fixture-safe-surface.png"

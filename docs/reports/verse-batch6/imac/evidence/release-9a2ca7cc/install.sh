#!/bin/zsh
set -eu
E=docs/reports/verse-batch6/imac/evidence/release-9a2ca7cc
A=.b6-builds/release-9a2ca7cc-artifacts
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
/bin/zsh "$E/preinstall.sh"
xcrun devicectl device install app --device 2DC98319-C439-5E32-8993-AB992FE43FB9 "$A/ordinary.app" --json-output "$E/install.json" > "$A/install.log"
$I activate > "$E/activate.json"
/Users/josh/.cache/rora-ios-tooling/venv/bin/python "$E/phone/preserve.py" installed
/Users/josh/.cache/rora-ios-tooling/venv/bin/python "$E/phone/verify-installed.py" ordinary

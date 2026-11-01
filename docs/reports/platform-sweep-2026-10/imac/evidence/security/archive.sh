#!/bin/zsh
set -eu
# Phase 1 audit archive only. Native tree at ccee4b3f; generated resources copied
# from the verified ordinary ZIP 527312c1. No upload, install or production change.
R=/Users/josh/Projects/rora-main-b4
S=$R/.b6-builds/platform-sweep-archive-ccee4b3f
A=$R/.b6-builds/platform-sweep-audit
cd "$S/rora-frontend/ios/App"
xcodebuild archive -project App.xcodeproj -scheme App -configuration Release \
 -destination 'generic/platform=iOS' -archivePath "$A/Rora-audit-ccee4b3f.xcarchive" \
 -derivedDataPath "$A/DerivedData" \
 RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 \
 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com > "$A/archive.log" 2>&1

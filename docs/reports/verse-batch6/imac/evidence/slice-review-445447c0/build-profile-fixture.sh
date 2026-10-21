#!/bin/zsh
set -eu
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com
A=/Users/josh/Projects/rora-main-b4/.b6-builds/unit-d-review-artifacts
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-445447c0
cd /Users/josh/Projects/rora-main-b4/.b6-builds/unit-d-445447/rora-frontend
python3 "$E/add-profile-fixtures.py" tests/fixtures/verse-b6-device-data.json > "$A/profile-fixture-data.log"
node_modules/.bin/vite build --mode native-trial --config tests/fixtures/verse-b6-device.vite.mjs > "$A/profile-fixture-vite.log" 2>&1
npx cap sync ios > "$A/profile-fixture-sync.log" 2>&1
cd ios/App
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath ../DerivedData RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=b6-reader-fixture.local > "$A/profile-fixture-xcode.log" 2>&1
test ! -e "$A/profile-fixture.app" # Use a fresh destination; ditto overlays retain stale signed assets.
ditto ../DerivedData/Build/Products/Debug-iphoneos/App.app "$A/profile-fixture.app"
ditto -c -k --keepParent "$A/profile-fixture.app" "$A/profile-fixture.zip"
echo PROFILE-FIXTURE-BUILD-OK

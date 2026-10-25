#!/bin/zsh
# Same recipe and environment as R4 (docs/reports/main-batch5/ios/release-55a42b25/evidence/build.sh); only paths differ.
set -eu
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com
E=/Users/josh/Projects/rora-main-b4/.b6-builds/cp00-catchup-artifacts
cd /Users/josh/Projects/rora-main-b4/.b6-builds/cp00-catchup-28178/rora-frontend
cp tests/visual/channel-hub.fixture.json tests/fixtures/channel-hub.fixture.json
for kind in device channel-device showcase-device; do
  node_modules/.bin/esbuild "tests/fixtures/verse-b6-${kind}-data.ts" --bundle --platform=node --format=esm --packages=external --outfile="tests/fixtures/.b6-${kind}-generator.mjs"
  node "tests/fixtures/.b6-${kind}-generator.mjs"
done
node_modules/.bin/vite build --mode native-trial --config tests/fixtures/verse-b6-de-device.vite.mjs > "$E/fixture-vite.log" 2>&1
npx cap sync ios > "$E/cap-sync.log" 2>&1
cd ios/App
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath ../DerivedData RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=b6-reader-fixture.local > "$E/fixture-xcode.log" 2>&1
ditto ../DerivedData/Build/Products/Debug-iphoneos/App.app "$E/fixture.app"
ditto -c -k --keepParent "$E/fixture.app" "$E/fixture.zip"
echo FIXTURE-BUILD-OK

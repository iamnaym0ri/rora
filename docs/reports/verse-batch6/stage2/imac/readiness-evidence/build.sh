#!/bin/zsh
# Stage 2 readiness: exact R checkout, existing lockfile-matched dependencies, ordinary R4 profile. Build only; no install.
set -eu
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com
E=/Users/josh/Projects/rora-main-b4/.b6-builds/stage2-readiness
cd /Users/josh/Projects/rora-main-b4/.b6-builds/release-9a2ca7cc/rora-frontend
npm run build:mobile > "$E/mobile-build.log" 2>&1
node tests/fixtures/verify-service-notice-release.mjs dist-mobile > "$E/fixture-absence.json"
npx cap sync ios > "$E/cap-sync.log" 2>&1
cd ios/App
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath ../DerivedData RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com > "$E/xcode-build.log" 2>&1
ditto ../DerivedData/Build/Products/Debug-iphoneos/App.app "$E/ordinary.app"
ditto -c -k --keepParent "$E/ordinary.app" "$E/ordinary.zip"
echo BUILD-OK

#!/bin/zsh
set -eu
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com
E=/Users/josh/Projects/rora-main-b4/.b5-builds/client-a422d174-evidence
cd /Users/josh/Projects/rora-main-b4/.b5-builds/client-a422d174/rora-frontend
node --test src/api/__tests__/serviceNoticeStore.test.mjs src/api/__tests__/serviceTerminalResponse.test.mjs > "$E/node-tests.log" 2>&1
node node_modules/@playwright/test/cli.js test --config tests/service-notice.config.mjs > "$E/browser-tests.log" 2>&1
node node_modules/vite/bin/vite.js build > "$E/web-build.log" 2>&1
node scripts/assertPrivateDataPlaneBundle.mjs > "$E/web-private-plane.log" 2>&1
node tests/fixtures/verify-service-notice-release.mjs dist > "$E/web-fixture-absence.json"
npm run build:mobile > "$E/mobile-build.log" 2>&1
node tests/fixtures/verify-service-notice-release.mjs dist-mobile > "$E/mobile-fixture-absence.json"
node node_modules/vite/bin/vite.js build --config tests/fixtures/service-notice-mobile.vite.mjs --mode native-trial > "$E/fixture-build.log" 2>&1
npx cap sync ios > "$E/cap-sync.log" 2>&1
cd ios/App
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath ../DerivedData RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com > "$E/xcode-build.log" 2>&1

#!/bin/zsh
set -eu
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com
B5_R2_RELEASE_EVIDENCE=/Users/josh/Projects/rora-main-b4/.b5-builds/release-55a42b25-evidence
cd /Users/josh/Projects/rora-main-b4/.b5-builds/release-55a42b25/rora-frontend
npm ci --no-audit --no-fund > "$B5_R2_RELEASE_EVIDENCE/npm-ci.log" 2>&1
npm run build:mobile > "$B5_R2_RELEASE_EVIDENCE/mobile-build.log" 2>&1
node tests/fixtures/verify-service-notice-release.mjs dist-mobile > "$B5_R2_RELEASE_EVIDENCE/fixture-absence.json"
npx cap sync ios > "$B5_R2_RELEASE_EVIDENCE/cap-sync.log" 2>&1
cd ios/App
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath ../DerivedData RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com > "$B5_R2_RELEASE_EVIDENCE/xcode-build.log" 2>&1

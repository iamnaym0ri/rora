#!/bin/zsh
set -eu
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://app.rorasocial.com
B5_BUILD_ROOT=/Users/josh/Projects/rora-main-b4/.b5-builds/dev-065b-6476
B5_EVIDENCE=/Users/josh/Projects/rora-main-b4/.b5-builds/unit2-evidence
cd "$B5_BUILD_ROOT/rora-frontend"
npm ci --no-audit --no-fund > "$B5_EVIDENCE/npm-ci.log" 2>&1
npm run build:mobile > "$B5_EVIDENCE/mobile-build.log" 2>&1
npx cap sync ios > "$B5_EVIDENCE/cap-sync.log" 2>&1
cd ios/App
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath ../DerivedData RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com > "$B5_EVIDENCE/xcode-build.log" 2>&1
print 'B5 development build completed'

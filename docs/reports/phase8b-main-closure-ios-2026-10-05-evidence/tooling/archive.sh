#!/bin/zsh
# Optimized Release archive check of the CURRENT synced web bundle + native source (inspection only; Apple Development).
# Usage: archive.sh <tag>. Run after build.sh <tag> clean (which ran build:mobile + cap sync for the same HEAD).
S=$HOME/.cache/rora-ios-tooling; H=$S/harness; TAG=${1:?tag}
source $H/release-profile.env
REPO=/Users/josh/Projects/rora-ios-p8b; FE=$REPO/rora-frontend; AR=$S/archives/$TAG.xcarchive
mkdir -p $S/archives $S/logs; rm -rf $AR
echo "[$(date -u +%H:%M:%SZ)] HEAD $(git -C $REPO rev-parse HEAD) dirty=$(git -C $REPO status --porcelain | wc -l | tr -d ' ')"
( cd $FE/ios/App && xcodebuild archive -project App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' \
    -archivePath $AR -derivedDataPath $S/DerivedData-release -allowProvisioningUpdates RORA_APP_ID=$RORA_APP_ID RORA_APP_NAME=$RORA_APP_NAME \
    RORA_APP_VERSION=$RORA_APP_VERSION RORA_APP_BUILD=$RORA_APP_BUILD RORA_LINK_HOST=$RORA_LINK_HOST > $S/logs/archive-$TAG.log 2>&1 ) \
  || { echo "ARCHIVE FAILED"; command grep -E 'error:|\*\* ARCHIVE' $S/logs/archive-$TAG.log | head -20; exit 1; }
grep -E '\*\* ARCHIVE' $S/logs/archive-$TAG.log
APP=$AR/Products/Applications/App.app; NSE=$APP/PlugIns/RoraNotificationService.appex
echo "versions: app $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' $APP/Info.plist) ($(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' $APP/Info.plist)), NSE $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' $NSE/Info.plist) ($(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' $NSE/Info.plist))"
echo "debug dylibs: $(find $APP -name '*.debug.dylib' -o -name '__preview.dylib' | wc -l | tr -d ' ')"
shasum -a 256 $APP/App $NSE/RoraNotificationService $APP/public/index.html | sed "s#$APP/##"
echo "web manifest: $($S/webmanifest.sh $APP)"
echo "diag strings: app $(strings $APP/App | grep -c 'TEMPORARY-DIAG\|roraDiag\|rora-cmd'), NSE $(strings $NSE/RoraNotificationService | grep -c 'rora.notifications.diag')"
for b in $APP $NSE; do echo "== $(basename $b) entitlements"; codesign -d --entitlements :- $b 2>/dev/null | plutil -convert json -o - - | python3 -c 'import json,sys; d=json.load(sys.stdin); [print("  ",k,"=",v) for k,v in sorted(d.items())]'; done
codesign --verify --deep --strict $APP && echo "codesign verify OK"
ls $APP | grep -E 'PrivacyInfo|RoraIcon'; ls $NSE | grep -E 'PrivacyInfo|RoraIcon'
git -C $REPO status --short | head

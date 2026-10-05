#!/bin/zsh
# Round 3 iPhone build: web bundle, cap sync, Debug xcodebuild, optional in-place install + launch.
# Usage: build.sh <tag> <clean|diag> [install]. diag applies probe2.patch (harness) + nse.patch (NSE recorder)
# for the xcodebuild only, then restores and byte-checks both files.
S=/Users/josh/.cache/rora-ios-tooling; H=$S/harness
TAG=${1:?tag}; MODE=${2:?clean|diag}; INSTALL=${3:-}
mkdir -p $S/logs
export PATH=/Users/josh/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin:$PATH
source $H/release-profile.env
DEV=$(cat $H/.device_id); UDID=$(cat $H/.device_udid)
REPO=/Users/josh/Projects/rora-ios-p8b; FE=$REPO/rora-frontend
SD=$FE/ios/App/App/SceneDelegate.swift; NS=$FE/ios/App/RoraNotificationService/NotificationService.swift
if [ "$MODE" = "diag" ] && { [ ! -s $H/probe2.patch ] || [ ! -s $H/nse.patch ]; }; then echo "diag patches missing (lost in the reboot): write them first"; exit 1; fi
cp $SD $S/SceneDelegate.committed.swift; cp $NS $S/NotificationService.committed.swift
restore() { cp $S/SceneDelegate.committed.swift $SD; cp $S/NotificationService.committed.swift $NS; }
trap restore EXIT
cd $FE || exit 1
echo "[$(date -u +%H:%M:%SZ)] HEAD $(git -C $REPO rev-parse HEAD) dirty=$(git -C $REPO status --porcelain | wc -l | tr -d ' ')"
npm run build:mobile > $S/logs/build-mobile-$TAG.log 2>&1 || { echo "build:mobile FAILED"; tail -30 $S/logs/build-mobile-$TAG.log; exit 1; }
npx cap sync ios > $S/logs/capsync-$TAG.log 2>&1 || { echo "cap sync FAILED"; tail -20 $S/logs/capsync-$TAG.log; exit 1; }
if [ "$MODE" = "diag" ]; then
  patch -s -p0 $SD < $H/probe2.patch && patch -s -p0 $NS < $H/nse.patch || { echo "diag patch FAILED"; exit 1; }
  grep -q TEMPORARY-DIAG $SD && grep -q TEMPORARY-DIAG $NS && echo "harness + NSE recorder applied" || exit 1
fi
echo "[$(date -u +%H:%M:%SZ)] xcodebuild Debug ($MODE)"
( cd ios/App && xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination "id=$UDID" \
    -derivedDataPath ../DerivedData -allowProvisioningUpdates RORA_APP_ID=$RORA_APP_ID RORA_APP_NAME=$RORA_APP_NAME \
    RORA_APP_VERSION=$RORA_APP_VERSION RORA_APP_BUILD=$RORA_APP_BUILD RORA_LINK_HOST=$RORA_LINK_HOST > $S/logs/ios-$TAG.log 2>&1 ) \
  || { echo "xcodebuild FAILED"; command grep -E 'error:|\*\* BUILD' $S/logs/ios-$TAG.log | head -20; exit 1; }
restore
cmp -s $SD $S/SceneDelegate.committed.swift && cmp -s $NS $S/NotificationService.committed.swift && echo "sources restored (match committed copies)" || { echo "RESTORE MISMATCH"; exit 1; }
APP=$FE/ios/DerivedData/Build/Products/Debug-iphoneos/App.app
echo "artifact $TAG mode=$MODE"
shasum -a 256 $APP/App $APP/App.debug.dylib $APP/PlugIns/RoraNotificationService.appex/RoraNotificationService \
  $APP/PlugIns/RoraNotificationService.appex/RoraNotificationService.debug.dylib $APP/public/index.html | sed "s#$APP/##"
echo "web manifest: $($S/webmanifest.sh $APP)"
echo "diag strings: app $(strings $APP/App.debug.dylib | grep -c 'TEMPORARY-DIAG\|roraDiag'), NSE $(strings $APP/PlugIns/RoraNotificationService.appex/RoraNotificationService.debug.dylib | grep -c 'rora.notifications.diag')"
if [ "$INSTALL" = "install" ]; then
  xcrun devicectl device install app --device "$DEV" $APP > $S/logs/install-$TAG.log 2>&1 || { echo "install FAILED"; exit 1; }
  echo "[$(date -u +%H:%M:%SZ)] installed ($(grep -oE 'Application/[0-9A-F]{8}' $S/logs/install-$TAG.log))"
  xcrun devicectl device process launch --device "$DEV" com.rorasocial.app > $S/logs/launch-$TAG.log 2>&1 && echo "[$(date -u +%H:%M:%SZ)] launched" || echo "launch FAILED (locked?)"
fi
git -C $REPO status --short | head

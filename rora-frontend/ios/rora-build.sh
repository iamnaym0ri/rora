#!/bin/zsh
# Reproducible iPhone builds of this checkout (iOS track, Phase 8B).
#
#   rora-frontend/ios/rora-build.sh debug <device-udid>   Debug build for a connected iPhone
#   rora-frontend/ios/rora-build.sh archive [<out.xcarchive>]   optimized Release archive
#
# Why this exists: the project's tracked defaults build `com.rorasocial.trial` with an empty
# link host, so a plain Xcode build is not the app. The real identity comes from the build
# settings below. Both modes build the web bundle and sync it first, then refuse to finish
# unless the built app has the expected identity, team, notification extension and
# entitlements, and print the hashes a receipt needs.
#
# Only public build values are here. Signing is Xcode's automatic signing for the project's
# team; no key, certificate, token or environment secret is read or written. An archive is
# Apple Development signed: build proof, not a distribution export (aps-environment stays
# development until an export for distribution re-signs it).
set -eu

MODE=${1:-}
case "$MODE" in debug|archive) ;; *) print -u2 "usage: $0 debug <device-udid> | archive [<out.xcarchive>]"; exit 64;; esac

IOS_DIR=${0:A:h}
FE=${IOS_DIR:h}
REPO=${FE:h}

# Public release profile (the values scripts/mobile/releaseProfile.mjs resolves for the app).
export RORA_RELEASE_CHANNEL=release
export RORA_APP_ID=com.rorasocial.app
export RORA_APP_NAME=Rora
export RORA_APP_VERSION=1.0.0
export RORA_APP_BUILD=1
export RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com
export VITE_MOBILE_SITE_ORIGIN=https://app.rorasocial.com

TEAM=9W8CN9V8NR
SETTINGS=(RORA_APP_ID=$RORA_APP_ID RORA_APP_NAME=$RORA_APP_NAME RORA_APP_VERSION=$RORA_APP_VERSION
          RORA_APP_BUILD=$RORA_APP_BUILD RORA_LINK_HOST=$RORA_LINK_HOST)

print "source $(git -C $REPO rev-parse HEAD), tracked changes: $(git -C $REPO status --porcelain --untracked-files=no | wc -l | tr -d ' ')"
( cd $FE && npm run build:mobile && npx cap sync ios )

if [[ $MODE == debug ]]; then
  UDID=${2:?a device udid (xcrun devicectl list devices)}
  ( cd $IOS_DIR/App && xcodebuild build -project App.xcodeproj -scheme App -configuration Debug \
      -destination "id=$UDID" -derivedDataPath ../DerivedData -allowProvisioningUpdates $SETTINGS )
  APP=$IOS_DIR/DerivedData/Build/Products/Debug-iphoneos/App.app
else
  AR=${2:-$IOS_DIR/build/Rora-$(git -C $REPO rev-parse --short=8 HEAD).xcarchive}
  ( cd $IOS_DIR/App && xcodebuild archive -project App.xcodeproj -scheme App -configuration Release \
      -destination 'generic/platform=iOS' -archivePath $AR -allowProvisioningUpdates $SETTINGS )
  APP=$AR/Products/Applications/App.app
  if [[ -n $(find $APP -name '*.debug.dylib' -o -name '__preview.dylib') ]]; then
    print -u2 "FAIL: debug dylibs in a Release archive"; exit 1
  fi
fi
NSE=$APP/PlugIns/RoraNotificationService.appex

fail() { print -u2 "FAIL: $1"; exit 1 }
plist() { /usr/libexec/PlistBuddy -c "Print :$2" $1/Info.plist }
ents() { codesign -d --entitlements :- $1 2>/dev/null | plutil -convert json -o - - }

[[ $(plist $APP CFBundleIdentifier) == com.rorasocial.app ]] || fail "app bundle id $(plist $APP CFBundleIdentifier)"
[[ -d $NSE ]] || fail "notification extension missing"
[[ $(plist $NSE CFBundleIdentifier) == com.rorasocial.app.NotificationService ]] || fail "extension bundle id"
codesign --verify --deep --strict $APP || fail "codesign verify"
[[ $(codesign -dvv $APP 2>&1 | sed -n 's/^TeamIdentifier=//p') == $TEAM ]] || fail "team"
APP_ENTS=$(ents $APP); NSE_ENTS=$(ents $NSE)
python3 - "$APP_ENTS" "$NSE_ENTS" <<'PY' || fail "entitlements"
import json, sys
app, nse = json.loads(sys.argv[1]), json.loads(sys.argv[2])
group = "9W8CN9V8NR.com.rorasocial.app.notifications"
problems = []
if app.get("aps-environment") != "development": problems.append("app aps-environment")
if set(app.get("com.apple.developer.associated-domains", [])) != {"applinks:app.rorasocial.com", "applinks:rorasocial.com", "applinks:www.rorasocial.com"}: problems.append("associated domains")
if app.get("com.apple.developer.usernotifications.communication") is not True: problems.append("communication notifications")
if group not in app.get("keychain-access-groups", []): problems.append("app keychain group")
if nse.get("keychain-access-groups") != [group]: problems.append("extension keychain group")
if problems: print("entitlement problems: " + ", ".join(problems), file=sys.stderr); sys.exit(1)
PY
[[ $(plist $APP RoraWebViewHost) == $RORA_LINK_HOST ]] || fail "web view host"

print "identity OK: com.rorasocial.app $(plist $APP CFBundleShortVersionString) ($(plist $APP CFBundleVersion)), team $TEAM, extension, aps development, applinks, keychain groups"
shasum -a 256 $APP/App $NSE/RoraNotificationService $APP/public/index.html | sed "s#$APP/##"
MANIFEST=$( cd $APP/public && find . -type f | sed 's#^\./##' | LC_ALL=C sort | while IFS= read -r f; do
  printf '%s  %s\n' "$(shasum -a 256 "$f" | cut -d' ' -f1)" "$f"; done | shasum -a 256 | cut -d' ' -f1 )
print "web manifest: $(find $APP/public -type f | wc -l | tr -d ' ') files $MANIFEST"
print "built: $APP"

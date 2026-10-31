# Reproduction commands and boundaries

Run in the exact review snapshot named in inputs.json, never in production.
The frontend has a fresh exact-lock dependency install. The backend prebuild
uses the pre-existing cached dependencies; no backend dependency proof implied.
All build steps received check_go(ios-build)=true for imac-mvvmng77-ifif9.
No install gate/action was requested while fresh preservation was impossible.

Node executable directory added to task PATH:
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin

Frontend:

```sh
npm ci --no-audit --no-fund
node --test src/main/settings/parentLink.test.mjs src/main/settings/parentControls.test.mjs src/main/settings/parentData.test.mjs src/main/settings/parentLinkChanges.test.mjs src/main/settings/settingRestrictions.test.mjs src/platform/parentDataExport.test.mjs src/platform/parentTime.test.mjs
```

Public local build profile (no production environment change):
RORA_RELEASE_CHANNEL=release; RORA_APP_ID=com.rorasocial.app;
RORA_APP_NAME=Rora; RORA_APP_VERSION=1.0.0; RORA_APP_BUILD=1;
RORA_LINK_HOST=app.rorasocial.com; VITE_BACKEND_URL=https://api.rorasocial.com;
VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com.

With that profile:

```sh
npm run build:mobile
./node_modules/.bin/cap sync ios
```

From rora-frontend/ios/App, use this build with a task-specific derived-data
path. First invocation retains normal signing and fails with the three
capability messages in signing-result.json. No -allowProvisioningUpdates.

```sh
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath <review-derived-data> RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
```

Repeat with CODE_SIGNING_ALLOWED=NO for compile evidence only. The resulting
unsigned app cannot satisfy installation or store validation. Source entitlements
remain intact. Hashes and identity checks are in build-receipt.json.

The passive device command was devicectl device info lockState with timeout10;
its minimized result is device-readiness.json. No WDA startup, tap or request to
read app storage. Final iphone status confirms runner, WDA and forwards absent.

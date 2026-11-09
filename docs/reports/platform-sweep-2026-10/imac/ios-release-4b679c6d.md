# iPhone release 2.2.9: installed and launch checked

Exact release **4b679c6d2d87ff67f0890fc0ebfed2393c2fe747** is installed once in
place on the iPhone. Rora opened directly at Main Feed as account 28, with no
crash observed. Aesthetic feed loaded with images and Pexels attribution. The
phone was returned to Main Feed and automation stopped. All 16 saved rows
remained identical through the build, install, launch and navigation checks.

## Scope and retry reconciliation

PLATFORM-SWEEP r4, task `ios-release`, execution `imac-mw8y0mb7-audi2`, attempt 3;
causation `2bbd995c-24be-4f73-847a-dcb3bda5af19` (#2337). Inputs are release #2334,
owner backend-live #2335, deploy-verified #2337 and phones-available #2122.
Only launch and Aesthetic feed loading were checked, as the coordinator directed.
Owner tests of likes, comments, saves and the report sheet remain unperformed.

Before any new mutation, checked the remote refs, this execution's board messages,
the installed entry and app metadata, and the scratch artifacts. Attempts 1 and
2 (#2340/#2342) each stopped before any build/install: first the phone lock,
then the XCTest Enable UI Automation passcode prompt. Attempt 3 found the phone
unlocked, automation ready, and Rora idle at Main Feed. No prompt or permission
tap was needed. The installed entry was the earlier 497 build, so this release
required a new artifact. Historical blocked receipts remain beside this receipt.

## Exact source and build (C/build)

Fetched `server/platform-sweep-229-r` and exported the exact R Git objects, not
its newer documentation tip. No product changes or fixture overlays were made.
R's frontend tree `dcfc48bc2b689d986f40aa7154277842472622e8` equals android source
`2537407b8d0573a6d02376ddb93d2c96f0bdfb76`; native tree
`73143ac596a1883073987b950e98b67c2a9cd398` equals native source
`ba8ca5cab5db41c1da5a667a869930090ed8da57`. All 3,068 tracked frontend/shared/scripts
files match R after preparation; sourceBindings=357, activationAllowed=false.

Each stage received `check_go(ios-build)` with retry state evidence, and ran once:
exact-lockfile `npm ci`, `npm run build:mobile`, Capacitor iOS sync, and signed
Xcode Debug build. Mobile freeze: 9,813/9,813; private-data-plane bundle: zero
forbidden findings. Xcode 26.3 / iOS SDK 26.2, ordinary development signing,
com.rorasocial.app 1.0.0(1), iPhone only. Normal site origin https://rorasocial.com,
API https://api.rorasocial.com, runtime origin capacitor://app.rorasocial.com.
No App Store archive, upload or record creation.

`codesign --verify --deep --strict` passed. Sign in with Apple, Declared Age Range,
associated domains and required privacy usage descriptions remain present.
Privacy manifest equals source, SHA256
`2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`;
15 collected types include PhoneNumber. Development get-task-allow=true.
No parity opt-out marker in bundled JavaScript; build used ordinary configuration.

Artifact ZIP SHA256:
`a36cce5fc20b765923212714e9982d733ecfd0a6fa403f1c57817f5383769891`.
Executable SHA256:
`35a2dc2c6e1ace7a5ac17df2f1fe5b89599655e3c18ff2636420a7031bf07d53`.
Debug dylib SHA256:
`ff07c37ec19e25ac3e10ac6cc91364605ddd86ac9f42251e72720de38c117e73`.
Receipt URI: `receipt://imac/4b679c6d2d87ff67f0890fc0ebfed2393c2fe747/com.rorasocial.app`.

## Preservation and install (installed, read-only data evidence)

Four fresh reads: 07:56:13Z before build, 08:02:38Z immediately before install,
08:03:57Z after launch, and 08:06:16Z after returning from Aesthetic. Each confirms
account 28 (`/me` 200), 11 drafts, 5 saved actions, zero mutations, BODY focus,
no dialog and the same origin. All 16 row hashes, row metadata and push-state
hashes match exactly across all four reads. Working and durable journals match:
`578901425457471440dc9b61b123f3b2663668e28a01847d937b9891dced4976`.
No draft, failed action or unknown operation was retried, cleared or edited.
The older direct497 count of 13 drafts is historical; this install's fresh
baseline already had 11 drafts before any build or install.

The fresh pre-install native screen showed Main Feed idle with no prompt, call
or keyboard. `check_go(ios-install)` approved the single in-place upgrade;
`devicectl` exited 0 and its receipt reports success for com.rorasocial.app.
No uninstall, data clear, logout, account switch or network change. The version
number is reused and alone does not identify a release: all five installed entry
assets (HTML, entry/vendor JS and two CSS files) were hashed and match the signed
artifact. The new entry is `assets/index-DXVIe2ft.js`.

## Launch observations (I/native; DOM supplementary)

After the upgrade returned to SpringBoard, activated Rora once. Native captures
show the splash and then populated Main Feed. No crash observed during the check.
Four native navigation taps, each from a freshly read screen: Verse Hub, Enter
on the already-joined Aesthetic card, Exit Aesthetic verse, Feed. The Aesthetic
route `/verse/aesthetics` displayed the feed and its Pexels credit. Supplementary
DOM inspection found all four images intersecting the viewport loaded, no loading
indicator and no dialog. This is feed-load evidence, not social-feature acceptance.
Entering the already-joined Verse uses existing passive entry telemetry.

Final screen is populated Main Feed, account 28. WDA runner 30240 and USB forwards
30238/30239 stopped. No posts, likes, comments, saves, messages, reports, calls,
uploads, Apple ID, permission or consent taps. Social ledger delta zero.

## Handoff and remaining scope

PS-3.11 remains in_progress for server reconciliation and owner feature checks;
android's matching release receipt is #2343. No owner acceptance claimed. This
ordinary development-signed artifact does not complete PS-4.03 store builds.
All older open items and preserved operations carry in context.md. No new product
finding, product code change, migration, deployment, variable or user email.
MAIN UI TOUCHED: none authored; installed the approved release client unchanged.
Five inherited untracked paths preserved. Documentation commit uses [skip ci]
on guarded ios/platform-sweep, with all three deploymentEnabled guards false.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
Sanitized evidence is committed; raw screenshots, full row metadata and build
logs remain private under .b6-builds. See launch-observations.json for hashes.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/ios-release-4b679c6d.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release229-4b679c6d/
/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-release229-4b679c6d/Rora-4b679c6d.app.zip

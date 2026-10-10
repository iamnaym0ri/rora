# Source preservation audit — closure source head

Generated 2026-10-10T21:17:13Z by comparing `1c37a9ed053d366d28723897a6038185245cf548` (frontend tree `17418ef8dfb86495a2dc2fb25cdf1c84068dba7f`) with R2 `1605270d40847ee95a9d9c869b7c0fa3496cd683` (frontend tree `21f1ab9f43597c8418f3456e8425e307145f4cd1`). It supersedes `source-preservation-audit.md`, which audited the reviewed head `65f696f5` and is kept unchanged as the record of that review.

## Changed files vs R2 (excluding docs/)
```
 rora-frontend/playwright.aesthetic.config.ts                           |   53 +
 rora-frontend/scripts/aestheticCaptureDiff.mjs                         |   87 +
 rora-frontend/scripts/aestheticProtectionDiff.mjs                      |  148 ++
 rora-frontend/scripts/aestheticWebkitReview.sh                         |   88 +
 rora-frontend/src/blocks/features/exploreBlock.jsx                     |    8 +-
 rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx          |   63 +-
 rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx        |   86 +-
 rora-frontend/src/blocks/features/navBarBlock.jsx                      |   74 +-
 rora-frontend/src/verseNav.jsx                                         |  197 +-
 rora-frontend/src/verses/aestheticLarge/AestheticLargeBodyScope.jsx    |   23 +
 rora-frontend/src/verses/aestheticLarge/AestheticLargeTabletLayers.jsx |  143 ++
 rora-frontend/src/verses/aestheticLarge/aestheticLargeScreen.js        |   51 +
 rora-frontend/src/verses/aestheticLarge/verse-aesthetic-large.css      | 5097 ++++++++++++++++++++++++++++++++++++++++
 rora-frontend/tests/visual/aesthetic-desktop-tablet-parity.spec.ts     |  386 +++
 rora-frontend/tests/visual/aesthetic-large-screen-capture.spec.ts      |  427 ++++
 rora-frontend/tests/visual/aesthetic-large-screen-explore.spec.ts      |  249 ++
 rora-frontend/tests/visual/aesthetic-large-screen.fixture.json         |  345 +++
 rora-frontend/tests/visual/aesthetic-phone-guard-capture.spec.ts       |  139 ++
 rora-frontend/tests/visual/aesthetic-phone-guard-protection.spec.ts    |  425 ++++
 rora-frontend/tests/visual/aestheticLargeScreenMock.ts                 |   83 +
 shared/legal/release.json                                              |    2 +-
 21 files changed, 8124 insertions(+), 50 deletions(-)
```

## Protected paths — must be empty
```
rora-frontend/src/verses/aestheticPhone                    changed=0
rora-frontend/src/main/mobile                              changed=0
rora-frontend/src/main/utils/tabletMedia.js                changed=0
rora-frontend/src/main/utils/useMobileViewport.js          changed=0
rora-frontend/src/verse.css                                changed=0
rora-frontend/src/verseNav.css                             changed=0
rora-frontend/src/theme                                    changed=0
rora-frontend/src/index.css                                changed=0
rora-frontend/src/main/main.css                            changed=0
rora-frontend/src/App.css                                  changed=0
rora-frontend/src/assets                                   changed=0
rora-frontend/public                                       changed=0
rora-frontend/src/components                               changed=0
rora-frontend/src/platform                                 changed=0
rora-frontend/src/Verse.jsx                                changed=0
rora-frontend/src/layout.jsx                               changed=0
rora-frontend/src/blocks/blockShell.jsx                    changed=0
rora-frontend/src/blocks/blockPayload.js                   changed=0
rora-frontend/src/blocks/features/feedBlock.jsx            changed=0
rora-frontend/src/blocks/features/aestheticDiscovery.jsx   changed=0
rora-frontend/src/verseContext.js                          changed=0
rora-frontend/package.json                                 changed=0
rora-frontend/package-lock.json                            changed=0
backend-logic                                              changed=0
rora-frontend/android                                      changed=0
rora-frontend/ios                                          changed=0
rora-frontend/vercel.json                                  changed=0
rora-landing                                               changed=0
rora-waitlist                                              changed=0
```

## verseNav.jsx — every hunk against R2
```
@@ -18,0 +19,8 @@ import { ImageI, MessageS, OverviewS, PersonalS, SparklesI, UserI } from "./asse
@@ -89,0 +98,4 @@ import "./verses/aestheticPhone/verse-aesthetic-phone.css";
@@ -249,0 +262,86 @@ function AestheticTabletBottomDock({ activeSection, onNavigate, profilePfp, fall
@@ -968,0 +1067,18 @@ export default function VerseNav() {
@@ -5870,0 +5987,5 @@ export default function VerseNav() {
@@ -5894 +6015,28 @@ export default function VerseNav() {
@@ -5909,0 +6058 @@ export default function VerseNav() {
@@ -5973,0 +6123 @@ export default function VerseNav() {
@@ -5990,0 +6141 @@ export default function VerseNav() {
@@ -6003,0 +6155,4 @@ export default function VerseNav() {
@@ -6075,2 +6230,2 @@ export default function VerseNav() {
@@ -6080 +6235 @@ export default function VerseNav() {
@@ -6082,20 +6237,5 @@ export default function VerseNav() {
@@ -6103,0 +6244,9 @@ export default function VerseNav() {
```

## verseNav.jsx — phone arm and classification unchanged
```
R2=1 now=1  const isAestheticPhone =
R2=1 now=1  const { isPhone: isVersePhone } = useMobileViewport();
R2=1 now=1  useKeyboardInset({ enabled: isVersePhone
R2=1 now=1  const isAestheticTablet =
R2=1 now=1  document.body.classList.toggle("is-aesthetic-tablet-ui", isAestheticTablet);
R2=1 now=1  <AestheticPhoneShell verseName={verseName} />
R2=2 now=2  window.matchMedia(AESTHETIC_TABLET_MEDIA_QUERY)
R2 AestheticTabletBottomDock sha256 c6722b8f5505fa9d, now c6722b8f5505fa9d (identical)
```

## Stylesheet scope
```
rule text (comments stripped):
  body-level selectors body[data-aesthetic-large="tablet"]: 93
  is-aesthetic-tablet-ui                                  : 0
  !important                                              : 0
```

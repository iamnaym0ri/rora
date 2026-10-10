# Source preservation audit — 2026-10-10T02:25:40Z

Base: R2 1605270d40847ee95a9d9c869b7c0fa3496cd683 (frontend tree 21f1ab9f43597c8418f3456e8425e307145f4cd1)

## Changed files vs R2 (tracked)
     rora-frontend/src/blocks/features/exploreBlock.jsx |   5 +-
     .../blocks/features/grunge/AestheticProfile.jsx    |  34 +++++-
     .../blocks/features/grunge/aestheticFeedBlock.jsx  |  31 ++++--
     rora-frontend/src/blocks/features/navBarBlock.jsx  |  72 +++++++++++-
     rora-frontend/src/verseNav.jsx                     | 121 +++++++++++++++------
     5 files changed, 218 insertions(+), 45 deletions(-)

## New files (untracked, excluding docs/)
    ?? rora-frontend/playwright.aesthetic.config.ts
    ?? rora-frontend/scripts/aestheticCaptureDiff.mjs
    ?? rora-frontend/src/verses/aestheticLarge/
    ?? rora-frontend/tests/visual/aesthetic-desktop-tablet-parity.spec.ts
    ?? rora-frontend/tests/visual/aesthetic-large-screen-capture.spec.ts
    ?? rora-frontend/tests/visual/aesthetic-large-screen-explore.spec.ts
    ?? rora-frontend/tests/visual/aesthetic-large-screen.fixture.json
    ?? rora-frontend/tests/visual/aesthetic-phone-guard-capture.spec.ts
    ?? rora-frontend/tests/visual/aestheticLargeScreenMock.ts

## Protected paths — must be empty
    rora-frontend/src/verses/aestheticPhone                 changed=0 untracked=0
    rora-frontend/src/main/mobile                           changed=0 untracked=0
    rora-frontend/src/main/utils/tabletMedia.js             changed=0 untracked=0
    rora-frontend/src/verse.css                             changed=0 untracked=0
    rora-frontend/src/verseNav.css                          changed=0 untracked=0
    rora-frontend/src/theme                                 changed=0 untracked=0
    rora-frontend/src/index.css                             changed=0 untracked=0
    rora-frontend/src/main/main.css                         changed=0 untracked=0
    rora-frontend/src/App.css                               changed=0 untracked=0
    rora-frontend/src/assets                                changed=0 untracked=0
    rora-frontend/public                                    changed=0 untracked=0
    rora-frontend/src/components                            changed=0 untracked=0
    rora-frontend/src/platform                              changed=0 untracked=0
    rora-frontend/src/Verse.jsx                             changed=0 untracked=0
    rora-frontend/src/layout.jsx                            changed=0 untracked=0
    rora-frontend/src/blocks/blockShell.jsx                 changed=0 untracked=0
    rora-frontend/src/blocks/blockPayload.js                changed=0 untracked=0
    rora-frontend/src/verseContext.js                       changed=0 untracked=0
    rora-frontend/package.json                              changed=0 untracked=0
    rora-frontend/package-lock.json                         changed=0 untracked=0
    backend-logic                                           changed=0 untracked=0
    rora-frontend/android                                   changed=0 untracked=0
    rora-frontend/ios                                       changed=0 untracked=0

## verseNav.jsx edit boundary (every hunk)
    @@ -15,7 +15,11 @@ import { recipeCompatibilityForBuild } from "./main/contracts/installedClient.js
    @@ -87,6 +91,10 @@ import {
    @@ -192,58 +200,87 @@ function readCachedAestheticTrackerTheme(userSubAccount) {
    @@ -966,6 +1003,16 @@ export default function VerseNav() {
    @@ -5907,6 +5954,7 @@ export default function VerseNav() {
    @@ -5971,6 +6019,7 @@ export default function VerseNav() {
    @@ -5988,6 +6037,7 @@ export default function VerseNav() {
    @@ -6077,6 +6127,15 @@ export default function VerseNav() {

## Phone branch untouched: isAestheticPhone arms
    isAestheticPhone occurrences HEAD=29 now=30
    AestheticPhoneShell mount line unchanged: 

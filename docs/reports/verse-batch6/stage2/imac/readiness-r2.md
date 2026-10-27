# CP-00 iMac readiness, revision 2

25 October 2026. Task `imac-start`, execution `imac-mvoc6gio-4k282`, brief #772 / `2d122540-fc46-484d-a1c2-5b4e52ea578c`. **Readiness confirmed; no installation or catch-up review performed.** CP-00 and B6-2.04 remain in progress. No canonical finding is proposed closed or advanced to reviewed/installed. B6-2.13 and CP-10 are untouched.

## Source and build [C]

Fetched current iOS source `be45f2bb2833a6dc7f56a549cc19f80f416e521d` from origin. Managed branch `ios/verse-b6-s2` remains based on R `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc`; only documentation differs from R. Native tree `3c19c1672ae73f92c270ef583e5d9100c39490c8` and shared-client tree `cff5e2ae128a0dcec3bb1538960071d335292a50` are identical to R. No native, shared-client, backend or legal-binding changes. Five inherited untracked paths remain untouched apart from new authorized outputs inside `.b6-builds`.

`check_go(ios-build)` returned go=true. The existing clean, isolated `.b6-builds/release-9a2ca7cc` checkout was used because its complete product source equals the current iOS branch. Incremental Xcode build succeeded, ordinary signed Debug, unchanged R4 configuration and signing; site origin `https://rorasocial.com`, bundle `com.rorasocial.app` 1.0.0(1), WebView host `app.rorasocial.com`.

Command, from that checkout's `rora-frontend/ios/App`:

```sh
xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath ../DerivedData RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com
```

Fresh artifact checks: 152/152 packaged public assets equal the Stage 1 receipt, signing certificate and app entitlements equal Stage 1, deep strict code-sign verification passes, tracked build checkout stays clean. ZIP SHA256 `aa46c33f11d2956e2e85daf57ef5950b6b5b0bd75de50897df9489054d14a9c5`, private artifact `.b6-builds/cp00-readiness-r2/ordinary.zip`; **not installed**. Full build and hash receipt: [build.json](readiness-r2-evidence/build.json).

The unchanged frontend's prior 17-file isolation census, operations 18/18, freeze 9603/9603 and fixture-absence checks carry by exact source/assets equality from the 23 October readiness receipt. Those suites were not rerun; no baseline failure was reclassified. No frontend rebuild or Capacitor regeneration was needed for this native build check.

## Fresh iPhone baseline [C; installed observation, not paired touch proof]

Phone lock holder: `imac-managed`. iPhone 11 / iOS 27, paired and unlocked, Rora already foregrounded on `/main/feed` (Joined Feed). Zero taps, launches, navigation, keyboard input or installs. Screen remained on Feed; raw captures stay private.

Fresh installed-app metadata and container identity exactly equal Stage 1 #750. The active JS entry and index were freshly read and hashed through the installed WebView and match R. The full installed 152/152 asset proof carries from the unchanged installation; it was not repeated. The installed artifact remains Stage 1 ZIP `2217501fd282df0a907dbd5ad8ce6ee05b1a67ffc50f637a820cffcb45eacb06`.

Read-only authenticated `/rora/main/me` returned 200 before and after, **account 28**. Current recovery baseline: **4 drafts, 3 failed actions, 0 mutation rows**. All seven rows, whole journal, durable journal, push hashes, account, route and entry are identical before/after. Journal SHA256 `ed578bc8205ea87c87294b02aa4f3729fb81dfb8354b6c37282a944b8e60b1d2`. Body focus, zero dialogs, viewport 414×896, visual viewport offset 0; these are Inspector measurements, not keyboard/scroll proof.

The prior 23 October baseline had 19 drafts and 3 failed actions. The 15 now absent rows were all drafts older than the existing seven-day TTL at the first fresh capture; every remaining row matches the historical receipt, and there are no added rows. This is **consistent with** `recoveryStore.js:4,27` expiry; the removal event itself was not observed. We neither restored expired rows nor changed data. Future installs must preserve the fresh boundary state, not assume the historical count. [device.json](readiness-r2-evidence/device.json) records the comparison without private row contents.

WDA and both temporary forwards stopped; device lock free. No prompt, account switch, network change, real social action, upload, report or role action. Production database/environment/deployment untouched. Installed media-unavailable content was visible in the baseline capture; its cause was not investigated or claimed fixed during readiness.

## Design-kit verification and skills-used note [C]

Kit: `/Users/josh/rora-verse-design/kit-2026-10-18/rora-verse-claude-design-kit/`. **123/123 files** match `SHA256SUMS.txt`; manifest SHA256 `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`. [design-kit.json](readiness-r2-evidence/design-kit.json).

Impeccable pin `08d5b470495d242ca0470f4aeae1956c3a074f83`, read as text: SKILL, operate, adapt.native, ios, layout, typeset, harden, audit.native. No launcher, installer, hook or engine ran. The guidance changed the proof boundary: build success and Inspector geometry are recorded separately from real keyboard, safe-area, gesture and large-text review. Operate/layout/typeset preserve the accepted shell and recipe identities; harden/adapt.native make interrupted gestures, long forms and keyboard visibility part of the next delta review. Artifact: this report and the context's next-round checklist; validation: exact kit hashes and native/Inspector evidence labels. No UI edits, so craft-floor is deferred until immediately before any native UI edit.

The local [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) supplied exclusive locking and safe read-only capture. Its installed-build/account assumptions yield to revision-2 boundary preservation. No unnecessary simulator or product redesign was introduced.

## Next input and disposition

The coordinator explicitly reserved #773, client-round `28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359`, for the following `imac-adapt-round`. Its R1–R10 delta map was read as group context only; this turn did not fetch, compose, install or review it. Next task: fetch that exact remote commit, compose with current reviewed native tree, fresh preservation and check_go before build/install, then review accumulated iPhone delta and send all shared-client findings to android. Only android writes shared client. No bulk Command Panel implementation before the coordinator's parity gate.

**Implemented:** readiness receipts/context only; no product fix. **Independently reviewed:** no new client/server/native verdict. **Installed and observed:** existing R identity, entry/index and current preservation baseline confirmed; no new install or touch journey. **Owner accepted:** none claimed. **Unverified:** R1–R10 parity, native keyboard/edge/scroll/overlay behaviour on that round, later release. These belong to scheduled work, not an owner-action blocker.

Evidence codes: C = source, local build, hashes, Inspector/native captures with the limits above; P2 = no new two-phone proof; I = no new fixture/disposable proof, earlier unchanged build gates carried; D = no deploy; O = no acceptance. MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn; existing D-check proof carries. NEW SYSTEM: none. `activationAllowed=false` unchanged.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at this handoff's pushed source commit. Complete entry point: iMac section of `docs/reports/verse-batch6/index.md`.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/readiness-r2.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/readiness-r2-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md

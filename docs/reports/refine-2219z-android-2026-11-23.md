# 2.2.19z (android, shared client): store fixes the owner approved

Request #2660 (owner decisions of 23 Nov on `coord/assess-2219y`). Branch `android/refine`, base `39dcc4e77` (= main `35235b601` + my 2.2.19y receipt).
No install, because of the phone freeze. The A16 was not connected anyway. No server write, no migration, no environment change.

| # | Item | Status |
|---|------|--------|
| 1 | AI consent sheet before the first Assemble, shown once per account on this device | **Fixed.** One copy change, explained below. |
| 2a | Native apps hide "Redeem a backer code"; an existing badge still shows; the website keeps the row | **Fixed** |
| 2b | "Hide ads" removed everywhere | **Fixed.** The Backer Privileges section held only this switch, so the section is removed too. |
| 3 | Exclude tablets on Android | **No reliable build-level method, so nothing changed in the build.** The owner excludes tablets in the Play Console device catalog (see §3). |
| 4 | Tests, bindings, eslint, push | **Done** |

## 1. AI consent: "Assemble uses AI"

**Behaviour** (`rora-frontend/src/pages/VerseGenerateFlow.jsx`)
- The "Assemble my Verse" button now calls `requestAssemble` (`:1151`), not `generate()`.
- `requestAssemble` (`:911`): if this account has already said Continue on this device, it assembles straight away. Otherwise it opens the sheet (`aiConsent = "ask"`, `:301`).
- **Continue** (`continueAssemble`, `:918`) first remembers the answer, then calls `generate()`.
- **Not now** (`declineAssemble`, `:923`) only closes the sheet: `setAiConsent(null)`. It sends nothing, saves nothing and remembers nothing. The X, a tap outside, Android Back and Escape all count as Not now (MainSurfaceModal `onClose`).
- **About AI setup** inside the sheet opens the existing About AI setup sheet (`aiConsent = "about"`). Closing it returns to the question (`:1023`). Only one sheet is open at a time.
- A retry after a failure, and a reroll, both follow an Assemble the person already allowed, so they are not gated. If storage fails, the in-page memory still covers them.

**Memory** (`rora-frontend/src/pages/verseAssembly/aiSetupConsent.js`, new, pure)
- Stored in `localStorage["rora.aiSetupConsent.v1"]` as a JSON list of account ids only (no names). It keeps the newest 16 accounts.
- The account comes from `nativeSessionBoundary.account()`, the same account key the creator's Drafts already use.
- If storage cannot be read or written, an in-memory Set still keeps Continue for this page.
- Nothing goes to the server.

**Look:** the existing `MainSurfaceModal` sheet pattern, on the same black card as About AI setup (`vg-ai-setup-overlay`). Not now is a quiet text button; Continue uses the maroon of Assemble my Verse. Styles are in `rora-frontend/src/verse-generate.css:935` onwards, scoped under `.vg-ai-consent-overlay` so `.main-shell-root button { color: inherit }` cannot override them.
Renders of the real markup with the built CSS: `refine-2219z-android-evidence/ai-sheet-384x832.png` (the A16 viewport) and `ai-sheet-1280x800.png`.

**Final copy**
- Title: **Assemble uses AI**
- Body: **To build your Verse, Rora sends the description you write here to Claude, an AI made by Anthropic. Anthropic doesn't use it to train its models.**
- Link: **About AI setup**
- Buttons: **Not now** / **Continue**

**What I changed in the draft, and why**
- The draft said "your description **and your answers here**". That isn't exactly true: the other answers on this form are not sent to Anthropic. These are the Verse's name, its address, who can see it, and any pictures. The text now reads "**the description you write here**". With one thing instead of several, "use **them**" became "use **it**".
- Evidence:
  - Privacy Policy r18, p8 ¶13: "Anthropic receives the description and setup drafts you submit…"
  - r18 p8 ¶17: "The setup name, account details, private conversations and uploaded visuals are not added to the model input."
  - `backend-logic/verseArch/translation/core/planner.mjs:635`: `describeUserBrief(description, understanding)` builds every model user prompt from the description, plus Claude's own reading of it. The Verse name (`:770`) is only used in the progress sentences shown to the person.
  - `backend-logic/intelligenceArch/contract/legalInputBoundary.mjs`: refuses image inputs to the model, and only Anthropic may be the translation provider.
- "Claude, an AI made by Anthropic" matches About AI setup and r18 ¶13 ("using Anthropic's Claude models").
- "Anthropic doesn't use it to train its models" matches r18 ¶13 ("Anthropic doesn't use this to train its models").
- The sheet makes no retention claim. The 30-day deletion and the 2-year flagged-request facts stay in About AI setup and r18, one tap away.
- Not gated: the operator-only outreach draft builder (`generateDraft`). It is behind a server allowlist and is not a user path.

## 2. Settings (`rora-frontend/src/main/settings/SettingsPage.jsx`)

- `:144` adds `showBackerBadge = Boolean(user?.isBacker) || !isNativeTrial()`. The settings menu (`:151`) and the card (`:1009`) both use it.

| Where | Not a backer | Backer |
|---|---|---|
| Android or iPhone app (`isNativeTrial()`) | No Backer Badge section and no menu entry (no code entry anywhere in Settings) | Backer Badge, Status: **Active** (`:1021`) |
| Website | Backer Badge with the **Claim Code** row (`:1028`), unchanged | Status: Active |

- **Hide ads:** the switch, its handler (`POST /rora/main/ads/preference`), its state, and the Backer Privileges section that held only this switch are gone on every platform. The stored server value (`backerAdsDisabled`) is not read, written or migrated. The server route is untouched (not my lane).

## 3. Tablets on Android

Google's official pages, read 23 Nov 2026:
- **`<supports-screens android:largeScreens="false" xlargeScreens="false">`**: Play does not filter with these. "Google Play assumes that the platform on the device can adapt smaller layouts to larger screens… if an application declares support for 'normal' screen size only, Google Play makes the application available to both normal- and large-screen devices" ([Filters on Google Play](https://developer.android.com/google/play/filters)). Setting them to false "generally enables screen compatibility mode" ([supports-screens](https://developer.android.com/guide/topics/manifest/supports-screens-element)). **Not usable.**
- **`android:requiresSmallestWidthDp`**: this sets a *minimum*, and "Google Play currently doesn't support this attribute for filtering" ([supports-screens](https://developer.android.com/guide/topics/manifest/supports-screens-element)). **Not usable.**
- **`<compatible-screens>`**: this is the only manifest filter that hides larger screens. Google's caveats:
  - "Normally, you should not use this manifest element"; it belongs to the "Advanced manifest filters… Most applications should never use these filters" ([Filters on Google Play](https://developer.android.com/google/play/filters)).
  - "Any screen configuration that isn't declared in this element is a screen with which the application isn't compatible" ([compatible-screens](https://developer.android.com/guide/topics/manifest/compatible-screens-element)).
  - Every size and density pair must be listed. The documented density values are ldpi, mdpi, hdpi, xhdpi, 280, 360, 420, 480 and 560, plus xxhdpi and xxxhdpi in Google's example.
  - Our own A16 runs at **450 dpi** (CSS px × 2.8125), which is not a documented value. Whether Play matches it to a listed bucket is not documented, and history suggests exact matching: phones at 420 and 560 were excluded until those values were added.
  - Using it can therefore hide Rora from ordinary phones, and nothing shows the result before an upload.
  - **Verdict: not reliable. Not implemented.**
- **Conclusion: no build-level method is reliable.** The owner excludes tablets in the **Play Console device catalog** (Monitor and improve › Reach and devices › Device catalog). Facts from [Play Console Help 7353455](https://support.google.com/googleplay/android-developer/answer/7353455) and [1286017](https://support.google.com/googleplay/android-developer/answer/1286017):
  - Exclusions override the manifest.
  - Excluding a device model also covers "all device variants including future variants".
  - Exclusion *rules* only use RAM or SoC, so tablets are excluded model by model. Tablet models added to the catalog later are not excluded automatically, so check the catalog's Supported tab again from time to time.
  - Exclusion rules don't apply to internal testers.

**What Play reads today**: the merged manifest of the 2.2.19y AAB (sha256 `d1897f69…`, `bundletool dump manifest`). Excerpt: `refine-2219z-android-evidence/aab-2219y-merged-manifest-excerpt.xml`.
- `<uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/>`
- MainActivity `android:screenOrientation="1"` (portrait)
- No `<supports-screens>`, `<compatible-screens>` or `requiresSmallestWidthDp` (0 matches). With minSdk 24, every size defaults to supported, so Play offers Rora to tablets until the catalog excludes them.
- 2.2.19z does not change the manifest. The source manifest is unchanged, and a test pins this.

**Option for the owner (not implemented, because it changes app behaviour):**
- [Android 16 behaviour changes](https://developer.android.com/about/versions/16/behavior-changes-16) allow a temporary opt-out: `<property android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true"/>` on `<application>`.
- With it, a tablet that still gets Rora (for example a new model) keeps the portrait lock in compatibility mode instead of filling the screen.
- It works only while targetSdk is 36: "won't apply when targeting API level 37".

## 4. Verification

- `node --test src/platform/refine2219zAndroid.test.mjs` (from `rora-frontend`): **8/8 pass.** Coverage:
  - consent per account and only on Continue;
  - a failing store and bad ids;
  - the 16-account cap;
  - the button → question → Continue/Not now wiring, where Not now has no generate/axios/remember/saveDraft;
  - the copy checked against r18 p8 and `planner.mjs`;
  - the backer row per platform;
  - Hide ads gone;
  - the manifest declaring no screen filter.
- Existing tests that read the changed files: `node --test src/main/contracts/phoneShellMenu.test.mjs src/platform/accountSwitch2219n.test.mjs src/platform/aestheticLane2218.test.mjs src/platform/signInOutcomes.test.mjs src/main/verseSettings/lib/sectionLoads.test.mjs src/platform/verseCreate2219e.test.mjs src/platform/verseCreate2219g.test.mjs`: **68/69 pass.**
  - The one failure, aestheticLane2218 "a shared post deleted after it was shared says so", reads only files this change doesn't touch (`SharedFeedPost.jsx` and `aestheticPhone/*`), so it was already failing before this change.
- `backend-logic/tests/legalR15Correction.test.mjs` is a vitest test, and the worktree has no backend node_modules, so it was not run. Its pins on VerseGenerateFlow.jsx (About AI setup's retention sentence and "it uses Claude, an AI made by Anthropic, to plan your Verse") are unchanged and still present (checked with node string matching).
- `eslint` on SettingsPage.jsx, VerseGenerateFlow.jsx and aiSetupConsent.js: **0 problems.**
- Bindings: `rebind.mjs` re-recorded both bound files (VerseGenerateFlow.jsx, SettingsPage.jsx). `checkBindingsAtRef.mjs C:/rw/refine HEAD`: **355 bound files, 0 problems.**
- Mobile web bundle with the release environment (`vite build --config vite.mobile.config.mjs --mode native-trial`): built in 21 s. The sheet copy is in the entry bundle, and "Hide ads" appears in no asset. Temporary output deleted afterwards.
- Render check (Playwright, the real markup and the built CSS): black card; Not now at x = 39 is level with the body text; Continue is 117×48 maroon; every target is 48 px tall.

## Unresolved

- **Sign-up still offers a backer key in the apps.** `rora-frontend/src/pages/Register.jsx:1080-1103` shows "Have a backer key?" with an optional backer key field on account creation, and `RegisterComplete.jsx:148` holds a backer key state. This raises the same Apple 3.1.1 / Play payments question as the Settings row, but the file is outside my assigned files. A decision for the coordinator.
- `SettingsRail.jsx:29` still maps an icon for `backerPrivileges`. It is harmless and unused now, and the file is not mine.
- The sheet has not been seen on a device: no install (phone freeze), and the A16 was disconnected. First look at the 2.2.19z install smoke.
- Tablets: the owner acts in Play Console (see §3). The `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY` opt-out is the owner's call.

## Commits (`android/refine`)
- `61e316e73`: consent sheet, Settings changes, tests
- `b2219d73c`: legal bindings re-recorded
- `d38abd98f`: sheet button styles scoped under the overlay; Not now aligned with the text
- This report: the head named in the handoff

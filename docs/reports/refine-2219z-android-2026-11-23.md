# 2.2.19z (android, shared client): store fixes the owner approved

Requests:
- #2660: the owner's decisions of 23 Nov on `coord/assess-2219y`.
- #2665, replaced by #2666: the AI sheet's final copy.
- #2667: remove the backer badge everywhere.

Branch `android/refine`, base `39dcc4e77` (= main `35235b601` + my 2.2.19y receipt).
No install, because of the phone freeze. The A16 was not connected anyway. No server write, no migration, no environment change.

| # | Item | Status |
|---|------|--------|
| 1 | AI consent sheet before the first Assemble, shown once per account on this device, with the owner's final copy (#2666) | **Fixed.** Three phrases changed to keep every claim true (see §1). |
| 2a | The backer badge removed on every platform, the website included (#2667, which widens #2660's "hide the redeem row in the apps") | **Fixed.** Every place is listed in §2. |
| 2b | "Hide ads" removed everywhere | **Fixed.** The Backer Privileges section held only this switch, so it is removed too. |
| 3 | Exclude tablets on Android | **No reliable build-level method, so nothing changed in the build.** The owner excludes tablets in the Play Console device catalog (see §3). |
| 4 | Tests, bindings, eslint, push | **Done** |

## 1. AI consent: "Your Verse is built with AI"

**Behaviour** (`rora-frontend/src/pages/VerseGenerateFlow.jsx`)
- The "Assemble my Verse" button calls `requestAssemble`, not `generate()`.
- If this account already said yes on this device, Assemble starts straight away. Otherwise the sheet opens.
- **Build my Verse** (`continueAssemble`) first remembers the answer, then starts Assemble.
- **Not now** (`declineAssemble`) only closes the sheet: `setAiConsent(null)`. It sends, saves and remembers nothing. The X, a tap outside, Android Back and Escape all count as Not now.
- **About AI setup** opens the existing About AI setup sheet. Closing it returns to the question.
- A retry after a failure, and a reroll, both follow an Assemble the person already allowed, so they are not gated.

**Memory** (`rora-frontend/src/pages/verseAssembly/aiSetupConsent.js`)
- Stored in `localStorage["rora.aiSetupConsent.v1"]`: account ids only, the newest 16 accounts.
- The account is `nativeSessionBoundary.account()`, the same account key the creator's Drafts use.
- If storage fails, an in-memory fallback keeps the yes for this page.
- Nothing goes to the server.

**Look:** the existing `MainSurfaceModal` black sheet, the same card as About AI setup. Not now is a quiet text button; Build my Verse uses Assemble's maroon. Styles are scoped under `.vg-ai-consent-overlay` (`verse-generate.css`).
Renders of the real markup with the built CSS:
- `refine-2219z-android-evidence/ai-sheet-384x832.png`: the A16 viewport. The card is 344×444 and every target is 48 px tall.
- `refine-2219z-android-evidence/ai-sheet-1280x800.png`: desktop.

**Final copy, as shipped**
- Title: **Your Verse is built with AI**
- Paragraph 1: **To build your Verse, Rora uses Claude, an AI tool from the company Anthropic. Claude reads what you describe and picks the pieces that bring your idea to life, like the look, the layout and the blocks.**
- Paragraph 2: **Only what you describe here is shared. Your name, messages and photos aren't shared with Claude, and Anthropic doesn't use your words to train its AI.**
- Link: **About AI setup**
- Buttons: **Not now** / **Build my Verse**

**What I changed in #2666's text, and why (each change kept as small as possible)**
1. "Only what you **write** here is shared" became "Only what you **describe** here is shared".
   - The Verse's name and address are also written on this form, and neither is sent.
   - Only the description goes to Claude, plus Claude's own reading of it:
     - `backend-logic/verseArch/translation/core/planner.mjs:635` `describeUserBrief(description, understanding)`;
     - the Verse name is used only in the progress sentences (`:770`).
   - The Anthropic request body (`intelligenceArch/adapters/anthropicAdapter.mjs` `buildRequest`) is the model, Rora's instructions, that content and the output format. There is no user id and no metadata.
   - r18 p8 ¶17: "The setup name, account details, private conversations and uploaded visuals are not added to the model input."
2. "Your name, messages and photos **stay with Rora**" became "**aren't shared with Claude**".
   - None of them go to Claude (r18 ¶17; `legalInputBoundary.mjs` refuses image inputs).
   - But photos and media do go to services Rora uses to check and serve them (r18 p8: Arachnid Shield, Google Cloud Vision, Cloudflare), so "stay with Rora" said more than is true.
   - The account name and the Verse's name are confirmed not sent.
3. "like the look, the layout and the **features**" became "the **blocks**".
   - Assemble chooses the kind of Verse, its layout, its look and its starting blocks.
   - The builder shows exactly these: "Kind of Verse", "Layout", "Look and feel" (`assemblyExplanations.js`) and "Your starting blocks" (`AssemblyResultScreen.jsx`). It never says "features".

Unchanged and true:
- "an AI tool from the company Anthropic": r18 ¶13, "using Anthropic's Claude models".
- "Anthropic doesn't use your words to train its AI": r18 ¶13, "Anthropic doesn't use this to train its models".
- The sheet makes no retention claim. The 30-day and flagged-request facts stay in About AI setup and r18.

Not gated: the operator-only outreach draft builder (`generateDraft`). It is behind a server allowlist and is not a user path.

## 2. The backer badge is gone, and so is Hide ads (every platform)

The owner: "Since backer codes are useless now, no need to have that badge there." The server data and routes are untouched: no deletion and no migration. The server reports the badge count separately.

**Every place the badge was removed**
| Place | File | What went |
|---|---|---|
| Settings › Backer Badge (apps and website) | `main/settings/SettingsPage.jsx` | The whole section: Claim Code (the redeem row and its `POST /rora/main/cockpit/backer-badge/redeem`), Status "Active", the menu entry, the redeem state and handler. The 2.2.19z-only `showBackerBadge` platform split is also gone. |
| Settings › Backer Privileges | `SettingsPage.jsx` | The section and its only row, Hide ads (`POST /rora/main/ads/preference`). |
| Settings menu icons | `main/settings/components/SettingsRail.jsx` | `backerBadge` and `backerPrivileges` icons, and the `Award`/`Crown` imports. |
| Settings card "eyebrow" (only Backer Privileges used it) | `main/settings/components/SettingsSectionCard.jsx` | The `eyebrow` prop. |
| Main profile header (own and others) | `main/sections/ProfileSection.jsx` | The badge after the username and the `profileHeaderBadgeState` merge. |
| Overview › Aesthetic profile surface | `main/sections/OverviewSection.jsx` | The badge after the username and `selectedBackerBadge`. |
| Overview cockpit cards (3 card kinds) | `main/components/renderers/RendererFamilies.jsx` | The badge after each username. |
| Verse orbit card | `main/components/renderers/VerseOrbitCard.jsx` | The badge after the username. |
| Aesthetic profile (header, post author, board view) | `blocks/features/grunge/AestheticProfile.jsx` | Three badges, the remote badge state, and a `GET /rora/main/cockpit` read made only for your own badge. |
| Aesthetic expanded profile (header, connections list, connection profile, compact feed, post author) | `blocks/features/grunge/AestheticProfileExpandedBlock.jsx` | Six badges, the badge state for connections, remote and own profiles, and the badge-only cockpit read. |
| Aesthetic shared post view | `blocks/features/grunge/aestheticProfileSharedView.jsx` | The badge, `resolveCockpitBackerBadgeState`, and the badge fields in `buildAestheticSelfIdentity`. |
| Aesthetic tablet board / viewer | `aestheticTabletBoardBlock.jsx`, `aestheticTabletViewerBlock.jsx` | The badge state and its cockpit read in each. |
| User display overlay | `blocks/features/overlays/userDisplayOverlayBlock.jsx` | The badge fields in the profile identity. |
| Verse Settings › Join Manager | `main/verseSettings/components/VerseJoinedManager.jsx`, `VerseSettingsPage.jsx`, `lib/sectionLoads.js` | The per-Verse "Show Backer Badge" switch, the "Backer badge visible/hidden" tag, "Loading badge…", its error and Retry, and the backers-only cockpit read. Join Manager now reads only the joined and owned lists. |
| Components | `components/BackerBadge.jsx`, `BackerBadge.css` (deleted), `main/verseSettings/hooks/useBackerBadges.js` (deleted) | Replaced by `components/UsernameLabel.jsx` + `.css`, which keep the same username markup and the `.rora-username-with-badge` class, so the username looks the same everywhere. |
| Orphaned CSS | `main/main.css` | `.main-backer-badge-setting*` (switch, track, thumb, copy), `.main-settings-card--premium` (desktop and phone), `.main-settings-card-eyebrow` (desktop and phone), `.main-verse-settings-choice-action-status`. 130 lines. |

**Side effect:** four places no longer call `GET /rora/main/cockpit` just for the badge: the Aesthetic profile, the expanded profile, the tablet board and the tablet viewer. Join Manager's backer-only read is gone too. Overview still uses the cockpit for its slot actions, which are unrelated.

**Also updated:**
- `backend-logic/tests/confidence.mjs`: the backer check keeps its server asserts. Its client asserts now say the badge is gone. Before this change, that check was already failing on Join Manager strings that no longer existed.
- `tests/visual/verse-settings-managers.spec.ts`: a backer's Join Manager row has no badge tag and no switch.
- The theme scripts (`scripts/generateThemeLadder.mjs`, `migrateThemeTokens.mjs`, `verifyDarkUnchanged.mjs`) no longer list the deleted `BackerBadge.css`.
- The `FoundingBadge.jsx` comment.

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

All test commands run from `rora-frontend`.
- `node --test src/platform/refine2219zAndroid.test.mjs`: **11/11 pass.** Coverage:
  - consent per account, saved only on Build my Verse;
  - a failing store and bad ids;
  - the 16-account cap;
  - the wiring, where Not now has no generate/axios/remember/saveDraft;
  - the final copy checked against r18 p8, the builder's nouns, `planner.mjs` and the Anthropic request body (no user id);
  - Settings has no backer section on any platform (no code, status, menu entry, icon or eyebrow);
  - no source file renders, computes or toggles the badge (a walk over all of `src`);
  - no orphaned badge, premium, eyebrow or badge-status CSS, while the username style stays;
  - Join Manager has no switch and Verse Settings never reads the cockpit;
  - Hide ads gone;
  - the manifest declares no screen filter.
- `node --test src/main/verseSettings/lib/sectionLoads.test.mjs` (updated: no section reads the cockpit) and the other tests that read the changed files: `phoneShellMenu`, `accountSwitch2219n`, `aestheticLane2218`, `signInOutcomes`, `verseCreate2219e`, `verseCreate2219g`.
  - Together with the 2.2.19z file: **79/80.** The one failure (aestheticLane2218 "a shared post deleted…") reads only files I didn't touch, so it was already failing.
- 16 more test files that read the changed components (profile*, refineList02/03Android, savedPostEnter, profilePostCounts, aestheticProfile2217, canonicalComposerIdentity, postReviewResponse, release223HeldReads, sweep225BoardCounts, sweep226Incorporation, verseEntryPresentation.seams, mainImageViewers, versePostCounts): **227/253**.
  - The same files at the previous head `a130f94db` (a temporary worktree, removed afterwards) give **the identical set of failing tests**, so the 26 failures were already there and none are new.
- `node backend-logic/tests/confidence.mjs`: the backer check **passes** (`[+]`).
  - Before this change it failed on stale Join Manager strings; with only the file renamed, it failed because the file was gone.
  - The other 4 failing checks (RLS migration paths, LiveKit webhook, content delete) have nothing to do with this change.
- `backend-logic/tests/legalR15Correction.test.mjs` is a vitest test, and the worktree has no backend node_modules, so it was not run. Its pins on VerseGenerateFlow.jsx (About AI setup's text) are unchanged and still present.
- `eslint` on all 25 changed JS/JSX/MJS files: **0 errors.** The 19 warnings all existed at HEAD:
  - ProfileSection: 3;
  - Aesthetic files: 16, one fewer than at HEAD.
- Bindings: `rebind.mjs` re-recorded VerseGenerateFlow.jsx and SettingsPage.jsx. `checkBindingsAtRef.mjs C:/rw/refine HEAD`: **355 bound files, 0 problems.**
- Mobile web bundle with the release environment (`vite build --config vite.mobile.config.mjs --mode native-trial`): built in 17.6 s. Then grep over the bundle:
  - "Your Verse is built with AI" and "Build my Verse" are present.
  - "Hide ads", "Early backer badge", "Claim Code" and "Backer Badge" are in no asset.
  - "Have a backer key" is still present (see Unresolved).
  - Output deleted afterwards.
- Render check (Playwright, the real markup and the built CSS, 384×832): a 344×444 black card, Not now level with the text, Build my Verse 155×48, every target 48 px tall.

## Unresolved

- **Sign-up still offers a backer key, on every platform.**
  - `rora-frontend/src/pages/Register.jsx:1080-1103` and `RegisterComplete.jsx:438-461` show "Have a backer key?" with "Claim your early supporter badge."
  - With the badge gone, that promise is no longer true, and it is the same code redemption the owner called useless (and the Apple 3.1.1 question).
  - I left it alone because:
    - #2667 names Settings and the badge displays, not sign-up;
    - both files are legally bound;
    - sign-up is auth logic, where AGENTS.md says to verify before editing.
  - Removing it is small: the `<details className="signup-backer">` block, its state and draft field, the `backerKey` payload field, and the `.signup-backer` CSS in `pages/auth/signup-layout.css` (also bound).
  - `confidence.mjs` pins "Backer key" on both pages, so it would be updated too.
  - Say go and I'll do it.
- The sheet has not been seen on a device: no install (phone freeze), and the A16 was disconnected. First look at the 2.2.19z install smoke.
- Tablets: the owner acts in Play Console (see §3). The `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY` opt-out is the owner's call.
- `tests/fixtures/imac-2219-vs.jsx` still answers a `/rora/main/cockpit` mock with a backer row. It's a harmless fixture (nothing asks for it any more), and it is imac's file.

## Commits (`android/refine`)
- #2660:
  - `61e316e73`: consent sheet, Settings changes, tests
  - `b2219d73c`: bindings
  - `d38abd98f`: sheet styles
  - `a130f94db`: report
- #2666: `8d427c628`, final copy
- #2667: `0fa1fb545`, the backer badge removed everywhere
- `c1ee165be`: bindings re-recorded
- This report update: the head named in the handoff

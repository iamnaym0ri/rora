# 2.2.19z (android, shared client): store fixes the owner approved

Requests:
- #2660: the owner's decisions of 23 Nov on `coord/assess-2219y`.
- #2665, replaced by #2666: the AI sheet's final copy.
- #2667: remove the backer badge everywhere, plus the owner's standing directive: the sign-up "Have a backer key?" goes too, on every platform.
- #2671: phones only. Play Console steps for the owner, and a portrait safety net in the build.
- #2676 → #2677 → #2678: the sheet's copy names Anthropic (no product name), and "About AI setup" becomes a link inside the text. #2678 is the final word.
- #2680: the answer is remembered per account on the server (server routes from #2679, `server/refine` cae792f50), not per device.

Branch `android/refine`, base `39dcc4e77` (= main `35235b601` + my 2.2.19y receipt).
No install, because of the phone freeze. No server write, no migration, no environment change.

| # | Item | Status |
|---|------|--------|
| 1 | AI consent sheet before the first Assemble, with the owner's copy | **Fixed.** Now the #2678 copy, unchanged (see §1.1). |
| 1b | Remembered per account on any device, through the server (#2680) | **Fixed** (see §1.2). Live once the 2.2.19z API is deployed; until then a failed read shows the sheet, the safe default. |
| 2a | The backer badge removed on every platform, the website included (#2667, which widens #2660's "hide the redeem row in the apps") | **Fixed.** Every place is listed in §2. |
| 2b | "Hide ads" removed everywhere | **Fixed.** The Backer Privileges section held only this switch, so it is removed too. |
| 2c | Sign-up "Have a backer key?" removed on every platform, the website included (owner directive) | **Fixed** (see §2c). |
| 3a | Exclude tablets on Android | **No reliable build-level filter.** The owner excludes tablets in the Play Console device catalog. The exact clicks are in §3.1. |
| 3b | Safety net: a tablet that slips through keeps the portrait lock on Android 16 and later (#2671) | **Fixed.** `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY` is on `<application>`, and it is proven in the AAB's merged manifest (§3.2). It changes nothing on phone screens (§3.3). |
| 4 | Tests, bindings, eslint, push | **Done** |

## 1. AI consent: "Your Verse is built with AI"

**Behaviour** (`rora-frontend/src/pages/VerseGenerateFlow.jsx`)
- The "Assemble my Verse" button calls `requestAssemble`, not `generate()`.
- Whether the sheet opens is decided per account (§1.2).
- **Build my Verse** (`continueAssemble`) records the yes (§1.2) and starts Assemble without waiting for the server.
- **Not now** (`declineAssemble`) only closes the sheet: `setAiConsent(null)`. It sends, saves and remembers nothing. The X, a tap outside, Android Back and Escape all count as Not now.
- **About AI setup** (the link in the last sentence) opens the existing About AI setup sheet. Closing it returns to the question.
- A retry after a failure, and a reroll, both follow an Assemble the person already allowed, so they are not gated.

### 1.1 The copy, as shipped (#2678, which keeps #2677's paragraphs)
- Title: **Your Verse is built with AI**
- Paragraph 1: **To build your Verse, Rora uses an AI tool from Anthropic to match your description to the right blocks, layout and design.**
- Paragraph 2: **Only what you describe here is shared. Your name, messages and photos aren't sent to it, and Anthropic doesn't use your words to train its AI.**
- Last line: **To learn more, read [About AI setup].** The brackets are the link.
- Buttons: **Not now** / **Build my Verse**

Every claim checked against r18 p8 and the code. No word needed changing:
- "an AI tool from Anthropic": r18 ¶13 ("using Anthropic's Claude models"). Apple 5.1.2(i) asks who receives the data, which is the company, so the product name isn't needed (#2677).
- "match your description to the right blocks, layout and design": Assemble picks the kind of Verse, its layout, its look and its starting blocks from the description. The builder shows "Layout", "Look and feel" (`assemblyExplanations.js`) and "Your starting blocks" (`AssemblyResultScreen.jsx`).
- "Only what you describe here is shared": the Verse's name and address are typed on this form too, and neither is sent.
  - Only the description goes, plus the AI's own reading of it: `backend-logic/verseArch/translation/core/planner.mjs:635` `describeUserBrief`.
  - The Anthropic request body (`anthropicAdapter.mjs` `buildRequest`) has no user id and no metadata.
- "Your name, messages and photos aren't sent to it": r18 p8 ¶17 ("The setup name, account details, private conversations and uploaded visuals are not added to the model input"); `legalInputBoundary.mjs` refuses images.
- "Anthropic doesn't use your words to train its AI": r18 ¶13.
- The sheet makes no retention claim. The 30-day and flagged-request facts stay in About AI setup and r18.
- Earlier drafts (#2666, then my three truth fixes) are superseded. The final copy keeps those fixes' intent: "describe", not "write"; "not sent to it", not "stay with Rora"; "blocks", not "features".

**The inline link** (`AIConsentSheet`, `verse-generate.css`):
- It is a real `<button type="button" aria-haspopup="dialog">` inside the sentence, so Tab and screen readers reach it ("About AI setup, button, opens dialog").
- It is white and underlined against the grey text (#d9d9d9), with the sheet's white focus ring.
- A transparent layer makes the touch target **44 px tall** without changing the line height.
- The separate small link under the text is gone.

**Measured render** (hand markup of `AIConsentSheet` + `MainSurfaceModal`, the built 2.2.19z CSS, Playwright):

| Viewport | Card | Link | Link touch height | Not now / Build my Verse still take their own taps | Gap link → buttons | Tab after X |
|---|---|---|---|---|---|---|
| 384×832 (A16) | 344×375 | 91×21, one line | 44 px | yes / yes | 22 px | the link |
| 320×568 | 280×417 | 91×21, one line | 44 px | yes / yes | 22 px | the link |
| 1280×800 | 420×354 | 91×21, one line | 44 px | yes / yes | 22 px | the link |

Screenshots: `refine-2219z-android-evidence/ai-sheet-384x832.png`, `ai-sheet-1280x800.png`. The card is black; the buttons are 48 px tall.

### 1.2 Remembered per account, on the server (#2680)

The contract (server #2679, `server/refine` cae792f50, `mainController.js:1581-1582`):
- `GET /rora/main/verse-create/ai-consent` → `{ consented, consentedAt, copyVersion }`;
- `POST` the same path with `{ copyVersion: "ai-setup-2026-11-23" }` → `{ consented: true, consentedAt }`.

The rules (`rora-frontend/src/pages/verseAssembly/aiSetupConsent.js`; the flow only wires them):
1. **Before the sheet:** if this device's cache already knows the account said yes, Assemble starts at once (no read, as before). Otherwise **one GET** (`aiConsentBeforeAssemble`):
   - `consented: true` (a yes given on another device): the yes is cached and Assemble starts, with no sheet;
   - anything else (false, a malformed answer): the sheet.
2. **Build my Verse** (`consentToAiSetup`): the yes is cached here, marked **pending**, and POSTed. Assemble starts without waiting.
   - If the POST fails, the cache and the pending mark stay. The next time Create Verse opens, `retryPendingAiSetupConsent` sends it again, quietly. A success clears the mark.
   - The server is idempotent (it keeps the first `consentedAt`), so a repeat is harmless.
3. **A failed GET** (offline, 5xx, timeout after 6 s, or the routes not deployed yet): the sheet, the safe default. Nothing is cached.
4. **Not now:** nothing is sent or remembered.
5. **No block and no toast:** both requests are `roraConnectionCheck` requests. `serviceNoticeStore.fail()` ignores checks, so a failure raises no connection notice. The code has no toast. While the one GET is out, Assemble is disabled (no double start).
6. **Safety:** an answer that lands after the account changed (`nativeSessionBoundary.current(generation)`) or after Create Verse closed (`liveRef`) starts nothing.

**Device storage** (account ids only, newest 16, an in-memory fallback when storage fails):
- `localStorage["rora.aiSetupConsent.v1"]`: the accounts this device knows said yes (a cache of the server's answer);
- `localStorage["rora.aiSetupConsentPending.v1"]`: the yeses the server hasn't confirmed yet.

The account is `nativeSessionBoundary.account()`, set on the website and in the apps.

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

## 2c. Sign-up asks for no backer key (owner directive)

The owner: "backer codes are useless now"; any backer-key field or link in the client goes. Server routes and data stay untouched.
- `pages/Register.jsx` (email sign-up, step 3): removed the `<details className="signup-backer">` block ("Have a backer key?", "Backer key (optional)", "Claim your early supporter badge."). Also removed:
  - its state (`backerKey`, `backerExpanded`);
  - the draft field (`writeRegisterDraft` and the restore);
  - the payload field `backerKey`;
  - the `invalid_backer_key` / `backer_key_unavailable` error branch;
  - the `backerKey` key in the error state.
- `pages/RegisterComplete.jsx` (OAuth profile setup): the same removals.
- `pages/auth/signup-layout.css`: every `.signup-backer` rule (base, `[open]`, the short-screen layouts). They matched nothing once the block was gone.
- **Contract:** `POST /rora/main/auth/signup/complete-profile` and `/oauth/complete-profile` keep their shape. `backerKey` was already optional (`String(backerKey).trim() || undefined`), so the request is the same as an empty field before. The server schemas still accept it (confidence.mjs pins that).
- A draft saved before this change may still hold `backerKey`. It is ignored now and overwritten on the next draft write.
- `backend-logic/tests/confidence.mjs`: the backer check now asserts that neither page has a backer key. Its server asserts stay.
- `tests/visual/signup-redesign.spec.ts`: "backer-key errors leave the optional field open" becomes "profile setup asks for no backer key". The old test was already stale: since 2.2.16 the birthday is on the same page, so there is no "Continue" step.
- Bound files: Register.jsx, RegisterComplete.jsx and signup-layout.css are re-recorded in `shared/legal/release.json`.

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

**The build before #2671**: the merged manifest of the 2.2.19y AAB (sha256 `d1897f69…`) had minSdk 24, targetSdk 36, MainActivity portrait and no screen filter. Excerpt: `refine-2219z-android-evidence/aab-2219y-merged-manifest-excerpt.xml`. With minSdk 24 every screen size defaults to supported, so Play offers Rora to tablets until the catalog excludes them. 2.2.19z still declares no screen filter (a test pins this).

### 3.1 Play Console: the owner's steps (I did none of them)

Sources: Play Console Help [7353455](https://support.google.com/googleplay/android-developer/answer/7353455) (Device catalog) and [9859371](https://support.google.com/googleplay/android-developer/answer/9859371) (export), and Google's [form-factor guide](https://developer.android.com/games/develop/multiplatform/make-your-game-compatible-with-all-form-factors), which names the catalog's form factor filter. Google's help pages don't show a "select all, then Exclude" for a filtered list. They describe excluding one model at a time, and their wording ("excludes the selected device model(s)") suggests a multi-select. Step 3 covers both.

**Once, before the closed test:**
1. Play Console → **Rora** → left menu **Monitor and improve › Reach and devices › Device catalog**.
   - If asked, accept the Device catalog terms. Only the account owner, or a user with "Manage production releases", can do this.
2. Open the **Supported** tab. Open the filters and choose **Form factor → Tablet**.
   - If Form factor isn't offered, use **Export device list** (top right). The CSV has a "Form factor" column; take the tablet rows from it.
3. Exclude every listed tablet:
   - **If the rows have checkboxes:** tick the header checkbox (all rows on the page), choose **Exclude** (top right), confirm. Repeat for each page of results.
   - **If not:** open each model → **Exclude device** (top right) → confirm. Excluding a model also covers "all device variants including future variants".
4. Do the same with **Form factor → Chromebook** (shown as Desktop or ChromeOS in some places). ChromeOS runs Play apps, and the owner said computers use the website.
5. Leave **Phone** (and **Foldable**, if the filter lists it) alone. A foldable is a phone. Its inner screen is large, but the safety net (§3.2) keeps Rora in portrait there.
6. Check: **Supported** tab with Form factor = Tablet (then Chromebook) shows **0** devices. **Excluded** shows them.
7. Don't use **Manage exclusion rules**. Rules only use RAM or SoC, which would hit phones too.

**Recheck for new models:**
- Repeat steps 2–3 on the **Supported** tab **once a month and before every production release**. A tablet listed there is new. Exclude it.
- Why it matters: "Any new device can be served before it appears in the catalog" if it matches the manifest (Help 7353455). The build-level safety net (§3.2) covers that window.
- Exclusions don't apply to **internal testers** (Help 7353455). An internal-testing tablet can still install. Google names only internal testers as exempt, so closed testers on a tablet can't.

**What a tablet user sees:**
- Google: "Excluded devices won't be able to see or install your app on Google Play." Rora doesn't appear in Play search on that tablet.
- From a direct Play link, the listing can still open, but there is no Install button: Play says the app isn't compatible with the device. Google doesn't publish the exact wording. Its user help says "Individual app developers, not Google Play, determine app compatibility" ([Can't find an app](https://support.google.com/googleplay/answer/15163227)).
- On play.google.com from a computer, the tablet is greyed out in the device picker ([help 1141074](https://support.google.com/googleplay/answer/1141074)).
- Such a person uses rorasocial.com in the browser, as the owner intends.
- Rora isn't on Play yet, so no tablet has it installed. Excluding before the closed test avoids the question of existing tablet installs (Google's page doesn't say how those are treated).
- No tablet screenshots are needed for the listing.

### 3.2 The safety net in the build (#2671)

**Google's page** ([Android 16 behaviour changes, apps targeting 36](https://developer.android.com/about/versions/16/behavior-changes-16#ignore-orientation), read 23 Nov 2026):
- "For apps targeting Android 16 (API level 36), orientation, resizability, and aspect ratio restrictions no longer apply on displays with smallest width >= 600dp. Apps fill the entire display window…"
- Ignored there: `screenOrientation` (including `portrait`), `resizableActivity`, `minAspectRatio`, `maxAspectRatio`, `setRequestedOrientation()`.
- Exceptions: games (`android:appCategory`), a user who picks the app's default in the device's aspect-ratio settings, and "Screens that are smaller than sw600dp".
- Opt-out: "If too many parts of your app aren't ready for Android 16, you can opt out completely by applying the same property at the application level: `<property android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true" />`". It "results in the previous behavior of being placed in compatibility mode."
- **When it stops working:** "The opt-out is temporary and won't apply when targeting API level 37." The [Android 17 page for apps targeting 37](https://developer.android.com/about/versions/17/behavior-changes-17) says: "this opt-out will no longer be available for apps that target Android 17 (API level 37) or higher". The [Android 17 changes for all apps](https://developer.android.com/about/versions/17/behavior-changes-all) say nothing about it, so on Android 17 and later devices it still works while Rora targets 36.
- **When Rora must target 37:** not announced. [Play's target API page](https://support.google.com/googleplay/android-developer/answer/11926878) requires API 36 for new apps and updates from 31 Aug 2026 (extension to 1 Nov 2026) and lists no API 37 date yet. If Google keeps its yearly pattern, expect 37 to be required around **31 Aug 2027**. From the first Rora build that targets 37, the safety net is gone: only the catalog exclusion keeps tablets out.

**What I added:** `rora-frontend/android/app/src/main/AndroidManifest.xml`, on `<application>`, before any component (so it also covers library activities such as the browser and Play dialogs):
```xml
<property
    android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY"
    android:value="true" />
```

**Proof in the AAB's merged manifest.** I built a local AAB from `51e04a390` (release environment, 2.2.19 / 2219, `bundleRelease`, unsigned, never uploaded or installed). sha256 `2b6055c17e43ec240902e116779954a7beda4e6f2409d54449c972c3b0f4a8ff`. Full dump: `refine-2219z-android-evidence/aab-2219z-merged-manifest.xml`.
- `bundletool dump manifest`, line 75, a direct child of `<application>` (line 72): `<property android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true"/>`
- `--xpath /manifest/application/property/@android:name` → `android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`; `…/@android:value` → `true`.
- Counts in the merged manifest:
  - `<property`: 1;
  - `supports-screens`, `compatible-screens`, `requiresSmallestWidthDp`, `resizeableActivity`, `AspectRatio`, `appCategory`: 0.
- Unchanged: `<uses-sdk minSdkVersion="24" targetSdkVersion="36"/>`, MainActivity `screenOrientation="1"` (portrait), versionCode 2219.
- The AAB carries the 2.2.19z web bundle, entry `index-CHibfj4n.js`.
  - "Have a backer key", "Backer key (optional)", "signup-backer" and "early supporter badge": 0 in its web assets.
  - Positive controls: "Make it yours", "Display Name (optional)" and "Your Verse is built with AI": 1 each.
- Build note: the first attempt kept the old web bundle. `cap sync` failed to replace `assets/public` (EBUSY) and still exited 0. The holder was the adb server, which had been started from that folder. I restarted it from the home folder; the A16 stayed attached. The build script now refuses an AAB whose synced entry isn't the fresh one.

### 3.3 Side effects on phones: none, so it was added

- Phone screens are under sw600dp. For them the Android 16 rule never applied, so there is nothing to opt out of; the property changes nothing.
  - Our A16: 1080×2340 at 450 dpi = **384 dp** smallest width, Android **17** (SDK 37), Rora 2.2.19 targetSdk 36 (read-only `getprop` / `wm` / `dumpsys package`).
- Android 15 and older ignore the property; the rule doesn't exist there.
- It only matters on large displays: a tablet, a foldable's inner screen, or a phone driving an external display in desktop mode. There Rora keeps the portrait lock (letterboxed when the screen is landscape), which is exactly what Android 15 does today. Without it, Android 16+ would rotate Rora to landscape and stretch it to the whole screen (for example 1280 dp wide).
- **What it doesn't do:** it doesn't shrink Rora to phone width. A tablet held upright gives Rora its full width (for example 800 dp), so the web app uses its frozen tablet-like layout (`MAIN_TABLET_MEDIA_QUERY`, 600–1399 px), as Android 15 tablets get today. That's why the catalog exclusion (§3.1) is the real control and the property is the net.
- Not seen on a device: the property can only show on a screen of 600 dp or more, and the A16 is 384 dp. No install anyway (phone freeze).

## 4. Verification

All test commands run from `rora-frontend`.
- (First round, #2660-#2667) `node --test src/platform/refine2219zAndroid.test.mjs`: **11/11 pass.** Coverage:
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
- After #2680 and #2678: `node --test src/platform/refine2219zAndroid.test.mjs`: **17/17**. New or changed:
  - a yes given on another device (GET true) means no sheet, is cached, and the next Assemble skips the read; another account on the same device is read for itself; a no is never cached;
  - a failed GET (thrown, 503) shows the sheet and stores nothing; malformed answers aren't a yes;
  - Build my Verse POSTs `{ copyVersion: "ai-setup-2026-11-23" }`; a POST failure keeps the yes here and pending; the next Create Verse sends it again and clears the mark; a first-time success leaves nothing pending; broken storage still keeps the pending yes for the session;
  - the flow: the cached path, the one read, yes → assemble / else → sheet, the session and close guards, Assemble disabled while reading, Build my Verse not awaited and recording before it assembles, Not now calling none of generate/axios/read/write/consent/remember/saveDraft, the retry on open, both requests on the contract path as connection checks, no toast;
  - the inline link: inside the last paragraph, one control, a button with `aria-haspopup="dialog"`, underlined white, a 44 px touch layer, a focus ring;
  - the copy pinned to #2678, with Anthropic named and no "Claude".
- `node backend-logic/tests/verseNativeVisualSettings.contract.mjs` (reads VerseGenerateFlow.jsx): **7/7**.
- `node src/pages/__tests__/verseGenerateLogic.contract.mjs`: fails on `{ key: "shape", … after: N }`. That pattern isn't in VerseGenerateFlow.jsx at HEAD or on `origin/main` either, so the failure was already there.
- eslint on VerseGenerateFlow.jsx, aiSetupConsent.js and the test: **0 problems**.
- `rebind.mjs` VerseGenerateFlow.jsx; `checkBindingsAtRef.mjs C:/rw/refine HEAD`: **355 bound files, 0 problems**.
- Mobile Vite build (release env): **built in 17.8 s**. The bundle has the new copy, the contract path, `ai-setup-2026-11-23` and the pending key, and no "uses Claude, an AI tool". Output deleted afterwards.
- After #2671 and the sign-up change: **13/13**. Two tests are new:
  - the opt-out is declared exactly once, value true, a direct child of `<application>`, with no other resizability knob;
  - neither sign-up page has a backer field, state, draft, payload, error branch or badge promise, the completion payload is otherwise intact, and no `.signup-backer` CSS remains.
- The other tests that read the sign-up pages: `node --test src/platform/accountSwitch2219n.test.mjs src/platform/refine2219zAndroid.test.mjs src/platform/release2216.test.mjs src/platform/signInOutcomes.test.mjs`: **44/44**.
- `tests/visual/signup-redesign.spec.ts -g "no backer key"` (Playwright, Vite dev server): **1 passed**. The first runs timed out on a cold dev server's first page load (15 s); after a warm-up load it passed in 5.8 s.
- `node backend-logic/tests/confidence.mjs` after the sign-up change: the backer check **passes**. The other 4 failures are the same unrelated ones as below.
- eslint on Register.jsx, RegisterComplete.jsx and the test: **0 problems**.
- Bindings after `rebind.mjs` (Register.jsx, RegisterComplete.jsx, signup-layout.css): `checkBindingsAtRef.mjs C:/rw/refine HEAD`: **355 bound files, 0 problems**.
- AAB build (release environment, `bundleRelease`, which includes the mobile Vite build and its legal binding check): **BUILD SUCCESSFUL**. The proof is in §3.2.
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
  - "Have a backer key" was still present then; it is gone after §2c (checked in the AAB, §3.2).
  - Output deleted afterwards.
- Render check (first round, #2666 copy): a 344×444 black card, Build my Verse 155×48, every target 48 px tall. Superseded by the #2678 render in §1.1 (card 344×375).

## Unresolved

- **Owner, in Play Console:** exclude tablets and Chromebooks (§3.1), then recheck monthly and before each release. I can't do it from here.
- **Owner's call, recorded only:** foldables stay in (they are phones). Their inner screen keeps portrait through the safety net, until Rora targets API 37.
- **API 37 (expected around 31 Aug 2027, not announced):** the safety net stops working for the first build that targets 37. Before that, either Rora gets a tablet UI or the catalog exclusion stays the only control.
- The native manifest changed, so `phone:freeze-check` will flag the Android shell until the release records the freeze (the server's release step).
- The AI sheet and the sign-up change have not been seen on a device: no install (phone freeze). First look at the 2.2.19z install smoke. The per-account read needs the 2.2.19z API; before it is deployed, the read fails and the sheet shows (the safe default).
- Smoke idea for the release (not done; it needs a test write the request must allow): on 28 (if 28 hasn't said yes yet), Not now first, then Build my Verse on one device; the other phone (or the website) then gets no sheet.
- `tests/visual/signup-redesign.spec.ts` has other stale steps (a "Continue" between birthday and profile that no longer exists since 2.2.16). Only the backer test was in scope, and I rewrote it; the rest is untouched.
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
- `ee5799f20`: report
- #2671: `b206fde22`, the portrait safety net + tests
- Sign-up backer key (owner directive): `459e6d66e`, plus `51e04a390` bindings re-recorded
- `9b7fcb4d5`: report and the merged-manifest evidence
- #2680 + #2678: `c9ffdb93c` (per-account consent, the copy, the inline link, tests), `afc370acc` (binding re-recorded)
- This report update and the new renders: the head named in the handoff

# Phase 8B round 2: Android closure (laptop, Galaxy A16), 2026-10-03

**Status: READY_LOCAL_SERVER_HOLD.** Every round 2 item that needs neither the owner nor the server's
pending work is done, committed locally and verified on the A16 against the final APK. Nothing is
pushed: the relayed server completion gate (8B-R2-SERVER-READY) has not arrived. Per the owner
(2026-10-03), testing that needs the owner or the server's changes waits until the server work is
complete and active. Those rows are **DEPENDENCY HOLD** below, with a prepared one-sitting owner list
(§8).

| | |
|---|---|
| Local app-source SHA (installed) | `581441ad794d5352ad0b453e255b3bcb6b8e130a` |
| Local head | the docs commit on top of `581441ad` that adds this report (it changes no app file); its full SHA is in the completion message |
| Published Android base | `origin/android/phase8b-device-testing` = `f3087c92cec86618667b2a5e07d9c229e74db8f2` |
| Integrated iMac tip | `origin/ios/phase-8b-device-testing` = `9987fb333772c477ff0ab84364a81bc1270c62b7`, fast-forward |
| Unpushed relative to the Android base | 21 iMac commits, already published on the iOS branch; 5 round 2 commits; this docs commit (§10) |
| Installed tree matches | **yes**: APK `085ba412…cb9f88` built from `581441ad`'s app tree; tree clean before and after the build |

**The 5 round 2 commits exist only on this laptop.** The iMac cannot see them until the push after
the gate. The iPhone's next build must include them (§3).

Statuses: PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT.

## 1. Device, build and provenance (A1)

- **Device:** Galaxy A16 SM-A166U, Android 16 (SDK 36), WebView 153.0.8010.36, `com.rorasocial.app`
  1.0.0 (2). Battery 100%, 30.8 °C, thermal 0. Owner data and the mr.jj session were kept (in-place
  installs only).
- **Build:** clean (`gradlew clean assembleDebug`) with the current release profile (build 2) and the
  laptop debug signer, installed in place (`adb install -r`, data kept).
  Evidence: `final-build-provenance.json`.

| Item | Value |
|---|---|
| APK SHA-256 | `085ba41252b5b8237d267ac9e766a189029e3bb76dc61592bd3b449d77cb9f88`, 25,020,022 bytes; installed copy pulled back: identical |
| Signer | Android Debug, certificate SHA-256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`; the same laptop debug signer as earlier rounds. Not in production associations |
| Version | 1.0.0 (2), debuggable, installed 2026-10-03 07:48Z |
| Packaged web assets | 159 files, digest `6cce5838…3453c`, identical to the synced `assets/public`. `index.html` `20d5971c…33d7`. Two zero-byte Capacitor placeholders (`cordova.js`, `cordova_plugins.js`) |
| Firebase identity | project `project-4a46ffd6-fff3-469e-8c0`, `google_app_id` `1:683861559332:android:22e6f7937762de976b70b1`, sender `683861559332`; the generated values and the APK's resource agree |
| Source cleanliness | app tree (`rora-frontend`, `shared`) clean before and after the build; no build-time source change |
| Debug-only entry points | `debugDeliverConversationPush` and the loopback fixture origin are refused unless the app is debuggable (`FLAG_DEBUGGABLE`), so unavailable in release |

**Guards** at `581441ad` (`guards.txt`):
- `test:mobile` 115 pass, 1 skipped, 0 fail. The skip is the iOS notification extension's Swift
  fixtures (need macOS + Xcode). They are not claimed here, and the total is not comparable with the
  iMac's.
- `test:account-state` 41/41.
- `test:main-type` OK; `test:theme-contrast` OK (32 pairings, both modes).
- `brandAssets --check`: every generated file matches its source.
- Legal integrity OK, **306/306 bindings**.
- Private-data-plane bundle: 69 assets, 0 findings.
- The iMac's `serviceError` contract test: pass. It is not in an npm glob, so it was run directly.
- eslint clean on every changed file. Two warnings predate this round (`MainContext.jsx:8`,
  `SettingsPage.jsx` useCallback deps).

## 2. Integration of the iMac branch (A1)

- **Merge:** fast-forward from `f3087c92` to `9987fb33` (21 commits). There was no merge commit, no
  rebase and no selective copy. Round 2's own work is on top.
- **iOS native work:** preserved as published. 20 files under `rora-frontend/ios`, iOS only, not
  compiled on Windows.
- **Shared changes in the range:** 8 files in `rora-frontend/src`, 6 in `rora-frontend/scripts`, and
  `shared/legal/release.json`. They are:
  - the message menus (`ThreadMessageActions.jsx`);
  - the reader scroll (`useMessageScroll.js`);
  - the connectivity banner (`protect.jsx`, `serverNotices.js`);
  - notice placement (`AppNoticeHost.jsx`);
  - the app-suspended classification (`axios.jsx`, `api/serviceError.js` + its contract test);
  - the launch and brand generators (`associations`, `brandAssets`, `splashMark`, `startScreen`, two
    tests).
- **Doorbell spacing:** `9d23da6a` (the iOS 2-second spacing) and its revert `3e380ca2` net to zero on
  their three files. Android's shared burst coalescer is unchanged.
- **Platform-specific differences** (intended):
  - `rora-frontend/ios/**` (iPhone only);
  - `rora-frontend/android/**` (A16 only; round 2 changed four Java files, §3);
  - the platform build outputs.

  Everything in `src/`, `shared/` and `scripts/` is common source.
- **Legal bindings:** re-recorded this round for `Auth.jsx` (`9e64971b→4b3948e8`), `MainShell.jsx`
  (`e0b2fbae→814cbf48`) and `SettingsPage.jsx` (`11adc67d→9461bed2`). These are reason codes and
  labels only; no legal or disclosure text changed. Each commit's index binding was recorded from its
  own staged blob.

### iMac fixes on the A16

| Commit | Required check | Result |
|---|---|---|
| `1ae72ceb` | menus open up/down as they fit, the delete confirmation stays visible, the keyboard does not cover actions | **PASS**: the last message's menu opened upward (491–649 inside 100–723); the top message's menu opened downward; the "Unsend for everyone" confirmation stayed visible (Cancel 619–657), then was cancelled |
| `2a756c2d` | bottom-following reader stays at the newest message through keyboard/draft; a scrolled-up reader keeps its place and the jump control | **PASS**: distance from the bottom 1 px before and with the keyboard; scrolled up, the place was kept and the jump button shown |
| `97680afd` | no banner over the app; reconnect/foreground refreshes `/me`; no network error logs out or loses the draft | **PASS**: offline (WebView emulation) then resume: no banner, still signed in, `/me` issued on reconnect. An unsent draft survived offline, Home, resume offline and reconnect (`keyboard-back-and-draft.json`) |
| `3e380ca2` | the iOS 2-second spacing is gone; Android's coalescing kept | **PASS** (source): net zero over `9d23da6a`+`3e380ca2`; `coalescedRuns` unchanged |
| `5d36d89a` | notices stay beside their control, keyboard open and closed, on Android too | **PASS**: the fixed-origin probe reads 0,0 on the A16 with the keyboard open and closed, so placement is unchanged here |
| `8c9ddc53` (reviewed per the brief) | a request the background cut off raises no outage notice | **PASS**: a request failed while the app was hidden raised 0 service-status events. The same failure in the foreground still did. Notices stay off in the app outside debugging, as designed (`app-suspended-8c9ddc53.json`) |
| `b1abb978`, launch/brand generators | iOS launch screen; generator parity | iPhone-only screen; `brandAssets --check` passes; the Android start screen is unchanged |

## 3. Round 2 changes (5 local commits)

| Commit | What | Files |
|---|---|---|
| `595d70e8de0e5803c6d0fd3758047f7a64e62ebf` | **The phone's notification state follows the session boundary.** `sessionBoundary.reset(next, { reason })`; `Auth.jsx` derives the reason from the error: 440 → `session_expired`; `session_user_missing` → `account_missing`; any other 401 → `unauthenticated`; plus `logout` and `restricted`. `notificationStateOnReset` keeps state for an idle expiry and for the same account signing in again, and clears everything else. The owner is persisted (`rora.push.notificationOwner.v1`) after a successful registration: before this, **every launch cleared the native state** (a regression from `67ca5e88`). The bridge queues the open conversation and reads until the conversation key arrives. A new credential replaces the old one without a gap. Android reconciles at most every 15 s. The iPhone badge refresh is fenced to its boundary generation (`badgeRefresh.js`) | `Auth.jsx`, `sessionBoundary.js`, `pushReconciler.js`(+test), `notificationBridge.js`, `badgeRefresh.js`(+test), `release.json` |
| `702bca9fa94b5588dd1839349f65e0c6a6cadd3d` | **Native races from the review:** a late "revoked" for an older binding no longer clears a newer one (`clearIf` + generation); a credential for another tag clears the old binding's notifications; a quiet push for a conversation read here posts only what Rora confirms (verify job; read time checked under the posting lock); `{credential:null}` forgets cached names/pictures | 4 Java files |
| `e5ee00884627df150f7f0b0b3404ce082ae0f03f` | **Back from a profile returns to the conversation, in place**; the DM header opens the profile by username (no `pullUser`); the attachment note clears when the selection changes; the own-read echo fold accepts only an UPDATE inside its window (`classifyThreadEvent`); the open conversation is told to the bridge; the Look Into edit box is named | `MainContext.jsx`, `MessagesSection.jsx`, `useMessageScroll.js`, `ownReadEcho.js`(+test) |
| `de86d8c933e2b7b797426dac0ba079c9158e795f` | **Notifications turned off in Android's settings read as off** (defect found by the A4 permission test): the push plugin answers "prompt" (≥13) or "granted" (<13) when Rora is off in Settings, so the screen said "On". `RoraDevice.notificationsEnabled()` (Android only) reports enabled plus "set up before" (Rora's channel exists). Off on a phone set up before → "denied": the screen says so and offers "Open phone settings". A phone never asked stays "prompt" | `RoraDevicePlugin.java`, `pushController.js` |
| `581441ad794d5352ad0b453e255b3bcb6b8e130a` | **Accessibility names:** every settings select by its label (the Appearance select reads "Theme"), "Email digest frequency", Verse instance selects, text fields, "New username", "Default verse", "Pin a verse", the composer "Message", "Close", "Previous image"/"Next image", the GIF picker (dialog, search, tiles) | 12 JSX files, `release.json` |

**For the iPhone's next build:** all shared JS in these commits. The four Java files are Android only.
`notificationsEnabled()` is called only when `Capacitor.getPlatform() === 'android'`, so iOS needs no
Swift change. The bridge's six pinned methods keep their names and required parameters.

## 4. A2: shared fixes and account semantics

| Item | Status | Evidence |
|---|---|---|
| System Back from a profile opened in a conversation | **PASS** | Button (batch11-4): header → profile in ~230 ms with only resolve + profile requests. The profile's actions sheet closes first. Back lands on the same conversation at the same place (scrollTop 215 before, 251 after; not the newest message), history index 2 → 1. The next Back goes to the list. Gesture (final APK, §6): the same, measured from the bottom 600 → 599 px |
| Direct link / no return context | **PASS** | a friend's profile from the own profile falls back as before (no loop) |
| Keyboard-first dismissal | **PASS** (final APK) | keyboard up → Back closes it only (same conversation) → Back → list (`keyboard-back-and-draft.json`) |
| Nested sheet/menu; no history loop | **PASS** | the sheet closes first; no loop seen across the button and gesture runs |
| DM-header profile without `pullUser` | **PASS** | ~230 ms on the A16, requests: resolve and profile only |
| Attachment note | **PASS** | 4 picked → 3 kept + "Up to 3 attachments per message."; removing one clears it; 13 MB → "That file is over the 12 MB limit."; removing all clears it |
| Own-read echo cannot swallow news or a resync | **PASS** (logic, unit) / **DEPENDENCY HOLD** (two-phone scenarios) | `ownReadEcho.test.mjs` (4): only an UPDATE inside 1.5 s after our own read is folded; INSERT/DELETE never; a folded echo still catches up from the since cursor. The five two-account scenarios need the owner's iPhone (§8) |
| Notification auth boundaries | **PASS (synthetic), compatibility-held** | On the A16 with synthetic `/me` answers (`auth-boundary.json`): **440** → `/login?session=expired`, credential, cached name, shown notification and owner kept. **Same account signs in again** (1.6 s) → shown notification kept (protocol 1 drops the display credential by design). **Unexplained 401** → all cleared, owner removed. **Explicit logout** (final APK) → all cleared. Restriction and deletion reasons clear (unit). Not claimed live: the server's final reason contract (§9) |
| Async fencing | **PASS** | fixture F1–F11 on the final APK (§5); unit: rapid logout/login, token rotation, persisted owner, late store cleared |

## 5. A3: Android native notifications

Every native fixture suite was re-run on the **final APK**. The fixture server ran only inside the run
and the reverse route was removed afterwards. Each result is identical, key by key, to batch11-4
(`native-suites-final-apk.json`): r3 (24 keys), r2 (16), fences F1–F7, F8–F11.

| Item | Status | Evidence |
|---|---|---|
| Protocol-1 background/warm/cold taps on this build | **DEPENDENCY HOLD** | needs a real message from the owner's iPhone account (§8). FT-1/FT-2 remain evidence for the earlier source only |
| Immediate post + bounded enrichment | **PASS** | T1: generic "Rora / You have 2 new messages" at once, then named + MessagingStyle with `onlyAlertOnce` (no second alert) |
| Cleanup, tag/revision, old events | **PASS** | S8 other tag: nothing shown, 0 requests; S12/F3 revoked: cleared, 0 requests; F7 older event after newer: unchanged, 0 requests; S13 clear: cached 0 |
| Canceled/tapped late enrichment; quiet after dismiss/read | **PASS** | F1/F4 (cleared/dismissed during enrichment: not brought back); F5 (quiet after dismiss stays quiet); F10 (stale quiet push after a local read not posted; a confirmed one posts quietly); T3 |
| Open-thread suppression, pause/resume | **PASS** | R1: the active conversation is not shown (0 requests), others are; F6: suppression only while the app is in front |
| Delayed/missing enrichment | **PASS** | S6 slow / S7 error → generic text kept, nothing named invented |
| Account switch / revoked / read elsewhere (fixture) | **PASS** | F2/F9 another binding clears the old; F8 a late revoked for an older binding leaves the newer one; S4/S11 read elsewhere removes |
| Doze | **DEPENDENCY HOLD** | needs the screen off, which locks this PIN-protected phone; joins the owner's lock-screen step (§8) |
| OS preview settings | synthetic **PASS**; physical **DEPENDENCY HOLD** | every v2 record is `VISIBILITY_PRIVATE` with the public version "Rora / You have N new messages". The A16 shows full content (`lock_screen_allow_private_notifications=1`), so PRIVATE alone does not hide it. Both settings on the real lock screen need the owner to unlock (§8) |
| JobScheduler, API guards, minSdk 24 | **PLATFORM LIMIT** (only API 36 physical) | expedited jobs only on API ≥31; channels and the new channel check API ≥26; `pushPermission` handles the plugin's "granted" below 13. Compiles with minSdk 24; that is not older-device evidence |
| Permission set | unchanged | POST_NOTIFICATIONS granted; CAMERA and RECORD_AUDIO never asked |
| Live v2 | **DEPENDENCY HOLD** | capability 2 advertised; effective protocol 1. At 08:09Z, re-registration stored no display credential (cohort unset) |

## 6. A4: quality pass

| Area | Status | Result |
|---|---|---|
| Login: password + IME Go | **PASS** | keyboard Go (`keyevent 66`) lands in 1.5–1.6 s (`login 200`, `/me 200`, `push/installations 201`) |
| Login: visible-submit route | earlier evidence | 6.13 owner batch; the overlay-keyboard policy is unchanged, per the brief |
| Expiry vs transient offline | **PASS** | 440 → login with state kept; offline → no sign-out, no banner, `/me` on reconnect |
| Explicit logout/login | **PASS** (final APK) | `POST /logout 200` → `/login`; no Rora notification, credential or owner left; sign-in → push re-registered, 1 device enabled |
| Different-account switch | **DEPENDENCY HOLD** | needs a second account in a coordinated window (D3) |
| OAuth return | **NOT RUN** | no OAuth credentials available |
| Durable sending | **DEPENDENCY HOLD** on device | each scenario sends to the iPhone account. `reliableActions.js` is unchanged since `f3087c92`; `8c9ddc53` changes notice classification only. Round 1 (§6.14 A1: lost response, refused retry, 429, 401, offline) stands for the queue. The lost-response re-send is in the owner list |
| Notifications: permission deny → grant | **PASS** after fix `de86d8c9` | revoked: Android stops the app; a v2 delivery posts nothing and does not crash; Settings shows the off note + "Open phone settings"; granted again: note gone; flags restored |
| Notifications: real foreground/list/background/killed, warm/cold taps | **DEPENDENCY HOLD** | §8 |
| UI: gesture navigation | **PASS** (final APK) | One UI gestures (Android's gestural overlay + its setting): from a profile, an edge swipe returns to the same conversation (scroll 600 → 599 px from the bottom); another swipe → list; Android routed it to the app (`TYPE_CALLBACK`, not back-to-home). Restored to buttons (mode 0, no overlay) |
| UI: three-button, safe areas | **PASS** | dock gap 54 px with buttons, 21 px with gestures, back to 54 after restore |
| UI: earlier owner items | earlier evidence | Feed comments, photos, dock flash, login, DM grouping, Saved cards, sheets (6.10–6.13); none of their code changed this round except the iMac fixes in §2 |
| Media: photo and file pickers | **PASS** | Rora's chooser panel (Take photo / Choose photos or videos / Choose files); Android Photo Picker and Files picker opened by real taps and cancelled: nothing attached, no note |
| Media: 3 files / 12 MB | **PASS** | as §4 |
| Media: camera | **NOT RUN** | camera permission never asked on this phone; asking would change it (owner) |
| Media: upload retry, protected video Range/seek, teardown | **DEPENDENCY HOLD** / **NOT RUN** | the upload retry sends to the iPhone account (owner window); video Range/seek and teardown were not run this round |
| Share | **PASS** | "Share post" → Rora's sheet → "Share with another app" → Android's share sheet → Back → Rora → Back closes the sheet; nothing sent |
| Moderation | **DEPENDENCY HOLD** | needs a controlled second account or fixture; not inferred from adult UI |
| Calls | **DEPENDENCY HOLD** | two controlled participants (owner) |
| Accessibility: names | **PASS** | WebView accessibility tree: 0 unnamed controls on Feed (199), Messages (16), Verse Hub (28), Overview (16), own profile (34), Settings (17). The Appearance select reads "Theme". The `<select>`'s internal popup is the only nameless node |
| Accessibility: large text (font 1.3) | **PASS** | the WebView follows the system scale (16 px line 20.3 → 26.3); no overflow, no hard-clipped text, dock labels whole, send button in view on every screen |
| Accessibility: display size (density 510) | **PASS** | viewport 338×734; same result |
| Accessibility: reduced motion | **PASS** at launch / **PLATFORM LIMIT** live | with "Remove animations", `prefers-reduced-motion` is true after an app restart (the app has reduced-motion rules in 48 files); a live toggle reaches the WebView only at the next launch |
| Accessibility: contrast | **PASS** | `test:theme-contrast` |
| Accessibility: TalkBack order/actions, menu focus | **NOT RUN** | an interactive TalkBack pass was not done; the names above are the static half |
| Performance | **PASS** | §7 |
| Links: signed-out → login continuation | **PASS** (final APK) | a link while signed out → `/login?session=true&next=%2Fmain%2Fmessages` → sign-in → `/main/messages` |
| Links: warm/cold both hosts, inaccessible, foreign | **PASS** (batch11-x) | both canonical hosts land; a missing profile shows "Profile not found. Retry"; the foreign origin is refused by the OS |
| Links: OS association | **PLATFORM LIMIT** | debug signer: state 1024; repeat on the signed candidate |

## 7. Performance (5 cold, 10 warm, one candidate)

Same source as the final APK (batch11-5, incremental build of the same tree), launcher-style intent,
DevTools attached for the timing. All 15 samples counted, none failed (`launch-summary.txt`,
`launch-samples.json`).

| Metric | Cold median / p90 | Warm median / p90 |
|---|---|---|
| `am start` TotalTime | 963 / 1305 ms | 108 / 122 ms |
| First usable, from the launch command | 4174 / 5129 ms | 245 / 262 ms |
| Web start screen drawn (log) | 1479 / 1882 ms | — |
| Requests in the first 10 s | 38 | 9 |
| JS heap | 10.1 MB | 9.6 MB |
| App PSS after the sample | 258.9 / 278.4 MB | 268.0 / 268.6 MB |

## 8. Deferred to after the server gate (one owner sitting)

The A16 drives a single sitting with `owner-window.mjs`:
- The A16 sends a short `[8B test] ok N` cue before each step.
- The owner only replies E1–E7 on the iPhone and unlocks the phone once.
- Every phone setting is restored even if the sitting stops early.

The script is in the evidence; its dry run opens the DM and finds the controls.

1. Chat open: E1 + E2 back to back around our own read credit (echo fold).
2. Our send with its response lost (durable sending), the iPhone reading it, then E3 (recipient read).
3. Behind the list: E4, then opening the conversation (read credit).
4. Background, process alive: E5's protocol-1 notification, tapped (warm).
5. Process killed (`am kill`): E6's notification, tapped (cold).
6. Background → resume from the launcher: E7 shown and credited.
7. Lock screen: a fixture v2 notification with "show content" on (original), off, on again; Doze in
   the same step; the owner unlocks.

Also after the gate:
- the live v2 matrix (if the cohort is activated);
- D3 same-account (a coordinated window);
- calls;
- camera permission (with the owner);
- a different-account switch;
- repeating the server-touching assertions (sign-in, registration answer, launch request counts) on
  the settled server.

## 9. Server requirements and coordinator questions

1. **Session-expiry contract.** The client keeps the phone's notification state only on HTTP **440**
   (idle expiry, `middlewares/sessionTimeout.js`). It clears on every 401, because lapsed and revoked
   look the same. **Server, please confirm:** 440 is never used for revocation, deletion, restriction
   or a password change. *Recommended:* keep 440-only. A lapse that should keep the enrollment needs a
   documented signal from the server; the client invented none.
2. **Detach race (server, low; found by the round 2 review).**
   - At logout, `mainController.js:885` starts the installation detach without waiting for it.
   - A registration POST already in flight is not recalled by the client's abort. If it reads the
     installation after the detach, `pushRegistrationService.js:221-225` takes the "unattached →
     `attachAccount`" branch and re-attaches the logged-out account.
   - The phone drops those pushes by tag, but the binding and the FCM traffic outlive the logout.

   *Recommended:* await the detach before the logout responds, and refuse an attach whose session has
   ended at write time.
3. **4 vs 3 attachments (C2, server deferred).** The client caps at 3 × 12 MB. The DM route
   (`uploadChat.array("attachments", 4)`) and `/messages/look-into/send` still admit 4, while multer
   takes 3. *Recommended:* align both routes to 3.
4. **Media delivery tickets on unrelated mutations** (19 status polls in a quiet minute, §6.14):
   open.
5. **Push re-registration on every reconnect:** open.
6. **Deploy during this round.** `/health` reported `f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c` at
   08:14Z (earlier rows: `ff126043`). I did not read this as the gate. The deploy time is unknown here.
   The server-touching rows above repeat on the settled server.
7. **v2 activation** (`RORA_PUSH_V2_COHORT`) stays the coordinator's and the owner's call. The A16
   advertises capability 2 and runs on effective protocol 1.

## 10. Hold record: READY_LOCAL_SERVER_HOLD

- **Local full SHA (app):** `581441ad794d5352ad0b453e255b3bcb6b8e130a`, installed (APK `085ba412…cb9f88`).
- **Local head:** the docs commit adding this report, the evidence and the receipt, and dated
  corrections in `mobile-phase-08b-android-device-testing.md`. It changes no app file.
- **Published base:** `f3087c92cec86618667b2a5e07d9c229e74db8f2` (Android).
- **Integrated:** `9987fb333772c477ff0ab84364a81bc1270c62b7` (iOS, already published).
- **Unpushed:** the 21 iMac commits `b1abb978…9987fb33` (on `origin/ios` already), the 5 round 2
  commits (§3, files listed there) and the docs commit.
- **Push:** none this round. **Fetch/merge:** none after pinning `9987fb33`. **Main:** untouched.
- **The 5 round 2 commits are not available to the iMac until the push.**

## 11. Clean-up and device state

| What | State |
|---|---|
| Fixture server | stopped; port 8787 closed on the laptop |
| `adb reverse tcp:8787` | removed |
| DevTools forward | removed |
| Fixture credential, cached identities, shown Rora notifications | none (checked with `run-as` and `dumpsys`) |
| Device files | no `rora-*` left on `/sdcard` |
| Settings | navigation buttons (mode 0, no overlay), font scale 1.0, density 450 (no override), animations default, lock-screen content 1, notifications granted with the original flags |
| Private screenshots | deleted. The keyguard, shade and navigation dumps were read and deleted at once |
| Session | mr.jj signed in; the owner's data kept |

Test traffic recorded in this report:
- No check here sent a message from the A16. The menus used existing rows, and the "Unsend for
  everyone" confirmation was opened and cancelled.
- The draft check typed an unsent `[8B test]` draft and cleared it.
- mr.jj was signed out and in on the A16 only, and v2 used local fixtures.
- No relationship, age or account changed.
- The password was read inside the sign-in process and put into the field through the page, never
  printed or written.

## 12. Fixed, partial, deferred, mismatches

- **Fixed:** the launch-time native clear (regression), races 1–5, Back to the conversation, the DM
  header path, the attachment note, the echo-fold guard, the settings permission state, the unnamed
  controls.
- **Partially fixed:** none.
- **Deferred:** §8 (the owner sitting after the gate), §9 server items.
- **Audit mismatches and harness corrections**, each re-run and recorded:
  - Auth-boundary runs 1–2: DevTools sessions left paused, and status 440 needs a phrase.
  - The sign-in helper waited for `/main/`, while the app lands on `/profile`.
  - Gesture runs 1–3: One UI's setting alone does nothing over adb, and a raw `pushState` leaves the
    router's history index null, so Back rightly minimised.
  - Picker runs 1–2: Rora's panel comes first, and a DevTools click has no user activation.
  - The first accessibility audit used `/messages` and `/`, which redirect.
  - A dock reading taken while the app was in the background was withdrawn.

Evidence: [`phase8b-round2-android-closure-2026-10-03-evidence/`](phase8b-round2-android-closure-2026-10-03-evidence/).
Receipt: [`phase8b-round2-android-closure-2026-10-03-receipt.json`](phase8b-round2-android-closure-2026-10-03-receipt.json).

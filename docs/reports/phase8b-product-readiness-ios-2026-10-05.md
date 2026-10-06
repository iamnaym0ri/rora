# Phase 8B product readiness: iOS track (iMac / iPhone), 2026-10-05

**Recipient:** the central coordinator, through the owner. **Brief:** `Rora-Main-Acceptance-iMac-Claude-2026-10-05.md`
(owner folder, issued 14:52–14:54 Chicago). **Status file:** `docs/mobile/product-readiness/ios-status.json`.
**Evidence:** `phase8b-product-readiness-ios-2026-10-05-evidence/`. **Owner copy:**
`/Users/josh/Downloads/roraDev/2026-10-05-phase8b-main-closure-ios/`. **Living report:** updated in place.

**Track state (2026-10-06 03:23Z): `IOS_PREFLIGHT_READY` on C5.** The iPhone runs **C5 = Android `be3ba72d`** (C4 +
the server's inbox repair `98b15344`; iOS merge `a835b42fb66d14f1b943d2123ce10130244c438d`, non-docs identical), installed
03:21:33Z and Release-archived; account 28, binding active. iMac automation is paused for Android's W-A; the iMac leads
W-I on the owner's START W-I. Not `MAIN_IOS_READY` until W-I, W-S and W-M are done.

## 1. Orientation (fresh session, 20:1xZ)

| Item | Found |
| --- | --- |
| Worktree / branch | `/Users/josh/Projects/rora-ios-p8b`, `ios/phase-8b-device-testing`, clean, = origin at `698541d3` |
| Build helper | `rora-frontend/ios/rora-build.sh` is in `698541d335a5f715cb8fa8445f2dd7423f58ccbc` (parent `5124908a` is docs on `04ffe41f`) |
| Installed on the iPhone | **mcb1 = B `6397f654`**: devicectl lists `com.rorasocial.app` 1.0.0 (1) in bundle container `1192F6F8-…`, the container of the 18:53:39Z reinstall; CoreDevice's stash of the last install hashes App `95de7b7f…`, NSE `f270e560…` (= mcb1). Not re-derived from Git |
| Peers at start | Android `7e7765cd` (docs over `a8bda457`); server `38a910cf` (docs over S-next `6b88d0c3`); no status files on any branch |

## 2. iOS-native repairs: D4b, D4c, D5 and the text-size signal (`01a5e36c`, published)

`01a5e36cef4535410e2dc644b318985490c42183`, iOS-native files and the iOS fixture runner only; usable for C1.

| Defect | Was | Now |
| --- | --- | --- |
| **D4b** revocation vs adoption across processes | the extension deleted the credential, then marked `revoked`; an app adoption landing between them left `revoked` beside the new credential, and the next sweep wiped it (≥ 60 s without enrichment) | the extension first marks `revoked` with **one keychain update conditional on the boundary generation it read with the credential** (every app adoption/clear writes a new generation, so after one of them nothing is marked), then deletes. The app decides "clear before adopting" from **one** reading (`RoraNotificationStore.mustClear`) |
| **D4c** reissue under the same tag | the delete matched the attachment tag only, so a late `credential_revoked` for the previous credential deleted its reissue | the credential item carries a SHA-256 digest of the credential (never the bearer); the delete matches tag + digest |
| **D5** avatar cap after a full read | the whole avatar body was buffered before the 2 MB check | reads stream (`URLSession.bytes`) and stop at a declared length over the cap or at the first byte past it (avatar 2 MB, details 64 KiB), cancelling the task; an over-cap answer is not used |
| Text-size signal | the native adapter set `text-size-adjust` but told the page nothing | it now dispatches `rora:text-scale`, which Android's shared `platform/textScale.js` listens for |

Items an earlier build wrote (no generation label, no digest) are left alone by a revocation (the push itself stays
minimal); the next adoption writes both. Privacy fences, the generic fallback, the account-tag checks and r5 are
unchanged.

**Proof** (all in `01a5e36c` except the simulator probe, which is evidence tooling):

| Check | Result |
| --- | --- |
| `Tests/NotificationStoreRaces` (new): the store's own code for the app and the extension on two threads, an in-memory keychain with SecItem's matching, a scheduler that runs **every interleaving** of their keychain calls | 13/13 over 25,733 schedules: account change, same-tag reissue, earlier build's items, pre-boundary credential, logout, sweep and two simultaneous revocations all end correctly. The **previous algorithm** under the same runner reproduces D4b (revoked beside B) and D4c (reissue deleted) |
| `Tests/BoundedReadFixtures` (new): the real reader through URLSession against a loopback HTTP server | 16/16: 256 MB declared → stops at the headers (384 KiB sent, 2 ms); 256 MB undeclared → stops past 2 MB (4.9 MiB sent, 0.35 s); exactly 2 MB read whole; 2 MB + 1 refused; 8 MB of details stops past 64 KiB; a 302 is not followed; peak memory +23 MiB (previous whole-body read of 64 MB: +113 MiB) |
| Real keychain: the shipping store file in an iOS 26.3 Simulator (securityd), `evidence/tooling/keychain-probe/` | 18/18 semantics (label and digest matching, conditional generation update, pre-boundary and earlier-build items). **Three processes racing 9,000 conditional increments: 3,584 won = the final generation, none lost**, i.e. a true cross-process compare-and-swap |
| Fixtures / suites | NotificationPlanFixtures 148/148 (floor 131 → 148: adoption decision table, digest); `test:mobile` 151/151 |
| Xcode | Debug `BUILD SUCCEEDED` from the clean tree at `01a5e36c`, identity OK (`evidence/builds.json`) |

Device proof still owed: an enriched push with a picture on a build carrying D5 (W-I step 1), and the W-S replacement
path (§4c of the scripts) that exercises D4b/D4c live.

## 3. C0 on the iPhone (`mcc0n1`, installed 22:06:44Z)

Android published **C0 `32b75fb0`** (interim: S-next + `a8bda457` + iOS `04ffe41f`/`698541d3`, "usable for iPhone
testing"). It changes no iOS-native file; the merge with `01a5e36c` is clean: **`939c501a`** (tree `87130ad1…`),
published. At the merge: legal bindings 306, 0 mismatched; `test:mobile` 158/158; `test:account-state` 150/150.

| Build | Result |
| --- | --- |
| `mcc0n1` Debug | identity OK; App `6f198797…`, NSE `dea4ed70…`, `index.html` `901cca49…`, web manifest 159 files `f61decd2…`; installed in place 22:06:44Z (container `99B93672-…`, data kept), launched 22:06:49Z: account 28, `/push/badge` 2 (messages 0, inbox 2), `notifications: 2` |
| Release archive of `939c501a` | ARCHIVE SUCCEEDED, identity OK, 0 debug dylibs, App `fa8e740b…`, NSE `518ca27f…`, same web manifest as Debug. Apple Development: build proof, not distribution |

iMac-alone checks on `mcc0n1` (Web Inspector DOM-driven, settings through the accessibility-audit session, no owner,
nothing sent or written; `evidence/device/c0-mcc0n1-results.json`):

| Check | Result |
| --- | --- |
| Text size, native + shared hook | **PASS.** XXXL live: inline 135 %, a 16 px probe draws 21.59 px, `data-rora-text-scale="1.35"`, set by one `rora:text-scale` event ~2 s after the change. AX3 live: 200 %, probe 32 px, marker `2`. Cold launch at AX3: 200 % and marker `2` on the fresh document (FCP 247 ms). Back to default: inline cleared, marker removed. No horizontal page overflow anywhere |
| Larger-text clipping (shared CSS) | **Open, Android A-4.** 135 %: profile "Subaccounts 50", "Connections" deck tab. 200 %: Verse Hub tabs Joined/Library/Owned/Create; profile "Subaccounts 50", "Verse posts 36", Connections/Friends deck tabs, "iamnaym0ri's verses"; Settings rail "Platform Intelligence", "Connected Accounts", "Sessions & Password". "Edit profile" fixed (a8bda457). Feed, Messages, Overview clean |
| Reduce Motion | **PASS on C0** (B failed): the profile sheet opens with `main-reduced-motion-fade` 0.16 s, no transform/transition, and closes with a 0.16 s fade; with Reduce Motion off the default rise (0.32 s, transform) is unchanged |
| Inbox v2 (read-only GET, no action) | 11 rows; **one** DM row `dm:2` "@mr.jj" with actor and protected picture, `unreadCount 0`, label "0", status read; counts activity 2 / messages 0 / count 2 = `/push/badge` 2 (messages 0 + inbox 2). C0 still renders the legacy inbox UI (C11) |
| DM history after the participant profile | **FAIL as on B (Android A-3):** 80 rows at scrollTop 500 → header "hack3r" → `/profile/mr.jj` → Back → 40 rows at scrollTop 0. Android's fix `ac14f0e0` is on its head, not in C0 |
| Settings restored | DYNAMIC_TYPE 0.2727 (Large), REDUCE_MOTION false |

## 3a. Owner request: older DM history loads by itself (`8af46d8b`, for Android)

The owner asked this track directly (~22:25Z) to replace the "Load older messages" button with automatic pagination
and to point the change out so Android carries it to both phones. Shared Messages code is Android's, so the change
is a single commit on top of Android's head `7c71eb67`, on its own branch **`ios/dm-auto-older` = `8af46d8b`**, named in
the commit message and in `ios-status.json` (`sharedChangesForAndroid`) for Android to merge into C1. The iOS branch
does not carry it.

- Within about a screen of the top (max(480 px, the view's height)) the next older page is asked for by itself, one
  at a time, while the server says there is more; never while the view is held after opening, a profile round trip or
  the previous page (the reader's own scroll ends that hold). Opening a conversation never loads older history.
- The page lands above the reader without moving what they read: the message in view is put back before paint and
  held while the page's pictures decode, only when it actually moved (no double scroll where the browser anchors).
- The button's place: a note floating over the list ("Loading older messages…", polite status). A failed page no
  longer replaces the whole conversation with "Failed to load conversation.": the messages stay, the note offers
  Try again, and scrolling alone does not retry.
- Proof (`evidence/auto-older-history-tests.md`): contracts 6/6; `test:account-state` 192/192; `test:mobile` 156/156;
  Playwright 7/7 in Chromium and 7/7 in WebKit; with the landing step disabled WebKit fails (the reader jumps 41
  messages) and Chromium passes by native anchoring. Real iPhone (T1, §3b): 80 rows in 926 ms with the message being
  read still at −5 px, then page by page to the start (131) and nothing asked after.
- Not changed: the inbox's own "Load more" footer (inbox items, not messages) and `components/MessageView.jsx` (no
  importers).

## 3b. Test build T1 on the iPhone: Android head + auto-loading + iOS native (installed 22:45:38Z)

T1 = local merge `14f76140` (tree `993bce14…`) of `8af46d8b` and `01a5e36c`; App `9610c7f9…`, NSE `edd4eaeb…`, web
manifest `5d6293b0…`. A test build of Android's not-yet-ready head, not a candidate; it replaces `mcc0n1` on the phone
until C1 (`evidence/device/t1-autoolder-results.json`).

| Check (iMac alone, DOM-driven) | Result |
| --- | --- |
| Auto-loading older history | **PASS** (above) |
| DM history after the participant profile (Android `ac14f0e0`) | **PASS on WebKit**: 131 rows, scrollTop 2500, message 16 at −181 px, identical after profile → Back (C0: 40 rows at 0) |
| Phone menu (owner decisions in Android `7c71eb67`) | Close, Settings, Verse Settings, Take the tour, Send feedback, Report a bug, Cancel: **no Create on Main, no Log out** |
| Inbox v2 UI (Android `b864faaa`), read-only | 11 rows = API; **one** DM row "hack3r · @mr.jj · No new messages" with its picture; no "Someone"; unread counts identical before and after opening (loading read nothing). No action taken (server flagged a fresh-token read-all retry defect) |
| Command Panel launcher (Android `bc1d372e`) | "Open Verse Command Panel" opens on a pointer-free click (the activation VoiceOver sends); Exit Verse → `/main/verses`. Real VoiceOver in W-M |
| Larger text at 200 % | unchanged from C0 (Verse Hub tabs, profile stats and deck tabs, Settings rail): Android's CSS fixes are not on `7c71eb67` yet |

Owner decisions relayed to Android (its commits `53803f26`, `7c71eb67`): Main has no tweets or posts (members post by
making a Verse), and Log out left the phone menu (Settings keeps it). The scripts (`w-sessions-iphone.md`) follow:
W-M M1 now checks that no Main post entry exists; W-S logs out through Settings.

## 3c. C4 installed on the iPhone (22:53:06Z) — installed-candidate receipt

Android published C1–C4 between 22:24Z and 22:48Z, each integration-ready; **C4 `21c6ba73`** = C3 + the owner's
auto-loading (`8af46d8b`), and carries iOS `01a5e36c`, the inbox v2 client with the server's retry finding fixed
(`d9f954a1`), the history round trip, the launcher click, the owner decisions, one text scale with clipping and
Reduce Motion fixes (`20480424`), and Android's Back-in-Verse fix. iOS consumed it as soon as it was marked ready:

| Step | Result |
| --- | --- |
| Merge | `7e0b1ca7` (tree `ffbd3382…`), clean; non-docs files identical to C4; legal bindings 306/0; `test:mobile` 168/168 (C4's 165 + the 3 iOS Swift suites); `test:account-state` 195/195 |
| Debug build + install | identity OK; App `864a5968…`, NSE `dea4ed70…` (native unchanged since `01a5e36c`), `index.html` `bec1e8de…`, web manifest 159 files `84cc740b…`; in place 22:53:06Z (container `6C819119-…`), launched 22:53:07Z: account 28, `/push/badge` 2, `notifications: 2` |
| Release archive | ARCHIVE SUCCEEDED, identity OK, 0 debug dylibs; App `a347da17…`, NSE `9ce931ad…`; same web manifest as the installed build. Apple Development: build proof, not distribution |

Checks on C4 (iMac alone; `evidence/device/c4-installed-results.json`):

| Journey | Result |
| --- | --- |
| Older DM history loads by itself | **PASS**: nothing asked on open; 80 rows in 920 ms with message 194 unmoved; 120 → 131 to the start; nothing asked after |
| History after the participant profile | **PASS**: 131 rows, message 16 at −181 px, scrollTop 2500, identical after Back |
| Phone menu | **PASS**: no Create on Main, no Log out (owner decisions) |
| Inbox v2 (read-only) | **PASS**: 11 rows; one DM row "hack3r · @mr.jj · No new messages" with picture; no "Someone"; counts unchanged by opening |
| Command Panel launcher | **PASS** (pointer-free click opens it; Exit Verse → `/main/feed`) |
| Text size | **PASS**: one scale, no stacking (body 16 → 21.6 → 32 px, profile name 28.98 → 39.12 → 57.96 px); live 135 %/200 %, cold 200 % (FCP 240 ms), back to default unmarked |
| Larger-text clipping | **PASS**: Feed, Messages, Overview, Profile, Settings clean at 135 % and 200 %, no horizontal overflow; two Verse Hub card descriptions are clamped at every size, 100 % included (design) |
| Reduce Motion | **PASS** profile sheet and inbox overlay (fades, no slide); comments sheet not located by the probe → W-M visual |
| Block / Unblock (28 → 54 `rora`) | **PASS**: "Block rora" → relation `block`, "You blocked @rora." + Unblock; "Unblock rora" → relation none (restored 23:00Z). Report submission waits for the server (W-M) |

## 4. Physical windows: scripts ready, not reserved

`evidence/w-sessions-iphone.md` holds runnable W-I / W-S / W-M scripts drafted from the owner-session notes with the
brief's corrections applied: no account change/read during the re-alert wait; nothing identifying behind hidden previews
(the picture is owner decision U3); loading the inbox reads nothing; no fallback described as live without a validated
condition; offline = Airplane Mode with Wi-Fi verified off; first-alert sound settings checked before judging; and
probes that never call the native binding check (it forgets the open-conversation key).

W-S correction: the server's own code moves a binding (`transferOnce`) only when its named session ended **without** a
detach; website end-session, logout and password change all detach. A genuine still-existing-binding replacement through
normal UI therefore needs the server to end exactly the iPhone's session in the store (the state of an expired session;
the idle timeout is 30 days), followed by an ordinary sign-in as mr.jj on the iPhone (scripts §4a–4f). If the server
cannot do that, it is a precise dependency for the coordinator, not something a logout can stand in for.

## 5. Shared findings (owner: Android) and dependencies

| Id | Finding | State |
| --- | --- | --- |
| I-1 / A-3 | DM history lost returning from the participant profile | **fixed in C4, PASS on the iPhone** |
| I-2 / A-4 | larger-text clipping at 135/200 % | **fixed in C4, PASS on the iPhone** |
| I-3 / A-4 | sheets under Reduce Motion | **C4: profile sheet and inbox overlay PASS**; comments sheet visual in W-M |
| I-4 / A-4 | Command Panel launcher without click activation | **fixed in C4 (pointer-free click PASS)**; real VoiceOver in W-M |
| I-5 / A-1 | inbox identity/grouping | **C4 read-only PASS** (one named DM row with picture); 1/2/10 counts, swipes and explicit actions need W-I/W-M traffic |
| I-6 | owner: no "Load older" button | **in C4 (`8af46d8b`), PASS on the iPhone** |
| U1 | cold tap with the scene-based delegate | W-I step 7; iOS-owned repair if it fails |

Dependencies (all that remains for Main on this track): the coordinator/owner's reservation of W-I, W-S and W-M with the
owner present; for W-S §4a the server ending exactly the named iPhone session in its session store (no detach), at the
window's "go".

## 6. Next runnable work

1. **Owner windows (the remaining Main acceptance):** W-I (~45 min, owner + A16 cues), W-S (~25 min, owner + server
   for §4a), W-M sections (owner; VoiceOver, pickers/camera, call, playback/export, keyboard, Report with the server).
   Scripts: `evidence/w-sessions-iphone.md`. They run on C4 as installed (inspectable Debug).
2. Keep consuming: a C5 marked integration-ready gets the same merge/build/install/archive/checks; docs-only commits
   do not.
3. Stage 3 inventory is prepared (`evidence/verse-inventory-iphone.md`); no V work before the coordinator opens it.

## 7. Fixtures and restoration

| Fixture | Created | Restored |
| --- | --- | --- |
| Block relation 28 → 54 (`rora`; not friends) | 23:00:4xZ through the profile UI | Unblock 23:00:5xZ; relation none verified by `GET /rora/main/settings/blocks/relation/54` |
| Text size, Reduce Motion | held through the accessibility-audit session during checks | released each time; DYNAMIC_TYPE 0.2727, REDUCE_MOTION false |

No message, post or inbox action. Entering `myarchive` records the account's own Verse activity, as in I-0.
Owner: discard the unsent "Shared from Rora" compose in iOS Mail (from 18:39:45Z).

## 8. Coordinated physical acceptance — iPhone preflight (2026-10-06 02:26Z–02:42Z)

Runbook: `Rora-Main-Physical-Acceptance-Runbook-2026-10-05.md`. iMac alone, read-only apart from the items marked;
evidence `evidence/device/preflight-results.json`.

| Check | Result |
| --- | --- |
| Source | C4 `21c6ba73` = iOS merge `7e0b1ca7` for every non-docs file (also against the iOS tip) |
| Installed | `com.rorasocial.app` 1.0.0 (1) in container `6C819119-…` = the C4 install of 22:53:06Z; CoreDevice's stash of the last install = App `864a5968…`, NSE `dea4ed70…`, index `bec1e8de…`; the installed copy re-verified (codesign, team, IDs, entitlements, web manifest `84cc740b…`) |
| Archive | `c4-release-7e0b1ca7` re-verified: App `a347da17…`, NSE `9ce931ad…`, codesign OK, 0 debug dylibs, same web manifest; Apple Development (not distribution) |
| Device | iOS 27.0, Developer Mode, DDI, paired, tunnel connected |
| App state | account 28; native binding check **active** (618 ms); capabilities protocol 2; permission granted; 0 delivered; badge 2 (messages 0, inbox 2); `dm:2` unread 0; online (API 314–831 ms); Large text, Reduce Motion off |
| Leftovers | no unresolved send, empty tap journal, no harness in the build; one 9 h-old DM draft for 28 left untouched |
| Reduce Motion, Feed comments (C4 carry-over, done now while no window was active) | **PASS**: 0.16 s fade, no transform, closes at once; default keeps its 0.28 s rise |
| W-I probes | Q1, Q2, Q7, thread-cue counter validated read-only; inbox-UI probe made to wait for rows |
| Scripts | `evidence/w-sessions-iphone.md` v2 (runbook-corrected): W-I `WI1` 24 numbered cues incl. 1/2/9+, warm/cold taps, suppression, real 10-minute re-alert, hidden previews, read elsewhere/here, inbox actions and real swipes, offline with draft survival, selective enrichment failure; W-S iPhone actions for both server-led cases; W-M iPhone segment |

**Observation for the server (not reproduced, not claimed as a defect):** between 02:34:46Z and ~02:36:40Z three
openings of the iPhone's inbox stayed on the loading skeleton; the traced `GET /rora/main/inbox/v2?filter=all&limit=50`
went unanswered until the client's 12 s timeout while a parallel unread-count answered in 944 ms. The app's retry at
~02:37Z took 1.15 s and 12/12 sampled list requests at 02:38Z took 1.04–1.25 s. No deployment (health `4a2f0b54`), no
limiter on the route, HTTP/2 via Cloudflare. Server: please check that route's latency for account 28 in that window.

### 8a. C5 consumed (03:19Z–03:23Z)

The server's Step 0 (03:01Z) reproduced and fixed C4 inbox snapshot races (`98b15344`, shared JS on exact C4) and
deployed backend `256b58db`. Android published **C5 `be3ba72d`** = C4 + `98b15344` at 03:18Z (integration-ready); a
bounded watcher picked it up at 03:19Z.

| Step | Result |
| --- | --- |
| Inputs | C5's non-docs tree = C4 + exactly `98b15344`'s files (inbox hook/overlay, MainShell, tests, legal fingerprint); no native change |
| Merge | `a835b42f`, clean, non-docs identical to C5; legal bindings 306/0; `test:mobile` 168/168; `test:account-state` 207/207 |
| Debug build + install | identity OK; App `2ec973ae…`, NSE `dea4ed70…`, web manifest `5ea81425…`; in place 03:21:33Z (container `B16B54FB-…`) |
| Release archive | ARCHIVE SUCCEEDED, identity OK, 0 debug dylibs; App `bd7d2eb9…`, NSE `1d07a135…`; same web manifest |
| Phone state | account 28; binding check **active** (579 ms); protocol 2; permission granted; 0 delivered; badge 2; `dm:2` unread 0; no pending send or tap |
| Repaired inbox, read-only | 11 rows = API, one named DM row with picture, no "Someone"; opening reads nothing (unread 2 → 2) |
| Menu | no Create on Main, no Log out (Settings keeps it) |

Evidence: `evidence/device/c5-preflight-results.json`. Matching source: C5 on both phones (A16 pr-8 per Android 03:18Z).

## 9. Deployment-control addendum (2026-10-06 ~07:05Z) — iOS compliance

Read `Rora-Deployment-Control-and-C5-Test-Continuation-2026-10-06.md`. From now on the iOS track **does not push**
`ios/phase-8b-device-testing` (or any branch) until the server's `DEPLOYMENT_CONTROL_READY` covers it: the branch has no
`git.deploymentEnabled: false` in `rora-frontend/vercel.json` (and no landing/waitlist configs), so a report-only push can
start a Vercel build. Reports are committed locally and copied to the owner folder; one coherent handoff later.

- State at 07:0xZ: local branch = origin (nothing unpushed; last pushed receipt `6d86117028c61fec2c0081079e3363d514ff69bd`
  as the addendum records); the iPhone still runs C5 (container `B16B54FB-…`); API health ok, `256b58db`.
- For the server's trigger map: the iOS track's push events on 5 October (local reflog of the remote refs):
  18 on `ios/phase-8b-device-testing` between 01:37 and 21:42 Chicago (06:37Z–02:42Z) and 1 on `ios/dm-auto-older`
  (17:42 Chicago, 22:42Z), all before Vercel's 02:56:33Z rejection; 2 more after it (03:09Z, 03:23Z). Whether each started a
  preview build is for the server to read from Vercel; GitHub statuses are not readable from here without credentials.
- W-I plan: the website read-elsewhere step is deferred (`WEBSITE_CASE_PENDING`); read-here covers the new-run-after-read
  case; everything else proceeds on C5. Owner: plug the iPhone into the iMac by cable before START W-I (it is reachable
  over the network tunnel, but not over USB, which Web Inspector and the settings session need).


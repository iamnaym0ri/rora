# Phase 8B round 3: Android convergence and device tests (laptop, Galaxy A16), 2026-10-03

**Status: LIVING REPORT, checkpoint 3 (21:10Z).** Protocol 2 is adopted on the A16 and owner window A
(E1–E8, protocol 2) has run: 6 of its scenarios PASS on real deliveries, 2 are not yet proven (behind the
list; lock-screen presentation). It found a regression of mine: since `0fa65a78`, Android Back did nothing
once the Feed had mounted. Fixed in `9cecb964`, verified on the phone. iOS `8d23fc8b` and server
`1410cd82` are merged (`e7110885`). Next: window A2 (the two unproven scenarios plus a recorded cold tap),
window B (D3), the live v2 matrix, then C. This is not Phase 8B completion or store readiness.

Statuses: PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT.

| | |
|---|---|
| Machine | Owner's Windows laptop, `C:\Users\Joshua\projects\rora-android-testing`, branch `android/phase8b-device-testing` |
| Published head | this checkpoint's docs commit, on `e71108855bdee25e3c9766343537e25f64e64045` (merge of iOS `8d23fc8b`, which carries server `main` `1410cd82`), on `9cecb9647af57263a11767ba820787116819d6df` (the Back fix). Previously `dda95eb7` |
| Installed on the A16 | app source `9cecb964` (the Android app's inputs are identical at `e7110885`: no file under `rora-frontend/src`, `rora-frontend/android` or `shared/` differs), APK `4e2266953c7387260fdeb9ef37b3cb2f95e0707976d68b4b36e071ee1a4765f5`, 25,024,626 bytes, laptop debug signer `2883ac87…1556`, 1.0.0 (2), installed 20:57:40Z, data kept; packaged web assets 159 files, digest `3427ec72…e766`, identical to the synced copy (`build-provenance-r3-backfix.json`) |
| Backend live | `1410cd823eba4f122e25d484f572913b05d0d8d1` (server `main`: a ban hides the account's content; the containment writer; backend only) |
| Contract | r5, `41dc583d`, sha256 `041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a` |
| Effective push | **protocol 2** for accounts 28 and 30 since 19:11:45Z (server). A16 adopted at 20:12:10.834Z: the registration answered protocol 2 with the display paths, native stored the credential, binding `active` at 20:12Z, 20:14:44Z, 20:42:39Z, 21:04:13Z and 21:04:40Z (`v2-adoption-a16.json`); installation `65115cdb…`, tag `916cd437…`, account 30; no `adb reverse`, no fixture |

## 1. Publication and integration (A)

| When (UTC) | Step | Result |
|---|---|---|
| ~17:17 | Published the held round 2 history | `f3087c92..bd1fb050`, fast-forward, no force |
| ~17:20 | Merged server `main` `2fa5ec78` (r5, server round 2) | `86e7a2c9`; `release.json` merged clean; 306/306 bindings |
| ~17:55 | Merged iOS round 2 `aa874722` (`09a12ea2` native, `cf0a90fb` badge) | `ab145383`; one badge module (§4) |
| ~18:20 | Merged iOS `9e133280` (iOS r5 `379ebb70`, five shared accessibility fixes) | `ac701f1d`; no conflicts |
| ~18:37 | Merged the laptop's accessibility lane `a11y/round3-shared` | `3b61948b` (reviewed first, §5) |
| ~19:04 | Merged iOS `0ae76bf2` (iOS r5-ready, server `68b6bd6f`, the iPhone's generic-card fix) and server `main` `5fe27cc3` | `3ef72386`, `b56eb442` |
| ~21:02 | Merged iOS `8d23fc8b` (its merge of `dda95eb7`, server `main` `1410cd82`, the iPhone checkpoint 3 receipt, an iOS-native binding-clear fix) | `e7110885`; backend, iOS-native, one iOS test runner and docs only; legal 306/306; `test:mobile` 145 pass, 1 skipped; `test:account-state` 53/53 |

Every publish was a fast-forward of `android/phase8b-device-testing`. `main` was never touched.

## 2. r5 on Android (B)

**Shared JS** (`e4c2ac3e`): boundary reasons are r5's (`logout`, `account_change`, `restricted`,
`account_missing`, `session_ended`, `session_start`). A 401 or 440 ends the web session only: native is
asked for the binding status and only `revoked` clears. A launch never clears (another account signing in
where the state is recorded as someone else's is an account replacement and clears). Signed out after a
session end, each foreground asks again (15 s cooldown). The badge applies an answer only for the account on
screen; a confirmed registration refreshes the iPhone badge (the iMac's D2). A shell without the binding
method falls back to r4 and clears.

**Android native** (`2e8545e5`): `notificationBindingStatus()` (4 s request, answers within 4.5 s), the
pinned `bindingPath`, revoked cleared natively before the answer and only for the binding asked about, and
`DisplayCookieGuard`.

**Cookie finding (measured, new):** Capacitor 8.5.2 installs a process-wide CookieHandler even with
CapacitorCookies disabled, so the renderer's display, avatar and binding requests carried the WebView's
cookies and wrote response cookies into its jar: 4 of 4 requests before (`cookies-before-581441ad.json`),
0 of 5 after. The server already ignores the session on those routes; this is the client half.

| Check | Status | Evidence |
|---|---|---|
| Unit: reconciler, binding check, badge | PASS | `test:mobile` 143 pass, 1 skipped (iOS Swift fixtures), 0 fail; `test:account-state` 52/52 |
| Native r5 table on the phone (none, r4 store, wrong path, active, expired, invalid, 429, 503, unrecognised, 7 s timeout at 4.0 s, revoked cleared before answering, tag change) | PASS | `r5-native-suite-run2.json`; repeated on `b56eb442`: identical (`r5-native-suite-b56eb442.json`) |
| Process death mid-enrichment vs force-stop | PASS / OS behaviour recorded | SIGKILL from the app's uid: generic post kept, job finished in a new process. Force-stop: the OS removes the notification |
| End to end (401 kept, signed-out re-check revoked cleared, 440 kept, same-account sign-in kept) | PASS | `r5-auth-boundary-end-to-end.json` |
| Round 2 native suites | PASS | 66/68 keys identical; 2 fixture logs with the same requests in another order (`native-regression-r5a.json`; same on `b56eb442`) |
| Live registration | capability 2, protocol 1 | `r5-live-registration.json` (17:49:30Z) |
| Server verification of the r5 records | PASS (server) | server round 3 report §4 |

Harness faults, re-run and recorded: r5 run 1 started 0 s after a cold launch (the launch registration
dropped the fixture credential) and used `am kill`, which a running expedited job survives.

## 3. Messages refresh correctness (C)

A review of the refresh path found the round 2 echo guard held only at the unit level. **Audit mismatch:**
round 2 reported "INSERT/DELETE never folded" (`ownReadEcho.test.mjs`), but a Main doorbell has no kind: a
new message, an edit, a delete and a read mark all ring the same content-free `messages.thread.changed`,
and the adapter hands every one over as an UPDATE. Fixes (`069128c3`):

- the echo fold stands only when the read's answer says the mark moved (`changed: true`); otherwise a
  folded doorbell is reread in full. The server does not return `changed` yet, so each of our own reads
  costs one full reread for now (§8);
- an older full load no longer takes away rows a newer since load brought, nor moves the cursor back
  (`threadLoadOrder.js`); older pages never move the cursor;
- our own send no longer jumps the since cursor (Main and Look Into);
- a conversation opened while the stream is open gets one since load after its opening load (the realtime
  client resyncs newly accepted topics); verified with DevTools logpoints on the phone;
- Look Into: hidden conversations are marked and reread once when shown; a late answer cannot replace or
  reopen another conversation;
- `coalescedRuns`: a throwing run still lets its trailing run happen.

| Check | Status | Evidence |
|---|---|---|
| Unit (ownReadEcho +5, coalescedRuns +1, threadLoadOrder 4) | PASS | `test:mobile` |
| Open path on the phone (one since load, no second full load; empty group: one reread) | PASS | `device-checks-visual-a11y-messages.json` |
| Two-phone echo/new message/delete scenarios (E1–E4) | DEPENDENCY HOLD | owner window |

## 4. Badge module (B)

The iMac's `badgeSync.js` (ordering: an older answer never overwrites a newer total) and the laptop's
`badgeRefresh.js` (cooldown and forced read refresh, boundary, r5 `account`, nothing asked while signed out)
are one module, `badgeSync.js`, with one caller (`notificationBridge.refreshBadge`). Both regression sets
kept (9 + 5 cases); each guard was removed in turn and at least one test failed. Android makes no badge call.

## 5. Accessibility (shared UI)

Sources: the iPhone's static review (25 findings, 6 high) and a laptop audit. Fixed by the iMac: message
actions reachable (`ea39f47c`), count names (`68597c92`), login errors (`4b217d52`), dock counts
(`e3c89459`), view switches (`42119801`), generic card (`c3743048`). Fixed by the laptop: unnamed controls
(round 2 `581441ad`), the message menu's focus and Android Back, delete confirmations, Verse chat rows that
were one big button (`3b61948b` lane), remaining count names (`345d7978`), sheets and dialogs joining the
shared modal contract (`0fa65a78`), Settings descriptions/errors/status/names (`11c8554b`).

| Check on the A16 | Status | Evidence |
|---|---|---|
| Visually unchanged: DM thread, long-press menu, Feed, Feed comments sheet open, Settings | PASS (0 differing pixels each, same steps) | `device-checks-visual-a11y-messages.json` |
| Android Back closes the message menu (before: left the conversation) | PASS | same |
| Android Back with no layer open (thread → list, Feed, history) | **FAIL on `0fa65a78`…`dda95eb7`, PASS on `9cecb964`** | §6.2; `back-fix-device-check-9cecb964.json` |
| Keyboard/assistive path: focus reveals the trigger, Enter opens with focus on Reply, Escape returns focus | PASS | same |
| Feed comments sheet is a named dialog; focus in, app behind inert, Back returns focus | PASS | same |
| Generic card like/comment act (like request failed at DevTools: no server change) | PASS | `a11y-generic-card-probe.json` |
| Touch long press moves focus into the menu | NOT a fix: focus stays on the page; no visible effect | recorded |
| Real TalkBack navigation and VoiceOver operability | NOT RUN | needs an interactive pass (owner-assisted or a dedicated TalkBack session) |

## 6. Owner window A: E1–E8 on protocol 2 (20:37–20:48Z)

Script `scripts/owner-window-r3v2.mjs` (the protocol-1 script adapted to v2 expectations; the protocol-1
script and its dry run stay as history), rerun from step 3 as `scripts/owner-window-r3v2b.mjs` after a
harness fault. The A16 (mr.jj, account 30) paced the window in the DM with the owner's iPhone account
(iamnaym0ri, 28); the owner replied on the iPhone; the iMac sent nothing. Only real deliveries count: no
fixture credential, fixture server or debug delivery; the phone's binding was never cleared. Notification
titles and names are redacted in the evidence. Build `b56eb442` (installed APK `00ef5950…`).

### 6.1 Results

| Step | Scenario | Status | Evidence (UTC) |
|---|---|---|---|
| 1 | Chat open: E1 and E2 back to back | PASS | E1 (message 184) shown 20:40:08.916Z, E2 (185) 2.98 s later; read credited 20:40:11.854Z; no notification while the conversation was on screen |
| 2 | Own send with its response lost, then E3 | PASS, with an open defect | The send's response was cut after the server's 201 (DevTools, `ConnectionReset`). One copy on the server and one on screen at the end; the retry checked the operation (20:40:17.927Z) and settled the row; E3 (187) shown 20:40:26.245Z. **Defect (§6.3):** for about 2.2 s the conversation showed the cue twice |
| 3 | Behind the list: E4 with the list on screen, then open | **NOT PROVEN** | Run 1: harness fault (the list check matched the A16's own cue "… reply E4"; an unread preview reads "1 new message", never the word). Run 2: Back did not leave the conversation (§6.2), so G4 (193) arrived with the conversation on screen: credited at 20:43:04.447Z and no notification, which is right for that state but not the scenario. Rerun in A2 |
| 4 | Warm tap (process alive) | PASS | G5 notification 20:43:36.953Z: named "… sent you 1 new message", event 1793, count 1, `VISIBILITY_PRIVATE`, alerting; tapped 20:43:43.957Z, the DM in 3.75 s, same process; notification removed |
| 5 | Cold tap after real process death | PASS (timing only) | `am kill` (process gone); G6's push started the process; notification 20:44:17.693Z, event 1795; tapped, the DM in 6.53 s, new process 29131; notification removed. Not yet recorded frame by frame (A2) |
| 6 | Launcher resume | PASS | G7 notification 20:44:56.993Z, event 1797; resumed from the launcher, the DM in 1.70 s; read credited; notification removed |
| 7a | Doze: delivery in forced deep idle | PASS | Deep idle forced at 20:45:15.851Z with the keyguard up; G8's notification posted 20:46:52.750Z while still IDLE, event 1799, named; the enrichment re-post was quiet (`onlyAlertOnce`); Doze released (ACTIVE) |
| 7b | Lock-screen presentation, previews on and off | **NOT PROVEN** | The A16's lock screen uses One UI's "icons only" style (`system lockscreen_minimizing_notification=1`), which shows no notification text; and the keyguard reader matched text from its start, which a card never has (it starts with the sender's name). Both fixed in A2's script |
| — | Grouping (v2): two replies, one conversation notification | PASS | E4 and E5 (190, 191) in one notification, count 2, "… sent you 2 new messages", event 1789 |

Message ids (thread 2): E1 184, E2 185, E3 187, E4 190, E5 191, G4 193, G5 195, G6 197, G7 199. G8's id
was not captured: the id query after unlock returned nothing. The server can correlate it from event 1799.
Test messages sent from the A16: 8 "[8B test] ok N" cues (3 in run 1, 5 in run 2), one copy each,
including the deliberate lost-response retry. Settings were restored after both runs: lock-screen content
on (1), Doze ACTIVE, no `adb reverse`, DevTools forward removed.

### 6.2 Regression found by the window and fixed: Android Back (`0fa65a78` → `9cecb964`)

**What happened.** `0fa65a78` (sheets and dialogs join the modal contract) made the Feed's phone comments
sheet a dialog, with `role="dialog"` and `aria-modal="true"` on it whether open or closed. The sheet stays
mounted, hidden, while closed, and is portalled to the shell root. Android's hardware Back first closes the
newest registered layer. Failing that, it calls `escapeTopModal()`, which sends Escape to the last
`aria-modal` element in the document. Once the Feed had mounted, that was a closed comments sheet, which
ignored it, and Back did nothing at all: not thread → list, not history, not leaving the app. In run 1
(20:40Z) Back still worked; in run 2 (20:42Z) it did not.

**Audit mismatch.** §5's checks of `0fa65a78` on the phone passed (sheet open: named dialog, focus,
Back closes it), but none pressed Back with *no* layer open after the Feed had mounted. That is the gap the
regression went through.

**Fix (`9cecb964`).** The sheet is a dialog only while it is open. `escapeTopModal` addresses the topmost
dialog that is actually showing: connected, rendered and visible (`checkVisibility`, with a computed-style
fallback for older WebViews), and not inert. The modal contract makes everything outside the open dialog's
layer inert, so an inert dialog is a lower one. With nothing showing it reports nothing, and Back goes on to
history. Tests: two new `escapeTopModal` cases (both fail on the previous version, checked) and a source
contract that keeps the sheet's dialog marks conditional on open. `FeedSection.jsx`'s legal binding was
re-recorded from its staged blob (`5f72def1…` → `7fb11367…`; 306/306 verified). `test:mobile` 145 pass,
1 skipped (the iOS Swift fixtures, which need `swiftc`); `test:account-state` 53/53.

| Check on the A16 (`9cecb964`, WebView Chrome 153) | Status |
|---|---|
| Real Back in the open DM: the list, app still in front; no `aria-modal` element anywhere | PASS |
| Feed with nothing open: 0 `aria-modal` elements (was one per post); comments open: one showing dialog, "Comments"; Back closes it and stays on the Feed | PASS |
| Fallback still works: an unregistered showing dialog receives Escape from Back; a hidden one later in the document is passed over; the screen behind does not move | PASS |
| A2 script dry run in the owner flow: DM → Back → list (row read) → DM | PASS |

Evidence: `back-fix-device-check-9cecb964.json`, `scripts/back-check.mjs`. iPhone: not affected (Capacitor's
`backButton` event is Android-only, and a hidden sheet is outside VoiceOver's tree), but C must carry the fix.

### 6.3 Open defect: a transient duplicate while a lost send recovers (minor)

Timeline (step 2): the send POST at 20:40:15.585Z had its response cut. The doorbell reread at 16.546Z
brought the server's copy while the client still held its pending row, so from 16.669Z the conversation
showed the cue twice: pending and sent. The retry's operation check at 17.927Z settled the pending row
into the server's, and from 18.823Z one copy showed. The window was about 2.2 s, dominated by the first
retry delay (1.5 s, `SEND_RETRY_DELAYS_MS`). The server never had two.

The client cannot fold the two safely today. The server's rows do not carry the send's operation key,
and matching by text could swallow a genuinely identical message sent from another device, which the
coordinator ruled out. Options, in order of preference:

1. **Server, additive:** return the operation key on the sender's own rows, and the client folds exactly
   and at once.
2. **Client:** when a reread shows a new own message while a send's outcome is unknown, check that
   operation immediately instead of waiting out the backoff. This is exact, by id, and shrinks the window
   to one round trip.

Not changed in this pass (the reliable-send path; coordinator's call), DEFERRED.

### 6.4 Next windows

1. **A2 (Android, about 6 minutes; the owner replies H4, H5, H6 on the iPhone and unlocks the A16 once):**
   step 3 rerun (now with Back working, and the row checked as read after Back), a cold tap recorded frame
   by frame (the owner's rule: a tap lands straight in the DM), and the lock-screen presentation with One
   UI's "Details" style set for the check, previews on / off / on, every setting restored
   (`owner-window-r3a2.mjs`, dry run PASS at 21:04:40Z).
2. **B, same-account D3** (server plan `d3-same-account-window.md`): both phones as mr.jj, website
   iamnaym0ri sends `[8B test] D3-a`; the A16 signs out; D3-b; accounts restored; UTC and ids recorded for
   the server's correlation.
3. **The live v2 matrix** (contract §10) on both phones, then the platform matrices.

## 7. Convergence and signing (F)

- The iPhone runs `ee95cb76`, whose shared source is identical to `dda95eb7` (its receipt). Since then the
  shared source has changed once: `9cecb964` (the Back fix: `backStack.js`, `FeedSection.jsx`, tests,
  `release.json`). The iMac must merge `e7110885` or later; the iPhone's behaviour does not change (the
  fix is Android-path only), but C needs one shared tree.
- C is not proposed yet: A2, B and the v2 matrix may still change shared code. It will be proposed as the
  first commit after them that both sides build, with the iMac's acknowledgement.
- Android version code **4** is reserved by the server and set through `RORA_APP_BUILD` at build time, so no
  source edit is needed in C.

## 8. For the coordinator

1. Server: please return the computed `changed` in `POST /messages/threads/:id/read` (additive). It restores
   the echo-fold saving with no client change.
2. Server: the thread "newer than" cursor compares `created_at` only; an insertion-order cursor would close
   the stamped-earlier-stored-later gap.
3. Server: when another account signs in on a phone whose previous account's session merely ended, both
   bindings share the token, so the phone keeps receiving the previous account's pushes (Android drops v2
   by tag; v1 shows generic copy). Server's call.
4. Activation: done by the server at 19:11:45Z for 28 and 30; the A16 adopted protocol 2 at 20:12:10.834Z
   (§ header). Not to be disabled.
5. Server or client (§6.3): a lost send's response shows a duplicate for about 2.2 s. Preferred: return
   the send's operation key on the sender's own rows (additive). Alternative: the client checks the
   operation as soon as a reread shows a new own message. Coordinator's call; not changed.
6. Correlation request: G8 (event 1799, posted on the A16 at 20:46:52.750Z, during forced deep idle) has no
   recorded message id here.

## 9. Device state

Fixture server stopped and `adb reverse` removed after every run; no fixture credential, cached identity
or Rora notification left; private screenshots, keyguard and shade dumps and the sign-in helper's
screenshot deleted; no `rora-*` file on the phone; settings as the owner had them (buttons navigation, font
1.0, lock-screen content on (1), lock-screen style icons only (1), Doze ACTIVE); mr.jj signed in;
notification binding `active` (21:04:40Z). Sent from the A16 this round: the 8 window-A cues (§6.1). One
Feed like request was attempted earlier and failed at DevTools; the Back check opened and closed a post's
comments without changing anything.

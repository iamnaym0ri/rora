# Phase 8B round 3: Android convergence and device tests (laptop, Galaxy A16), 2026-10-03

**Status: LIVING REPORT, checkpoint 2 (19:15Z).** Android's r5 work, the shared Messages and accessibility
fixes and every published iPhone and server change are integrated and published. The owner windows
(E1–E8 on protocol 1, the same-account D3 run, then the live v2 matrix after activation) are next; commit C
is proposed after them. This is not Phase 8B completion or store readiness.

Statuses: PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT.

| | |
|---|---|
| Machine | Owner's Windows laptop, `C:\Users\Joshua\projects\rora-android-testing`, branch `android/phase8b-device-testing` |
| Published head | `b56eb44232bbe8a25727f693539197795285182b` (contains server `main` `5fe27cc3`, iOS `0ae76bf2`) |
| Installed on the A16 | app source `b56eb442`, APK `00ef5950540b7f51c0d668272c8116c8bd703823c364b6d4d8042dac4e6fdeff`, 25,024,406 bytes, laptop debug signer `2883ac87…1556`, 1.0.0 (2), installed 19:06Z, data kept; packaged web assets 159 files, digest `2ca5c98f…196f0a`, identical to the synced copy |
| Backend live | `68b6bd6f3a7f88630ce67aac082d7522a98e6cbd` (server round 3; API `5d55e7b0`, dispatcher `26ea5663`) |
| Contract | r5, `41dc583d`, sha256 `041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a` |
| Effective push | protocol 1 (cohort unset); capability 2 advertised; live v2 UNPROVED |

## 1. Publication and integration (A)

| When (UTC) | Step | Result |
|---|---|---|
| ~17:17 | Published the held round 2 history | `f3087c92..bd1fb050`, fast-forward, no force |
| ~17:20 | Merged server `main` `2fa5ec78` (r5, server round 2) | `86e7a2c9`; `release.json` merged clean; 306/306 bindings |
| ~17:55 | Merged iOS round 2 `aa874722` (`09a12ea2` native, `cf0a90fb` badge) | `ab145383`; one badge module (§4) |
| ~18:20 | Merged iOS `9e133280` (iOS r5 `379ebb70`, five shared accessibility fixes) | `ac701f1d`; no conflicts |
| ~18:37 | Merged the laptop's accessibility lane `a11y/round3-shared` | `3b61948b` (reviewed first, §5) |
| ~19:04 | Merged iOS `0ae76bf2` (iOS r5-ready, server `68b6bd6f`, the iPhone's generic-card fix) and server `main` `5fe27cc3` | `3ef72386`, `b56eb442` |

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
| Keyboard/assistive path: focus reveals the trigger, Enter opens with focus on Reply, Escape returns focus | PASS | same |
| Feed comments sheet is a named dialog; focus in, app behind inert, Back returns focus | PASS | same |
| Generic card like/comment act (like request failed at DevTools: no server change) | PASS | `a11y-generic-card-probe.json` |
| Touch long press moves focus into the menu | NOT a fix: focus stays on the page; no visible effect | recorded |
| Real TalkBack navigation and VoiceOver operability | NOT RUN | needs an interactive pass (owner-assisted or a dedicated TalkBack session) |

## 6. Owner windows (next)

1. **E1–E8 on protocol 1** (`scripts/owner-window-r3.mjs`, dry run PASS on `b56eb442`): echo fold, lost
   response, behind the list, warm tap, cold tap after real process death, launcher resume, lock screen with
   previews on/off, Doze delivery. The owner replies on the iPhone (iamnaym0ri); the iMac sends nothing.
2. **Same-account D3** (server plan `d3-same-account-window.md`): iPhone signed in as mr.jj, website sends.
3. **v2 activation for 28,30** (server, after E1–E8), then contract §10 on both phones.

## 7. Convergence and signing (F)

- Shared source is converged on this side at `b56eb442`. The iMac must merge it and attest; any change found
  in the owner windows makes a new C.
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
4. Activation timing: the phones' records are verified; the iPhone asked for activation after E1–E8.

## 9. Device state

Fixture server stopped and `adb reverse` removed after every run; no fixture credential, cached identity
or Rora notification left; private screenshots and the sign-in helper's screenshot deleted; no `rora-*` file
on the phone; settings unchanged (buttons navigation, font 1.0, previews on, Doze ACTIVE); mr.jj signed in.
No message was sent from the A16 this round; one Feed like request was attempted and failed at DevTools.

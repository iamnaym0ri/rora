# Phase 8B round 3: iPhone convergence and device tests (iMac), 2026-10-03

**Recipient:** the central coordinator, through the owner. **Brief:**
`Rora-Phase-8B-Round-3-iMac-Brief-2026-10-03.md` (owner folder), relaying `8B-R2-SERVER-READY`.
**Evidence:** `phase8b-round3-ios-convergence-and-device-tests-2026-10-03-evidence/`
(`r5-ready.json`, `ledger.md`, `receipt.json`). **Status: living report**; the sections marked
*pending* fill in as the owner session and the v2 activation happen.

## Outcome (first page)

**Status: v2 active and adopted on the iPhone; window A done (Android-led); D3 in progress; real NSE proof and the v2 matrix next.**

| | Commit (full SHA) | Status |
| --- | --- | --- |
| Round 2 held work published | `aa874722522ac23010549164e982311649d06f71` (`09a12ea2`, `cf0a90fb`, report) | Pushed 17:37:38Z, fast-forward |
| Merge Android round 2 | `1adba98a2474115368292b6e9cf4b7963bde7930` | Pushed |
| Merge main (server round 2, contract r5) | `402d3d8329d85872cd93e9aa962c2b63c205c07c` | Pushed |
| **iOS native r5** | `379ebb70ed6b8e1b6655c07bf07190be69546d55` | Pushed |
| Merge Android r5 shared JS | `5a67ed43a6136d6b98b7244a3d0d33869e1ebe28` | Pushed |
| Shared accessibility fixes (5 commits) | merge `9e133280c465f044d506bde97414992471d9c2d6` | Pushed 18:15:15Z |
| `8B-R3-IOS-R5-READY` record | `080eba185da109a95380b3eee12876fe1afa4ef1` (docs) | Pushed 18:20:57Z |
| Fallback Feed cards' Like/Comment | `c374304803bd2058ba16f7dbcdfccf2ace663dc9` | Pushed |
| Merge Android `ac701f1d`, main `68b6bd6f` | `e2a67c0097810b89978842eefb64cd50dc221fc3` | Pushed 18:41:36Z |
| Merge Android `dda95eb7` (shared a11y batch), main `1410cd82` (live) | `ee95cb766cc9b096ed1b80c26a13640f0c961bdb` | Pushed 20:20:31Z; **clean candidate installed 20:20:15Z** |
| Checkpoint 3 readiness receipt | `105dc7d0` (docs) | Pushed |
| Native review fixes (revoked state, late-clear sweeps, badge fence, hard 4 s) | `8d23fc8b8d7c4a6d0790a70fbc8d33f121aa721d` | Pushed 20:26:49Z |
| Merge Android `0bfdd776` (Back fix, conversation-opening fixes) | `36adbe981dcc7348d1e3896fd402637a47669ad3` | **Branch head**, pushed 00:14:08Z (Oct 4); built, install held for D3 |

**Proven on the iPhone this round (harness builds unless stated; tiers in §2):**
- **D1 closed** on the integrated shared JS: a cold start keeps the shade, the boundary and
  the icon; a 440 and a 401 session end each call the native binding check and never clear.
- **D2 closed:** the icon takes the server total 9 s after a cold start, with no second
  foreground.
- **r5 native:** `notificationBindingStatus()` (`none`, production `credential_invalid` →
  `unknown`, r4-shaped call → `unknown` without a request), the tag-change clear, the exact eleven
  r5 categories, badge answers for another account dropped.
- Parity: Back from a DM's profile returns to the same conversation and position; warm and cold
  links on both hosts; `/p/:token` opens the browser fallback; a draft survives process death;
  inline unsend confirmation is visible and cancellable; the comments sheet sits above the dock.
- Launch on the integrated source: cold first content median **2.37 s** (2.16–2.72), start
  screen 272–300 ms; warm 382 ms. Idle profile: 8 requests in 3 min, no media-delivery polling.

**Not yet proven:** real v2 delivery through the extension (`DEPENDENCY HOLD`: cohort unset,
effective protocol 1), the owner-physical checks (§7), D3 same-account, calls.

**Corrections to the brief's starting state:**
1. The installed app at session start was **not** the clean `cf0a90fb`: a pre-session run at
   17:14:36Z had installed a harness build of the same source (§2.1). Replaced this round.
2. The SSH key for GitHub was locked (passphrase, empty agent). The owner unlocked it at 17:36:52Z.

## 1. Source and branch state

| Item | Value |
| --- | --- |
| Worktree | `/Users/josh/Projects/rora-ios-p8b`, branch `ios/phase-8b-device-testing`; other worktrees untouched |
| Branch head | `e2a67c0097810b89978842eefb64cd50dc221fc3` (pushed, no force at any point) |
| Contains | Android `ac701f1d` (round 2 + r5 shared JS `e4c2ac3e` + `069128c3`); main `68b6bd6f` (deployed `f41efaf8` + server round 3 race/media commits) |
| Shared source vs Android `ac701f1d` | identical except `RendererFamilies.jsx` and `FeedSection.jsx` (`c3743048`, flagged) |
| Contract | r5, `41dc583d89027331ebcd1c4d12a6bac27ebd1791`, file sha256 `041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a` |
| Live backend | `f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c` (`GET /health`, 18:20:03Z) |
| Effective protocol | 1 (registration answers `protocol: 1`; observed dropping a staged credential at 17:57:16Z) |
| Legal bindings | 306, verified after every merge and edit |
| Tests at head | `test:mobile` 144/144 (Swift fixtures run, 112 decisions inside one test), `test:account-state` 41/41 |

## 2. Builds and artifacts

### 2.1 Installed at session start (correction)

The pre-session "reconnect" run (17:14:23–17:14:41Z) rebuilt the app with the round 2
`SceneDelegate.probe.swift` harness overlay and installed it in place (container `96DC4702`).
Its web bundle equals the `cf0a90fb` archive's (159 files); only the app binary carried the
harness (`App` `c137d29d…`). It answered harness commands at 17:15–17:16Z. So the clean
`cf0a90fb` was no longer on the phone when this round began.

### 2.2 This round's builds (all Debug, Apple Development, team `9W8CN9V8NR`, data kept)

| Build | Source | Harness | Installed (UTC) | Used for |
| --- | --- | --- | --- | --- |
| r3a | `379ebb70` | yes | 17:51:06 | categories, D2 reproduction, native T1–T8 |
| r3b | `5a67ed43` | yes | 18:02:46 | D1/D2 closure, badge account check |
| r3c | `9e133280` | yes | 18:16:19 | accessibility DOM/visual checks |
| **r3c-clean** | **`9e133280`** | **no** | **18:18:29** | **`8B-R3-IOS-R5-READY` record** |
| r3c2 | `080eba18` (= `9e133280` app) | yes | 18:22:07 | parity, links, draft, launch, idle traffic |
| r3d | `e2a67c00` | yes | 18:42:20 | fallback-card fix |

The harness (a debug-only command mailbox) lives outside Git and is applied at build time only
(`probe.patch`); every build script restores and byte-compares `SceneDelegate.swift` afterwards.

**r3c-clean** (`9e133280`): `App` `2c7d304c2b74d2865ca3ebdbb04daa9dcabc6d69f0cb793121081ad23736c0c8`,
`App.debug.dylib` `3a964db19c35ad9608d5708b04c603dd396f733aa221217d3b5553e573fb5fdd`, extension
`ebcc6cdfab204dd894f64cbb99d21873cda8573f647b2a38b5deeccb5166fd75` / dylib
`2d0ff0088e5f1453247f974ecb6627550b74289d3e2fd0f229f0e317c42da3a2`, `index.html`
`718b1124a6fb90459ea1fa1f83921f9a0db75245c11a8ac86bc6bf5dab80cb20`, web manifest
`4602cde5a0577d69d19601d7faf922629d3a1f41c4177cc591e19b1854a9c5e4` (159 files). Diagnostic
strings 0; fixture strings 0; `codesign --verify --deep --strict` OK; extension embedded;
`PrivacyInfo.xcprivacy` and `RoraIcon.png` present; app entitlements aps development,
associated domains for both hosts, communication notifications, the two keychain groups;
extension keychain group only; filtering entitlement absent in both profiles.

**Web manifest definition (round 3):** sha256 over the `LC_ALL=C`-sorted lines
`<sha256>  <path relative to App.app/public>`. Round 2's `2396060d…` used a formula that was not
recorded, so the two are not comparable; under this definition the `cf0a90fb` archive is
`24441d14…`.

**Origins in the bundle:** network origins are `api.rorasocial.com`, `rorasocial.com` and
`app.rorasocial.com`. `rora.local`, `rora.invalid`, `media.invalid`, `reader.local` and
`http://localhost` are URL-parsing bases or the router's fallback, unchanged since `cf0a90fb`;
`127.0.0.1` is the WebRTC adapter's SDP template.

## 3. Native r5 (B), commit `379ebb70`

**What was built:**
- `RoraDevice.notificationBindingStatus()` in the app (not the extension): one GET of the
  stored `bindingPath` with the stored credential, on an ephemeral session with no cookie store
  and no cache, 4 s. `200 active` → `active`; `401 credential_expired` → `expired`;
  `401 credential_revoked` → `revoked`, after a native clear; no credential → `none`; anything
  else → `unknown`. The answer is applied only if the stored credential and the boundary
  generation are unchanged since the request began; otherwise it reads `unknown`, so a late
  answer cannot clear the next account's binding. The credential never crosses the bridge.
- `setNotificationCredential` takes `bindingPath` (optional: an r4 page omits it and the check
  answers `unknown`) and pins the three display routes exactly, as Android does. A credential
  with a different attachment tag first clears everything the stored binding showed, in the same
  main-queue turn as the adoption (no plugin call can run between them).
- Extension: the r5 minimal fallback also covers **no credential** (never stored, dropped,
  cleared, or unreadable before the first unlock) and **404**. Every non-enriched outcome uses
  the count-free category; enriched content takes the category of the details' current unread.
- Categories renamed to the server's ids: `rora.conversation.n1` … `.n9`, `.n9plus`, plus
  `rora.conversation`.

**Decision on "before the first unlock":** r5 lists "no credential" among the minimal cases and
the brief says not to broaden any path to get an alert out. An unreadable keychain cannot
authorize the payload's count, badge or sound, so it is minimal. Consequence: a message arriving
after a reboot and before the first unlock shows "Rora / You have new messages" silently.

**Extension state table** and the Swift fixtures (112 decisions inside one test, including the
contract's Appendix A payloads, the binding answer table and a credential stored by an r4 build):
see `r5-ready.json` `extensionStateTable`.

**Device results (r3a, harness):**

| # | Check | UTC | Result |
| --- | --- | --- | --- |
| C1 | Registered categories read back | 17:51:30 | **PASS**: exactly the eleven r5 ids |
| T1 | Binding check, nothing stored | 17:56:15 | **PASS** `none`, 5 ms |
| T2/T3 | Made-up `rpd1` credential; production answers `401 credential_invalid` (re-confirmed with the same bearer, `Cache-Control: private, no-store`) | 17:56:26 | **PASS** `unknown`, 425 ms, nothing cleared |
| — | Foreground registration answers protocol 1 → JS drops the credential | 17:57:16 | **PASS** (r5 §3) |
| T5 | Adopt tag T2 over stored T1 | 17:57:40 | **PASS**: delivered v1 + v2 removed, icon 2 → 0, boundary 21 → 24 |
| T6 | Same-tag re-adoptions | 17:58:31 | **PASS**: nothing cleared, one generation per adoption |
| T7 | `bindingPath` `/rora/main/me` | 17:58:31 | **PASS**: rejected |
| T8 | r4-shaped call (no `bindingPath`) | 17:58:31 | **PASS**: accepted; check `unknown` in 3 ms, no request |
| — | `active` / `expired` / `revoked` against a real credential; the revoked-clear fence | — | **DEPENDENCY HOLD** (activation) |

Cleanup: test credential dropped, test notifications removed, icon restored to 2 (17:59:06Z).
The boundary is now `active` (generation 27) instead of `cleared`; harmless under r5 routing.

## 4. D1 and D2 on the integrated shared JS (r3b, `5a67ed43`; same platform code as the head)

`git diff 5a67ed43 9e133280` touches no file under `src/platform`, `Auth.jsx`, `axios.jsx` or
`ios/`; `e2a67c00` adds only Android's Messages fix and the Feed cards.

| Check | UTC | Result |
| --- | --- | --- |
| D2 reproduced on Android round 2 JS (r3a): icon 0 vs server `{badge 2, account 28}` ~65 s after a cold start; a warm foreground sets 2 | 17:51:07–17:55:46 | Reproduced (pre-fix) |
| **D2**: icon forced to 0, cold launch, no foreground | 18:02:47 → 18:02:56 | **PASS**: icon 2 at +9 s (`notificationsRegistered` refresh) |
| **D1 cold start**: delivered v1 notification, app killed, cold launch | 18:03:36 → 18:07:13 | **PASS**: notification kept, boundary 27 unchanged, icon 2, session restored |
| **D1 440** (`window.onSessionTimeout`) | 18:10:01.523 → .635 | **PASS**: only native call `notificationBindingStatus`; no clear; owner record, boundary, 2 delivered and icon kept; login shown |
| **D1 401** (`/me` pointed at a real 401 route; resume refresh) | 18:11:04.027 → .494 | **PASS**: as above |
| Badge answer for another account (`{7, account 30}`) | 18:12:54 | **PASS**: dropped, no `setBadgeCount` |
| Positive control (`{5, account 28}`) | 18:13:28 | applied `setBadgeCount(5)`; real total restored 18:14:11 |
| Late / out-of-order badge answers | — | **PASS (unit)**: Android's `badgeSync.test.mjs` (includes the iPhone's sequence fence); not reproduced on device |

Evidence method: a `sessionStorage` spy on `Capacitor.toNative` (a session end swaps in a new
document, which drops an in-memory spy). The server session itself was never touched.

## 5. Parity on the iPhone (C)

| Area | Status | Evidence |
| --- | --- | --- |
| Back from a DM's profile → same conversation and position (iOS in-app Back) | **PASS** | r3c2 18:23Z: scrolled to 0; back at 37 (bottom 787), no reload |
| Message actions menu placement; destructive confirmation | **PASS** | 18:36Z: menu above the row, clear of the composer; "Confirm delete" + "Cancel" inline; cancelled, message intact |
| Links, warm: app host `/main/feed`, web host `/profile/mr.jj` | **PASS** | 18:24Z |
| Links: foreign origin, `..` traversal | **PASS** (ignored) | 18:24Z |
| Unavailable destination (unknown profile) | **PASS** | "Profile not found. Retry" |
| Links, cold: app host `/main/messages`, web host `/profile/mr.jj` | **PASS** | 18:25Z |
| `/p/:token` | **PASS** (by design) | 43-char token → `Browser.open https://rorasocial.com/p/<token>`, page loaded in 0.8 s, no app route; a malformed token is ignored by the shape check |
| Draft through process death | **PASS** | typed 18:27:16, process killed, restored 18:27:37 in the same DM; cleared after |
| Comments sheet above the dock | **PASS** (open/closed states) | mid-animation frame: owner glance (§7) |
| Feed pictures | card width (376 of 414 pt), as in round 1 | — |
| Fallback Feed cards' Like/Comment | **FIXED** `c3743048`, **PASS** (comment) | 18:43Z: Comment → `/verse/rora-verse/feed`; Like enabled with its count; like toggle NOT RUN (would notify the A16's account) |
| Launch, cold (n=5) | **MEASURED** | native launch → start screen 272–300 ms → first content median 2368 ms (2162–2716) |
| Launch, warm (n=5) | **MEASURED** | `willEnterForeground` → `didBecomeActive` median 382 ms (359–400) |
| Idle traffic, profile, 182 s | **MEASURED** | 8 requests: presence heartbeat 3, inbox unread count 3, messages unread summary 2; no media-delivery polling |
| Login by keyboard; keyboard-open composer; inline errors | *pending (owner session / D3 window)* | — |
| Offline browse/reconnect, offline send, uncertain-response retry, 401/429 refusal | *pending (owner session)* | shared policy unit-tested |
| Real picker 4 → 3, permission, cancel; video seek; export | *pending (owner session)* | — |
| Calls with the A16 | *pending (owner session)* | — |

## 6. Accessibility (the 25 round 2 findings)

A helper reviewed and fixed them in an isolated worktree; the lead reviewed every diff before
merging (`9e133280`). All six serious findings are closed in code:

| Finding | Status |
| --- | --- |
| H1 message actions unreachable for VoiceOver | Fixed `ea39f47c` (no `visibility:hidden`; unseen and untappable, still in the tree); on device the unselected trigger is opacity 0 / pointer-events none / visible, and only the selected row shows it (screenshot) |
| H2/H3 count-only Like/Comments/Share names | Fixed `68597c92` ("Like post, N likes", "N comments, open discussion in this Verse") |
| H4 settings selects; H5 Look Into edit boxes | Already fixed by Android `581441ad` / `e5ee0088` |
| H6 login errors | Fixed `4b217d52` (`role="alert"`, `aria-invalid`, `aria-describedby`) |
| Medium/low | dock and inbox counts kept in names (`e3c89459`; on device "Open inbox, 2 unread"); tab pressed states and DM row names (`42119801`); invalid `aria-selected` removed; others listed in the evidence as not taken (structural or need a design decision) |

**The "count-only comment control opened a Verse":** deliberate routing, not a broken path. On
Reader/Showcase/Atlas/Discovery cards the count opens the work's discussion in its Verse (the
same destination as "Enter"); the comments sheet exists only for photo posts. The name now says
so. A product gap remains for the owner: Collection Atlas has no comment UI and Discovery Loop's
detail shows only a count. A real broken path found nearby (fallback cards' dead Like/Comment)
is fixed (`c3743048`).

VoiceOver behaviour itself is *pending (owner session)*.

## 7. Owner session (*pending*)

Numbered plan as sent to the owner (about 35 minutes, Android passive except where named):
hidden-preview placeholders (Show Previews Never, then restore When Unlocked), VoiceOver,
offline send, real picker, v1 cold tap, calls, comments-sheet glance, D3 same-account with the
server's correlation run before the restore. Results go here.

## 8. Live v2 (*in progress*)

Activated for 28 and 30 at 19:11:45Z (§10) and adopted on the iPhone (`protocol: 2`, binding `active`).
Still to prove on the iPhone, after D3: one real controlled conversation push correlated end to end
(installed hashes, provider receipt, the installation's bearer-only display/avatar fetch, delivered
enriched content, category and badge read back on the phone), then the contract §10 matrix. APNs
acceptance, local notifications and fixtures do not count as that proof.

## 9. Coordinator section

**For Android (integrator):**
- `9e133280` (already merged by Android at `ac701f1d`) and `c3743048` (not yet): shared UI.
  Android is running its own round 3 accessibility pass; reconcile the overlaps there.
- iOS native r5 is complete at `379ebb70`; nothing in shared JS is iOS-forked.

**For the server:** the iPhone writes `session_ref` at its next registration; the D3 same-account
correlation must run before both phones are restored.

**Rollback:** reinstall the round 2 candidate or revert `379ebb70`; an older extension ignores the
`bindingPath` and the new categories are replaced by the old app's registration.

## 10. Checkpoints 3 and 4 (v2 active)

**Coordinator checkpoint 3** (owner packet, read 20:1xZ): v2 was activated for accounts 28 and 30 at
19:11:45Z on both services; live backend `1410cd82` (API `3516256f`, dispatcher `398d59ca`).

**Protocol-2 adoption on the iPhone** (harness build of `ee95cb76`, then the clean build):

| Check | UTC | Result |
| --- | --- | --- |
| Keychain after launch | 20:17:50 | stored credential, tag hash `98f00075`, not expired, boundary active |
| First real binding check | 20:18:00.193 | **`active`**, 645 ms |
| Registration answer | 20:19:11.645 | `{platform: ios, capabilities: {notifications: 2}}` → 200, **`protocol: 2`**, display bundle with `bindingPath` (values not read); same tag re-adopted, nothing cleared |
| Clean candidate `ee95cb76` | 20:20:15 | installed; no harness or fixture strings (receipt `checkpoint3-readiness.json`) |

**Owner window A (E1–E8, Android-led, 20:37–20:48Z) and A2/C2:** the owner replied on the iPhone; the
iMac sent nothing and did not touch the phone. Results are Android's (its checkpoint 4: every E scenario
PASS on real deliveries; two defects found and fixed in shared code, `9cecb964` and
`d6703458`/`69939a05`, merged here at `36adbe98`).

**Independent review of the iOS native r5 code** (helper, read-only) → `8d23fc8b`:
- a binding the extension learns was revoked is now cleared in full by the app (new `revoked` boundary
  state; the sweep and the binding check act on it);
- a dropped credential is no longer "current" during enrichment; torn keychain reads are retried;
- an extension that passes its last check just before a clear deletes its own donation if the final
  check fails, and the app re-sweeps 5 s and 30 s after a clear;
- a badge fence: while no binding is current, a badge the page has not set since the clear goes back to
  0 (stopgap for the server item below);
- details and avatar requests are held to 4 s from start to last byte; redirects are refused;
- fixtures 128 decisions (one test), with a floor of 128 in the runner.

**Server item reported:** v1 pushes to a protocol-2 iPhone carry `aps.badge` without `mutable-content`,
so a v1 push queued before a logout can set the previous account's total on a signed-out iPhone.

**Hidden-preview probe (open finding):** 18:54Z, Show Previews = Never verified on the phone. Only the
count-free item fired while the phone was locked (the others fired while Rora was in front, where a local
notification is not kept), and the owner read iOS's generic "Notification", not Rora's placeholder "You
have new messages". To be re-checked with real v2 pushes (`aps.category` `rora.conversation.nN`) before
any conclusion; the setting was restored to When Unlocked by the owner afterwards.

**Reconnect (00:11Z, Oct 4):** the iPhone is available, wired, tunnel connected, Developer Mode on;
still the clean `ee95cb76`. `36adbe98` is built (harness variant compiled: the first full Xcode build of
`8d23fc8b`); its install waits for the end of D3.

## 11. After the owner windows: re-verify, real NSE proof, the D3 badge question

**Re-verify** (`36adbe98`, Android `0bfdd776` + iOS `8d23fc8b`, installed 00:30:51Z): account 28; a new
binding after D3's sign-ins (tag hash `7f358c0d`), stored and active; live binding check `active`
(00:31:16Z); the eleven r5 categories; Show Previews back to When Unlocked; shade empty. **PASS**.

**Real extension execution** (recorder build `r3g` = the same source plus a debug-only record of what each
push did in the extension; counters and outcomes only; never in a clean build). The owner sent three
messages from the A16 while the iPhone was locked:

| Push | Reached the extension | Server payload | Extension result | Badge |
| --- | --- | --- | --- | --- |
| badge 1 | 00:40:36.288Z (done +3.3 s) | `s:1`, `n:1`, `b:3`, active, sound, `rora.conversation.n1` | details + picture; active, sound, `.n1` | 3 |
| badge 2 | 00:41:16.209Z (+3.2 s) | `s:0`, `n:2`, `b:4`, passive, `.n2` | details + picture; passive, silent, `.n2` | 4 |
| badge 3 | 00:41:56.104Z (+3.1 s) | `s:0`, `n:3`, `b:5`, passive, `.n3` | details + picture; passive, silent, `.n3` | 5 |

The delivered notification read back on the phone: title `hack3r`, body `sent you 3 new messages`,
category `.n3`, badge 5. The owner saw each arrive on the lock screen with the sender's picture, "Rora"
and "You have N new messages" (the category's hidden-preview placeholder with real pushes; the earlier
"Notification" reading was a local-probe artefact). **Real NSE execution: PASS (recorder tier)**;
server correlation of the bearer-only display/avatar requests at 00:40:36–00:41:59Z requested. To repeat
on the clean candidate before C closes.

**Observations for the coordinator:**
- None of the three woke the screen, although the extension left "badge 1" active with sound. That is OS
  behaviour at the phone (a Focus, Silent mode or orientation; the owner was not sure); the first-alert
  sound is re-tested with Focus off and the ringer on.
- With previews hidden, iOS still showed the sender's picture of these communication notifications on
  the lock screen. OS presentation, recorded as observed.

**Read here: PASS** (03:07:10Z): opening the conversation removed its notification and set the icon 5 → 2
(server: messages 0, inbox 2).

**Correction of the correction (2026-10-05, from the coordinator's reconciled server report):** D3's same-account
scope **PASSED**. D3-b (message 214, event 1812) **did reach the iPhone's extension**: the bearer-only display lookup
at 00:22:08.3Z and the avatar at 00:22:09.6Z (both 200) came from the iPhone's NSE. Apple's HTTP response to the
dispatcher timed out, so the server's rows recorded it as undelivered; the push itself arrived. So the badge rise
after D3-b **was** the delivered quiet update, as first read; the "app's own refresh" inference below is withdrawn.
The extra send (215, event 1813) had no NSE activity and was lost. The recorder pushes 1814–1816
(00:40:35/00:41:16/00:41:56Z) correlate with the extension's display/avatar requests; that wait is closed. The
stale-connection repair has live evidence (06:44:20Z Oct 4 accepted first attempt); the recorder later showed that
push reaching the extension at 06:44:21.4Z (Main-closure report). Superseded text kept below for the record.

**The D3 question — corrected 2026-10-04 23:2xZ by the server's delivery rows** (*superseded 2026-10-05, see above*; `phase8b-followup-server-2026-10-03.md` §2.4, §6):
- D3-b (message 214, event 1812, sent 00:22:00.4Z) **never reached Apple for the iPhone**: APNs timeout at
  00:22:16Z, then suppressed `superseded` at 00:22:47Z. The extra send (215, event 1813, 00:22:45.2Z) timed
  out twice (last 00:23:34Z) and was suppressed `message_read` at 00:24:30Z. Cause: the dispatcher's HTTP/2
  connection to Apple had died while idle; fixed and deployed 04:29Z (`e47aa8c4`, `6731bdce`).
- So the badge rise the owner saw after D3-b was **not a push**. The likely source (inference) is the app's
  own authoritative refresh (`GET /push/badge` after a foreground or registration, as `mr.jj`), which
  explains "no banner"; the extra send had no push and no further refresh. My earlier reading above (a
  delivered quiet update) is withdrawn for D3. The quiet-update behaviour itself is proven separately by
  the 00:40–00:42Z recorder run.
- Still needed: the iPhone half of D3-b after the deploy (server §9.1).

**Reconnect after the iMac rebooted** (~03:00Z): `/tmp` (the iMac's tooling) and the SSH agent were lost;
the phone was not affected (still `r3g`, wired, tunnel connected, unlocked). The control link was
re-established at 03:05Z; the owner reloaded the key; everything pushed.

## 12. Privacy

No credential, cookie, push token, device identifier, signed media URL or member content was
recorded. The made-up credentials went only to the binding route (`credential_invalid`) and were
dropped. Local test notifications and the test draft were removed. Badge, owner record and
route were restored after every check.

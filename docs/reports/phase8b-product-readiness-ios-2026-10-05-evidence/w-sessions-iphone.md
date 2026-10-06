# iPhone physical windows — runbook-corrected scripts (iOS track)

Version 2.1, 2026-10-06 ~07:10Z: aligned to the coordinator's `Rora-Main-Physical-Acceptance-Runbook-2026-10-05.md` and
`Rora-Deployment-Control-and-C5-Test-Continuation-2026-10-06.md` (owner folder): browser cases that need the newer
website are deferred and reported as `WEBSITE_CASES_PENDING`; W-A starts on "START W-A — defer website checks".
Supersedes version 1 (git history). Order of the sitting: **W-A (Android leads; iMac paused) → W-I (iMac
leads) → W-S (server leads; iPhone does only the requested local action) → W-M (Android segment → iPhone segment →
shared call/report)**. One controller at a time; the server freezes deployments and correlates read-only.

**Target:** C5 `be3ba72d` as installed on the iPhone 03:21:33Z (iOS merge `a835b42fb66d14f1b943d2123ce10130244c438d`, non-docs
identical; Debug, inspectable; App `2ec973ae…`, NSE `dea4ed70…`, web manifest `5ea81425…`; container `B16B54FB-…`).
Server `256b58db` (or whatever SERVER_PREFLIGHT_READY names). Accounts: iPhone **28 `iamnaym0ri`**, A16 **30 `mr.jj`**
(shown as "hack3r"); DM `dm:2` (thread 2). Cue text: `[8B test] <run> <nn> <word>`, sent by the owner on the A16, one
at a time, only on the iMac's "go".

**Evidence tiers kept apart:** owner sensory observation (sound, wake, what the screen showed); live server correlation
([Srv]: APNs attempt, `s`/`n`, display/avatar requests); extension device log (one line per push); app state through Web
Inspector (DOM/API, not finger taps); harness or fixture results (never relabelled as live).

## 0. Rules for every window

| Tag | Rule |
| --- | --- |
| R1 | **During W-A the iMac does not drive the iPhone, launch/terminate the app, run Web Inspector probes or send/read anything.** The owner operates the iPhone only for Android's numbered cues |
| R2 | One cue at a time: the iMac says "go", the owner sends exactly that text, the iMac records the result before the next "go" |
| R3 | The 10-minute re-alert wait is uninterrupted: no reads, logout, account change, inbox action or test send, nobody opens the conversation anywhere; no iMac probe of the thread; GET-only state probes are not run either (keep the app backgrounded) |
| R4 | Privacy is never relaxed to pass: hidden previews show no name; a picture iOS draws anyway is OS behaviour (owner decision U3), recorded as such |
| R5 | Loading the inbox reads nothing; explicit Read / Read all / Dismiss / Ack are separate actions and are only used in W-I §5 |
| R6 | Offline = Airplane Mode with Wi-Fi verified off (and no Mac Internet Sharing), validated by Q7; never the DVT loss knob. A selectively failed enrichment (latency) and a harness-injected failure are separate cases |
| R7 | Probes have no native side effect: never `RoraDevice.notificationBindingStatus()` except where W-S expects the app itself to run it |
| R8 | Record UTC bounds, controller, installed source/artifact, server source, accounts, fixtures; restore Focus/volume/previews/text size/Reduce Motion/Network Link Conditioner/Airplane/accounts at the end |

## 1. Tools (iMac)

- Probes (`tooling/probes/`, run with `tooling/wi.py "$(cat <probe>)"`; Rora in front, phone unlocked):
  - `wi-q1-state.js` — path, owner account, `/push/badge`, delivered notifications (title/body/`n`/`s`/category).
  - `wi-q2-inbox.js` — inbox v2 rows (the `dm:2` row: unread, label, status, ack, identity, picture), counts, unread
    count, Messages rail, badge. GET only; no token printed.
  - `wi-inbox-ui.js` — opens the iPhone's own inbox overlay, reads rows/tabs, closes it (no action).
  - `wi-q7-net.js` — reached/not reached + latency (validates network faults).
  - `wi-thread-cues.js` — cue cardinality in thread 2 (set `__RUN__`); not during the quiet period.
  - `preflight.js` — full state incl. recovery drafts/submissions and the tap journal (values summarised).
- App control: `xcrun devicectl device process launch [--terminate-existing] --device 2DC98319-C439-5E32-8993-AB992FE43FB9 com.rorasocial.app`;
  terminate for a cold tap: `xcrun devicectl device info processes …` → `xcrun devicectl device process terminate --device … --pid <pid>`.
- Extension log (bounded; start at window start, stop at its end):
  `pymobiledevice3 syslog live --subsystem com.rorasocial.app.notifications --category service --format json -o ~/.cache/rora-ios-tooling/devlog/<run>-nse.ndjson`
  plus the broad `~/.cache/rora-ios-tooling/devlog.sh start <run>` / `stop`.
- Settings the iMac can hold without touching the phone: `pymobiledevice3 developer accessibility settings set DYNAMIC_TYPE|REDUCE_MOTION …`
  (released at the end of the process). Previews, Focus, ringer, volume, Airplane Mode and Network Link Conditioner are the owner's.

## 2. W-I — iPhone real notifications and matching inbox (lead: iMac; run label `WI1`; ≈ 60 min)

Contract r5: a run is the incoming messages after the read mark, chained while each comes < 10 min after the previous;
the first of a run is `s:"1"` (sound, active), later ones `s:"0"` (passive, no sound); exactly 10 min starts a new alert.
Locked with previews "When Unlocked": the category placeholder ("You have N new messages", 1–9 then 9+). Unlocked:
title = conversation ("hack3r"), body "sent you N new messages", the sender's picture (communication notification).
Badge = `/push/badge` (messages + inbox), authoritative from the server; the extension re-sets the category from the
current unread count.

**W-I-0 preflight (iMac, owner 2 min).** Android `W_A_DONE` published and its automation stopped; [Srv] collector on
`WI1` with the deployment hold. Close 28's conversation on every other client (website tabs closed). iMac: Q1, Q2 →
B0 = `/push/badge.badge`, U0 = `dm:2.unread` (expect 0; if not, the owner opens the DM on the iPhone once, then closes
it). Start both log captures. Owner reports, then sets: ringer on (no orange), Ringtone and Alerts ≈ 50 %, Focus off,
Attention Aware noted (look away at alert moments), Show Previews global and Rora (expected "When Unlocked"), Rora:
Allow, Lock Screen, Notification Centre, Banners, Sounds, Badges on; Auto-Lock value. iMac routes Rora to `/main/feed`;
owner presses Home, then locks (screen off).

| # | Go (owner on A16) | Owner does | Expected | Evidence |
| --- | --- | --- | --- | --- |
| 1 | `[8B test] WI1 01 first` | nothing, phone locked | **wake + sound**; locked: "Rora · You have 1 new message", no name | owner: sound/wake/text; NSE `dm details, picture` (D5 real enrichment); [Srv] attempt `s:1 n:1`, display + avatar 200 |
| 1b | — | unlock, **do not tap** | unlocked: "hack3r · sent you 1 new message" with the picture | owner |
| 2 | `[8B test] WI1 02 quiet` (≤ 60 s after 1) | lock first | no sound; the same entry now 2; icon badge B0+2 | owner; NSE; [Srv] `s:0 n:2` |
| 2b | — | unlock, open Rora (Feed), wait for "go", then Home | — | iMac: Q1 (delivered 1, badge B0+2), Q2 (`dm:2` unread 2, label "2", identity, picture), `wi-inbox-ui` (one row "2", name, picture) |
| 3 | — | tap the notification (app in background) | **warm tap** lands in the hack3r conversation; entry removed; read | iMac Q1: path thread 2, delivered 0, badge B0; Q2 unread 0 |
| 4 | `[8B test] WI1 03 open` | stay in the conversation | **open-thread suppression**: no banner, no sound; message appears | owner; Q1 delivered 0 |
| 5 | `[8B test] WI1 04 feed` | (iMac first routes Rora to `/main/feed`) | banner + sound (new run after the read) | owner; [Srv] `s:1` |
| 6 | `[8B test] WI1 05 cold` | (iMac terminates Rora first) lock; then unlock and **tap** | quiet (< 10 min after 04): no sound, "2 new messages"; **cold tap** lands in the conversation (settles U1) | owner; Q1 path; Q2 unread 0. Lands elsewhere → U1 confirmed → iOS-native repair (forward `connectionOptions.notificationResponse`) |
| 7 | burst `[8B test] WI1 06 01` … `06 10` (ten quick sends; iMac first routes to Feed; owner Home + lock) | nothing | first sound, rest quiet; locked "You have 9+ new messages"; icon badge B0+10 | owner; NSE ×10; [Srv] |
| 7b | — | unlock **without tapping**, open Rora (Feed), wait, Home, lock | — | iMac Q1, Q2 (`dm:2` unread 10, label "9+", one row, `dupIds 0`), `wi-inbox-ui` (one row "9+", name, picture). **Record the server time of message 10** |
| — | **quiet period** until message 10 + 11:00 (R3) | phone locked, hands off | nothing happens; no probe | clock |
| 8 | `[8B test] WI1 07 again` | nothing, locked | **re-alert: wake + sound** with 11 unread; "9+" | owner; [Srv] `s:1` and the gap ≥ 10 min |
| 9 | `[8B test] WI1 08 hidden` | first: Show Previews → **Never** (note old values); lock; check locked **and** unlocked; then restore previews | quiet (< 10 min after 07); both locked and unlocked show only "Rora · You have 9+ new messages" — never a name; a picture iOS draws anyway = U3 | owner (screenshot optional) |
| 10 | — | **DEFERRED — WEBSITE_CASE_PENDING** (addendum 2026-10-06 §5): read elsewhere needs the newer website; the public site is still C0, which is not substituted | — | recorded pending |
| 10b | — | tap the delivered entry (**read here**) | lands in the conversation; read; badge B0; delivered 0 | Q1, Q2 |
| 11 | `[8B test] WI1 09 after-read` | (iMac first routes to Feed) Home, lock | new run after the read: **sound**, "You have 1 new message"; badge B0+1 | owner; [Srv] `s:1`; Q2 unread 1, same `dm:2` id |
| 12 | — | tap it | read here again: lands in the conversation; badge B0; delivered 0 | Q1, Q2 |
| 13 | `[8B test] WI1 10 inbox` | (iMac routes to Feed; Rora in front) open the inbox | banner; inbox: one row unread 1 | owner; `wi-inbox-ui` |
| 14 | — | **real finger swipes** across the six sections (left, right, at each edge, a diagonal/vertical scroll); tap a tab | sections change in order, no wrap, edge start ignored, vertical scroll keeps the section, tap works | iMac reads the selected tab after each gesture |
| 15 | — | on the `dm:2` row: **Mark read** | unread 0; the requester's watermark moved; badge −1; note whether the delivered entry stays | Q2 before/after; Q1 |
| 16 | `[8B test] WI1 11 dismiss` | open inbox; **Dismiss** the row | row leaves; Q2: unread still 1 (not read) | Q2 |
| 17 | `[8B test] WI1 12 return` | open inbox | the same `dm:2` row returns, unread 2 | Q2, `wi-inbox-ui` |
| 18 | — | **Mark all read** once | everything in the snapshot read, **friend requests stay actionable**; record before/after (read flags cannot be restored by cleanup) | Q2 before/after |
| 19 | — | iMac: Mac Internet Sharing off. Owner: **Airplane Mode on, Wi-Fi off** | Q7 must fail | Q7 |
| 20 | — | open the hack3r conversation; type `[8B test] WI1 13 offline` **without sending**; (iMac terminates and relaunches Rora, still offline); reopen the conversation | **the unsent draft survives** process death (recovery store) | owner + DOM read of the composer |
| 21 | — | press Send while offline | honest pending/failed state, nothing on the A16; note the UI promise | owner; DOM; A16 count 0 |
| 22 | — | Airplane off, Wi-Fi on; retry if needed | sent **once** (A16 shows it once); Q4 cue `13` count 1 | Q7, `wi-thread-cues` |
| 23 | `[8B test] WI1 14 slow` | first: Developer › Network Link Conditioner, a profile with > 4 s latency; iMac Q7 ×3 must show > 4 s; lock | enrichment fails selectively: payload text "Rora · You have N new messages", count-free category; NSE `generic: details unanswered` or `generic: out of time` | Q7 ×3, NSE, owner. Condition not validated → **NOT RUN live** (fixture tier only) |
| 24 | — | NLC off; Q7 < 1 s | restored | Q7 |

Group (after the uninterrupted notification cases, only if the controlled adult 54 is accessible and eligible — asked
once): 54 and 30 each send one message in a group with 28 → one group row, sender summary 2, the group's title (no
sender picture). Otherwise recorded as the exact group-only dependency.

End: Q1/Q2 final, stop captures, restore previews/Focus/volume/NLC/Airplane; publish `W_I_DONE` in ios-status.json
with per-cue results; stop iMac traffic. [Srv] per cue: event id, attempt, accepted time, `s`, `n`, category, level,
`b`, display/avatar status, and confirmation of no other traffic or rollout.

## 3. W-S — exact session end and binding replacement (lead: server; iPhone does only the requested local action)

The iMac records the iPhone side; the owner signs in privately (credentials never in chat or reports).

**Case 1 — named-session revocation.** [Srv] names the iPhone's controlled session (device, created time; ids private).
Owner ends **only** that session through the supported route (website as 28 › Settings › Sessions & Password).
iPhone expected: next request 401 → sign-in screen; the app's own binding check reads `revoked` → native clear (badge 0,
Rora entries removed); a push handed to APNs before the detach shows at most the minimal "Rora · You have new messages";
nothing new after the detach; the A16 unaffected. iMac: Q1 on the sign-in page (owner null), NSE lines, devicectl state.
Restore: owner signs in as 28 → registration 201, binding active (new revision) → Q1, Q2.

**Case 2 — still-existing-binding replacement (owner cue `GO W-S REPLACEMENT`).** Precondition: [Srv] confirmed on live
source that end-session/logout/password change detach and that `transferOnce` needs an ended session whose binding
still exists. At the cue, [Srv] expires/deletes **only** the positively identified iPhone session in the session store
(installation row untouched). iPhone expected: next request 440/401 → sign-in; the app's binding check reads `active`
(nothing cleared: enrollment retained, r5). Then:
1. A16 (30) sends `[8B test] WS2 01 still-bound` to 28 → the iPhone still shows it as 28's (binding never detached).
2. Owner signs in on the iPhone as **mr.jj (30)**, ordinary UI; at the same moment A16 sends `[8B test] WS2 02 in-flight`
   to 28. Expected: registration 201 via `transferOnce` (one revision bump); the app adopts 30's credential under a new tag
   and clears 28's entries first; the in-flight push for 28 never shows 28's name/count/badge on the phone now bound to
   30 (extension `minimal: credential revoked` if it fetched after the move — the D4b/D4c path, conditional mark +
   digest-matched delete).
3. Website as 28 sends `[8B test] WS2 03 to-30` → the iPhone (30) and the A16 (30) both show it enriched (title
   "iamnaym0ri"); A16 (30) sends `[8B test] WS2 04 to-28` → the iPhone shows nothing.
4. Restore: iPhone Settings › Log out (the phone menu has none), sign in as 28, Rora open ≥ 60 s; one cue
   `[8B test] WS2 05 back` → a normal 28 notification; nothing of 30 left. [Srv] final revisions for rows 1 and 2.
If exact identification or the targeted expiry is unavailable, case 2 is reported blocked as stated; never replaced by a
logout.

## 4. W-M — iPhone segment (lead: iMac; after Android's segment), then the shared call/report segment

| Item | Who | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- |
| M1 VoiceOver | owner gestures; iMac DOM at the same time | VoiceOver on (owner); named message actions on a DM message; inbox rows, row actions and the six sections without swiping; Block/Report dialogs and focus; phone menu; Verse Command Panel launcher → Exit Verse | each control announced with its name and operable; focus enters and leaves dialogs; DOM-click proof (C4) carried, not relabelled | owner transcript; DOM |
| M2 Pickers | owner | DM: choose **4 safe images** (e.g. 4 screenshots of Settings › General, nothing personal) → at most 3 staged with the "Up to 3" feedback; cancel a picker; camera deny then allow (Settings toggle); a PDF; HEIC original from Photos (record whether iOS hands JPEG or the HEIC notice shows) | 3 × 12 MiB, 14 MIME; truthful feedback; no personal media uploaded | composer DOM; owner |
| M3 Video and share | owner | a received private video: play, seek, save/export; share › Copy Link / Email | plays/seeks; export works or an honest error; Email hands to Mail; discard only the test Mail drafts (incl. the unsent "Shared from Rora" one) | owner |
| M4 Draft and queue durability | iMac + owner | a typed DM draft survives terminate/relaunch (W-I 20 carries it); a send in flight when the app is killed: record what the UI promised and what arrived | no lost accepted draft; no misleading "sent/queued" | DOM; A16 count |
| M5 Keyboard, back, overlays | owner types; iMac reads `visualViewport` | DM field and comments sheet with the keyboard up; swipe-back from a profile; overlays over the dock | newest message and the field stay above the keyboard; back returns to the right place | DOM |
| M6 Product checks | iMac | no Main composer/Posts entry anywhere; Log out in Settings; older history loads by itself | as C4 (carried) | DOM |
| M7 Reduce Motion comments | iMac | Feed media-tile comments with Reduce Motion | **done in preflight**: 0.16 s fade, no transform (`device/preflight-results.json`) | carried |
| Shared: call | owner both phones | one real call from the DM, both directions of audio, a control (mute), hang up from each side | connect, two-way audio, clean end, no lingering call UI | owner; [Srv] |
| Shared: Report | owner on the iPhone; [Srv] root | Report a controlled profile through the normal UI with an honest `[8B test]` note (no child-safety allegation, no real ban) | case appears for the root moderator, processed, audit under the real operator; phone feedback truthful | owner; [Srv] |

## 5. Restore and close-out (each window)

Previews, Focus, ringer/volume, Attention Aware, Auto-Lock, Network Link Conditioner off, Airplane off + Wi-Fi on (Q7),
VoiceOver off, camera/photos permissions as recorded, iPhone signed in as 28 with an active binding, A16 as 30, website
test session logged out, test Mail drafts discarded. iMac writes UTC end, what changed and what was restored into
ios-status.json and the living report.

# Phase 8B Main closure: Android (laptop, Galaxy A16), 2026-10-05

**To:** the coordinator, through the owner. **Brief:** "Rora Phase 8B — Main closure" (`docs/parking.md`, §8).
**Evidence:** `phase8b-main-closure-android-2026-10-05-evidence/` (compact receipt `receipt.json`).
**Status: LIVING REPORT, checkpoint 2 (18:00Z). `ANDROID_MAIN_BASELINE_PROPOSED`: B = `6397f654`.** Not `READY_MAIN`:
the lost-send device cases, the owner-assisted rows and most of the Main ledger are still open (§8, §9).
Checkpoint 2 adds the camera permission flow (PASS) and the TalkBack decision (owner-assisted, §8.1).

Statuses: PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT. Evidence tiers are named where they differ: *live*
(real server, real app), *harness* (an answer supplied through DevTools before the server), *unit/contract* (node).

## 0. First page

| | |
|---|---|
| Proposed B (build source) | **`6397f654d895604caede416f54693beeedb30b41`**, published 17:42Z (fast-forward from `0dc91c97`, no force) |
| B contains | server S `1941fe5e` (docs tip `62adecf9`, `SERVER_MAIN_CONTRACT_READY`); iOS `e4695790` with its native fix `046d6e5e`; the three required shared fixes; the S-contract feedback; the iMac's shared findings S1–S5 fixed |
| Installed on the A16 | build **mc-b2** = B: APK `3b110eb12bebc07264b537f757981d42aff7c412301fc8652fdd1ce83fdb3183`, 25,027,582 bytes, laptop debug signer `2883ac87…1556`, 1.0.0 (2), installed 17:40:16Z in place, data kept; installed = built; web assets 159 files, digest `2638ee46…8ceb` = synced copy |
| On the A16 now | mr.jj (30), binding `active`, protocol 2, credential stored, no `adb reverse`, no fixture |
| Tests at B | `test:mobile` 148 pass, 1 skipped (iOS Swift fixtures need `swiftc`), 0 fail; `test:account-state` 99/99; legal bindings 306 verified |
| Server finding | **F1:** the phone's Edit of an Aesthetic Verse post cannot load the post: `GET /verses/aesthetic/posts/get` answers 404 for the author's own new post (§7) |
| Smallest owner action | a ~30 min window in which the iPhone (28) may receive `[8B test]` DMs from the A16 (the lost-send device cases); discard any Gmail drafts the mail check left on the A16 (§10) |

**For the iMac (through the coordinator):** merge B `6397f654` (it already contains your `e4695790`), build clean,
Release-archive check, then on the iPhone: the Showcase/Reader/Channel Hub entry (S2: no "Update needed"), the
phone menu's "Create on Main" (S1), a profile's "…" (S3: Block, Report), a mail link (S4: Mail opens through
Capacitor's `WebViewDelegationHandler`; untested on iOS), your own profile's "…" (S5: no "Delete posts"), "Load
older" after opening a long DM, and the edit screens if you can reach a Verse composer.

## 1. Starting state (P0, verified at 06:04Z)

| Item | Found |
|---|---|
| Checkout | `C:\Users\Joshua\projects\rora-android-testing`, `android/phase8b-device-testing` at `0dc91c9789c1ae19ef2646efbc5fe5866cf86870` = origin; app source `69939a05`. Dirty: the owner's `docs/parking*.md`, `.claude/settings.json`, untracked `phase8b-round3-status-and-gap-review-2026-10-04.md` (all preserved, never staged). Second worktree `C:/rw/a11y` (`a11y/round3-shared`, untouched) |
| Remotes | `origin/main` `3b28b1c0` (backend/docs since our merge base; no `rora-frontend` change); iOS `cd402172` (docs only since `0dc91c97`) |
| Installed | `com.rorasocial.app` 1.0.0 (2), base APK `205b2cbbbdcc1fcf6e9cbc1e5444b341656d87cab28583730be59af489c910e8` (= the round 3 receipt), debug signer `2883ac87…1556`, updated 23:38Z Oct 3, mr.jj |
| Device | Galaxy A16 SM-A166U, Android 16 (`BP4A.251205.006.A166USQSADZI2`, SDK 36), WebView 153.0.8010.36; adb 37.0.1 over USB; DevTools forwarded on `localhost:9222` |
| Toolchain | per-user `rora-toolchain`: JDK 21.0.12, Node 24.11.1, SDK/build-tools 36 (system JDK 25 and Node 22 untouched) |

The phone re-enumerated on USB once while the session waited for the owner's answers (about 07:00Z–17:10Z); the
DevTools forward was restored to the same running app at 17:1xZ on the owner's request.

## 2. Integration (reviewed ordinary merges)

| Merge | Reviewed ref | What it brought | Check |
|---|---|---|---|
| `baa6831b` | iOS `cd4021723c9a5b0e8644127f9c3861a5ff88be8c` | docs (tri-track status, D3-b correction) | clean |
| `afab5962` | main `3b28b1c017c3fe642e495f06e8a2be83e5157288` | server follow-up live on `235840be` (backend, portal, docs, `release.json`) | clean; legal 306 |
| `416891e0` | main `62adecf95a53fdb87aa65c1f46442d877aab3b97` (S = `1941fe5e`) | read-position privacy, reviewed moderator decisions, recipe-metadata policy (backend, portal, embed worker, docs, three fingerprints) | clean; legal 306 |
| `c21ee11e` | iOS `e469579077c3ffa8ab89b97f6d1adf6dd5d34e0d` | iOS native `046d6e5e` (binding check refuses redirects; open-conversation key cleared; late sweeps; revoked cleared before adoption), Swift fixture floor 131, iPhone docs | clean; legal 306; both native projects present |

S was integrated from its published receipt (`phase8b-main-closure-server-2026-10-05.md`), which names `1941fe5e` as
the source for B; it is already live, and it changes no app or native source, so the packaged web bytes did not change
by merging it. The coordinator's formal acceptance of S is assumed from that receipt; flag it if not.

## 3. The three required shared-client fixes (A2)

### 3.1 Lost-response duplicate (`444dd18e`)

The window-A defect: the send's answer was cut after the server's 201, the doorbell's reread brought the server's
copy, and the pending row waited out the 1.5 s retry delay (2.2 s of two copies on the A16; one stored message).

- `reliableActions.peek()` asks `/rora/main/actions/main_message/:id` **by the submission's operation ID**, read-only:
  no journal change and no lock, so it can run while the POST still waits for its answer.
- `MessagesSection.reconcileSends()`: when a load (or the stream) shows one of our messages the conversation had not
  shown yet, the started send of that conversation, or one stopped unconfirmed, is asked about. Committed: its row
  settles into the server's copy at once; a waiting retry wakes (the retry checks first, so nothing is posted twice);
  a request still hanging for an answer the server already has is let go; a stopped send finishes its journal.
  **Never by text or time**: two deliberate identical messages stay two.
- A full load keeps a pending or stopped row only while its send is live, so a send that settled while another
  conversation was open no longer leaves its greyed copy beside the server's (found while tracing "navigate away").

Tests: `recovery.test.mjs` peek (lock-free, read-only, account-scoped; unknown stays unknown);
`messagesSendReconcile.test.mjs` (wiring; fails on the previous component). **Device cases: DEPENDENCY HOLD** (§8).

### 3.2 "Load older" (`444dd18e`)

- A since answer's `hasMore` is about **newer** messages; only its `nextSince` is taken (`threadPaging.pagingAfter`).
  Merging it whole hid "Load older" after every opened conversation's echo or resync since load.
- A reread of the conversation on screen asks for as many messages as it shows (server cap 200): a doorbell no longer
  drops the pages "Load older" brought, or the top of a long chat, and its answer stays authoritative for edits and
  deletes in that range. An opening load is one page.
- An older page that lost its cursor to a full load is dropped instead of leaving a gap.

| On the A16 (mc-b1, reads only, the 30–28 DM) | Status |
|---|---|
| Opening load: 40 rows, "Load older" shown | PASS |
| Two since loads after the opening load: "Load older" still shown (the server reproduced it vanishing here) | PASS |
| "Load older": 80 rows, button still right (server: more exist) | PASS |
| 6 s offline, then online: the reconnect's reread asks `limit=80` and keeps all 80 rows (before: 40, older pages dropped) | PASS |
| Delta races with own sends, edits/deletes in the loaded range, page-boundary ties | DEPENDENCY HOLD (needs sends, §8). Boundary ties on the older-page cursor are server-side (`before` compares `created_at` only; noted by the server, not changed) |

Evidence: `runs/older-ro-2026-10-05T1724.json` (the 17:23 run is a harness fault: navigation from inside a Verse).
Tests: `threadPaging.test.mjs` (behaviour with the old merge as a negative control, plus wiring).

### 3.3 Edit-gate feedback (`d4bfc1e3`, then `259685fb` for S)

One classifier, `main/contracts/editOutcome.js`, decided only by the server's markers: visible, held
(`review.status === "in_review"`), refused (422 `content_refused`), failed. Held edits say **"Your edit is in review.
Only you can see it until it's checked."**; held creates say "Your post is in review…"; a refusal keeps the draft
with an actionable line and no Retry, and Save waits until the draft changes. Everything is in the surface's own UI
(no toast). Consumers: the phone composer, the desktop/tablet overlay, Collection Atlas and Discovery Loop, Reader,
Showcase (gated by S). Atlas/Loop pin and feature re-saves now send the stored caption: without it the update stored
an empty caption, which the gate screens as changed text. Main posts are unchanged: a held Main create answers 201 with
no `review` (server note in §7).

| On the A16 (mc-b1, fixture post 3470 on mr.jj, owner-approved) | Tier | Status |
|---|---|---|
| Create through the phone composer: 200 with no `review`; upload 0→100 %, back to the feed | live | PASS |
| Edit through the phone composer: the edit load fails, "Could not load this post for editing." | live | **FAIL (server, F1)** |
| Held answer (200 + `review` in_review): composer shows the in-review line, Done present and focused, Save off; Done → feed | harness answer | PASS |
| Refused answer (422 `content_refused`): composer open, refusal line, no Retry, caption kept; Save off for the same draft, on after a change | harness answer | PASS |
| Held edit hidden from a second viewer | — | DEPENDENCY HOLD (F1, then an owner look) |

The server's own real-stack proofs (31/31 edit gate; 94/94 metadata) cover the server answers themselves.
Tests: `editOutcome.test.mjs` 19/19 (10 fail on the previous consumers).

## 4. Server checkpoint S on the client

- **Read positions:** no client code reads another participant's `lastReadAt` (helper trace, `read-position-trace.md`):
  unread counts, the "Unread messages" marker, read credit and the badge use the account's own `unreadCount`. No
  read-receipt UI exists. **No client change needed.**
- **Recipe metadata:** handled with §3.3 (Showcase create/edit and held creates).
- **Moderator reviewed versions:** portal only; nothing in the app.

## 5. The iMac's shared findings (its report §7), fixed

| # | Finding | Verdict | Fix | On the A16 |
|---|---|---|---|---|
| S2 | Recipe-key mismatch: the app declared families (`editorial_journal`, `gallery_showcase`, `chat_community`); the compiler stores short ids (`reader`, `showcase_wall`, `channel_hub`) | defect, **confirmed on mc-b1**: the Showcase Verse "Artwork" (306) showed "UPDATE NEEDED" | `a7d54da9`: `SUPPORTED_RECIPE_KEYS` declared in the build check and the `X-Rora-Client` caps; creation-retired recipes stay unsupported; no server change (its matcher already takes exact keys). Tests run the real header through the server's own parser | PASS on mc-b2: renders |
| S1 | No "Create on Main" on phones (top chrome hidden; tablet pills only) | defect (Phase 7: reachable from every form factor) | `6397f654`: first item of the phone menu; `MainShell.jsx` legal binding re-recorded `f551c60c…` → `9aad233d…` | PASS: listed first; opens the composer (closed unposted) |
| S3 | Block/Report unreachable from a profile on phones | defect (CSS says the actions move to the sheet; the sheet lacked them) | `ee21aab8`: Block and Report in the profile sheet on every other member's profile; "…" for any signed-in viewer | PASS: friend (iamnaym0ri) Mutuals/Unfriend/Block/Report; non-friend (rora) Mutuals/Block/Report; not tapped |
| S4 | `mailto:` refused ("This link cannot be opened.") | defect | `ee21aab8`: `urlPolicy.mailtoHref` (bounded `mailto:` only); the bridge hands it to the OS through Capacitor; https policy unchanged | PASS: Contact's link and `window.open(mailto:)` open Gmail's compose; the app stays on `/contact`; no notice |
| S5 | "Delete posts" on one's own profile does nothing useful | defect | `ee21aab8`: not offered over the Verse library | PASS: own sheet shows Friends, Account settings |

**Product gap left open (decision):** Main posts can be deleted nowhere in the app now (the old timeline that carried
delete is never shown; the Feed's post menu has no Delete). See §11.

## 6. Builds and registration

| Build | Source | APK (sha256) | Installed | First launch |
|---|---|---|---|---|
| mc-b1 | `259685fb` | `6859dac18ae6d510f1f8549409cb40dbc7a49b12ed667f23bc2a16eb554448ab` (25,027,262 B) | 17:16:17Z | cold `am start` 1,310 ms; registration 200, **protocol 2**, display credential, installation `65115cdb`, tag `3a97871b`; binding `active`; credential stored; notifications on |
| **mc-b2 = B** | `6397f654` | `3b110eb12bebc07264b537f757981d42aff7c412301fc8652fdd1ce83fdb3183` (25,027,582 B) | 17:40:16Z | cold 1,425 ms; registration 200, protocol 2, same installation/tag; binding `active`; credential stored |

Both: release profile (`RORA_APP_BUILD=2`; code 4 untouched), laptop debug signer, clean tree under `rora-frontend` and
`shared`, private-data-plane bundle assertion 0 findings, legal gate in the Vite config, Firebase
`project-4a46ffd6-fff3-469e-8c0`. Provenance: `build-provenance-mc-b1.json`, `build-provenance-mc-b2.json`,
`runs/launch-mc-b*.json`.

## 7. Server findings (server-owned; for the coordinator)

1. **F1 — phone Edit of an Aesthetic Verse post cannot load the post.** Fixture post 3470 (mr.jj, created 17:27:20Z
   through the phone composer, Aesthetics Verse 1): `GET /verses/aesthetic/posts/get` answered **404 "Post not
   found"** at 17:28:14Z and 17:30:36Z, with `verseType=aesthetics`, with `verseId=1`, and with neither, while
   `/verses/feed/item` returned it to its author (200). The composer then shows "Could not load this post for editing."
   Other members' feed posts also answer 404 on this route (possibly by design). The lookup is the RPC
   `get_verse_post(p_user_id, p_post_id)` (`sharedModels.js:484`) or the access/filter after it
   (`verseService.getAestheticPost`). The same post was deletable with `verseId=1` (200). Please investigate; it blocks
   the live held-edit check and the second-viewer check.
2. **Main held creates carry no `review`** (`mainContentService.js:301`, replays `:153`, `:273`): the app cannot tell a
   held Main post from a published one. An additive `review` on the 201 would let it say so.
3. **Logout correlation:** please confirm the A16's detach at 17:43:24Z (reason `logout`, inside the session delete)
   and its new attachment at 17:43:40Z (registration 201).
4. Informational: Reader/Showcase feature, archive and restore also return `review` for an already-held work; the app
   keeps its flag wording there.

## 8. Remaining Android rows (this round)

| Row | Status | Dependency |
|---|---|---|
| Lost-send device cases: dropped answer, hung answer, late answer, two identical sends, two identical with the first answer cut, attachment, away and back (`scripts/msgs-closure-check.mjs`) | DEPENDENCY HOLD | the owner's DM window (the iPhone receives the cues; the iMac was mid-test) |
| Messages regression with peer sends (incoming once, edit then delete without reopening, Look Into, stream down/up) | DEPENDENCY HOLD | owner sends from the iPhone/website |
| **A7 logout** (post-deploy targeted regression) | **PASS** (A16 side) | server correlation (§7.3) |
| A9 "end this session" from another client; A10 account replacement | DEPENDENCY HOLD | a second session for mr.jj (laptop browser, possible), the server ending a session row, a second controlled account's login |
| v2 rows: 9+, re-alert, multiple conversations, two senders in a group, read elsewhere, foreground suppression, delayed enrichment, offline fallback | DEPENDENCY HOLD | owner sends; a third adult for the group |
| Calls (shipped in every DM header) | NOT RUN | owner on the iPhone |
| Real TalkBack operation | DEPENDENCY HOLD (owner hands) | automation is not a substitute here (§8.1); a 10-minute owner script is below |
| **Camera permission (J2)** through Rora's chooser | **PASS** (mc-b2, 17:54Z) | §8.2 |
| Main composer posting, likes/comments/saves | DEPENDENCY HOLD | the post's only possible audiences reach the owner's account (Everyone, or Friends = 28): with the DM window. Main delete has no app entry (§5) |
| Private playback/export of an attachment | NOT RUN | needs an attachment in a controlled conversation; with the DM window |

### 8.1 TalkBack: why not automated

Samsung TalkBack 16.2 was switched on through settings for a probe (and off again each time; the phone's setting was
off and is off). Each programmatic start opens TalkBack's own tutorial over the app and asks for a phone permission,
and TalkBack's keyboard keys (Alt+Enter) did not activate Rora's controls through `adb input`. Driving it further would
measure the harness, not Rora. TalkBack's permission prompt was answered "Don't allow" and its flag reset, so it is
back to never asked. **Owner script (about 10 minutes, the A16):** Settings › Accessibility › TalkBack on; in Rora:
(1) on the Feed swipe right through the top bar: search, inbox (its count), menu are each read with a name; double-tap
the menu: focus lands inside the sheet ("Create on Main" first); swipe through it; Back: the sheet closes and focus is
back on the menu button; (2) open the DM: swipe to a message, double-tap and hold: the message menu opens with focus
inside; Back closes it and focus returns to the message; (3) a post's comments: double-tap the comment button: the
sheet is a named dialog with focus inside; Back closes it, focus returns; (4) TalkBack off. Report anything not read,
not reachable, or where focus was lost.

### 8.2 Camera permission (J2), mc-b2, 17:54Z

DM composer › attachment › Rora's "Choose attachment" (Take photo, Choose photos or videos, Choose files) › Take
photo › Android: "Allow Rora to take pictures and record video?" › **Don't allow** › Rora in place: "Camera access is
off. Allow it in phone settings, or choose a file." with an "Open phone settings" option (no toast) › Take photo ›
asked again › **Only this time** › the Samsung camera opened › Back › Rora in front, chooser closed, nothing attached.
Restore: the camera permission is revoked and its user flags cleared (a residual `ONE_TIME` marker from the last grant
cannot be cleared through `pm`; the next ask prompts as before). Revoking the live one-time grant killed Rora, as
Android does; it was relaunched cold (1,361 ms) and is signed in with its binding active. `runs/camera-j2.json`.

The full ledger, built from the shipped Main surface with every earlier pass imported by build: `main-coverage-ledger.md`.
The Verse-phase inventory: `verse-phase-inventory.md`. DM attachment parity: `dm-attachment-parity.md` (count and size
match the server; types do not: the picker offers types the server refuses).

## 9. Corrections recorded

D3 passed (window 00:09–00:24:30Z Oct 4; D3-b reached the iPhone's extension); G8 = event 1799 / message 201;
the cursor and account-switch fixes are deployed; `changed` stays absent by decision. Recorded as a dated correction at
the top of the round 3 Android report, with its original text kept.

## 10. Device state and fixtures

Signed in as mr.jj (30); binding `active`; protocol 2; no `adb reverse`; no fixture; network emulation off; settings
unchanged. Fixture ledger: `fixture-ledger.json`. Post 3470 created and removed; the A16 signed out and back in; **no
message sent**. The mail check opened Gmail's compose twice; nothing was sent, but **Gmail may hold drafts** (to the
Contact address; subject "[8B test] share check"). Owner: please discard them.

## 11. For the coordinator

1. **B is proposed:** `6397f654d895604caede416f54693beeedb30b41` (this report is its docs-only successor). The iMac
   merges and builds it; if the iMac returns a necessary native fix, Android integrates it and names a successor B.
2. **Server:** F1 (§7.1) blocks the phone's Edit of Aesthetic Verse posts; §7.2 is optional; §7.3 is a correlation.
3. **Decisions (product):** (a) where an author deletes a Main post in the app (none now; options: a Main-posts tab on
   one's own profile, or Delete in the Feed's post menu; `FeedSection.jsx` is legal-bound); (b) "Create on Main" is a
   phone menu item now; a top-bar icon is the alternative if the owner wants it more visible.
4. **Owner window:** the DM window for the lost-send cases, then a combined owner window (v2 rows, messages
   regression, calls) with the iMac observing.

**Next on the A16 (no owner needed):** real TalkBack pass; Main composer fixture post (narrowest audience) with likes,
comments, saves; camera permission ask/deny/grant with restore; private playback/export of an existing attachment.

# Phase 8B product readiness: Android track (laptop, Galaxy A16), 2026-10-05

**To:** the central coordinator, through the owner. **Brief:** "Rora — coordinated execution to product readiness",
Android Claude assignment (`docs/parking.md`, 5 Oct 2026, 14:52–14:54 Chicago). **Evidence:**
`phase8b-product-readiness-android-2026-10-05-evidence/`. **Status file:** `docs/mobile/product-readiness/android-status.json`.
**Owner copy:** `C:\Users\Joshua\Downloads\roraDev\2026-10-05-phase8b-main-closure-android\`.

**Status: LIVING REPORT, checkpoint 12 (8 Oct). Codex takeover orientation complete; C7 integration and acceptance pending. A16 pr-9 APK/signer/assets and USB WebView debugging verified; API still `ae721153`. No device window active in this session. Current baseline and task list: [C7 report](codex-c7-android-main-media-closure-2026-10-08.md). Earlier sections preserve historical evidence; their sequencing is superseded by the current C7 brief. Not `MAIN_ANDROID_READY`. Checkpoint 2 was written at 22:24Z, not "22:30Z" as its header said.**

Statuses: PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT. Tiers: *live* (real server, real app on the A16),
*harness* (an answer injected through DevTools before the server; the case says which), *unit/contract* (node).

## 0. Current pins

| | Value |
|---|---|
| Code tip | see §2 and the status file (moves as fixes land) |
| Inputs integrated | server S-next `6b88d0c3a341061a2e078bde50852f3663331330` (merged via docs-only `38a910cf`); Android `a8bda4575b7af72dc44712ade4980cad3f63f7cc`; iOS `04ffe41f0274487fa8f3829746c8bdc9b32edff5` (text size), `5124908aae2600d4367b008e860a20261a454e19` (docs), `698541d335a5f715cb8fa8445f2dd7423f58ccbc` (build helper) |
| Server (reported) | `256b58db` on the API and dispatcher (server receipt `0b8e67a0`: deployed and verified 02:59:43Z, rechecked 06:02:39Z); the website still serves C0 (Vercel rollout blocked) |
| Shared repair consumed | server `98b15344` (C4-parent inbox snapshot repair), merged as C5 `be3ba72d` (§3.1b) |
| Contracts | notification r5, protocol 2, cohort 28,30, development APNs (unchanged); inbox v2 `docs/mobile/main-inbox-v2-contract-2026-10-05.md` |
| A16 | see §4 (build table) |

## 1. Orientation (20:05–20:20Z)

| Item | Found |
|---|---|
| Checkout | `android/phase8b-device-testing` at `7e7765cd` (docs) on `a8bda457`, equal to origin; owner files preserved untouched: `.claude/settings.json`, `docs/parking.md`, `docs/parking2.md`, `docs/parking3.md`, untracked `docs/reports/phase8b-round3-status-and-gap-review-2026-10-04.md`; worktree `C:/rw/a11y` preserved |
| Fetch | `origin/main` = `origin/server/phase8b-main-closure` = `38a910cf` (docs-only successor of S-next `6b88d0c3`; verified: every path in `6b88d0c3..38a910cf` is under `docs/`); `origin/ios/phase-8b-device-testing` = `698541d3` (on `5124908a` on `04ffe41f` on the B merge `e2cc6ea3`) |
| Build helper | the brief's "5124908a" resolves to `5124908aae26…` (docs); the helper itself is tracked in `698541d335a5…` (`rora-frontend/ios/rora-build.sh`, 88 lines: public build values, identity/entitlement assertions, no key or secret) |
| Status files | none existed on any track; Android's created (§5 of the brief) |
| A16 installed | mc-n1: installed `base.apk` pulled and hashed at 20:12Z = `efc8d5873d1526d5d862557872bbd8222ba55bbf4c0629a185a8ccadc69618fa`, 25,036,194 B, 1.0.0 (2), last update 18:52:30Z: **matches the reported install** (source `a8bda457`) |
| Legal | `assertLegalArtifactIntegrity`: 306 bindings verified, activation false |

## 2. Integration (20:20–20:35Z), published

| Commit | What | Checks |
|---|---|---|
| `f5752503` | merge server S-next (`38a910cf`, code `6b88d0c3`): no conflicts | `backend-logic/` byte-identical to `6b88d0c3`; `shared/legal/release.json` carries both sides' fingerprints (server: mainController, mainContentService, verseController, verseService; Android: its frontend entries); legal 306/306 |
| `32b75fb0` | merge iOS `698541d3` (`04ffe41f` + `5124908a` + helper): no conflicts | no shared JS/CSS or Android-native change; SceneDelegate.swift and rora-build.sh are not legally bound; legal 306/306 |
| | tests on the merged tree | `test:mobile` 155 pass + 1 skipped; `test:account-state` 150/150 |

`32b75fb0` was published at once as interim candidate C0 (status receipt `5ed7ad8b`): its app code equals `a8bda457`
except the iOS native text-size adapter and helper, so the A16's mc-n1 already runs C0's Android app source.

Later inputs consumed (each pinned, reviewed, published integration-ready by its owner):

| Commit | What | Checks |
|---|---|---|
| `61ff3b96` | merge iOS `01a5e36cef4535410e2dc644b318985490c42183` (marked ready for C1 in `ios-status.json`): D4b revocation marks first under the boundary generation, D4c delete by tag + credential digest, D5 NSE reads stop at the byte cap, and a `rora:text-scale` dispatch after setting `text-size-adjust` | iOS-native files + the iOS-owned Swift fixture runner only; no conflict; the dispatch is harmless (since `20480424` the shared hook follows the style change itself and listens for no event, so the scale is never counted twice); `test:mobile` 162 + 3 skipped (the Swift suites run on the Mac: 148/148 there); legal 306 |

Server side observed (`server-status.json` at `77ffc6d8`): `MAIN_SERVER_STABLE`, deployed `4a2f0b54` (API `921fc395`,
dispatcher `54b37d62`) including a reviewed C0 subset for the website; inbox contract **r2**; and a new
`/rora/main/profile/:userId/posts` route (profile posts contract r1) built for the Posts surface that the owner's
decision then retired (§3.2) — it has no client consumer now.

## 3. Shared Main implementation

### 3.1 Inbox v2 (`b864faaa`)

The client now speaks the published contract, not Android's earlier proposal.

| Part | Implementation |
|---|---|
| Requests | `inboxApi.js`: `GET /rora/main/inbox/v2` (filter, limit, opaque cursor), `GET /inbox/v2/unread-count`, `POST /inbox/v2/{ack,read,read-all,dismiss}` with the newest list answer's `snapshotToken`. An answer must say `version: 2` and name this account, or it is dropped (late reply across an account switch). A server without v2 (404) is read through the legacy routes for the session with their event-only meanings (keeps the inbox if the server ever rolls v2 back) |
| Rows | `inboxRows.js`: stable ids `dm:<threadId>` / `event:<eventId>`; server order to the microsecond, then activity id; merges keep one row per conversation, newer answer wins. Direct row: authorized peer name, `@handle · N new messages` (exact up to 9, then `9+` from `countLabel`), protected picture through `ProtectedImage` (a refused picture falls back to the black default avatar). Group: its own name and authorized senders ("@a and @b · 5 new messages", "@a and 3 others · 9+ …"), never crediting every message to the last sender. "Unavailable account" with the default avatar only where the server says the identity is unavailable. No message body is read or shown |
| Counts | the server's exact `counts` (count = activity + messages, not a row count), never decremented by hand; not added to the Messages dock badge (separate `useMessagesUnread`) or the OS badge (`/push/badge`, unchanged) |
| Actions | tap = **acknowledge** + navigate (an event is read; a conversation's messages are not); explicit **Mark read** (now also on conversation rows) and **Mark all read** move a DM's read position only to the message the snapshot observed (correcting the earlier client assumption that no inbox action can read a DM); **Dismiss** hides without reading; requests keep `/inbox/action` with the numeric `eventId` |
| Expiry/races | an expired (409) or rejected (400 token/items/filter) snapshot is renewed by a quiet re-read; the action is resent once only if it would act on exactly what the user saw (same row, same activity id; for Mark all read: same counts and rows), otherwise nothing changes and the user is told in place ("New activity arrived, so nothing was changed."). A failed action puts the rows back and says so in place (no toast in the app: `AppNoticeHost`) |
| Freshness | inbox doorbell, messages doorbell (read elsewhere, new messages) and returning to the foreground re-read counts, and rows when open, coalesced per burst (300 ms); a quiet re-read replaces as many rows as are shown (up to 100) so loaded pages are neither dropped nor left stale; a cursor whose snapshot no longer holds restarts from the top |
| Shell | `MainShell.jsx` (legally bound; fingerprint re-recorded from the staged blob, `9aad233d…` → `06c756d9…`, 306 verified): the tap calls `acknowledgeEvent` |
| Tests | `inboxRows.test.mjs` + `inboxApi.test.mjs`: 23 (fixtures shaped exactly as `inboxConversationService.presentRows` builds rows); `test:account-state` 163/163; `test:mobile` 155 + 1 skipped; eslint clean |

**Live read-only check (20:39Z, A16 session, GET only):** `/inbox/v2` answered `version 2, account 30`, 7 rows:
`dm:2` (conversation with account 28: title `@iamnaym0ri`, display name "missMakim4", avatar a `/media/v1/o/` gateway
reference, `unreadCount 0`, `countLabel "0"`, `acknowledged false`, no body), the resolved friend request from 28, a
tweet reply, and four March events whose actors no longer exist ("Unavailable account", no picture); counts activity 4,
messages 0, count 4 (legacy count also 4; Messages unread 0). All six filters answered with signed tokens (271–272
chars). Evidence: `runs/inbox-v2-live-readonly-2039Z.json`.

**Device check on pr-1 (21:02–21:05Z, `scripts/inbox-device-check.mjs`, `runs/inbox-pr-1.json`).** Action POSTs were
intercepted and answered by the script, so this account's inbox state was not changed; list answers are live.

| Case | Tier | Result |
|---|---|---|
| Open the inbox | live | **PASS**: only `GET /inbox/v2?filter=all&limit=50`; **0 POSTs** (loading neither acknowledges nor reads). Badge "Open inbox, 4 unread" = server count 4 |
| Conversation row | live | **PASS**: "missMakim4" / "@iamnaym0ri · No new messages", the real protected picture loaded (blob, 736 px), picture button "Open @iamnaym0ri's profile"; Dismiss offered, no Mark read (0 unread) |
| Event rows | live | **PASS**: friend request and tweet reply from 28 with picture and "missMakim4 · @iamnaym0ri"; four March events from removed accounts read "Activity from an unavailable account" with the black default avatar; the old unavailable friend request keeps Accept/Reject (see §5) |
| Load more | live answers, page size rewritten 50 → 2 at the request stage | **PASS**: after a fresh reload, 2 → 4 → 6 → 7 rows through opaque cursors (331/340/347 chars), server order, no duplicate, "Load more" gone at the end |
| Mark read (event) | harness (200 injected) | **PASS**: `POST /inbox/v2/read {snapshotToken (272), itemIds:["event:8"]}`, row read at once, then counts and a live re-read (server unchanged: the row is unread again, as expected) |
| Expired token | harness (409 `inbox_snapshot_expired` then 200) | **PASS**: live re-read, then the same `itemIds` resent once with the **new** token (272 → 270 chars) |
| Expired + newer activity | harness (409; the live re-read answer patched: that row's activity id newer) | **PASS**: **no resend**; in place: "New activity arrived, so nothing was changed." |
| Dismiss / Mark all read | harness (200 injected) | **PASS**: `dismiss {itemIds:["dm:2"]}`; `read-all {snapshotToken}` only; each followed by counts and a re-read |
| Picture → profile | live | **PASS**: `/profile/iamnaym0ri`, inbox closed, no inbox action |
| Tap the conversation row | harness ack (200 injected), navigation live | **PASS**: `POST /inbox/v2/ack {itemIds:["dm:2"]}`, conversation "missMakim4" open in Messages |

**Defect found by the server's review, fixed (`d9f954a1`, inbox contract r2).** The server reproduced on `b864faaa`'s
pure helper (`server …-evidence/b864faaa-expiry-review.json`) that an expired Mark all read on a non-DM section was
resent under a fresh token when counts and visible rows stayed equal — an old hidden message read elsewhere plus a new
one arriving — so the fresh read-all could read a message the user never saw. (My "Expired + newer activity" case
above passed only because its change was visible.) Contract r2: after expiry, refresh and keep the intent for the
user's own renewed action; **never resubmit automatically**. Now every row keeps the action token of the answer it was
shown from, row actions are sent per snapshot, Mark all read goes under the token of the section on screen, and any
snapshot problem re-reads, restores the rows and says "Your inbox was out of date, so nothing was marked read. It's up
to date now." — nothing is resent; a batch Dismiss not taken stays selected. The server's counterexample is a
regression test. The server kept the inbox client off the website until this fix (its receipt).

Still needed live, with `[8B test]` traffic (W-A step 6): 1 → 2 → 10 messages from the iPhone become one row reading
1 / 2 / 9+ while the inbox is open (realtime) and closed; explicit Read and Mark all read moving the DM read position
(and the Messages badge), Dismiss then a new message bringing `dm:2` back; read elsewhere; a live expired token (> 15
min); account switch (W-S); the badge on the inbox icon; two senders when a third adult exists.

### 3.1b C5: the server's inbox snapshot repair (`be3ba72d`) — PASS on the device

The server reviewed C4's inbox client and found three races (`C4_INBOX_SNAPSHOT_RACES`): a Dismiss sent after its 220 ms
exit animation could carry a newer snapshot than the row the user pressed; a batch whose later group expired claimed
nothing was dismissed; later batch groups could be sent after an account change (its token guard already refused
them). Its repair `98b15344` (three shared inbox/shell files plus tests and the MainShell legal binding) was merged
here as C5 `be3ba72d` without changes: rows are captured as objects at the click and act under their own snapshot,
a partial batch says "Some selected items were dismissed. We couldn't confirm the rest. Review your inbox and try
again.", and every group stops when the account changes. `test:account-state` 207/207 (12 new server regressions),
`test:mobile` 165 pass (3 Mac-only skipped), legal bindings 306/306.

On the A16 (pr-8 = C5, §4): the race itself, with a live list and a harness-answered POST
(`runs/inbox-dismiss-race-pr-8.json`): Dismiss pressed on `dm:2`, Refresh 60 ms later, three newer list answers
arrived during the animation, and the one POST carried **the clicked snapshot**, not a newer one. Opening the inbox
sends no POST and shows the rows as before (`runs/inbox-open-pr-8.json`); Load more pages 2 → 4 → 6 → 7 and stops
(`runs/inbox-pr-8.json`). Launch: cold 1.43 s, account 30, registration 200 protocol 2, binding active
(`runs/launch-pr-8.json`).

### 3.2 Main posts: built, passed, then retired by the owner (no tweets or posts in Main)

**Owner decisions, 2026-10-05 (~22:17Z and ~22:25Z, given directly to this track; for the coordinator):**
1. "Rora main moved away from posts and tweets, the main profile only shows verse posts now which is the verses the user
   makes which behave as posts in rora main, there is no more tweets or posts and such an option shouldn't be shown to
   users anymore." This **supersedes** brief §6 "Main posts must remain reachable" (the profile Posts surface) and
   §6/§10.2 "Keep Create on Main as the first phone-menu item".
2. "Also remove the logout button from the menu."

What was built and proven before decision 1 arrived (kept as evidence, code reverted):

| Item | Result |
|---|---|
| API | `GET /rora/main/content/list?authorUserId=` already enforced the right audience (own posts at any visibility; others' public posts, friends-only only between mutual friends; held/soft-hidden only to the author as `under_review_notice`/`own_content`): no server dependency |
| Surface (`helper/main-posts`, merged `040b5a9c`) | profile actions / corner menus "Main posts" → list/detail, author state, confirmed Delete; 18 unit tests |
| Live on pr-2 (22:08–22:15Z, `runs/main-posts-pr-2.json`, `runs/main-posts-held-pr-2.json`, `runs/main-posts-cleanup-3479.json`) | **PASS**: private tweet listed after a cold restart, detail and Back, Delete from the surface (DELETE 200, GET 404); a private picture post (64×64 blue square) answered **201 with `review {status: in_review, reason: uncertain_result}`**, the composer said "Your post is in review · Only you can see it until it's checked.", the surface showed it **In review** to its author with Delete and no Like, deleted (404). This is also the live proof of the held-Main create feedback (`14c6cb58`) |

After decision 1 (`53803f26`, `7c71eb67`):
- The surface is **reverted whole** (`53803f26`, revert of the merge; recoverable from `ebbe21dc`).
- **Every way into the tweet/post composer is removed**: the phone menu's "Create on Main", the desktop top bar's Create,
  the Overview and Verse-preview tablet pills (`7c71eb67`). The composer code stays in the tree, unreachable. Members
  post to Main by making a Verse (Verse hub › Create), unchanged.
- Decision 2: **Log out is gone from the phone menu**; signing out stays in Settings (header Log out; Sessions › Sign out),
  asserted by a contract test so nobody is stranded.
- `MainShell.jsx` legal binding re-recorded (`06c756d9…` → `f7849d6a…`), 306/306.
- For the server/coordinator: existing Main tweets/posts stay stored (account 30 has two of its own) and are now
  unreachable in the app; whether to keep, archive or retire them is a server/product follow-up. Main content routes
  stay for older clients.

### 3.3 DM history across the participant-profile round-trip — FIXED (`84193268`, from `helper/dm-history` `ac14f0e0`)

**Root cause** (lines at `32b75fb0`): `/profile/:username` is its own route outside the shell (`src/main.jsx:115` vs
`:126-133`), so opening the peer's profile unmounts Messages; the module memory kept only the newest 40 rows
(`MessagesSection.jsx:146,163`, `messages.slice(-40)`) with no paging or cursors; the remount's load was one page that
replaced the list (`:853-854`, older cursor reset `:1268-1269`); and the position was restored as a distance from the
bottom measured on the long list and applied to the short one, clamping to 0 (`hooks/useMessageScroll.js:53`). With
one page loaded both lists matched, which is why 698 → 698 worked on the iPhone.

**Fix:** `lib/conversationMemory.js` keeps the conversation open last whole (rows, the server's paging answer with its
opaque `nextBefore`, the since cursor), other recent conversations their newest page; account-scoped, cleared on every
session reset, bounded (12). The return marks it loaded and its quiet load is the existing covering reread
(`threadPaging.js`, limit = rows shown ≤ 200: edits and unsends made meanwhile are picked up, no page dropped).
`lib/readingAnchor.js`: leaving records the first message in view and its offset (server rows carry
`data-message-id`), coming back puts that message where it sat and holds it while pictures load; rows added above the
reader no longer pull the view to the bottom. Tests: 18 new (`conversationReturn.test.mjs`) + a Playwright spec that
fails on the old code and passes on the fix.

**Device (pr-2, 22:07Z, live, `runs/history-roundtrip-pr-2-after-fix.json`): PASS.** 80 rows (`msg 149…228`) parked at
scrollTop 500 (top row `msg 161`, offset −15) → profile → Back → **80 rows, same first row, `msg 161` at −15,
scrollTop 500**, at +0.6 s and +3.1 s; "Load older" still offered; the return's reread was one `limit=80` GET.
Not covered by this fix (recorded): a shared Main/Verse post opened from a DM and Back keeps the pages but not the
position; the Verse preview's Back goes to the Verse hub, not the conversation.

**Owner request via the iPhone track — older messages load by themselves (`21c6ba73`, merge of `8af46d8b`).** The
owner asked the iPhone track (~22:25Z) for "auto pagination instead of a button … make sure the android picks up on
this change"; the iPhone track built it in shared code on C1 and published it for Android. Reviewed and merged here:
within max(480 px, one screen) of the top the next older page is asked for (one at a time, never in the settle window
after opening or returning), the message being read is put back where it sat after the page lands (only if it moved:
Chrome anchors by itself, WebKit does not), and a failed older page keeps the conversation with "Couldn't load older
messages." and Try again in place (it used to replace the conversation with an error). **Device (pr-7, 22:47Z,
`runs/history-roundtrip-pr-7-auto-older.json`): PASS** — no button; scrolling up loaded 40 → 80 → 120 rows by itself
with the message being read kept in view; the profile round trip kept 120 rows, the same top message within 1 px,
scrollTop 500 → 499 (one covering `limit=120` reread).

**Reproduced on the A16 (pr-1, 21:08Z, live, read-only; `scripts/history-profile-roundtrip.mjs`,
`runs/history-roundtrip-pr-1-before-fix.json`):** conversation 2 opened with 40 rows; "Load older messages" → 80;
parked at scrollTop 500 (top row a missMakim4 message); header name → `/profile/iamnaym0ri` → "Back from profile" →
**40 rows at scrollTop 0**, the top row now the newest page's first message. Same failure as the iPhone's (80 → 40,
scroll 0): shared code, not platform.

### 3.4 Accessibility

**Command Panel launcher — FIXED (`bc1d372e`).** Confirmed in source: the launcher opened only on pointerup without a
drag or on Enter/Space keydown; it had no click handler, and VoiceOver/TalkBack activate with a click that carries no
pointer events. A self-verse seals Back and the panel holds the only Exit Verse, so those users could be trapped. Now
the button's own click opens it (tap, Enter/Space via native button activation, screen-reader activation), pointer
events only drag, and only the click right after a real drag is swallowed (500 ms). Contract test 4/4.
**Device (pr-2, 22:15Z, Verse `artwork`, `runs/launcher-click-pr-2.json`): PASS** — a plain `element.click()` (the
screen-reader event shape) opened the "Verse menu" dialog exactly once, with Exit Verse; a real tap (adb input at the
launcher's centre) opened it exactly once; Exit Verse left the Verse. Real TalkBack/VoiceOver remain W-M rows.

**Text scale, larger-text clipping, reduced motion — FIXED (`20480424`, from `helper/a11y-fixes` `e0788937`,
`8966699e`, `d953750c`).**
- *One scale.* `textScale.js` re-measured only on resize/return or on a `rora:text-scale` event nothing sends, so iOS's
  live size changes (no event) left the mark stale. Now iOS's declared `text-size-adjust` (set by `04ffe41f`) **is** the
  scale, followed live through `<html>`'s style attribute; Android keeps its probe; a declared value is never stacked on
  a measurement; the file never sets a font size; the dead event is gone. 11 unit tests.
- *Clipping* (rules keyed only on `data-rora-text-scale`, default layout unchanged): Verse Hub tabs (icon over label,
  label sized to its quarter), profile stats (2×2), profile actions (whole words), deck and stream tabs (wrap), Verse
  card titles and Enter (wrap/grow), Settings rail (wrap) and head (Log out to a second line), Settings index scrolls.
- *Reduced motion:* the iPhone's `.main-mobile-sheet` reading came from B, before `5899f2a0` (audit mismatch: already
  fading); the real gaps were the phone Feed comments (slid 280 ms) and the phone inbox panel (slid 340 ms, the
  existing reduced rule being less specific): both now fade 0.16 s.

**Device (pr-4, 22:26–22:28Z, `runs/a11y-pr-4.json`; phone 384×832 dp): PASS.** Font 1.0 → no mark; 1.3 → `"1.3"`;
2.0 → `"2"`; a declared 150 % reads `"1.5"` even at font 2.0 (not 3) and clears back. No clipped label at 1.0, 1.3 or
2.0 on Verse Hub, own profile or Settings; at larger text hub tabs stack, stats are 2×2, Settings scrolls; at 1.0 all
Settings rows are on screen. Remove animations: inbox panel `opacity, visibility 0.16s` (was `transform 0.34s`),
comments `main-reduced-motion-fade 0.16s` (was `transform 0.28s`), menu sheet fades; normal motion unchanged. Phone
settings restored exactly (font 1.0; animator unset, transition 1.0, window 1.0).
Recorded, not on the A16: in Chromium phone emulation at 360 px "Edit profile" and "Connections" clip a few px at the
default size and short screens hide lower Settings rows; Overview's membership hero cuts content at 360/384 px and
200 % (helper report). To check on a small phone; the A16 shows none of them.

### 3.5 Android Back inside a self-Verse — FIXED (`ff8380da`)

Found from the prepared Verse inventory's top risk (R1) and **confirmed on the A16 with real navigation**
(`scripts/verse-back-check.mjs`, `runs/verse-back-pr-5.json`): cold start (`/profile/mr.jj`, history idx 0) → dock
Verse Hub (idx 1) → the `artwork` card's Enter → `/verse/artwork/feed` with history **idx null** → hardware Back →
**the Samsung launcher became the resumed activity** (Rora minimized), the Verse route unchanged. Cause: the Verse's
back guard (`verseNav.jsx`) writes history outside React Router, so its entries carry no index, and the Android Back
handler (`NativePlatformBridge.jsx`) read "no index" as "start of history" → `App.minimizeApp()`. The same applied to
every in-Verse entry written outside React Router (Channel Hub channels, Showcase work → wall, Aesthetic profile).
Fix: `platform/historyBack.js` — React Router entries behave as before (back while idx > 0, minimize at the start);
an entry without an index steps back whenever the browser holds anything behind it, reaching that Verse's own
popstate owner (the seal keeps the member in the Verse; a Main deep-link origin is returned to; in-Verse steps step
back), as a swipe back does on the iPhone. Tests 3/3. (A first harness run used scripted `pushState` entries, which
also lack an index; the confirmation above uses only real taps.)

### 3.6 DM attachment refusals on the device (`b1b64112`) — PASS

pr-7, 22:51Z, `scripts/attach-refusal-check.mjs`, `runs/attach-refusal-pr-7.json`, local-only (picking stages files in
the composer; **no POST reached the server**). In conversation 2 the attach input opened Rora's chooser each time and
the delivered files were judged by the server's own rules: 13 MiB PNG → "That file is over the 12 MB limit."; `.exe` →
"That file type can't be sent here. You can send photos (JPEG, PNG, WebP, GIF), videos (MP4, WebM, MOV), audio (MP3,
WAV, OGG), PDF and text files."; an empty PNG → "That file is empty."; four PNGs → three staged with "Up to 3
attachments per message."; a staged PNG removed cleanly (note cleared). The input's `accept` list equals the server's
types.

### 3.7 Where Android's Main stands (C5 on the A16)

| Area | State |
|---|---|
| Integration of the pinned inputs and later published peer work | done: S-next `6b88d0c3`; iOS `04ffe41f`, `698541d3`, `01a5e36c`, `8af46d8b`; nothing usable left unconsumed at 22:52Z |
| Inbox v2 | client complete per contract r2 plus the server's snapshot repair (C5); live read paths and harness action paths PASS; **live traffic rows wait for W-A** |
| DM history (profile round-trip; auto-loading older pages) | PASS on the device |
| Owner decisions (no tweets/posts/Create; no Log out in the menu; auto-loading history) | applied and PASS on the device |
| Accessibility (launcher click, text scale, clipping, reduced motion) | PASS on the device; **real TalkBack waits for W-M** |
| Android Back in a self-Verse | fixed, PASS on the device |
| Attachments refusals | PASS on the device; sends with attachments wait for W-A |
| Block/Unblock | PASS earlier (mc-n1); **Report submission with the moderator waits for W-M** |
| Calls, private video seek/export, peer edit/delete, lost/late answers | **wait for W-A/W-M** |
| Session end and binding replacement | **W-S (server-led)** |
| Shared content opened from a DM (a shared Verse post or preview, a shared Main post's profile) | **known gap**: Back lands without the conversation or its place. Fix prepared and unpublished during the freeze (`8ca9fb88` on `android/c6-shared-return`, contract test `sharedContentReturn.test.mjs`, suites green); W-A 7b confirms the gap on C5, C6 carries the fix |
| Default-size clipping | on the A16 only Overview clips (the "Aesthetics Verse" title 5–6 px vertically; "Live structure and content" ellipsized by 20 px; `runs/clip-scan-pr-8-default.json`); at 360 px in emulation also Edit profile, Connections and unreachable Settings rows. **Repair ready for C6** (§3.8), simulated on the A16 |

### 3.8 C6 prepared, unpublished (builds stay frozen on C5 through the windows)

`a60312e6` on the local branch `android/c6-shared-return` = C5 + the shared-content return fix `8ca9fb88` (§3.7) +
the default-size clipping repair from the accessibility helper (`helper/clip-default`: `cd802d5e`, `58fc8162`,
`b49171dd`, `94262c10`, report `28d1dd5b`) with one integrator change, `356fafa6`. The helper had fitted Overview's
subtitle on one line by shrinking it to 7.1 px on the A16 (6.5 px at 360 px). Measured on the A16 instead, its
glance row (66 px) is set by a 48 px facts column, so the subtitle wraps at its designed 8.8 px for free: the
changed rules injected into the live C5 page and removed again (`runs/overview-fit-sim-pr-8.json`, DOM only) give
row 66 → 66 px, hero 214.7 → 214.7 px, subtitle cut 20 → 0 px on two lines, the heading text recentred 5 px up
inside its row; the Aesthetics title cut 5 → 0 px with its chip box unchanged. A Verse with no measured facts would
still grow the row by about 7 px. Profile and Settings fixes engage only below 384 px (emulation; nothing to see on
the A16). `test:account-state` 215/215, `test:mobile` 165 pass (3 Mac-only skipped), legal guard 2/2 (306
bindings), `vite build` passes with the private-data-plane bundle assertion (69 assets, 0 findings). Helper report:
`docs/reports/phase8b-default-size-clipping-2026-10-06.md` on that branch. Published after `W_A_DONE`.

## 4. Builds on the A16

| Tag | Source | APK SHA-256 | Installed | Notes |
|---|---|---|---|---|
| pr-8 = **C5** | `be3ba72d` (C4 + server inbox repair `98b15344`) | `2353389d240c091c569c7779bcdc4646ccb760adadd4d11bd4014cfd7cf41eea`, 25,041,102 B | 6 Oct 03:15:39Z, in place | web assets 159, digest `5646004e…ee88` = synced; cold 1.43 s, account 30, binding active; dismiss race, rows and Load more PASS (§3.1b); preflight 03:16:11Z (§6) |
| mc-n1 | `a8bda457` | `efc8d587…618fa` | 18:52:30Z | carried from the previous checkpoint; = C0's Android app code |
| pr-7 = **C4** | `21c6ba73` (C3 + the iPhone track's `8af46d8b`, auto-loading history) | `f465a385d26aaf620cfc1e0a1c2c962a0464d70259b36b2d6c8a26572ba57f26`, 25,041,034 B | 22:46:54Z, in place | web assets 159, digest `af3f3555…5011` = synced; cold 1.2 s, account 30, binding active; auto-loading history and the round trip PASS |
| pr-6 = C3 | `ff8380da` (C2 + inbox r2 fix `d9f954a1` + iOS `01a5e36c` + Android Back fix) | `f2efe48d280cc5b2f76b9972545218244753415549bd994d5ac4d5a4e58631cc`, 25,040,178 B | 22:42:05Z, in place | web assets 159, digest `a983ce0e…51e5` = synced; cold 1.1 s, account 30, binding active. Back in a Verse PASS (`runs/verse-back-pr-6.json`); launcher and menus regressions PASS |
| pr-5 | `61ff3b96` (C2 + inbox r2 fix + iOS `01a5e36c`) | `aca3d45a8892849f92b837c20a99c6469c0b7b47f6abcbe83554bcc4590e3bd2`, 25,040,026 B | 22:35:38Z | inbox r2 device check PASS (`runs/inbox-pr-5.json`); Back in a Verse FAIL before the fix (`runs/verse-back-pr-5.json`) |
| pr-4 = C2 | `20480424` (C1 + accessibility batch) | `5c08a3f692a4ba3ccb3b39c4ae9175e27af52653ac278030f80ec06c3ffeef1c`, 25,040,182 B | 22:25:50Z, in place | web assets 159, digest `4bc4fd38…4054` = synced; accessibility PASS (§3.4) |
| pr-3 = C1 | `7c71eb67` (owner decisions on `53803f26`) | `daca5825f34eb31cd09d23b4bb035be70b75082563c21bccaf23cffa7d21047a`, 25,039,118 B | 22:22:13Z, in place | web assets 159, digest `bffe4423…80bc` = synced; cold 1.1 s, account 30, binding active. Menus (`runs/menus-pr-3.json`): **PASS** — phone menu Settings / Verse Settings / Take the tour / Send feedback / Report a bug / Cancel (no Create on Main, no Log out); profile sheets without Main posts; no Create or composer on Feed, Overview, Verse Hub, Messages; Settings shows Log out |
| pr-2 | `040b5a9c` (+ history fix, launcher fix, Main posts) | `7d80d5fd53918dcd15cd3edcbc57a088d10893235a888a64afcbe50fa1f78ddd`, 25,050,954 B | 22:07:14Z, in place | history PASS, launcher PASS, Main posts PASS (§3.2–3.4) |
| pr-1 | `b864faaa` (inbox v2) | `3d714b5c012e0542d0e86f11c02c7efca91fb9a6660a8bd877a31309ffbc241b`, 25,039,018 B | 20:59:41Z, in place, data kept | debug signer `2883ac87…1556`, 1.0.0 (2); web assets 159, digest `bdb8acc7…8918` = synced; Firebase app id as before. First launch (`runs/launch-pr-1.json`): cold 1.45 s, account 30, registration 200 protocol 2 with display credential, binding `active`, tag `1a9835e1` (unchanged) |

## 5. Cross-track findings (evidence for the existing owners)

| Finding | Owner | Evidence |
|---|---|---|
| **Resolved by the server.** Inbox v2 returned an old friend request (`event:36`, March) as `actionable` although its sender resolved to "Unavailable account". The server's `256b58db` (`EVENT36_UNAVAILABLE_REQUEST`) now projects it as unavailable and non-actionable ("This friend request is currently unavailable.", Dismiss only; a stale action answers 409); activity count 4 → 3 with no A16 action. This track never pressed Accept or Reject | server | `runs/inbox-v2-live-readonly-2039Z.json`, `runs/inbox-pr-1.json`, `runs/inbox-open-pr-8.json` |

## 5b. Verse and Command Panel stage: inventory prepared (not executed)

`phase8b-product-readiness-android-2026-10-05-evidence/verse-inventory.md` (read-only survey at `20480424`, code tier
unless marked): recipe catalogue (supported Reader, Showcase, Channel Hub and the built-in Aesthetic Verse;
legacy-compatible recipe-less self-Verses; retired Collection Atlas, Discovery Loop, Hearth, Open Hours with the
"Update needed" outcome; Anime/Tech/Car not available), discovery/membership, creation, per-recipe operations and
routes, Command Panel sections by role, access rules, Resource/Support functions, mobile presentation, the historical
flags with what the code says now, and a 14-journey risk-ordered test matrix. Top risks it names: R1 Android Back in a
self-Verse (**now fixed and verified, §3.5**); retired recipes telling members to update the app; Reader title under
the status bar; Showcase featured image showing alt text; Aesthetic composer offering 10 media where the server takes
6 (8 MB, no MOV); legacy Verse DM/chat persisting only the first file; Verse chat's wide `accept`; banned re-entry
showing a misleading error; closing the creator not cancelling assembly; real VoiceOver/TalkBack proof of the
launcher. Nothing in it was executed beyond R1: Verse execution waits for the coordinator's transition.

## 6. Preflight on C5 and the test windows (coordinated Main physical acceptance)

**`ANDROID_PREFLIGHT_READY` (published `09512715`; both phones on C5, `f787b967`).** Verified 6 Oct 03:16:11Z
(`runs/preflight-android-c5.json`): pr-8 installed and matching C5 (APK hash above, 1.0.0 (2), laptop debug signer,
no release-signing switch); account 30 mr.jj; push binding active, protocol 2, display credential stored; phone
notifications on, Do Not Disturb off; Wi-Fi online. Leftovers: one empty DM draft row (no text, no files), no unsent
actions; adb carries only the DevTools forward. Baselines, recorded, not assumed: inbox activity 3 / messages 0;
`dm:2` read, unread 0; Messages unread 0; thread 2 newest message id 228.

**Server gate.** The server's receipt (`0b8e67a0`, 06:04:34Z) is `SERVER_PREFLIGHT_WAITING_DEPENDENCIES` /
`STEP_0_INCOMPLETE` only because the website rollout is blocked (Vercel quota and access; the website still serves
C0). Its backend `256b58db` is deployed and healthy and it rates phone-only testing `READY_FOR_PHONE_ONLY_CASES`.

**Coordinator addendum (6 Oct): deployment control and C5 continuation.** Read and applied. The owner's start
command is **START W-A — defer website checks**; the website-first gate is waived for independent phone cases;
W-A's browser "read elsewhere" (step 6) is deferred (`WEBSITE_CASES_PENDING`) and the C0 site is not substituted; the
window ends as `PHONE_CASES_DONE` / `WEBSITE_CASES_PENDING`. Deployments and deployment-triggering pushes are held
while the server establishes Git deployment controls: the Android branch has no `git.deploymentEnabled: false` guard
(`rora-frontend/vercel.json`; the landing and waitlist configs are absent on it), so this track keeps commits local
and saves reports here and in the roraDev owner copy until one coherent handoff from a guarded branch. A shared repair
that changes C5 ends the affected measurement, goes through the guarded integration handoff, and both phones are
rebuilt to the agreed candidate before the affected cases rerun. The unavailable old request is used as the server
now presents it (unavailable, Dismiss only), with fresh baselines.

*Pushes before the addendum reached this track:* two report-only commits went to the unguarded
`android/phase8b-device-testing` after the coordinator's GitHub check: `f63bd59b` (about 06:25Z) and `eb337382`
(about 06:38Z). Whether Vercel built or rate-limited them could not be read from this laptop (no GitHub CLI; no
token was extracted to look); the server's deployment-history review will show it. No push since.

*Pre-start checks (read-only; first run ~07:1xZ, rechecked 07:19:39-07:19:40Z).* A16: installed APK SHA-256 `2353389d…1eea` = pr-8 = C5, 1.0.0 (2),
last update 03:15:39Z; the app process alive. Server: `/health` 200, Supabase/session store/Redis healthy,
`deployedSha` `256b58db`. The A16 was dozing on its secure lock screen (`deviceLocked=1`): it was woken to check
and put back to sleep; the owner unlocks it at the start. Fresh unread counts are recorded at cue 0a. Script
hygiene for the window: `inbox-live-step.mjs` now masks any message/preview text that is not an `[8B test]` cue or
the server's generic conversation summary (the earlier probe already did; nothing was leaked), and observes a group
row with `--thread=<id>` for case G.

**W-A (Android leads; run WA1; plan: `phase8b-product-readiness-android-2026-10-05-evidence/w-a-plan.md`).** Cues 0a–0b
baseline and expiry token; 1 send cases (cut, hung, late, twins, attachment, away, older-cap, race); 2–3 inbox with the
DM closed, then open (the iPhone sends 1, 1, 8, then 1); 4 Mark read, Dismiss, Mark all read live; 5 natural snapshot
expiry; 6 read elsewhere (browser); 7a peer edit/delete while open; 7b shared Verse link return (known gap); G a
two-sender group; end `W_A_DONE`. Under the scoped start, step 6 is recorded `PENDING_WEBSITE`. For G, account 30's
only friend is 28 (read-only check), so the group with @rora (54) is made from the iPhone; no friendship is created
for the test. Builds stay frozen through the windows: C6 (the shared-content return fix, the clipping repair) is
published only after `W_A_DONE`, and the phones take it when the windows allow.

**W-M (sections as the owner is free).** Real TalkBack on the A16 (Command Panel launcher double-tap → Verse menu →
Exit Verse; inbox rows and actions; phone menu); camera/photo/file chooser allow/deny/cancel; Report submission on a
profile with the server's moderator processing it; one call A16 ↔ iPhone; private video seek and save; Block/Unblock
already passed. The second-viewer Main-post checks of the original W-M are **void** by the owner's decision (no Main
posts).

**W-S (server-led):** ending exactly the named session and a genuine binding replacement, as the iMac's and server's
receipts prepare; the A16 side is ready.

## 7. W-A results (run WA1, 6 Oct 15:13–16:38Z): `W_A_DONE`

Started on the owner's **START W-A** (website live on the reviewed source, so no case was deferred). Baseline C5 on
both phones (A16 pr-8, APK hash checked 15:02Z and 07:19Z), backend `256b58db` healthy, accounts 30 (A16) ↔ 28
(iPhone), @rora (54) in a browser for G, mr.jj in the owner's browser for step 6 only. Evidence: `runs/wa1/` (38
files). Tiers: *live* unless a case says *harness* (an answer cut, held or late at the response stage; an older page
held; an expired token substituted).

| Step | Result | What was seen |
|---|---|---|
| 0a baseline | recorded | 15:13:41Z: inbox activity 3 / messages 0; `dm:2` read, unread 0 (activity 1813); Messages unread 0; thread 2 newest 228; one empty DM draft; native binding `unknown` once (4.5 s budget), `active` on recheck 15:14:23Z (478 ms) |
| 0b expiry token | captured | 15:14:41Z, 278 characters, kept privately; deleted after step 5 |
| 1 sends (harness answers, live server) | **PASS server-side; FAIL on screen (F-WA1)** | `rst`, `hang` (+ follow-up), `late`, `twins`, `twins-rst`, `attach`, `away`, `older-cap`, `race`: every operation `confirmed`, exactly one server message per operation (twins two), the attachment present, nothing lost; `older-cap` kept every loaded row through its reread (141 → 142) and went to the reader's own new message by design (`useMessageScroll`: `lastMessageMine`); `race` (older page held 5 s across the send's reread): shown rows = server rows (52). **F-WA1:** with the conversation on screen, a lost or late answer shows the user's message twice for about 0.9 s (`rst` 910 ms, `late` 886 ms; unique texts, 15:32Z) before it settles to one |
| 2 inbox, DM closed | **PASS** | 1 → 2 → 10 unread as one `dm:2` row ("missMakim4 · @iamnaym0ri · 1 / 2 / 9+ new messages", her picture loaded, avatar opens @iamnaym0ri); exact count 10 behind 9+; inbox and Messages badges equal the server (4/1, 5/2, 13/10); opening and closing the inbox sent GETs only |
| 3 inbox open | **PASS; F-WA3** | the open row updated in place (the same tagged panel and row; automatic re-read ~1 s after the message; Messages badge 10 → 11, inbox 13 → 14; exact 11 on the server; 0 POSTs). Real-touch swipes: no wrap at either end, edge starts ignored, slow drag settles back, vertical scroll, all six tab taps; **F-WA3:** 2 of 6 leftward swipes lost at a 1.3 s pace (fresh sections Unread, Content) |
| 4 explicit actions | **PASS; O-WA4** | Dismiss with 11 unread: one POST, the row gone, Messages still 11 (nothing read); the next message brought it back with the exact 12; Mark read: one POST, `dm:2` 0 / acknowledged / "No new messages" / Dismiss only, Messages 0; Mark all read: one POST, activity 3 → 0 (not restorable); `event:36` stays `unavailable` with no actions. **O-WA4** (observation for the server/coordinator): pressed on the Social tab, Mark all read read the 3 unread items of Content too, consistent with its button being enabled by the global count, broader than the contract's wording "items in the response snapshot" |
| 5 natural expiry | **PASS** | token 3,290 s old: one POST, 409, the app re-read by itself and said in place "Your inbox was out of date, so nothing was dismissed. It's up to date now."; the renewed Dismiss went under the current snapshot, 200 |
| 6 read elsewhere (website) | **PASS** | the A16 untouched (Feed, inbox closed, conversation never on screen, 0 POSTs): Messages 1 (16:16:38Z), 2 (16:16:46Z), cleared 16:17:48Z, about a second after the owner read the conversation as mr.jj on the website (`index-u7rCeL4Q.js`); server `dm:2` read, Messages 0 |
| 7a peer changes, conversation open | **PASS; F-WA7a** | P1 (269) appeared 16:21:09Z, its edit 16:22:10Z, its deletion 16:25:06Z, P2 (270) 16:26:48Z, each in place without reopening; the loaded history (108–110 rows) never collapsed; the reader at the bottom followed. **F-WA7a:** after the open conversation read P2 (server 0 by 16:27:21Z), the A16's Messages badge said "1 unread" until the app's own refresh at 16:28:10Z (~80 s) |
| 7b shared Verse link, then Back | **FAIL (known gap, confirmed worse): F-WA7b** | from conversation 2 (172 rows, reading message 22) the shared card (message 23) opened `/verse/aesthetics/feed?focusPostId=1380` ("Open post"); the first hardware Back **minimized Rora** (`wm_task_moved` 16:28:59.66Z, launcher resumed); Rora was brought back to the front afterwards (same process, no restart). *7 Oct correction: the minimizing came from the harness's history entry without an index (§10); the gap that stands on C5 is Back without the conversation or its place* |
| G two-sender group | **PASS** | group 209 `[8B test] WA1 G` (28, 30, 54): one row "@iamnaym0ri and @rora · 2 new messages", unread 2, both senders, badges 2/2, 0 POSTs. Setup: the A16's create sheet missed @iamnaym0ri's row at the moment of picking and the script created the group with @rora only (script now stops on a missing pick); @iamnaym0ri was added through the app's own flow (Conversation details › Group details › Invite more friends › Add, 200). A raw invite request without the app's CSRF header was refused 403 and changed nothing |
| end | `W_A_DONE` 16:38Z | conversations closed on the A16 (Feed); no Android automation after this; accounts as before |

**Findings for repair (C6, local; installs only when the coordinator schedules a build, not during W-I):**
- **F-WA1** own message shown twice for ~0.9 s after a lost or late answer, conversation open. Fix prepared by a
  helper (`helper/send-dup` `aee38373`, report `cfde82ef`: the server's copy stays hidden while the pending row of the
  same send is in the list; twins stay two; account-state 228/228). To review, then rerun `rst`, `late`, `attach`,
  `twins-rst` on screen.
- **F-WA3** a sideways swipe begun on a first-visit section's loading rows is lost (the touch's element leaves the
  page when the rows land). Fix prepared (`helper/inbox-swipe` `cfce9716`, report `1c82265a`; reproduced in headless
  Chrome; 224/224). To review, then the phone check the report describes (cold start, fresh sections).
- **F-WA7a** the Messages badge stays stale up to ~80 s after the open conversation reads a new message. Open.
- **F-WA7b** Back from a shared Verse post opened in a DM exits Rora. Fix prepared (`8ca9fb88`, in `a60312e6`); rerun 7b. *7 Oct: the exit came from the harness (§10); fixed on pr-9, with the view 126 px off.*
- **Owner request (during 7a):** DM edit UI: the "edited" badge at the end of the message text (not on its own line
  above, which also shifted the A16's view by 22 px on the edit); the edit UI black (no blue tint); Cancel a subtle
  red, Save a subtle green.
- Also found by the swipe helper (not a W-A case): an inbox section's scroll place is lost when coming back from a
  shorter section.

**Harness corrections made during the window (no product effect; affected cases rerun):** `wa-send-cases.mjs` looked
for the conversation row by username, which the row never shows (it shows the display name), so the first six cases
sent on a conversation selected behind the phone's list; it now taps the row by its thread and refuses unless the
conversation is on screen, and those cases were rerun on screen. Its cue texts carried "6T15" (date and hour) instead
of the time, so reruns within the hour shared texts; now unique to the second. `race` now waits until the older page
is actually held. `wa-inbox-swipes.mjs` toggled an already open inbox closed; fixed, and a `--wait` option added.
`wa-peer-watch.mjs` now requires the conversation on screen. `inbox-live-step.mjs` masks message text, records the
row's picture, and observes a group row (`--thread`).

**Data changed by the window (recorded, not restorable):** account 30's inbox read/dismissed states (steps 4–6;
three March activity events read by Mark all read); test messages labelled `[8B test] WA1 …` remain in thread 2 (ids
229–270) and group 209, which stays in place with 28, 30 and 54.

## 8. C6 published for the coordinated integration (7 Oct): `0bed06c2`, not installed

Following the server's device handoff (`server/c6-media-admission` `fd6aad99`, four client patches on our `d1483fb4`):
the local C6 preparation (`b9a6a3c2`) was merged into the guarded Android branch as `0bed06c2` and pushed
fast-forward; the guard merge `80daac4b` is an ancestor and all three `vercel.json` files carry
`git.deploymentEnabled: false`. The server integrates its series on `server/c6-integration` from this commit; this track
reviews that and fast-forwards; both phones then build from the same commit. Nothing is installed until then.

C6 contents (each reviewed here; helper reports under `docs/reports/`):
- W-A: F-WA1 one send, one row (`phase8b-send-duplicate-flicker-2026-10-06.md`); F-WA3 a sideways swipe survives rows
  landing under the finger (`phase8b-inbox-section-swipe-2026-10-06.md`); F-WA7a the Messages badge re-reads after this
  device's own read; F-WA7b shared content opened from a DM returns to the conversation (`8ca9fb88`).
- Default-size clipping (`phase8b-default-size-clipping-2026-10-06.md`, with the Overview subtitle wrapping at its own
  size per the A16 measurement); the inbox section's scroll place waits for its own rows.
- Owner requests: "(edited)" at the end of the words; a black edit UI with a subtle green Save and red Cancel; the down
  button centred (out of the list, whose 10 px Android scrollbar moved the centre) with one smooth scroll all the way
  down; DM videos play in the conversation (ProtectedVideo) instead of a file link.
- DM pictures through ProtectedImage: the API's media answer `Cross-Origin-Resource-Policy: same-site`, which the apps'
  origin is not, so a plain `<img>` showed "Image unavailable" on the phones (`ERR_BLOCKED_BY_RESPONSE.NotSameSite`).
- F-WM2a camera restore: a photo taken while Android ends Rora goes back to its conversation
  (`phase8b-camera-restore-2026-10-06.md`).
- Owner (W-M): a DM that did not go stays in its conversation until retried or deleted and is never sent by itself; 413
  and 415 release the journal like 400/403/404/422 (`phase8b-failed-sends-2026-10-06.md`).

Checks on `0bed06c2`: `test:account-state` 261/261, `test:mobile` 188 pass (3 Mac-only skipped), legal guard 2/2, `vite
build` passes with the private-data-plane assertion. For the integration (server notes): keep F-WA1's settle-by-
operation rule when `0001` restructures the queue; reconcile C6's "Delete message" for stopped rows with `0001`'s
"Remove from this phone"; C6's inline ProtectedVideo must show the sender's `_moderation.admission` state.

## 9. W-M Android segment so far (run WM1, on C5)

| Case | Result |
|---|---|
| M2 camera / picker / files | Deny shows "Camera access is off…" with Open phone settings in place; Allow while using opens the camera; Back cancels, nothing attached. **F-WM2a:** the capture was lost: Android ended Rora for memory while the camera was open (`am_proc_died` 12:26:40 local), restarted it at the start route, and `appRestoredResult` found no listener; fixed in C6, device check pending. Photo picker: cancel attaches nothing; four test squares chosen, three kept with "Up to 3 attachments per message."; one sent (server 274, 1 attachment) showed "Image unavailable" on C5 (the same-site defect, fixed in C6). File chooser: cancel, then the test file attached and removed |
| M3 private video | Blocked: a 4.35 MB test video sent from the A16 (278) is stored but answered 404 `MEDIA_NOT_FOUND` (server brief); C5 shows it as a file link whose tap does nothing and whose Save file says "no longer available". Now the server's media-admission work (handoff A8); player checks after C6 and the server's release |
| M5 Report (Android part) | One POST, 201, report `08449bf8-b614-4ca3-a41c-7857a41a7600`, open, reason Spam or scams, note asks for no action |
| M6 menus / keyboard / Back / history / overlays | PASS (history walked back in order; only the root's Back leaves; menu without Create or Log out; Back closes menu, inbox, sheets, details, then the keyboard before the conversation; the keyboard overlays without resizing) |
| M7 comments Reduce Motion | PASS (slide at normal motion; fade under Remove animations; settings restored) |
| M8 offline draft and queue | PASS (pending, never shown sent; draft kept through leaving and a restart; one copy after reconnect). Finding: the offline start screen ("Rora can't be reached") does not retry by itself when the network returns |
| Owner report (iPhone) | Sends lost in thread 2: nothing from 28 reached the server after 270; the vanishing of unsent rows reproduced on the A16 and fixed in C6; the iPhone-only part is with the iMac (brief) |
| M1 TalkBack, M4 call | Pending with the owner |

Briefs: `phase8b-product-readiness-android-2026-10-05-evidence/imac-brief-iphone-send-failure-2026-10-06.md`,
`phase8b-product-readiness-android-2026-10-05-evidence/server-brief-dm-video-media-not-found-2026-10-06.md`.

## 10. C6 integration installed on the A16 (7 Oct): pr-9 = `301af7af1c93cc6fc9a152dbb9da6d00ee80245c`

**Source.** `origin/server/c6-integration` `301af7af` = the server's media-safety client (`server/c6-media-admission`
`fd6aad99`) merged into our published C6 (`490eeb24`). Reviewed here before taking it: its three overlap answers (F-WA1
settles by operation id, with `settledSendIdsRef` for several sends in flight; Delete message and Remove from this
phone are one action; the sender's held media shows the server's state, a bare 404 never "review") and the fixes it
made during the integration. `android/phase8b-device-testing` was fast-forwarded to it (`490eeb24..301af7af`, nothing
else); all three `vercel.json` keep `git.deploymentEnabled: false`. Re-run on this tree after the install:
`test:account-state` 265/265, `test:mobile` 202 pass (3 Mac-only skipped), C6's contract files 22/22
(`c6MessagesPolish` 7, `sharedContentReturn` 4, `defaultTextFit` 4, `messagesSendReconcile` 7), legal guard 2/2; the
APK's `build:mobile` ran `vite build` and the private-data-plane bundle assertion.

**Build pr-9.** APK SHA-256 `d883440282962233bc5c802b70df10d7108f29085da9aa3eeea484bd6a0c873f`, 25,051,202 B, laptop debug signer `2883ac87…1556`, 1.0.0 (2), installed in place
(app data kept) 7 Oct 20:57:06Z; installed APK = built; web assets 159, digest `13d1fcb9…0786` = synced; cold start 1.22
s, account 30, registration 200 protocol 2 with display credential, tag `1a9835e1`, binding active
(`runs/c6/launch-pr-9.json`).

**Checks on the A16 against the current server (`256b58db`, before the media-safety release):**

| Area | Result |
|---|---|
| Composer | Attachment sheet: Take photo / Choose photos or videos / Choose files; the DM accept list is images and video only (server D-010: JPEG, PNG, WebP, GIF, MP4, WebM, QuickTime) |
| Pending media | A test photo: pending at 0.45 s → sent at 1.99 s → shown 96×96 (ProtectedImage) at 2.9 s; one server copy (283). Earlier DM pictures 237, 251 and 274 are now **shown** (C5: "Image unavailable"). Held video 278: **"Awaiting review"**, with no player, picture or link (`runs/c6/media-display.json`, `photo-send.json`) |
| Text sending | Answer cut (`rst`) and late answer: pending → sent with **never two copies** (C5 doubled for 0.9 s), one server copy each (279, 280); deliberate twins stay two (281, 282) (`runs/c6/1-*.json`) |
| Recovery | A refused send (413 at the request stage): "Not sent · File too large. Tap to try again", kept as an `unsent:` row (no queued action) through another conversation, leaving Messages, and a restart; **never sent by itself**, no server copy. Delete message, then Confirm delete in the same menu, removes it and its row; nothing sent (`runs/c6/recovery-refused.json`) |
| F-WA7b shared Verse link, then Back | From a cold start through the app's own navigation: one Back returns to the conversation with the same 182 rows, Rora in front (`7b-shared-return-clean.json`). Residual: the view comes back 126 px further down (scrollTop 3508 → 3634) |
| F-WA3 inbox swipes at 1.3 s | Two cold-start runs: 39 of 40 section swipes landed, every first visit included (C5 lost 2 of 6), and 8 of 8 swipes past either end stayed put (no wrap); an edge start was ignored, a slow short drag settled back, a vertical swipe scrolled within the section, every tab tap selected, 0 inbox POSTs. The one miss (returning to Mentions, first run, untraced) did not recur in a traced rerun of 30 swipes (`swipes-trace-1300.json`: every touch started inside the list and received 3–10 moves, and no list was replaced under a finger). Cause not established; kept as a watch item |

**Harness correction (7 Oct).** In W-A 7b on C5 (§7: "the first hardware Back minimized Rora") and in the first try on
pr-9 (`runs/c6/7b-shared-return.json`), the minimizing came from this harness. It reached the conversation with
`history.pushState({}, …)`, an entry with no React Router index. React Router's next push then wrote `idx: NaN`, and
`historyBackAction` treats a numeric index that is not above 0 as the start of history (`NaN > 0` is false), so Back
minimized Rora. The C5 gap itself (Back lands without the conversation or its place) stands; on pr-9 the clean run
shows it fixed. The script now navigates through the app.

Product hardening for the next batch: treat a non-finite index like no index (`Number.isFinite`). The app needs this
too: the self-Verse back guard (`verseNav.jsx`) pushes an entry without an index, so a later push there carries NaN.

**Incident (owner action).** During the delete test, a long-press on the test message's text started Android's text
selection, and a tap then hit the selection toolbar's email shortcut. That opened Gmail compose on the phone's
Google account, with the word "refused" (from the test cue) in the body and no recipient. Nothing was sent. The compose
screen was closed; Gmail may have kept it as a draft, so please delete it if present.

**Readiness for the production media tests (handoff A1–A9).** The A16 runs the integration candidate, and its client
behaviour holds against the current server. It is ready once the server releases the media-safety backend and the
iPhone runs the same commit.

Still to run on pr-9:
- with the owner: W-M M1 (TalkBack) and M4 (a call), and the visual check of the edit UI and the down button;
- by this track: the camera-restore device test (F-WM2a).

## 11. Live media window, Android side (7 Oct): production `ae721153`, A16 pr-9 = `301af7af`

**Gate.** The server released media safety (`ae721153`: server = tested `a6c22217`, website client = `301af7af`) and the
coordinator opened the window. The A16 checks:
- The live API's `/health` reports `deployedSha` `ae7211531cbb…`.
- `main`'s client source differs from the A16's `301af7af` only by a new test file.
- The A16's binding is active and phone notifications are on.

**Setup.**
- **Conversation:** a new DM **210**, mr.jj (30) → @rora (54), whose side is the website. It was started with Rora's
  own contact search (23:07:10Z).
- **Test media,** made for the window and benign, recorded by digest only:
  - JPEG 86,239 B (`92dd8d68…`);
  - WebM 177,992 B (`9dc0f6d8…`; VP8, 6 s test pattern);
  - MP4 346,789 B (`7c1d56da…`), recorded on the A16 (H.264, 6.5 s). Its frames were checked first: the test pattern,
    the player and status-bar icons only;
  - a second JPEG for the offline case, 159,472 B (`9ad3ab70…`).
- **Driving:** every case was driven through Rora's own UI with real taps (`scripts/mw-case.mjs`, `mw-common.mjs`).
- **Window:** opened 23:07:06Z; the Android-driven cases ended 23:43:45Z.

| Case | Result |
|---|---|
| A2 photo | **PASS.** 287: pending → "Sending…" (2.2 s) → "Checking media…" (4.3 s) → shown 1600×1200 (9.0 s); one server copy; admission → visible 4.77 s |
| A3 video (picker) | **Released automatically; plays.** MP4 288: 19.3 s admission → visible, playable 25.1 s after the tap. WebM 290: 18.4 s, playable at 22.2 s. **Defect F-MW2 (server):** the sender saw "Awaiting review" during the automatic check (288: 6.6–23.3 s), because conversation reads drop `_moderation.admission` (brief §1) |
| A5 playback (the A16) | **PASS.** 288 and 290 play from a real tap; a seek to 60% fires `seeked` and plays on; the API answers 206 with `Content-Range`. Save opens Rora's Export panel, which downloads the file; "Share or save a copy" opens Android's share sheet, closed with nothing saved. The recipient side on the website is the owner's check |
| A6 text while media is checked | **PASS.** 289 was sent 3.9 s after the MP4, while the MP4 was checked; sent in 1.2 s, never waiting for the video |
| A6 restart | **PASS.** Rora was stopped and relaunched while 290 was checked: one row, nothing resent, released and playable |
| A6 Remove | **PASS.** A media send held on the phone before it left (its POST never reached the server), then Rora restarted. The row said "Pick the same file again to finish sending, or remove it." Remove from this phone → Confirm delete: cancel 200 `cancelled`, the row gone, the caption back in the composer, no server copy |
| A6 offline and reconnect | **PASS.** 292 stayed pending, never "sent", through 11 s offline. After reconnecting it was sent once under the same operation, released after 2.95 s and shown |
| Screening reuse (same user, identical file) | Photo 2.31 s (new: 2.95–4.77 s); WebM 4.26 s (new: 18.39 s) |
| A7 | @rora on the website as recipient: the server correlates its records (ids in the brief). The A16 as recipient: waits for the owner's sends from the website (the A16's push watcher is running) |
| A8 (278) | Waits for an authorized reviewer (held-media queue). 278 still reads `quarantined` / `under_review_notice` |

The sender saw each release 1.6–2.2 s after the server's `visibleAt`, so even a 2.3 s check flashed "Checking media…".
The server's clock ran 1.56–2.13 s ahead of the laptop. Timings, ids and operations for the server are in
`phase8b-product-readiness-android-2026-10-05-evidence/server-brief-media-window-2026-10-07.md`.

**F-MW1, a client defect: prepared, not installed.**
- **Seen:** a text sent by a real tap showed two pending rows for about a second, the pending row (`tmp_…`) and the
  journal's copy (`tmp_saved_<op>`). The server stored one copy. A/B: 293 by a script click showed one row; 294 by a
  real tap showed two.
- **Cause:** `sendMainMessage` writes the submission's journal row (`prepare`) before its job joins the queue. A real tap
  renders inside its own event, in between, so the saved-submission recovery effect took the screen's own new
  submission for one left by an earlier session. The retry of a kept refusal had the same gap. The earlier pr-9 send
  cases pressed Send with a script click and could not see it.
- **Fix:** on local `android/c7-mw-fixes` `20bfa8ee`, together with `5099ed31`, the planned hardening of Back against
  `idx: NaN`.
  - Contract tests 268/268, including replay tests that fail without the fix; mobile 203 passed, 3 skipped; legal guard
    2/2; mobile build and bundle assertion pass.
  - Not published or installed until the next coordinated batch.

**Still to do with the owner.**
1. On the website as @rora: open the conversation from mr.jj; its photos show and videos 288, 290 and 295 play (A5,
   recipient side).
2. With the A16 in the background: send a photo, then a short video, from the website to mr.jj. The watcher records the
   pushes (none before release, exactly one each after) (A7 on a phone).
3. Then the A16 opens the received media (A5, Android recipient side).

Owner cleanups still open from earlier rounds: discard the unsent "Shared from Rora" compose in iOS Mail (iMac) and any
"[8B test] share check" Gmail drafts on the A16.

## 12. Codex takeover orientation (8 Oct)

See [the C7 takeover and closure report](codex-c7-android-main-media-closure-2026-10-08.md) and its adjacent evidence.
Read current Android/iPhone/server handoffs and contracts; fetched refs normally; preserved local C7 work and owner
files. Independently verified installed pr-9 APK, debug signer and web assets, and connected to the running Rora WebView
over USB for a harmless evaluation. Public API `/health` still reports `ae721153`.

C7 integration is next: local F-MW1/Back hardening plus iOS F-I1/F-I2. The iPhone already runs T2 with its two fixes;
old instructions to reinstall C6 or repeat A1 are superseded. No C7 server candidate receipt was available after fetch.
The two zero-event Android A7 receipts are already tracked and remain inconclusive. No messages, installations or
runtime changes were made during orientation; Main/media and beta readiness remain open.

## 13. C7 client ready (8 Oct)

Client C `f489267a4a880f18618bd6e473f41e50339fa352` integrates F-MW1, finite-index Back and both iOS recovery fixes; both overlapping protections survive. Cold offline startup retry is also fixed. The build helper now pins source/SHA and separates installation. Account-state 274/274, mobile 203 pass/3 Mac-only skips, focused contracts 72/72, Chromium 16/16, legal guard 2/2 and 306 bindings, scoped lint, 11 helper checks and the complete local APK build pass.

Published handoff: `docs/mobile/product-readiness/c7-2026-10-08/android-client-ready.json`; detailed proof and bounded residuals are in the C7 report above. No interim installation or live window. pr-9 remains installed. The next dependency is server-candidate.json naming the combined R; actual phone and live acceptance remain open.

## 14. Exact C7 R installed (9 Oct, 00:31Z)

**C7_ANDROID_INSTALLED**: revision 1, R `b4642c052118e47f296f9373b494e0deb673d1ae`, unchanged client C `f489267a4a880f18618bd6e473f41e50339fa352`. Built pr-10 in isolated `C:/rw/c7r1`, installed with the existing debug signer using `adb install -r`, and verified installed APK bytes and loaded web entry. Cold launch, account 30, same session fingerprint, both draft hashes and notification-enabled state pass; no open conversation remains. No uninstall, clear, test send or live window.

Current handoff is `docs/mobile/product-readiness/c7-2026-10-08/android-install.json`; exact artifacts and preflight proof are in the C7 report's `install-r1/` evidence. Production still reports `ae721153`; live F-MW2 and physical acceptance await C7_LIVE and the owner cue. This supersedes §13's pending-install state without claiming Main/media readiness.

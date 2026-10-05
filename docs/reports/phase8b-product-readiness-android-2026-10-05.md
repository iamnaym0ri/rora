# Phase 8B product readiness: Android track (laptop, Galaxy A16), 2026-10-05

**To:** the central coordinator, through the owner. **Brief:** "Rora — coordinated execution to product readiness",
Android Claude assignment (`docs/parking.md`, 5 Oct 2026, 14:52–14:54 Chicago). **Evidence:**
`phase8b-product-readiness-android-2026-10-05-evidence/`. **Status file:** `docs/mobile/product-readiness/android-status.json`.
**Owner copy:** `C:\Users\Joshua\Downloads\roraDev\2026-10-05-phase8b-main-closure-android\`.

**Status: LIVING REPORT, checkpoint 3. Stage 2 (Main), WORKING — not `MAIN_ANDROID_READY`. Candidate C2 = `20480424bcea678cb22495c769441ff23737f53e` (published, installed on the A16 as pr-4). Correction: checkpoint 2 was written at 22:24Z, not "22:30Z" as its header said.**

Statuses: PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT. Tiers: *live* (real server, real app on the A16),
*harness* (an answer injected through DevTools before the server; the case says which), *unit/contract* (node).

## 0. Current pins

| | Value |
|---|---|
| Code tip | see §2 and the status file (moves as fixes land) |
| Inputs integrated | server S-next `6b88d0c3a341061a2e078bde50852f3663331330` (merged via docs-only `38a910cf`); Android `a8bda4575b7af72dc44712ade4980cad3f63f7cc`; iOS `04ffe41f0274487fa8f3829746c8bdc9b32edff5` (text size), `5124908aae2600d4367b008e860a20261a454e19` (docs), `698541d335a5f715cb8fa8445f2dd7423f58ccbc` (build helper) |
| Server (reported) | S-next `6b88d0c3` on the API and dispatcher (server report; this track read the live v2 API through the A16 session, §3.1) |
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

Still needed live, with `[8B test]` traffic (W-A step 6): 1 → 2 → 10 messages from the iPhone become one row reading
1 / 2 / 9+ while the inbox is open (realtime) and closed; explicit Read and Mark all read moving the DM read position
(and the Messages badge), Dismiss then a new message bringing `dm:2` back; read elsewhere; a live expired token (> 15
min); account switch (W-S); the badge on the inbox icon; two senders when a third adult exists.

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

## 4. Builds on the A16

| Tag | Source | APK SHA-256 | Installed | Notes |
|---|---|---|---|---|
| mc-n1 | `a8bda457` | `efc8d587…618fa` | 18:52:30Z | carried from the previous checkpoint; = C0's Android app code |
| pr-4 = **C2** | `20480424` (C1 + accessibility batch) | `5c08a3f692a4ba3ccb3b39c4ae9175e27af52653ac278030f80ec06c3ffeef1c`, 25,040,182 B | 22:25:50Z, in place | web assets 159, digest `4bc4fd38…4054` = synced; accessibility PASS (§3.4) |
| pr-3 = C1 | `7c71eb67` (owner decisions on `53803f26`) | `daca5825f34eb31cd09d23b4bb035be70b75082563c21bccaf23cffa7d21047a`, 25,039,118 B | 22:22:13Z, in place | web assets 159, digest `bffe4423…80bc` = synced; cold 1.1 s, account 30, binding active. Menus (`runs/menus-pr-3.json`): **PASS** — phone menu Settings / Verse Settings / Take the tour / Send feedback / Report a bug / Cancel (no Create on Main, no Log out); profile sheets without Main posts; no Create or composer on Feed, Overview, Verse Hub, Messages; Settings shows Log out |
| pr-2 | `040b5a9c` (+ history fix, launcher fix, Main posts) | `7d80d5fd53918dcd15cd3edcbc57a088d10893235a888a64afcbe50fa1f78ddd`, 25,050,954 B | 22:07:14Z, in place | history PASS, launcher PASS, Main posts PASS (§3.2–3.4) |
| pr-1 | `b864faaa` (inbox v2) | `3d714b5c012e0542d0e86f11c02c7efca91fb9a6660a8bd877a31309ffbc241b`, 25,039,018 B | 20:59:41Z, in place, data kept | debug signer `2883ac87…1556`, 1.0.0 (2); web assets 159, digest `bdb8acc7…8918` = synced; Firebase app id as before. First launch (`runs/launch-pr-1.json`): cold 1.45 s, account 30, registration 200 protocol 2 with display credential, binding `active`, tag `1a9835e1` (unchanged) |

## 5. Cross-track findings (evidence for the existing owners)

| Finding | Owner | Evidence |
|---|---|---|
| Observation, not a defect yet: inbox v2 still returns an old friend request (`event:36`, March) as `actionable` although its sender resolves to "Unavailable account" (`actor_id` null). The shared row keeps Accept/Reject as for any request. Whether accepting a request from an unavailable account should still be offered (or the server should resolve such requests) is a server/product answer; this track did not press either button | server | `runs/inbox-v2-live-readonly-2039Z.json`, `runs/inbox-pr-1.json` |

## 6. Windows and owner asks

To be scheduled through the owner (W-A, W-M): see the status file's `nextRunnableWork` until this section is filled.

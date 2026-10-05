# Phase 8B Main acceptance: Android follow-up (laptop, Galaxy A16), 2026-10-05

**To:** the coordinator, through the owner. **Brief:** "Main acceptance continuation, reconciled 5 October 2026"
(`docs/parking.md`, §7). **Evidence:** `phase8b-main-acceptance-android-followup-2026-10-05-evidence/`.
**Status: LIVING REPORT, checkpoint 1 (19:10Z). `ANDROID_B_NEXT_PROPOSED`: B-next = `a8bda4575b7af72dc44712ade4980cad3f63f7cc`**
(built on B `6397f654`; S `1941fe5e` still, since S-next is not published). Installed on the A16 as mc-n1. Not
`READY_MAIN`: live W-A, the server's inbox/review/F1 work and the owner rows remain (§5–§6).

| B-next | |
|---|---|
| Build source | `a8bda4575b7af72dc44712ade4980cad3f63f7cc` (this report's commit is a docs-only successor) |
| A16 install | mc-n1, APK `efc8d5873d1526d5d862557872bbd8222ba55bbf4c0629a185a8ccadc69618fa`, 25,036,194 B, laptop debug signer `2883ac87…1556`, 1.0.0 (2), 18:52:30Z, data kept; web assets 159, digest `b4c332ab…51ab2` = synced |
| Registration | 200, protocol 2, display credential, binding active (tag `1a9835e1` after the 17:43Z sign-in) |
| Tests | `test:mobile` 155 pass, 1 skipped; `test:account-state` 150/150; legal 306 (no bound file changed) |
| For the iMac | shared JS/CSS only (no native change): merge `a8bda457`, build clean, check inbox swipes in WebKit, Reduce Motion fades, the `rora:text-scale` hook with its native Dynamic Type bridge, Create on Main → "Posted to Main" → Delete, the blocked-profile view, the attachment chooser's types |

Statuses: PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT. Tiers: *live* (real server, real app), *harness*
(an answer supplied through DevTools before the server), *unit/contract* (node).

## 1. Orientation (18:30Z)

| Item | State |
|---|---|
| Checkout | `android/phase8b-device-testing` at `7f93d4c0` (docs) on B `6397f654d895604caede416f54693beeedb30b41`; owner's `docs/parking*.md`, `.claude/settings.json` and untracked status report preserved |
| A16 | mc-b2 = B, APK `3b110eb12bebc07264b537f757981d42aff7c412301fc8652fdd1ce83fdb3183`, signed in as mr.jj (30), binding active, protocol 2; accessibility off, animation scales 1.0, font scale 1.0 (the values restored after any check) |
| iOS | `5351f034` (docs only after `e4695790`), then `e2cc6ea3` at 18:31Z: the iMac merged Android `7f93d4c0` (B) |
| Server | `origin/main` still `62adecf9` (S `1941fe5e`) at 18:43Z: S-next not yet published |

## 2. Changes since B (B-next candidates, committed locally)

| Commit | What | Tier so far |
|---|---|---|
| `14c6cb58` | A held Main create says "Your post is in review" (feature-detected `review` on the create answer; today's 201 reads as published, as before) | contract 3/3; live needs S-next |
| `b1b64112` | Attachment types per send surface, from the server's parsers (DM/Look Into 3×12 MiB of 14 types; Channel Hub reply 1×10 MiB of images/PDF/text); inline refusals | unit 9/9 incl. a server-mirror test |
| `c05bb6c8` | A reread keeps loaded history beyond the server's 200 (no lost pages, no jump) | unit + contract |
| `810dd7e1` | The profile of someone you blocked says "You blocked @name." with Unblock (was a dead "Retry") | contract 2/2; **live PASS** (mc-n1) |
| `5899f2a0` | Reduce Motion: sheets fade, swipe settles are instant; larger-text resilience keyed on a measured scale | unit/contract 12; **live PASS** (mc-n1) |
| `7d973948` | Inbox section swipes; rows ready for one row per conversation; no "Someone" | unit 19; **live PASS** for swipes and rows (mc-n1); grouping waits for the server |
| `a8bda457` | Author delete of the Main post just published or held, confirmed | unit/contract 11; **live PASS** (mc-n1) |

## 3. Results on B (mc-b2) this session

| Check | Status | Evidence |
|---|---|---|
| S3 Block from a profile's "…" (30 → fixture 54, not friends) | **PASS** (live): `POST /settings/blocks` 200, relation `block` | `runs/block-report-s3.json` |
| Unblock from the blocked profile | **FAIL (fixed in `810dd7e1`)**: the page became a dead "Retry" | same |
| Unblock from Verse Settings › Blocked Users | **PASS** (live); state restored ~18:38Z | `runs/s3-restore-and-report.json` |
| S3 Report: opens a named "Report" sheet (13 categories), Cancel closes it | **PASS** (open/cancel); submission is a W-M row with the server's moderator | same |
| Camera permission J2 | PASS on mc-b2 (carried; code unchanged) | previous report §8.2 |

## 4. Inbox (§2A), accessibility, Main delete

### 4.1 Inbox identity, grouping and swipes (`7d973948`)

**Where "Someone" comes from: a server data gap, not client mapping.** The DM producer
(`backend-logic/pushArch/dmNotificationProducer.js:25-36`) writes one inbox event per message per recipient with
`actor_id` but no `actorUsername` / `actorDisplayName` / `actorPfp` (every other producer writes them); DMs have no
group key (`inboxModel.js:15-35`); the read path does not hydrate identity from `actor_id`
(`inboxService.getInbox :1286-1314`). The client fell back to "Someone" and an initial. The full trace and an
additive contract proposal for the server are in `inbox-contract-proposal.md` (evidence folder).

Shared client, built against the proposal behind feature detection (no request change until the server publishes):

| Part | State |
|---|---|
| Section swipes (left next / right previous, existing order, finger-following, settle or cancel, ends without wrap, per-section scroll and rows kept, vertical scroll, 32 px edge guard for back gestures, select mode, Reduce Motion, tablist/tab/tabpanel with arrow/Home/End) | built; unit 9/9; device check next on B-next |
| Rows: a row that does not name its sender claims no name ("View profile"), a person without a picture gets the black default avatar | built; device check on B-next |
| One row per conversation, "@name · N new messages", text capped "9+" (exact count kept), group sender summary, no bodies, conversation unread never cleared by the inbox | built against the proposal; **DEPENDENCY HOLD** on the server's published contract |
| Live §2A acceptance items (identity, 1/2/10 → one row, filters/pagination/reconnect, read elsewhere, account switch) | DEPENDENCY HOLD (contract), then W-A |

### 4.2 Accessibility (`5899f2a0`)

Reduce Motion: sheets fade where they stand instead of sliding, swipe-back and tab settles are instant, the device
chooser's swipe-close is instant, and one `prefers-reduced-motion` block covers Main's sheets, menus, panels and
overlays; default motion is unchanged (asserted). Larger text: a measured probe marks `<html data-rora-text-scale>`
at 1.12× or more (Android's WebView follows the system font size); rules keyed only on it keep profile buttons,
the dock badge and the top-bar title from clipping; the iMac's native side can enlarge text and dispatch
`rora:text-scale` (no-op by default). Device checks on B-next: Remove animations on/off, font scale max (restored).

### 4.3 Author Main delete (`a8bda457`)

**Discoverability gap (product decision for the coordinator):** after publishing, an author's Main post appears
nowhere in the app: the Feed shows joined-Verse posts only (`contentDeliveryService.js` requires a Verse
subaccount), profiles show the Verse library only (since `dabb08a5`, 24 Aug), and the client never calls the
friends-only Main post route. There is no Main-post menu to put Delete in. Delete is therefore offered where the
author can reach their post: the composer, after publishing, now shows **"Posted to Main"** with who can see it,
**Delete post** and Done (in the app this replaces a toast nobody saw; the website keeps its toast), and the held
panel offers Delete too. Author-only, confirmed (Keep it / Delete), inline error with Try again, removed only after
the server answers; `DELETE /rora/main/content/:id` (own `user_id`, `verse_type` null), 404 = already gone.

### 4.4 Device results on mc-n1 (B-next), 18:53–19:03Z

| Check | Status | Evidence |
|---|---|---|
| Inbox swipes: all six sections left then right, no wrap at Social or All, a start at the screen edge ignored, a slow short drag settles back, a vertical swipe scrolls (420 px) in the same section, Back closes | **PASS** (live, real touch) | `runs/inbox-mc-n1.json` |
| Inbox rows: no "Someone"; DM rows show "View profile" and the default avatar (identity waits for the server) | **PASS** for the client half | same |
| Reduce Motion (animation scales 0, relaunched): query true, the menu sheet opens with fades only and closes by fading where it stands; default unchanged (rise, slide) | **PASS** (live) | `runs/a11y-mc-n1.json` |
| Larger text (font scale 2.0, relaunched): `data-rora-text-scale="2"`; profile labels not clipped (the inbox icon's badge overhangs by design at every size) | **PASS** (live; profile surface) | same; settings restored exactly |
| Author Main delete: Private tweet → "Posted to Main · Only you can see it." → Keep it → Delete (200) → composer closes; GET 404, repeat DELETE 404 | **PASS** (live) | `runs/delete-mc-n1.json` |
| Delete error path: a failed first DELETE → "It wasn't deleted. Check your connection and try again." with Try again → 200 | **PASS** (harness for the failure, live retry) | `runs/delete-fail-mc-n1.json` |
| Delete confirmation with real taps: not inert, focus inside (its Close first), real Keep it closes it, real Delete deletes | **PASS** (live, real touch) | `runs/delete-realtap-mc-n1.json` |
| Blocked profile: real-tap Block → "You blocked @rora." with Unblock (no Retry) → real-tap Unblock → "Unblock rora" → relation none, profile back | **PASS** (live, real touch) | `runs/blocked-view-mc-n1.json` |
| Camera permission (J2) | PASS on mc-b2, carried (camera path unchanged) | Main-closure report §8.2 |

## 5. Dependencies and asks (for the coordinator)

| Ask | Owner | Needed for |
|---|---|---|
| Inbox: fill actor username/display name/picture on DM carrier rows (proposal §6), then publish the grouped contract (proposal §2–4, or the server's own) | server | §2A identity now; grouping rows |
| S-next: additive `review` on a held Main create (201) | server | §7.2 item 2 live |
| F1: the author's `GET /verses/aesthetic/posts/get` 404 | server | live held-edit acceptance |
| S8: zoned timestamps (also `activity_at` in the inbox proposal) | server | iPhone time display; inbox ordering |
| Correlate the A16's 17:43:24Z logout (detach `logout`) and 17:43:40Z registration (201) | server | W-S |
| A W-A slot (§6): B-next is installed on the A16 now | owner | lost-send/history live proof; inbox traffic |
| **Product decision:** Main posts are not visible anywhere after publishing (Feed = joined Verses; profile = Verse library). Restore a surface (e.g. the author's own Main posts on their profile, friends' Main posts in the Feed or Friends Corner), or keep Create on Main as publish-and-confirm only | coordinator / owner | Main create/edit/delete acceptance beyond "just published"; second-viewer checks |
| Main delete server notes: `deleteOwnedMainContent` is not transactional (saves/likes/comments go before the post); media cleanup only queues a CDN purge; comment deletion writes no audit record (confirm intended) | server | cleanup integrity |
| Verse-phase notes from the attachment review: the Verse chat block keeps a wide `accept` (`chatBlock.jsx:1581`); Verse `/dm/message` and `/chat/send` declare 4 files while the parser takes 3; Look Into work-discussion replies drop picked files; the group avatar goes through `uploadChat.single` | Verse phase | — |
| Discard the two unsent "[8B test] share check" Gmail drafts the S4 check may have left on the A16 | owner | cleanup |

## 6. Android window plan (proposed; scheduled through the owner)

**W-A (Android drives the A16; about 30–40 min plus inbox; on B-next).** Accounts: A16 mr.jj (30) sends; the owner's
iPhone (28) only receives, and sends when asked. The iMac does not drive, send or switch. Nobody else reads the
30–28 DM during the window. Script `scripts/msgs-closure-check.mjs` (each case asserts the server's copies by the
cue's exact text and the visible pending/confirmed rows every 50 ms; a cut answer is cut at the response stage, after
the server has the message, so it never masquerades as a lost send):

| Step | Case | Owner |
|---|---|---|
| 1 | `rst` dropped answer; `hang` answer never comes (let go after the reread); `late` answer 4 s late | none |
| 2 | `twins` two deliberate identical messages; `twins-rst` the same with the first answer cut | none |
| 3 | `attach` a picture with its answer cut; `away` answer held while leaving Messages and coming back | none |
| 4 | `older-cap` the whole history loaded (131 messages here, under the server's 200; beyond 200 is unit-proven), reader parked mid-history, own send rereads: rows kept, no jump | none |
| 5 | `peer` with the DM open: the owner sends P1, edits it, deletes it, sends P2 (each when asked) | iPhone: 4 actions |
| 6 | Inbox §2A on the A16 with the DM closed: the owner sends 1, then 1 more, then 8 more → one row, "1", "2", "9+"; open the inbox sections, swipe both ways; read elsewhere then one more message → the same row | iPhone: 10 + 1 messages |

Restore: nothing to restore on the phone (no setting changed); the cues are labelled `[8B test] closure …`.

**W-S (about 20 min, server correlates).** The A16's 17:43Z logout/sign-in is already recorded (A7 PASS on the A16
side): the server first correlates it. Then, if the server asks: "end this session" for the A16's named session from
a second mr.jj session, and the replacement path the UI can actually exercise (stated precisely).

**W-M (short sections).** On the A16: author Main create (held/visible), delete (B-next), second-viewer look by the
owner; likes, comments, save/unsave on that post; private media playback/export and camera capture/send in the DM;
one call A16 ↔ iPhone; real TalkBack (owner's hands, script in the Main-closure report §8.1); Report submission with
the server's moderator present.

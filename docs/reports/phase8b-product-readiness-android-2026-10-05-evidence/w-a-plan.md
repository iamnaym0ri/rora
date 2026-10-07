# W-A plan — Android messaging and live inbox acceptance (run label WA1)

Runbook: coordinated Main physical acceptance (Step 1), as amended by the coordinator's deployment-control and C5
continuation addendum of 6 October (`docs/parking.md`). Lead: Android Claude (drives the A16).
Accounts: A16 = 30 mr.jj; iPhone = 28 iamnaym0ri (owner operates it **only** on the OWNER cues below; the iMac does
not drive it). Conversation: thread 2 (30 ↔ 28). Server: read-only correlation under its deployment hold. Baseline:
C5 `be3ba72de6b59665fafd4b3652d68412eba85fdc` on both phones (A16 pr-8, APK `2353389d…1eea`; iPhone via iOS merge
`a835b42f`), backend `256b58db` (API and dispatcher). Every cue text starts with `[8B test] WA1 <step>`. Evidence:
`runs/wa1/`.

**Start:** the owner's **START W-A**. The website is live on the reviewed source (server handoff
`SERVER_PREFLIGHT_READY` including website cases: main `e913970e`, Vercel `dpl_HEQbXXKpqdxCPSaQzULBv2x1eHiS`), so no
case is deferred and step 6 runs on it. Checked by this track at 15:02Z (read-only): both https://rorasocial.com and
https://app.rorasocial.com answer 200 with `/assets/index-u7rCeL4Q.js`, 4,167,317 B, SHA-256 `98db3231…4d1d`, as
handed off; the A16 awake, unlocked, Rora in front, installed APK = pr-8 = C5, signed in as mr.jj (30), on Feed with
the inbox and every conversation closed; the server `/health` 200 on `256b58db`; account 30's friends are 28 and 54.
At the cue: fresh unread counts (0a), and nobody else sends or reads (the iMac paused; the server correlates
read-only; **mr.jj's browser stays away from the conversation until step 6**, because an open conversation reads it
and would move the A16's counts). The A16 has a secure lock screen: the owner keeps it unlocked.

**No pushes.** The Android branch carries no deployment guard yet, so evidence and reports stay local (this folder
and the roraDev owner copy) until one coherent handoff from a guarded branch.

| # | Who | What | Expected / recorded | Tool |
|---|---|---|---|---|
| 0a | auto | Baseline: inbox v2 counts, `dm:2` row, Messages unread, thread 2 newest id, recovery store | recorded, not assumed zero | `preflight-check.mjs` |
| 0b | auto | Keep a normal inbox snapshot token for the natural-expiry case (private scratch file; length and time only in evidence) | usable ≥ 15 min later (step 5) | `inbox-expiry-live.mjs capture` |
| 1 | auto | A16 sends, one case per run: `rst` (answer cut after the server's 201), `hang` (answer never comes) + follow-up, `late` (4 s), `twins` (two deliberate identical), `twins-rst`, `attach` (8×8 PNG, answer cut), `away` (leave Messages and return while the answer is held), `older-cap` (whole history loaded by scrolling, reader parked, own send rereads), `race` (an older page held while the own send rereads) | each cue settles as exactly one sent copy (twins: two); the server holds exactly one message per operation (`/actions/main_message/<Idempotency-Key>`), twins two distinct; attachment present; no lost rows; reader's row stays. Lost/held/late answers are a **harness** condition at the response stage; the sends reach production for real | `wa-send-cases.mjs <case>` |
| 2 | **OWNER** | iPhone: send `[8B test] WA1 2a` (1 message). Then, when asked, `[8B test] WA1 2b` (1 more). Then, when asked, eight messages `[8B test] WA1 2c1` … `2c8` | A16 (conversation closed): one `dm:2` row; `1`, then `2`, then `9+` with the exact count 10; @iamnaym0ri / missMakim4 and her picture; inbox badge and Messages badge consistent with the server; opening the inbox sends no POST | `inbox-live-step.mjs` snapshots after each cue |
| 3 | **OWNER** + auto | Inbox open on the A16; iPhone: send `[8B test] WA1 3` | the same row updates in place (`9+`, exact 11) without reopening; then real-touch section swipes both ways, no wrap at either end, edge start ignored, slow drag settles back, vertical scroll, real taps on every tab; **0 inbox POSTs** throughout | `inbox-live-step.mjs`, `wa-inbox-swipes.mjs` |
| 4 | auto + **OWNER** | Live actions on the A16: Mark read on `dm:2`; Dismiss `dm:2`; iPhone: send `[8B test] WA1 4`; then Mark all read once | Mark read: thread 2 read position to the observed message, `dm:2` unread 0, Messages unread 0; Dismiss: row gone, nothing read; the new message brings `dm:2` back with 1; Mark all read: before/after recorded (unread March events become read — not restorable); the old request stays as the server now presents it (unavailable, Dismiss only) and is never treated as actionable | `inbox-live-step.mjs --action=…` |
| 5 | auto | ≥ 15 min after 0b: the staged Dismiss on `dm:2` is sent carrying the genuinely expired token | the server answers 409 `inbox_snapshot_expired`; the app sends **one** POST only, re-reads and says "Your inbox was out of date … It's up to date now."; the user's renewed Dismiss then works under the current snapshot. Tiers: live expiry; the token substitution is the harness | `inbox-expiry-live.mjs stage`, then `forget` |
| 6 | **OWNER** (iPhone, then browser) | iPhone: send `[8B test] WA1 6a` and `[8B test] WA1 6b`. Then in the main browser, reloaded first, signed in as **mr.jj** on the website (`index-u7rCeL4Q.js`): open the conversation with iamnaym0ri (read it); then close it | the A16, conversation never opened there, shows `dm:2` back to "No new messages" and Messages unread 0 | `inbox-live-step.mjs` before/after |
| 7a | **OWNER** | A16 opens conversation 2. iPhone, one at a time when asked: send `[8B test] WA1 P1`; edit it to `[8B test] WA1 P1 edited`; delete it; send `[8B test] WA1 P2` | each change shows on the A16 in place, in order, without reopening; earlier pages and the reading place kept; own read state follows | `wa-peer-watch.mjs` (background) |
| 7b | auto | The shared Verse link already in the conversation (message 23): open it from the DM, then Back | known gap: expected to land without the conversation or its place; if so, confirmed as a defect. The repair (`8ca9fb88`, in the local C6 preparation `a60312e6`) goes through the guarded integration handoff after the window; both phones are rebuilt to the agreed candidate and 7b is rerun | `wa-shared-verse-return.mjs` |
| G | auto + **OWNER** (iPhone, then the browser signed in as @rora) | Two-sender group with 28, 30 and the controlled adult 54 (@rora); all three are friends (owner, 6 Oct; 30's friends checked 15:02Z). The A16 creates `[8B test] WA1 G` with @iamnaym0ri and @rora through Rora's own sheet and leaves it (`wa-group-create.mjs`). Then iPhone: send `[8B test] WA1 G1`; @rora on the website: send `[8B test] WA1 G2`. The A16 never reopens the group | one group row, "@iamnaym0ri and @rora · 2 new messages", grouped (one row for the conversation) | `wa-group-create.mjs`, then `inbox-live-step.mjs --thread=<group id>` |
| end | auto | `W_A_DONE` (every case above, step 6 included): conversations closed on the A16; Android automation stops, so the owner can say START W-I for the iMac; results kept locally for one coherent handoff | accounts left as they were (A16 30, iPhone 28, @rora on the web) | — |

Restore/cleanup: nothing is deleted. The test messages stay in the controlled conversation, labelled. Read and
dismissed states changed by steps 4–6 are recorded before/after and are not restorable. The private token file is
deleted at step 5.

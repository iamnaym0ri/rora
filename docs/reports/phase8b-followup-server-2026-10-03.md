# Phase 8B follow-up after checkpoint 3 — server (2026-10-03/04)

> **Correction, 2026-10-05 Main-closure orientation:** the historical D3-b non-delivery conclusion below is superseded. Message 214/event 1812 reached the iPhone (NSE display/avatar 200 at 00:22:08.3/09.6Z Oct 4) after A16-only logout; same-account D3 scope passed. Only the separate message 215/event 1813 was lost. Events 1814–1816 and Android G8/event 1799 are correlated. See [the reconciled server status](phase8b-three-way-status-server-view-2026-10-04.md) and [Main-closure coordinator receipt](phase8b-main-closure-server-2026-10-05.md). The owner has now selected the bounded fixes; the current sequence is Main baseline M, Verse acceptance, then final C/distribution. Do not use this report's old pending decisions or mandatory D3 redo as current instructions. Historical evidence below is retained.

For the coordinator, via the owner. One report for the brief "Rora Phase 8B — focused server follow-up after checkpoint 3" (`docs/parking2.md`). The server-wide evidence is in `docs/reports/phase8b-followup-server-2026-10-03-evidence/`. The detailed reports of the three parallel tracks sit next to it:
- `phase8b-followup-messages-2026-10-03.md`
- `phase8b-followup-edit-gate-2026-10-03.md`
- `phase8b-followup-moderator-tools-2026-10-03.md`

**State: everything below is built, verified and live (`main` = `235840be`, 2026-10-04 04:29Z). What remains is phone retests and owner decisions (§9, §11).**

## 0. First page

| Brief item | Result | Where |
|---|---|---|
| §2 live window, read-only support | Both phones on protocol 2. Every accepted v2 push was followed within 1.7–2.6 s by its display lookup (time-correlated); one exception was delivered while its chat was open. No deploy, configuration or schema change during the window. One owner-approved dispatcher restart (§6). | §2 |
| §2 D3 (same account, two phones) | **Bindings and scope: pass.** D3-a reached both phones; after the A16-only sign-out, D3-b and an extra send were addressed to the iPhone only. **iPhone delivery: failed on the server.** The dispatcher's APNs connection had died while idle (§6), so the iPhone's D3-b and extra send never reached Apple. D3-b needs an iPhone redo after the deploy. | §2.4, §6 |
| §3 two accounts, one token | **Proven defect, fixed.** The new account's registration was refused (409) and the previous account kept the phone. | §3.1–3.3 |
| §3 compensation residual | **Proven, fixed (durable).** A binding whose undo failed was delivered to for 90 days. Now it is never sent to, and is detached within about 3 minutes. The independent review found two more gaps of the same class; both fixed. | §3.4–3.5 |
| §4 `changed` flag | **Not returned.** With the installed client, 3 of 23 interleavings swallow a peer's edit. An exact read-echo protocol is specified with diffs and tests; adopting it is a decision for C. | §4.1 |
| §4 since cursor | **Two proven defects, fixed:** late commits, and page boundaries. Migration plus query; no contract change. | §4.2 |
| §5.1 edit publication gate | **Proven defects, fixed.** Edits are screened like creates, and an approval of old content no longer covers an edit. | §5.1 |
| §5.2 enforced classification writer | **Proven gap, built.** An audited moderator action; lowering is admin-only; a database guard stops any other writer changing it. | §5.2 |
| §5.3 held-media review | **No path existed; built.** Least-privilege, audited, private and uncached. | §5.3 |
| Found during the work | APNs stale connection (§6). Exact client IPs in refusal audit payloads (§5.4). | §5.4, §6 |
| Deploy | **Done.** Migrations applied 04:14Z (equal to the rehearsal); `main` = `235840be`; API `d01ddc01` and dispatcher `0e3cbe0b` live 04:29Z; the website built. Live checks on account 78 pass. | §7 |
| C and the version-4 build | Not started. C needs the shared-client items of §8. | §8 |

## 1. Revisions

- **Live, unchanged by this follow-up:**
  - `main` = `1410cd823eba4f122e25d484f572913b05d0d8d1`;
  - API `3516256f` and dispatcher `398d59ca` (19:34Z on 10-03);
  - the dispatcher's container was restarted once at 00:07:38Z, with the same deployment, image and environment (§6);
  - v2 cohort 28,30; APNs development.
- **Contract r5 unchanged:** `41dc583d89027331ebcd1c4d12a6bac27ebd1791`, sha256 `041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a`.
- **Server branch** `server/phase8b-r3-device-support`, first-parent commits on top of `e5a0297ccd9426796191bcb5bdd5b217b54c2fc3`:

| Commit | What |
|---|---|
| `9763f9cde93d109ac50968225eb3ae55f50721da` | §3: account replacement moves the phone; unconfirmed bindings are never sent to |
| `2f7dc6a22b67cc368c427f3a41b4cf0457412c21` | §3 review: the sign-out revokes in the session delete's transaction; renewals are conditional on the binding as read |
| `4c29ff690e5e0e0d890508344cbca6dcc315f6ae` | legal re-record (`mainController.js`, `accountSecurityService.js`) |
| `98b4189ac57faa2126fa76d94f78deff0d55e94a` | merge §5.1 (edit gate; branch `server/phase8b-f-edit-gate`) |
| `0a7118a249dc932f6b4f851bf33e2a81cb8926f2` | merge §5.2/§5.3 (moderator tools; branch `server/phase8b-f-moderator-review`); re-records the merged bound files |
| `03d18ae9cddf9a716684ef562b530979aa4c7eb5`, `ffe4cceaa8f73ec911ddbc81c04d23ff6ab56bde` | deploy rehearsal of all four migrations |
| `df2ccc1bd33c62bfda09de50e9ab0f7a33fbeb05` | admin portal rebuilt (the old bundle rebuilds byte-for-byte from the old source) |
| `dcb85bc03ff94719a4b9b6c88772dbd970b99cef`, `2d62a2802d38afe16c380add6ff2f650041ddf1b` | §5.4: addresses coarsened in audit payloads, plus legal re-record |
| `76dbc62ce827a965f936d5571b343c33b1aedbe4` | merge §4 (branch `server/phase8b-f-messages`) |
| `e47aa8c497297fe1a212d5117f275ceb08b2db24`, `6731bdceb9204bd7fe414c51a085f9fb655093ac` | §6: the APNs stale connection |
| `dd749dd7469ef2a02b5552a09177c06df9e5ab24` | evidence |

- **Device heads read:**
  - Android `9324bdf27d05e48a7a8bd5c7831d66cc53294bb7`;
  - iOS `8d23fc8b8d7c4a6d0790a70fbc8d33f121aa721d`;
  - the shared messaging client is byte-identical to `b56eb442`.

## 2. Live window support

The only production actions during the window were reads and the owner-approved restart (§6). The reads:
- sanitized push rows (row ids; no tokens, credentials or installation ids);
- Railway HTTP logs (no query strings);
- a once-a-minute read-only monitor.

### 2.1 Protocol 2 and the first real v2 deliveries

| Delivery / event | Phone | Accepted | Display (status, after) | Avatar (status, after) |
|---|---|---|---|---|
| 62 / 1781 | iPhone | 20:37:57.946Z | 200, 1.7 s | 204, 2.6 s |
| 66 / 1785 | A16 | 20:40:28.160Z | none: chat open (read 0.4 s before) | none |
| 70 / 1789 | A16 | 20:40:57.512Z | 200, 1.7 s | 200, 2.9 s |
| 74 / 1793 | A16 | 20:43:37.468Z | 200, 1.7 s | 200, 2.9 s |
| 76 / 1795 | A16 | 20:44:17.421Z | 200, 2.6 s | 200, 3.8 s |
| 78 / 1797 | A16 | 20:44:57.470Z | 200, 1.7 s (and again at 4.5 s) | 200, 3.1 s |
| 80 / 1799 | A16 | 20:46:52.460Z | 200, 2.3 s | 200, 3.6 s |

- The other deliveries were suppressed by the server (`message_read`, `superseded`, `already_seen`), not sent.
- **What this proves:** the provider accepted each push, and the phone's notification code then authenticated with its display credential and fetched the avatar. It does not prove what showed on screen.
- Owner window A2: event 1801 (H4) was accepted for the A16 at 21:26:42.940Z, matching the A16's own record.

Evidence: `window/v2-deliveries-and-push-calls-2030-2117Z.json`.

### 2.2 Device observation passed to §4

In window A ("lost send, then E3"), the A16 showed one message twice for about 2.2 s. The server held one copy. §4.3 shows this is a client-only defect.

### 2.3 Usage-limit pause

From about 21:45Z to 23:30Z every session was paused by an account usage limit. The iPhone had signed out of 28 at 21:44:38Z; D3 resumed at about 23:56Z.

### 2.4 D3: same account on two phones

**Run 1 (23:58Z–00:07Z).**
- The iPhone signed in as mr.jj at 23:58:16Z.
- D3-a (event 1808) was accepted for the A16 at 23:59:24Z. The iPhone's copy timed out at APNs three times and was then suppressed as read.
- Event 1809 (00:03:05Z) behaved the same way: the A16 accepted at 00:03:19Z; the iPhone timed out.
- The cause was server-side (§6). The owner approved a dispatcher restart at 00:07:38Z. Its first pass delivered the iPhone's queued event 1810 at 00:07:56Z.

**Run 2 (00:09:00Z–00:24:30Z, `d3/d3-correlate-0009-0024Z.json`): three website messages.**

| Message | Event | Sent | iPhone (mr.jj) | A16 |
|---|---|---|---|---|
| 213, D3-a | 1811 | 00:13:30.8Z | **accepted** 00:13:37.4Z | **accepted** 00:13:36.4Z |
| (A16 signs out) | — | 00:14:07Z | still bound (unchanged) | detached, reason `logout` |
| 214, D3-b | 1812 | 00:22:00.4Z | **not delivered**: APNs timeout 00:22:16Z, then suppressed `superseded` 00:22:47Z (the extra send replaced it) | no delivery (correct) |
| 215, extra | 1813 | 00:22:45.2Z | **not delivered**: APNs timeout ×2, last 00:23:34Z, then suppressed `message_read` 00:24:30Z | no delivery (correct) |

- **Restores:** the A16 to mr.jj at 00:24:22Z, the iPhone to iamnaym0ri at 00:28:43Z. Both are on protocol 2.
- **Verdict:**
  - The binding and scope assertions of D3 pass: both phones for D3-a, the iPhone only after the A16-only logout, and no binding misrouted.
  - D3-b's iPhone presentation is not proven, because the push never reached Apple (§6).
  - **Retest after the deploy:** the iPhone half of D3-b, after at least 10 minutes without an iPhone push.

## 3. Account binding (§3)

### 3.1 The claim and what is actually wrong

The database allows one live row per provider token, so there were never two bindings. Reproduced on the real stack against `1410cd82`:
- the new account's registration found the token still bound to the previous account and answered **409** (before round 3, the same request answered **500**: the unique-index error was not handled);
- the previous account **kept the phone**: its binding stayed attached, its display credential still answered `active`, and its queued pushes were still sendable.

### 3.2 Every boundary, before and after

Real stack (`tests/pushAccountReplacement.pgproof.mjs`: PostgreSQL 17, PostgREST v14, the real push DDL, the real session store and the real Main router):

| Case | Live code | Fix |
|---|---|---|
| **Another account after the previous session merely expired** | 409; previous account keeps the phone | 201; same installation moves; previous credential `credential_revoked`; its queued push `suppressed:account_changed` |
| **Another account signs in over the previous cookie** | 409 | 201; moved |
| Explicit logout, then another account | 201 | same |
| Revoked session, then another account | 201; only that phone detached | same |
| Same account again after expiry | 200; same binding and revision; queued work survives | same |
| Ordinary expiry alone | binding stays, credential active (r5) | same |
| Token held by a still-live session of another account | 409, nothing changes | 409 `token_in_use`, nothing changes |
| Rotated token with the replacement | new installation | same (the old token is retired by the provider) |
| **Other installations of either account** | (no move) | untouched |
| **Stale request of the previous account across the switch** | answered 200 and renewed the old binding | 401; the new account keeps the phone |
| **New account signs out while its move is in flight** | (no move) | nobody keeps the phone |

Totals:
- live code: 7 pass, 13 fail (every defect case, including the residual and review cases below);
- fix: 20/20;
- the round 3 race harness: 19/19 with and without the migration;
- unit: 162/162.

### 3.3 The fix: the phone moves to the account signing in

The move (`transferOnce`) happens only when all of these hold:
- the provider token is that phone's (an installation id is never a credential);
- this request's session is live, looked at before and after the write;
- the previous binding names its session (`session_ref`), and that session has ended.

**How it is written:** a revision bump, conditional on the holder's account, revision and label as read.

**What it does not move:**
- **A binding whose session is still live:** answered 409 `token_in_use`. This is also what stops a stale request taking the phone back.
- **A binding that names no session:** stays, so the phone does not move on knowledge of the token alone. Production has no such attached row.

**Unchanged:**
- other installations;
- r5's "expiry alone detaches nothing";
- logout and revoke.

### 3.4 The residual: a binding whose undo failed twice

- **Before:** fault-injected, the binding stayed attached to the signed-out phone and was sendable for **90 days** (its attachment expiry).
- **After:** every write that creates, attaches, moves or re-labels a binding stores it unconfirmed (`binding_confirmed_at` NULL). Only the look after the write confirms it.
  - The dispatcher retries rather than sends to an unconfirmed binding.
  - About once a minute it calls `push_settle_unconfirmed_bindings_v1`. This confirms a binding unconfirmed for more than 120 s whose writing session is live and the account's, and detaches the rest.
  - Result: **zero pushes, detached within about 3 minutes.**
- **Do not conflate the two expiries.** Attachment expiry (90 days) was the exposure. Display-credential expiry (30 days) is unaffected: a registration whose session ended answers 401 with no credential.

### 3.5 The independent review and what it added (`2f7dc6a2`)

An adversarial review of `9763f9cd` found no critical problem. It proved three medium issues on the real stack (`s3-account-binding/independent-review/`), and all three are fixed:

1. **New in `9763f9cd`: a stale renewal could re-label a newer sign-in's binding to its dead session.**
   - The confirmation then missed, and the sweep detached a live phone.
   - Fix: renewals and token rotations are conditional on the revision and label as read.
2. **Pre-existing, same root cause:** the signed-out phone stayed notified for 90 days. Same fix.
3. **Pre-existing: a logout or session-revoke detach that failed was only logged.**
   - The paths: logout, "end this session", sign out everywhere, password change and reset.
   - The session store now runs the push revocation **in the same database transaction as the session delete**. A failure between them can no longer leave a signed-out phone notified.
   - It never blocks a sign-out: a failed revocation is rolled back on its own, and the follow-up detach still runs.
   - It never runs for a sign-in's regenerate or an idle expiry (r5).

Also adopted from the review:
- a binding that names no session no longer moves (see §3.3);
- the sweep locks with `FOR NO KEY UPDATE`.

Documented, not changed:
- the binding route answers `active` for an unconfirmed re-label during the ≤3-minute settle window (nothing is pushed meanwhile);
- the 409 trade-off when a previous session is orphaned but live (it is bounded by its 30-day idle expiry).

### 3.6 Schema, client contract and retests

- **Schema:** `TRACK_B_2026-10-03_push_binding_confirmation.sql`.
  - Additive and catalog-only: one column with default `now()` (existing rows and older code read as confirmed), one partial index, and one `SECURITY DEFINER` function for service_role only.
  - The code tolerates its absence (the state after a rollback): 16/20 cases pass. The three residual cases fall back to the old behaviour, and one case's "confirmed" check has no column to read; every binding and scope property still holds.
- **Client contract:** no change.
  - Account replacement now answers 201 with a new tag and credential, which both clients handle.
  - The 409 gains an additive `reason`.
- **Phone retest (owner-approved, one window):**
  1. The server ends the A16's mr.jj session row only (not a logout).
  2. The A16 shows signed-out; its binding check says `active`.
  3. Sign in as iamnaym0ri. Registration answers **201** (it answered 409 before), with protocol 2.
  4. The website messages mr.jj. **Nothing appears on the A16**; the iPhone is untouched.
  5. Restore.

## 4. Messages (§4) — detail: `phase8b-followup-messages-2026-10-03.md`

### 4.1 `changed` stays off

The installed client (Android `9324bdf2`, iOS `8d23fc8b`, byte-identical to `b56eb442` in these files) folds the next doorbell after an own read. It has no way to tell which doorbell is that read's echo.

The interleavings were run end to end: real server and database, and the installed client modules in node. 23 cases:
- **as deployed:** all 23 converge, at the cost of one extra full reread per own read;
- **with `changed` returned:** 3 fail, and a peer's edit is never shown:
  - **CE1:** one read's answer settles another read's fold;
  - **CE2:** the echo rings while the app is in the background, and the fold stays armed;
  - **CE3:** the hub drops the queued frames and resyncs, and the fold swallows the next edit.

**The safe saving** is an exact protocol, specified as reviewable diffs with tests: 23/23 with every client/server combination, including old clients.
- Every Main doorbell carries a random `ring`.
- A read may send `{ echo }`, and only its own doorbell carries it back.
- Frames stay content-free; nothing about readers is disclosed.
- If adopted: the server first (inert), then the client in a C build. Until then, keep the extra reread.

### 4.2 The since cursor: two defects, fixed

| Defect | Cause | Fix |
|---|---|---|
| A message stamped earlier but committed later was skipped by since loads, and counted as read | `created_at` was set before the row became visible; ids are not commit order either | Migration `TRACK_B_2026-10-03_message_commit_order.sql`: a BEFORE INSERT trigger per message table stamps a message after every message already visible in its conversation, under the conversation lock |
| A page ending inside one millisecond lost the rest of it | `created_at`-only comparison | The query pages by `(created_at, id)` |

- **Results:** old code 2/9; fix 9/9; the migration rehearsal passes.
- **Locking:** Main messages already take that conversation lock (no new contention). Verse DMs use a per-conversation advisory lock taken first.
- **Contract:** no response or cursor format change. Either half can ship first.

### 4.3 The lost-send duplicate (window A) is client-only

- **Cause:** the client's merge keeps the pending row next to its committed twin until the retry's operation check, about 1.5–2.2 s later.
- **Two exact fixes:**
  - client only: check the operation as soon as a load shows your own new message. That cuts the duplicate to 39 ms; recommended for C.
  - with an additive server field `clientOperationId` on your own rows: it never shows twice.

### 4.4 Also found, not changed

- **"Load older"** disappears after any since load (client: merge only `nextSince`).
- **Read positions:** the thread payload gives every participant everyone's read position. No client shows it. **Owner decision** under "avoid disclosing readers".

## 5. Moderation residuals (§5)

### 5.1 Edit publication gate — detail: `phase8b-followup-edit-gate-2026-10-03.md`

**Proven on `e5a0297c`:**
- Verse post edits (including Atlas and Discovery Loop entries) were never screened;
- refused text was written, then removed afterwards;
- replacement or added pictures were served before any scan;
- a moderator's Clear or Restore of old content covered later edits;
- editing a post waiting for its scan dropped its hold;
- Reader work edits ran no gate;
- the legacy `/rora/upload` route skipped the gate.

**Fix:**
- edits are screened like creates: refused with 422, or held in the same transaction as the write;
- an older approval is kept on record as "superseded" and does not cover the edit;
- an edit never releases hidden content;
- pin, cover and visibility re-saves are not re-screened;
- "late automation cannot override a newer human decision" is kept and re-tested.

**Tests:** unit 16/16 (old 3/16), real stack 31/31 (old 12/31), plus the rehearsal.

**Policy choice (conservative, disclosed):** a caption-only edit of an approved picture post is hidden for the re-scan, about 1–2 minutes.

**Client contract:**
- new 422 `content_refused` on the Verse update and Reader edit;
- an optional `review: { status: "in_review", reason }` on 200.

Today's apps say "Changes saved"; they should say the edit is in review (§8).

### 5.2 Enforced classification — detail: `phase8b-followup-moderator-tools-2026-10-03.md`

**Gap on the base:** nothing could write `contentClassification`. Worse, an author's normal Verse edit wiped a stored one and released its age fence. This was latent while nothing wrote it.

**Built:**
- **The action:** `POST /actions/classify` (posts; general, mature or prohibited).
- **Who may:** raising is a moderator action; lowering needs an admin. Both are enforced at the route and in the database writer.
- **What is written together:** the value, its moderation event and the audit row, in one transaction. Then the byte fence is rewritten and the edge purge queued.
- **The guard:** a database trigger keeps the value against every other writer. The author's warning stays separate, and readers get the stronger of the two.

**Proven:**
- minors and anonymous viewers are refused in lists, reads, the read rule and bytes; adults get it blurred;
- author edits don't lower it;
- `prohibited` reaches nobody.

### 5.3 Held-media review

No path existed: queue and appeal screens used gateway URLs, which answer 404 for held content.

**Built:** `/queue/item/:type/:id/media/:index` serves one object, `private, no-store`.
- **When:** only while the subject has open review work this operator may action.
- **Re-checked:** before the first byte. Closing or reassigning the item ends access at once.
- **Audited:** one row per session, object and 10 minutes is written before any byte; if it can't be written, nothing is served.

**Denied:**
- an unrelated or reassigned moderator;
- closed or unreviewed items and resolved reports;
- another moderator's appeal;
- ordinary members and authors;
- no session or an expired one.

The ordinary gateway still answers 404, and child-safety material is never served by this path at any tier.

**Tests:** real stack 42/42 (old 8/37); unit 22/22.

### 5.4 Privacy fix found on the way

The privilege gate's refusal log copied the request's exact client address into `permission_denied` audit payloads; the row's own column held the /24 (/48). The shared payload minimizer now coarsens any address-named key. Data collected decreases; the legal binding was re-recorded.

### 5.5 Owner choices (conservative defaults, disclosed)

- Child-safety bytes are never served by the review path.
- An assigned item binds every tier: an admin reassigns first.
- Lowering a classification is admin-only.
- Review is per item, not per quarantined Verse.
- **New admin data:** two audit types, `content_classified` and `subject_media_reviewed`.
  - They hold the operator, session, /24 network and subject.
  - They hold no object keys or content.
  - Retention: the existing 30-day security-accountability rule.

## 6. New: the APNs connection that died while idle (found in D3)

- **Symptom:** the first iPhone send after 3 h 21 min without one (event 1808, 23:59:21Z) timed out, and so did every retry. The dispatcher kept reusing one HTTP/2 connection whose path had died without either end being told: after a request timeout, only the stream was destroyed.
- **History:** every earlier iOS send since 10-01 was accepted first time, each within an hour of a dispatcher deploy or a recent send.
- **Owner-approved restart** of the dispatcher container at 00:07:38Z: stopped at 00:07:45.972Z, started at 00:07:55.163Z, delivered the queued iPhone push at 00:07:56Z.
- **Measured threshold:** the restarted connection still answered after 5 min 41 s idle (D3-a, 00:13:37Z) and was dead after 8 min 24 s (D3-b, 00:22:01Z).
- **Fix** (`e47aa8c4`, `6731bdce`; ships with the deploy):
  - a timed-out connection is retired, so the retry reconnects;
  - a connection idle for 2 minutes is closed;
  - TCP keepalive runs every 30 s.
- **Reproduced** against a local HTTP/2 server whose first connection swallows everything:
  - live adapter: timeout, then retry timeout on the same connection;
  - fix: the retry is accepted on a new connection.

Unit: providers 18/18. Evidence: `apns-stale-connection/`.

## 7. Deploy — DONE (2026-10-04, after the phone window, on the owner's go)

1. **Migrations, in this order, by `applyFollowupMigrations.mjs`:**
   - `TRACK_B_2026-10-03_push_binding_confirmation.sql`
   - `TRACK_B_2026-10-03_enforced_classification_writer.sql`
   - `TRACK_B_2026-10-03_publication_gate_edits.sql`
   - `TRACK_B_2026-10-03_message_commit_order.sql`

   The script refuses unless production's catalog fingerprint equals the rehearsal's starting point, and checks the result against the rehearsed end state.
   - **Rehearsed together** (`deploy-rehearsal.json`): applied in order twice; both post triggers verified on one write; rolled back in reverse to production's exact catalog; re-applied.
   - **Production dry run** (read-only, 01:3xZ): current user postgres, primary, no long transactions, **fingerprint equal to the rehearsal baseline**.
2. **Code:** push the branch to `main`; Railway redeploys the API (including the rebuilt admin portal) and the dispatcher.
3. **Live checks:**
   - health and deployed SHA;
   - the cohort's bindings intact and confirmed;
   - the settle sweep running and settling nothing;
   - an iPhone push after more than 2 minutes idle accepted first time (the D3-b redo);
   - the account-security paths on account 78;
   - the edit gate and moderator checks on `[8B test]` content of account 54 with a moderator the owner designates.

   Accounts 50 and 64 are barred, so the helper reports' "adult viewer" check uses the owner's own website session instead.
4. **Rollback:**
   - code: revert the deploy;
   - migrations: run the four rollback files in reverse order (rehearsed). Revert the backend before rolling back the edit-gate migration.

**Deployed:**

| Step | When (UTC) | Result |
|---|---|---|
| Four migrations | 2026-10-04 04:14:24–04:14:26 | Each about 100 ms. Preflight: production equalled the rehearsal's starting point. Afterwards: equal to the rehearsed end state. 4 rows / 2 attached / 0 unconfirmed; the column readable through PostgREST; the sweep RPC settles nothing (`production/followup-migrations-production-*.json`). |
| Push to `main` | 04:27:38 | `1410cd82` → `235840be2c72b7d5284076934a9d1fc385adc360` (fast-forward) |
| API | 04:28:35 listening | Railway `d01ddc01-4aa5-485e-b0c6-53d8ab58c8f8`, SUCCESS; `/health` ok on `235840be2c72` |
| Push dispatcher | 04:29:24 started | Railway `0e3cbe0b-25d9-4b7d-b900-dc3cb40603f9`, SUCCESS |
| Website | about 04:28 | Vercel production `rora-l8jk4881t`, Ready (the legal source bindings pass the build) |

**Live checks** (test account 78; `production/live-followup-checks.jsonl`): all pass.
- **Registration:** answers 201, and the binding is confirmed and names its session.
- **Logout:** answers 200, and the phone is already detached (`logout`) when the answer arrives.
- **Signed-out cookie:** registration refuses it (401).
- **"End this session":** answers 200 and detaches only that session's phone (`session_revoked`).
- **Sweep:** the new dispatcher is calling it.

**The dispatcher before the deploy.** It went stale a second time: two iPhone pushes to account 28 (events 1818, 1819, 03:30–03:31Z) timed out six times each and were lost at 03:43Z. The owner chose to restart it (04:12:57Z) and then deploy; the deploy installs the fix (§6).

**Still owed (owner and phones):**
- the iPhone D3-b redo (§9.1), which also verifies the APNs fix live;
- the §3.6 replacement retest (owner approval to end one session row);
- the edit-gate and moderator checks on `[8B test]` content of account 54, with a moderator the owner designates.

**Rollback** (rehearsed, if ever needed): revert `main` to `1410cd82` first, then run the four rollback files in reverse order.

## 8. Shared-client work to settle before C

| Item | Needed for | Urgency |
|---|---|---|
| Show "Your edit is in review" when an edit answers `review.status = "in_review"`; handle 422 `content_refused` on edit | §5.1 | Recommended for C (today: "Changes saved", no crash) |
| Lost-send duplicate: check the send's operation as soon as a load shows your own new message | §4.3 | Recommended for C |
| "Load older" after a since load: merge only `nextSince` | §4.4 | Recommended for C |
| Read-echo protocol (`ring`/`echo`) to regain the saved reread | §4.1 | Optional; without it, the extra reread stays (correct) |
| Account replacement | §3 | **None needed** |

## 9. Phone retests after the deploy

1. **D3-b, iPhone half:**
   - wait at least 10 minutes with no iPhone push;
   - then send to mr.jj with the A16 signed out;
   - expect the iPhone notified (accepted first time).
2. **Account replacement after a mere session end:** the §3.6 procedure. Owner approval needed, because it ends one session row.
3. **Edit gate** (`[8B test]` post on account 54, both phones):
   - a caption edit: saved; hidden from others until the scan (about 1–2 minutes);
   - a picture replacement: the same;
   - a pin or visibility change: no hide.
4. **Messages regression:**
   - two quick incoming messages each appear once, and unread clears;
   - an edit and then a delete show without reopening;
   - a Look Into message appears;
   - stream down and back up: the message appears.
5. **Sign-out:**
   - logout on one phone detaches only that phone;
   - "end this session" from the website stops that phone only.

## 10. Remaining risks

- **Push:**
  - a 409 when a previous session is orphaned but live (bounded by its 30-day idle expiry);
  - a registration landing in the instant before a sign-out commits relies on the follow-up detach alone;
  - token rotation together with replacement relies on the provider retiring the old token.
- **Messages:** the extra reread stays until the echo protocol; the deleted-newest-message-plus-clock-step edge (documented).
- **Edit gate:**
  - a portal Clear or Restore clicked after an edit approves unseen content (a follow-up needs an `expectedUpdatedAt` portal change);
  - recipe-metadata text is unscreened (owner);
  - edits made before the deploy are not re-screened.
- **Moderator tools:** the audit dedupe window is per process (more rows with several replicas, never fewer).

## 11. Decisions requested from the owner

- **Read positions:** remove the other participants' read positions from the thread payload? Recommended; it changes a response before C.
- **Echo protocol:** adopt it for C, or keep the extra reread?
- **Portal approval race:** accept the follow-up now, or later?
- **Recipe-metadata text:** screen it (Reader, Atlas, Discovery Loop, Showcase)?
- **Caption-edit hold:** keep the conservative hold on caption-only edits of approved picture posts? Default: yes.

## 12. No-secret audit

- **Never printed or stored:** tokens, credentials, cookies, JWTs, `.env` values, message or post text, installation ids (row ids or 8-character prefixes only), or session keys.
- **Proof environments:** proof-environment credentials stayed in their 0600 state file.
- **Scan:** the evidence was scanned for token, JWT, cookie and key patterns before commit (none).

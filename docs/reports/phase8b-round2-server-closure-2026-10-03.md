# Phase 8B round 2 — server closure (2026-10-03)

Executor: the server session. Brief: "Rora Phase 8B, round 2: Server Claude — finish backend closure first" (the owner's copy is `docs/parking3.md` in the original checkout; it stays unmodified and uncommitted). Evidence: [`phase8b-round2-server-closure-2026-10-03-evidence/`](phase8b-round2-server-closure-2026-10-03-evidence/).

This is **not** Phase 8B completion or store readiness. It closes the server's part of round 2 and pins the contract the phones build against next.

## 0. First page

**Outcome.** Every S1–S4 item is fixed with proof, or the exact remaining dependency is named. The bounded server package is **deployed**: `main` `f41efaf8`, live on `rora` and `push dispatcher` since 07:58:33Z and 07:58:39Z, healthy, with zero 5xx since. The two migrations it needs have been live since 03:15:16Z. Notification contract **r5** is pinned. **v2 activation for 28/30 is authorized but not executed:** the installed phone builds follow r4's client rules, and r5's boundary requirements need a client change (§6). That is a dependency hold, not a wait for approval.

| Item | Status | Proof |
| --- | --- | --- |
| S1a Byte-fence purge trigger (`media_content_restrictions`) | **PASS** (trigger, attribution, drain in production) · cached-bytes live denial **NOT RUN** | Rehearsal on the restore; production catalog; production fixture enqueued and drained (§2.1) |
| S1a′ Shared object takes its strongest fence (new) | **PASS** | Restore PostgREST + unit (§2.1) |
| S1b Truthful readiness | **PASS** | `media_cache_runtime_ready_v1` / `_missing_v1`; a disabled trigger reports not-ready (rehearsal) |
| S1c Purge runbook | **PASS** | `infra/cloudflare/purge-runbook.md` matches the deployed behaviour |
| S1d Verse posts on Main (moderation, tier, privacy, age, seat) | **PASS** | Full-schema proof: 270/270 read cells, 1349/1349 route cells, 28/28 bytes (§2.4) |
| S1e Realtime stream after logout | **PASS** + a new defect fixed (revoked sessions could come back) | 12/12 revocation tests, 16/16 session-store proof on PostgreSQL (§2.5) |
| S2 Unrelated delivery-status polling | **PASS** (code, tests, live) | Live: the A16 made 128 mutations after the deploy and got 0 receipts; a real change still gets its own receipt (§3) |
| S3 Contract r5, account boundaries | **PASS** (server) · client half **DEPENDENCY HOLD** | §4, contract §8 |
| S3 iOS hidden-preview count | **PLATFORM LIMIT** for `%u` → bounded count categories (**PASS**, server) | Apple docs cited (§4.4) |
| S4 Attachments 3 × 12 MB | **PASS** | §5 |
| S4 Private Verse hero 404, rate buckets | **PASS** (no regression) | §5 |
| S4 Doorbells, default avatar, re-registration | Not defects; actions recorded | §5 |
| S5 Deploy | **PASS** | `rora` `451afee7`, `push dispatcher` `f64262ca`, Vercel `dpl_CmdhrNX7…`; live checks before/after (§6) |
| S5 v2 activation 28/30 | **DEPENDENCY HOLD** (`activation_authorized: true`, `activation_executed: false`) | §6.2 |

**New defects found and fixed this round** (§7): revoked or signed-out sessions written back into existence by in-flight requests and closing streams; notification display requests from Android re-saving the web session (WebView cookies); upload writes escaping the S2 attribution; a shared object not taking its strongest fence; reliable comments on name-keyed Verse posts failing with 500; V2 likes and comments refusing self-Verse members.

**Owner actions:** none outstanding for the server (the GitHub key was reloaded for the push at 07:57Z). Later, in reserved windows: the same-account D3 run (§9), and an optional public test object for the cached-bytes live proof (§2.1).

**Phone push hold:** this report is the server's completion report. The hold is released only by the coordinator relaying it.

## 1. Revisions, SHAs and configuration

| | Value |
| --- | --- |
| `main` at the brief | `d591b799828b9c41e3a3127c45b7957ea6cc3974` (docs after the deployed `ff126043`) |
| Live API and dispatcher before this round | `ff1260433040a72759a46ef2bdbabb260079f6d6`: API deployment `585e1523`, dispatcher `c1c629af` |
| Server package (branch `server/phase8b-r2-closure`) | `f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c` (code); this report follows in a docs-only commit |
| `main` after the push | `f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c`, pushed 07:57:25Z (fast-forward from `d591b799`, no force) |
| Deployed `rora` (API) | Deployment `451afee7`, created 07:57:29.722Z, SUCCESS 07:58:32.564Z. `/health` `deployedSha` `f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c`; supabase, session store and redis healthy; 0 error log lines |
| Deployed `push dispatcher` | Deployment `f64262ca`, created 07:57:29.724Z, SUCCESS 07:58:38.785Z. Startup at 07:58:37.311Z: `enabled=true environment=development providers ios+android` |
| Website (Vercel) | Frontend source unchanged by this package. `dpl_CmdhrNX7vLf54qyy3tdbsQuHwyDc` READY for `f41efaf8`; both origins still serve `/assets/index-icbSRWzc.js`; the legal build gate passed |
| Contract | `docs/mobile/phase8b-notification-contract-v2.md` **r5**, commit `41dc583d89027331ebcd1c4d12a6bac27ebd1791`, file sha256 `041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a` |
| Migrations (applied 2026-10-03 03:15:16Z) | `TRACK_B_2026-10-03_media_invalidation_closure.sql` (sha256 `39d3460e…d38dc1`) and `TRACK_B_2026-10-03_push_session_ref.sql` (sha256 `1a56e1dd…dffe8d`) |
| Environment | **No variable changed.** `RORA_PUSH_V2_COHORT` stays unset on both services. APNs stays development |
| Legal source bindings | 306 bindings, all matching. Re-recorded this round: `roraArch/mainController.js`, `roraArch/services/accountSecurityService.js`, `mediaArch/mediaDeliveryProgress.js`, `infra/cloudflare/purge-runbook.md`, `server.js`, `roraArch/services/mainContentService.js`, and from the realtime merge `usersAdapter.js`, `privilegeRouter.js`, `package.json`, `realtimeRoutes.js` |

**Commits** (base `d591b799`):

| Commit | What |
| --- | --- |
| `28143f68` | The byte fence invalidates, read marks don't, readiness tells the truth (migration + runbook) |
| `2abe571c` | A delivery receipt belongs to the request that changed media (S2) |
| `77110d6b` | DM and Look Into routes declare the 3 attachments multer allows |
| `db53d93d`, `5427b3e1` | Ending one session stops that device's notifications (`session_ref`); binding route; badge `account`; tests |
| `a9853e0c`, `d5e2796e`, merge `f4352b15` | Realtime streams end with their session; a read session cannot be written back after revocation |
| `88b58daf` | Upload staging through the admin client is attributed too (S2 completeness) |
| `877070ca` | iOS hidden previews: bounded count categories |
| `4fe6b969` | `display.bindingPath` |
| `5c294e52` | Notification display routes never load, extend or re-save the web session |
| `a667d252` | A shared object takes its strongest byte fence |
| `8d609c5a`, `3eea139e`, `ef530906`, `c8e9adec`, `5f885280`, merge `917de55a`, `f41efaf8` | Verse read rule on Main; writes need a seat; shares check sender and recipients; full-schema proof; reliable comments on name-keyed posts |
| `3c76eae5`, `41dc583d` | Contract r5 |

## 2. S1 — privacy and invalidation

### 2.1 The byte fence (`media_content_restrictions`)

**Defect.** Inserting, changing or releasing a mature/prohibited fence row did not enqueue a media invalidation. The origin refused the object at once, but a public copy already at the edge could survive until its `s-maxage` (300 s, or 3,600 s versioned).

**Fix** (`28143f68`, migration applied 03:15:16Z). `media_cache_invalidation AFTER INSERT OR UPDATE OR DELETE ON media_content_restrictions FOR EACH ROW` → `media_authority_change_v2`, with the fence added to the INSERT allowlist. The purge is namespace-wide, so the old and the new object references are both covered, as are signed-key variants, cosmetic suffixes and query variants.

**Proof.**
- **Restore** (current-schema restore of the 2026-10-02 04:16Z recovery point, PostgreSQL 17 + PostgREST v14, the runtime role): `fence_invalidates_and_attributes`, `fence_release_invalidates`, `readiness_reports_a_disabled_trigger`, `anon_refused`, rollback and re-apply (`migration-rehearsal-restore.json`, 14 steps, PASS).
- **Production catalog** after the apply: ready `true`, missing `[]`, 32 authority triggers, the fence trigger enabled, RLS on, grants `service_role` only, no table rewrite (`production-migration-receipt.json`).
- **Production, live** (07:35Z, controlled test account `testing` (78), synthetic grey PNG, a private `[8B test]` anchor post because the fence needs a real post id): a fence row for 78's object advanced the generation at once (`enqueued: true`). The worker drained it to `processed = generation` inside the 90 s watch with no error code (`live-fence-trigger-production.jsonl`). Cleanup left no post, no picture and no fence row.
- **Cached-bytes denial, live: NOT RUN.** Account 78 is the declared 16–17 test account, and its profile is `friends`, so its picture was correctly never public (404 `no-store` for anonymous viewers). My attempt to switch it to public for the probe was refused (`409` from the settings service). That is the correct protection for a minor's profile; no public object existed at any point, and the setting was left as it was. I did not change any account's age or privacy choice, or touch real members' or the owner's media, to manufacture a public object (`live-cached-denial-attempt.jsonl`; 78's visibility, picture, posts and fence rows were all restored). The probe `live-cached-denial-proof.mjs` is ready for a reserved window with an owner-designated public `[8B test]` object. It measures the fence, privacy-change and removal classes on already-cached bytes, including that a conditional GET with the old ETag is not answered 304.

**Shared objects** (`a667d252`, new). `restrictionForObject` asked for any row with an unordered `limit(1)`. For an object published by both a mature post and a prohibited post it could answer "mature", which serves prohibited bytes to adults. It now orders descending (the CHECK allows exactly `mature|prohibited`), and the strongest wins. Proved on the restore's real PostgREST and in `tests/mediaRestrictionStrongest.test.mjs`. Production exposure: none (0 fence rows today).

**Stale bounds and outage.** The scheduler runs every 15 s. The first purge pass happens on claim and the second at least 60 s later, covering a fill already in flight (origin streams are capped at 30 s). In normal operation a cached copy is gone within about 15–20 s, and an in-flight fill within about 75–90 s. During a purge outage nothing recalls an edge copy: exposure is bounded by `s-maxage` (300/3,600 s), and the origin keeps refusing. While readiness is false the gateway answers 503 and the scheduler does not purge. The deliberate two-pass drain is unchanged, and no cache lifetime was lengthened.

### 2.2 Truthful readiness

`media_cache_runtime_ready_v1()` was `SELECT true`. It is now `cardinality(media_cache_runtime_missing_v1()) = 0`, where `_missing_v1` names each gap: the `queue:media` row; the 12 functions the gateway and worker call, including `authorize_owned_media` and `_v4`; and an **enabled** authority trigger on each of the 32 tables (31 plus `rora`, now plus the fence). The rehearsal disables a trigger and sees readiness turn false with that table named. Worker health stays separate (`/health` worker summaries, the scheduler's own state).

### 2.3 Runbook, retention and release evidence

- **Runbook:** `infra/cloudflare/purge-runbook.md` now describes the deployed policy: public `s-maxage` classes, private `no-store` for restricted or viewer-dependent responses, the trigger set including the fence, read marks excluded, readiness semantics, stale bounds and outage, and receipt attribution.
- **Retention and deletion inventory:** `retention-and-deletion-inventory-r2.json` covers both additions:
  - `media_invalidation_requests` holds an opaque random request id, a generation and a timestamp, with no user identifier. Each row is consumed on lookup, anything older than 15 minutes is pruned, and only `service_role` can read it.
  - `push_installations.session_ref` is a one-way digest on a row already purged by `user_id` (`roraArch/contracts/accountDeletion.js:98`).
  - `accountCopyInventory` still passes (6/6).
- **Apple token storage:** `TRACK_B_2026-09-22_apple_revocation_token.sql` is still unapplied, and `oauth_identities.provider_refresh_token_enc` is absent in production (checked read-only). Nothing in this round depends on it, and it was not bundled. APNs configuration is a different thing. It still needs its own technical and privacy review.

### 2.4 Verse posts on Main routes

**Defect** (live before this round). `readableVersePosts` let a Verse post through on Verse availability and membership alone, **before** the moderation filter ran. On Main interaction routes, 13 quarantined name-keyed `aesthetics` posts answered 200 and accepted writes. Four private Reader works in a public self-Verse were readable and writable by any signed-in account, and three more by an unlisted Verse's other members. Age, blocks, private accounts and holds were skipped too. Production has none of those today.

**Fix.** The Verse product's own rule, applied in `roraArch/services/mainPostAccess.js`, which all 15 callers share. The pure logic is in `roraArch/contracts/versePostReadRule.js`, and every check is batched per page:
1. Resolve the Verse exactly as the bytes do (`media_resolve_verse_v1` semantics: an active persona owned by the author, scoped to the Verse; name labels through the alias table).
2. The Verse is available: `active`, owner not hidden (`account_is_hidden`), no `verse` moderation.
3. Not quarantined (DIRECT_ENTRY containment). A registry entry was added, so the coverage contract names this call site.
4. The Verse audience: public, or the viewer is a member. This comes before the author exception.
5. The post's tier: Reader archive refused; the author passes; predefined Verses public-only for others; self-Verse `members`/`verse_only` need membership and `private` needs the owner.
6. Author privacy, with the mutual-follow exception.
7. Main and Verse rows go through one `filterPosts` batch (moderation, blocks, lifecycle), then non-visible rows are dropped for everyone.
8. Age and classification on **every** row, Main posts included (matching `getContent`). Prohibited reaches nobody, mature only a known adult, and there is no author exception.

**Writes** (`3eea139e`). Comment create and like toggle on a Verse post need a **seat** in that Verse, else the existing `403 VERSE_MEMBERSHIP_REQUIRED` (after the read's own 404, so there is no existence oracle). V2 resolves the seat through the post's own Verse; its old `verse_type` lookup refused every self-Verse member. Shares check the sender and every recipient (`ef530906`). Reliable (Idempotency-Key) comments on name-keyed predefined posts no longer fail with 500 (`5f885280`).

**Decision recorded:** a signed-in non-member may **read** a public post in a public Verse, which matches the bytes authority, the share resolver and the Showcase wall. Taking part needs a seat.

**Proof** (`tests/verseReadRule.pgproof.mjs` on a sealed clone of the production schema, with the backend's own handlers and media authority; `verse-rule-proof.json`; re-run on the merged head 10/10):

| Section | Result |
| --- | --- |
| READ, 10 viewers (owner, author, adult member, minor member, unknown-age member, non-member with and without a persona, left member, blocked member, mutual follower, anonymous) × 27 posts | 270/270 |
| READ with author privacy on | 20/20 |
| Refused authors (minor author of mature, hidden, deactivated persona) | 3/3 |
| Routes: refusals are exactly the route's own 404 on all 7 routes; readable cells answer 200 | 1349/1349 |
| Participation (seated write, unseated 403, read-refused 404), plus reliable comments on name-keyed posts | 26 + 2 |
| Comment level, saves, DM share to a minor, card refresh, inbox | pass |
| Bytes (`authorize_owned_media` + `resolveMediaDelivery`), recording D1–D9 | 28/28 |

**Bytes differences recorded, not changed** (spec D1–D9, `verse-read-rule-spec.md`):
- the bytes have no mutual-follow exception;
- `private` bytes are author-only, while the Verse owner reads the metadata;
- the bytes ignore the Reader archive and containment;
- the bytes deny a whole object when any referencing post is moderated;
- the bytes enforce age only through fence rows.

**Cost:** a single Verse post now costs 13 database requests (it was about 4–5 when Verse rows skipped moderation and age); a Main post stays at 7; a mixed page of 29 costs 17.

### 2.5 Realtime after logout, and revoked sessions coming back (new)

**Defect as briefed.** A signed-out session's SSE stream stayed registered for 18.9 s and kept receiving doorbells until the client or the 15-minute lifetime closed it.

**Worse, found while fixing it** (reproduced on `origin/main`). express-session wrote a request's session back when the response ended. A stream closed by the server after its session was deleted, or an ordinary request in flight across a sign-out, **re-inserted the deleted session**. "Sign out other devices" could therefore be silently undone, and the old cookie opened a new stream (200). A naive "close streams at logout" would have resurrected every signed-out session.

**Fix** (`a9853e0c`, `d5e2796e`).
- **Streams:**
  - Each stream records an opaque session tag (a digest of the store row key, never the session id).
  - Logout closes that session's streams only. Owner revocations and ban/suspend/restrict close the account's streams, keeping the current session's where the flow keeps it.
  - A `sessions.ended` bus message (tags and account id only) reaches other instances.
  - A stream no longer writes its session back, and re-reads the store when it opens and on every 25 s heartbeat (the backstop).
- **Store:** a session read from the store is written UPDATE-only, so a late write after a deletion is dropped. Sessions minted in the request (sign-in) still insert.

Frames stay content-free, and no reader identity is added.

**Proof:**
- `tests/realtimeSessionRevocation.test.mjs` 12/12: sign-out, account-wide and moderation revocation, the heartbeat backstop, races with sign-out, the bus. Its core cases fail on `origin/main`.
- `tests/protectedSessionStore.pgproof.mjs` 16/16 on PostgreSQL 17.6: the late write no longer recreates the row, a live session still updates, and a poll in flight across sign-out leaves the browser signed out.
- Realtime contracts 29/29, 9/9 and 10/10.

**Consequences to know:**
- Revocations already undone in production cannot be identified; affected people would need to sign out other devices again.
- Streams no longer extend the session cookie or the stored session's expiry.
- A session ended by idle timeout or by re-login gets no prompt signal; its stream closes within one heartbeat.

**Not run:** the realtime liveproof (live database) and the multi-container lifecycle proofs.

## 3. S2 — unrelated delivery-status polling

**Defect.** `mediaDeliveryProgress.js` attached a ticket to any `/rora` mutation during which the **global** generation moved, so read marks and heartbeats earned tickets for other people's changes.

**Fix** (`2abe571c`, `88b58daf`).
- Every mutating request gets an opaque random id (`AsyncLocalStorage`), and both database clients send it as `x-rora-request-id` on calls made inside the request.
- `enqueue_media_invalidation_v1` records the generation **that request's own transaction** produced (`media_invalidation_requests`).
- After the handler, a request that wrote anything asks `media_request_generation_v1(id)` and gets a receipt only for its own generation.
- A failed lookup answers `unconfirmed` (the client neither polls nor claims completion); missing signing configuration is a 503.
- Read marks are no longer authority changes at all (`last_read_at` ignored by the trigger).

**Proof:**
- `tests/mediaDeliveryProgress.test.mjs` 12/12: own-generation ticket; heartbeat and read mark get none; overlapping requests each get their own; failed lookup; missing signing.
- `tests/databaseClientAttribution.test.mjs` 2/2 (both clients).
- Restore steps `fence_invalidates_and_attributes`, `read_mark_ignored_closure_counts`, `no_attribution_outside_a_request` and `stale_rows_pruned`.

**Before** (API `ff126043`, 23:51:33Z–03:58:44Z, 4.12 h, `s2-polling-before.json`): 7,369 requests, **381 delivery-status polls** (iPhone 198, A16 183; 92.5/h), **22 tickets for 847 mutations**, up to 29 polls per ticket.

**After** (API `f41efaf8`, 07:58:35Z–08:10:04Z, `s2-polling-after.json`, `live-checks-after-deploy.jsonl`):
- The A16 was in active use by the Android session: **128 mutations** (78 realtime subscription updates, 28 heartbeats, 11 push registrations, 10 thread read marks, one logout and one login), and **0 delivery receipts, 0 polls**.
- The only 18 polls in the window belong to the controlled check's own receipt: a benign settings change on account 78 earned its own receipt, which completed after **91 s**. That is the two-pass drain; the same check on the old code completed in 81 s.
- A heartbeat earned no receipt, before or after.
- The iPhone sent no traffic in the window, so there is no iPhone after-figure yet.

**Client adjustment:** none required. The tracker already ignores an absent header and treats `unconfirmed` as "do not poll" (`rora-frontend/src/api/mediaDeliveryProgress.js`: 5 s interval, 5-minute cap, 20 queued, duplicates suppressed). Fewer receipts mean fewer polls with no client change.

## 4. S3 — notification contract r5 and account boundaries

### 4.1 The state table

Contract §8 now has one table covering transient offline, web-session expiry, credential expiry, explicit logout, account replacement, device revoke, revoke-all/password, restriction/deletion, token rotation, activation off, protocol downgrade, reads, duplicates and retries. For each it gives server, JS and native behaviour and what a late display/avatar/binding request gets.

The rule: notification enrollment follows the **installation binding**, not the web session. A web-session 401/440 is not a boundary. Clients clear on explicit logout, account replacement, a restriction, or a `credential_revoked` answer.

### 4.2 What the server added (all additive; v1 bytes unchanged)

| Addition | Purpose |
| --- | --- |
| `GET /push/display/binding` (bearer) | `200 active` keep · `401 credential_revoked` clear · `401 credential_expired` keep · anything else change nothing. A client can tell expiry from revocation without guessing from a 401 |
| `display.bindingPath` | Native finds the route without deriving paths |
| `push_installations.session_ref` | "End this session" in account security detaches the device that session registered (revision bump → credential revoked → dispatch stops). Logout uses it as a third carrier |
| Badge `account` | A client discards a badge answer for another account |
| Sessionless display routes (`5c294e52`) | A cookie-bearing display request (Android shares the WebView cookie handler) no longer re-saves or extends the web session |
| `aps.category` count categories | §4.4 |

**Server proofs:**
- `npm run test:push` 131/131 (v2 unit 38).
- `test:push:v2-stack` 16/16 on PostgreSQL 17 + PostgREST v14. It includes the `session_ref` device revoke, and that late display/avatar reads after a revision change answer `credential_revoked`.
- An account switch's new credential gets `404 unavailable` for the old account's event.
- `pushAccountBoundaries` 5/5, `revokeSessionPushDetach` 4/4, `sessionlessRoutes` 3/3.

Server acceptance is not proof of native cleanup, and neither is a fixture.

### 4.3 Reconciled iOS notes

- **Shared keychain:** a shared keychain without an App Group is valid.
- **Android:** the optional `reconcileNotifications()` stays, and Android makes no `/push/badge` call.
- **Capability is not delivery:** capability 2 is a native readiness probe, not proof of v2 delivery.
- **Unauthorized pushes on iOS:** the minimal fallback is generic text without a number, `badge = nil`, no sound, no attachment, category `rora.conversation`. The extension re-checks its credential after enrichment.
- **Recall:** queued APNs alerts cannot be recalled; the bounded generic fallback is described separately from dispatch eligibility (contract §8).

### 4.4 Hidden-preview count: PLATFORM LIMIT → categories

Apple documents `%u` in `hiddenPreviewsBodyPlaceholder` as "the number of notifications with the same thread identifier". Rora keeps exactly one notification per conversation (`apns-collapse-id` = `thread-id` = `g`), so `%u` would always show 1. That presents the number of notification objects as the unread count, which pinned default 6 forbids (`apple-hidden-preview-placeholder.json`, primary sources quoted).

v2 APNs payloads now carry `aps.category` = `rora.conversation.n1`…`n9`/`n9plus`. It states the same count as `n`, the privacy grammar enforces it, and v1 refuses it. The app registers each category with a fixed placeholder, and the extension re-sets the category from the details `unread`. An unregistered category falls back to the system's generic text, which is the approved fallback.

## 5. S4 — consistency items

| Item | Disposition |
| --- | --- |
| Attachments 3 × 12 MB | **Fixed** (`77110d6b`): both `/messages/send` and `/messages/look-into/send` declare `CHAT_ATTACHMENT_LIMITS.files` (3); a fourth file is `too_many_files`, over 12 MB is `file_too_large`, exactly 12 MB passes, MIME unchanged (`tests/chatAttachmentLimits.test.mjs`) |
| Private Verse hero 404 | **Resolved, no regression:** no phone media 404s since `ff126043`; both device reports confirm |
| Resolve/profile rate buckets | **Intact:** 0 profile 429s since the deploy |
| Doorbells | **Not a defect, unchanged:** the iPhone's second reload at about 00:49:50Z was the A16's legitimate read (00:49:50.892Z). No reader identity or `client_operation_id` was added to shared frames |
| Default avatar | **No cache action needed:** `/brand/default-avatar.png` is served `public, max-age=0, must-revalidate` with an ETag. Vercel's edge cache is per deployment, there is no service worker, and the apps bundle the file. When the converged frontend deploys, verify `content-length: 11628` and the new ETag on both web origins. The push avatar route matches the default by URL, so its bytes do not matter there. If it is ever given a long max-age, version the file name |
| Re-registration on reconnect | **Kept:** idempotent, small measured volume, and it is where credentials refresh. r5 additionally stops cold starts from clearing state (client) |

## 6. S5 — deploy, verification and activation

### 6.1 Deploy

Owner-announced before the push (the GitHub key was reloaded by the owner at 07:57Z).

| | |
| --- | --- |
| Push | 07:57:25–28Z, `main` `d591b799` → `f41efaf8`, fast-forward |
| API window | `451afee7` replaced `585e1523` between 07:57:29Z and 07:58:33Z |
| Dispatcher window | `f64262ca` replaced `c1c629af` between 07:57:29Z and 07:58:39Z; startup `enabled=true environment=development providers ios+android` |
| Health | `/health` `deployedSha` `f41efaf8…`, all checks healthy, at 07:59Z and 08:07:59Z |
| Readiness | `media_cache_runtime_ready_v1()` true, missing `[]` (07:48Z before, 08:07:59Z after) |
| Error rate | 07:58:35Z–08:10:04Z: 946 requests, **0 5xx** (911 2xx, 19 3xx, 16 4xx); 0 error log lines on either service |
| Workers | Media invalidation scheduler draining (generation processed in 91 s, no error code); push dispatcher looping (no deliveries were due: 0 since the deploy) |
| Environment | No variable changed. `RORA_PUSH_V2_COHORT` unset on both services |
| Phones during the window | The A16 logged out and back in at about 08:09Z on the new code: revision 11 → 13, re-attached 08:09:48Z, `session_ref` now written, protocol 2 stored. The iPhone had no traffic; it writes `session_ref` at its next registration |

**Live checks, same script before (on `ff126043`) and after** (`live-checks-before-deploy.jsonl`, `live-checks-after-deploy.jsonl`; controlled account 78, reads plus a reverted settings toggle):

| Check | Before | After |
| --- | --- | --- |
| Display, avatar and binding routes carrying a session cookie, no credential | 401 (binding 404), **session cookie refreshed** | 401 `credential_invalid` on all three, **no session cookie** |
| `/push/badge` | no `account` | `account: 78` |
| Quarantined name-keyed Verse post, interactions | **200** | **404** |
| Private Reader work in a public self-Verse, interactions (account 78 is not its author or owner) | **200** | **404** |
| Visible name-keyed Verse post (control) | 200 | 200 |
| Heartbeat | no receipt | no receipt |
| Settings change (media authority) | receipt, complete in 81 s | its own receipt, complete in 91 s |

**Rollback:**
- **API:** redeploy `585e1523` (`ff126043`). **Dispatcher:** redeploy `c1c629af`. Or `git revert` the package.
- **Migrations:** inert to old code. The rollback definitions are in `production-backup-before-migration.json`.
- **Cohort:** stays unset; nothing to undo.

### 6.2 Activation

- `activation_authorized: true`
- `activation_executed: false`
- Effective cohort: none (`RORA_PUSH_V2_COHORT` unset on `rora` and `push dispatcher`)
- Every installation receives protocol 1

With v2 active, the installed builds (A16 `8d4c7aca`, iPhone `9b7fec9c`) would break r5 three ways:
1. They clear the native credential on every session end, so the A16 would post nothing for conversation pushes after an ordinary session end. Both also clear at every cold start.
2. The iPhone extension keeps the payload's badge, sound and count for a push it cannot authorize, so with v2's `aps.badge` a push queued before a logout could set the previous account's count.
3. The extension does not re-check its credential after enrichment.

Under protocol 1 none of these exposes identity, and no privacy check was weakened to make old builds pass.

**Eligible client minimum:** an installed build with contract §7 rule 0 in shared JS (boundary reasons including `session_start`, the binding check, the badge account check), plus `notificationBindingStatus()` and the tag-change clear in native. On iOS it also needs the minimal fallback and the post-fetch re-check.

**Then:** set `RORA_PUSH_V2_COHORT=28,30` on both services, and count nothing until each phone's next registration answers `protocol: 2` with a usable credential. Real v2 delivery stays **unproved** until device receipts arrive.

**Rollback of the experiment:** unset the cohort on both services. Registrations then answer `protocol: 1` (JS drops the credential), and existing credentials read only their own account's details until a revision change or 30 days.

### 6.3 Client compatibility

| | A16, app code `8d4c7aca` | iPhone, `9b7fec9c` |
| --- | --- | --- |
| Registration with capability 2 | Stored as protocol 2 (revision 11); answered protocol 1 | Stored as protocol 2 (revision 13); answered protocol 1 |
| v1 delivery, D3 logout scope | Works; logout detaches only this phone | Works; logout detaches only this phone |
| Session end (r5 rule 0) | Clears; needs r5 JS + native method | Clears; needs r5 JS + native method |
| Cold start | Clears the shade (fix: `session_start`) | Clears, badge 0 until next foreground (same fix) |
| Late badge answer | n/a (no badge call) | Already rejected by `accountRequests.js`; r5 adds the `account` check |
| Display requests and cookies | Sent WebView cookies; **server now ignores the session there** | URLSession with cookies off |
| Binding check | Needs `notificationBindingStatus()`, and path pinning must accept `bindingPath` | Needs `notificationBindingStatus()` in the app plugin |
| Unauthorized push | Discards (matches r5) | Keeps badge/sound/N: needs the r5 minimal fallback |
| Hidden previews | n/a | Static `rora.conversation` ("You have new messages"); the r5 categories are optional |

**Tests possible now, under effective protocol 1:**
- v1 delivery, taps, logout scope;
- the same-account D3 run (§9);
- the badge route on iOS;
- the binding route with a missing credential (`401 credential_invalid`);
- session-expiry behaviour (r4 JS clears; expected).

**After activation, protocol 2:** every display, enrichment, count, quiet-update, hidden-preview and fallback test in contract §10.

## 7. New defects handled this round

| Defect | Where | Disposition |
| --- | --- | --- |
| Revoked or signed-out sessions re-created by in-flight requests and closing streams | session store, SSE | Fixed (§2.5) |
| Notification display requests re-saving or extending the web session (Android WebView cookies) | session layer | Fixed (`5c294e52`, 3/3 tests) |
| Upload staging writes escaping the S2 attribution | admin Supabase client | Fixed (`88b58daf`) |
| A shared object not taking its strongest fence | `restrictionForObject` | Fixed (`a667d252`) |
| Reliable comments on name-keyed predefined posts → 500 | `reliableCommentAccess` | Fixed (`5f885280`) |
| V2 like/comment refused self-Verse members (`self_verse` vs `aesthetic_club`) | V2 interactions | Fixed (`3eea139e`) |
| `%u` miscounts hidden previews | iOS platform | PLATFORM LIMIT → categories |
| Registration 500 at 23:56:25Z (A16), cause not retained | push registration | Error code is now logged; not reproduced |
| Every cold start clears notifications; iOS fallback keeps count/sound; no post-fetch re-check | clients | Reported via contract r5 §7 for the device owners |

## 8. UTC correlations (device evidence, read-only)

Full rows: `device-event-correlations.json`.

| Event | Result |
| --- | --- |
| Installations now | A16 `65115cdb` (account 30, revision 11, protocol 2; registration 200 at 00:34:59.961–00:35:00.342Z). iPhone `b4a82301` (account 28, revision 13, protocol 2; 200 at 00:48:16.478–.846Z, latest 00:52:03Z). Both still protocol 2 at 03:33Z |
| FT-1 | Message 172, delivery #51, FCM accepted after 4.375 s. A correlation of the existing delivery, not a new send |
| FT-2 | Message 173, delivery #52, accepted after 2.601 s. The push started the killed process at 23:56:17.1Z, consistent with `am kill` (a force-stopped app would not have received it) |
| FT-3/FT-6 | Doorbell and read activity confirmed; one full reload on the final incoming DM |
| Android explicit logout | 00:20:17.077–.172Z; re-registration 201 at 00:20:41Z, revision 9→11; the iPhone was unaffected |
| iPhone logout | 00:21:50.263–.355Z; 201 at 00:22:20Z, revision 11→13; the A16 was untouched. This is different-account evidence only; same-account remains unproved (§9) |
| iPhone own send, 00:49:48Z | The second reload is the A16's legitimate read at 00:49:50.892Z, not a loop. The A16's clock runs about 1–2 s behind the server |

## 9. Prepared for the coordinator (not executed)

- **Same-account D3** (reserved window, mr.jj on both phones, iamnaym0ri on the website): `d3-same-account-correlate.mjs --from --to` reads installations, the website's messages and deliveries read-only. It checks five assertions:
  - D3-a accepted for both phones;
  - only the A16 detached (reason `logout`) between the sends;
  - the iPhone's installation was not detached;
  - D3-b accepted for the iPhone only;
  - exactly two website messages in the window.

  A dry run on a past window ran cleanly.
- **Cached-bytes live proof:** `live-cached-denial-proof.mjs` needs an owner-designated public `[8B test]` object.
- **After activation:** per-window delivery rows (`s`, `n`, `b`, superseded or sent, provider result) come from the same queries. An optional hand-built v2 APNs push is possible only in a window agreed with the iMac.

**Answers to the device packets:**
- **Hidden-preview wording:** r5 categories, with `rora.conversation` "You have new messages" as the fallback.
- **App Group:** optional (not required).
- **v1 "same DM open → no banner":** the server's read-state check (`message_read` at emission and again at each 5 s dispatcher pass). It holds when the open thread's read lands first, so it is a race, not a guarantee. v1's iOS thread-id is the category, not `g`.
- **Media tickets:** fixed (§3).
- **v2 after session expiry:** r5 §8.
- **Attachments:** 3, fixed.
- **Installation state and logout detachment:** confirmed (§8).
- **Doorbell at 00:49:50Z:** the A16's read.
- **Activation:** held (§6.2).

## 10. Tests on the final head

| Suite | Result |
| --- | --- |
| `npm run test:push` | 131/131 |
| `test:push:v2-stack` (PostgreSQL + PostgREST) | 16/16 |
| `protectedSessionStore.pgproof` | 16/16 |
| `verseReadRule.pgproof` (full schema) | 10/10 tests (cells above) |
| `phase8bClosureFixes.pgproof` | 7/7 |
| `npm run test:realtime` | 29/29, 9/9, 10/10, 12/12 |
| node:test: pushAccountBoundaries, sessionlessRoutes, chatAttachmentLimits, legalArtifactGuard, accountCopyInventory | 21/21 |
| vitest: mediaDeliveryProgress, databaseClientAttribution, revokeSessionPushDetach, mediaRestrictionStrongest, versePostReadRule, verseParticipationGate, reliableCommentNameKeyed, mainPostAudience, legalRelease, legalCompletion | 71/71 |
| messageInternalSharing, inboxEventVocabulary contracts | pass |
| `r2MigrationRehearsal.restore` | PASS (14 steps) |
| `npm run test:containment` | 13/14. Known: the mainController gate-order check fails identically on the base |

**Pre-existing failures, identical on the base commit:**
- `profileVerseLibrary.contract.mjs` (frontend copy);
- `settingsContract.contract.mjs` 75/76;
- `runtimeControlsRealtime` 2 tests (an out-of-date double);
- `confidence.mjs` 4/9;
- the `appearance.theme` consumer check.

## 11. No-secret audit

The report and every evidence file were scanned for:
- JWTs (`eyJ…`), private keys, `connect.sid` values, password fields and long tokens: none;
- UUIDs: only Railway deployment ids;
- numeric ids: synthetic `993xx` fixtures and code line numbers.

Installation ids appear only as 8-character prefixes. No message bodies, inbox text, provider message ids, media URLs or object keys were selected or printed: the live probes print statuses, cache headers, timings and digest equality only. Credentials stayed in the existing private configuration (`.env`, the restore's `0600` state file, Railway).

## 12. Coordinator block

```
8B-R2-SERVER-READY
date: 2026-10-03 08:20Z
server: main f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c (code; report in a docs-only commit after it)
deployed: rora 451afee7 (live 07:58:33Z), push dispatcher f64262ca (live 07:58:39Z), both /health or startup on f41efaf8; 0 5xx since
website: unchanged source; Vercel dpl_CmdhrNX7 READY, entry /assets/index-icbSRWzc.js
migrations: TRACK_B_2026-10-03_media_invalidation_closure.sql + TRACK_B_2026-10-03_push_session_ref.sql, applied 03:15:16Z, catalog + runtime role + PostgREST verified; media readiness true
contract: docs/mobile/phase8b-notification-contract-v2.md r5, commit 41dc583d, sha256 041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a
v2 activation: activation_authorized=true, activation_executed=false; cohort unset on both services; every installation gets protocol 1
client prerequisite for activation: an installed build with contract §7 rule 0 in shared JS (boundary reasons incl. session_start, binding check, badge account check) + native notificationBindingStatus() and tag-change clear; iOS: minimal fallback (no number/badge/sound) + post-fetch re-check. Hidden-preview categories optional.
server-side changes the phones inherit now: display routes ignore the session cookie; Verse posts on Main follow the Verse rule (writes need a seat); media receipts only for the request's own change; attachments 3 x 12 MB; realtime streams end with their session; revoked sessions can no longer be written back
not proved: real v2 delivery (cohort off); cached-bytes live denial (needs an owner-designated public [8B test] object); same-account D3 (reserved window; script ready)
phones: A16 65115cdb account 30 protocol 2 revision 13 (re-attached 08:09:48Z on the new code); iPhone b4a82301 account 28 protocol 2 revision 13
not Phase 8B closure, not store readiness
```

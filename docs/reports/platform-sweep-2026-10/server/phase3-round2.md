# PLATFORM-SWEEP Phase 3, Round 2: server fix report

Owner triage decisions of 29 Oct (batch brief Part 4) govern this report. Its sections grow one per fix set. Proof labels are kept distinct: **source**, **fixture** (in-memory double, the real code), **disposable-DB** (a throwaway `postgres:17` running the live function text), **live** (read-only production reads) and **installed**. Nothing here is live until the release that carries it.

## Round 1 (context)

The reviewed L1 source `656d99b1b9b923d75588c5225a64440763dd5fe0` (iMac review-pass #1103) is republished unchanged as `server-source` for release 1. No new commit, no change. Round 2 work sits on later commits of `server/platform-sweep` and is not part of release 1.

## 1. PS-DEL-API-008: the root-only deletion review (P0; supersedes SR-PURGE-COPYREVIEW-01, R-003)

**State: fixed-unverified (source + fixture + disposable-DB).** Requests 3 and 4 complete through this flow at the release, under the owner's grant. The O-16 end-to-end run follows the final release. PS-DEL-API-009 (`/health` flapping) resolves with it.

### 1.1 What was wrong (carried from Phase 1, re-read 29 Oct)

Read-only, counts only (`evidence/catalog/d1-review-defs.mjs`, `d1-review-controls.mjs`, `d1-review-cost.mjs`, with their results):

- 2 open requests, both `purging` and due, stopping at `copy_review_required` on every claim. There are 0 copy reviews and 0 open legal tasks.
- A purge passes three reviews, and all three were reachable only from rora-Server CLIs holding the database owner's credentials:
  - the root `privacy_request` task. `create_legal_admin_task_v1` has no `service_role` EXECUTE (live: `svc=false`);
  - the staff-record review (`apply_admin_record_review_v1`);
  - the copy-review attestation (`record_account_copy_review_v1`).
- Each erasure has to review 365 audience-day aggregates (the whole `platform_audience_daily` table is a candidate set) plus any notes or audit rows naming the person. The live audit log has 276 rows and there are 0 staff notes. One candidate scan takes 70 ms (measured for a non-existent subject id, so no person's rows were read).
- Enabled retention rules (configuration, not personal data): `security_accountability` 30/14 days and `rights_compliance` 90/30. The other three purposes are disabled. 1 active root account.

### 1.2 What was built

| Part | File | What it does |
|---|---|---|
| Migration 05 | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.sql` | Adds 3 functions. `service_role` gets EXECUTE; PUBLIC, `anon` and `authenticated` are revoked. |
| | `open_account_deletion_review_v1(actor, request)` | Opens (or reuses, while more than 1 hour is left) a 72-hour `privacy_request` task. It requires an **active root** account and an **open** request; the subject is read **from the request**. The identity reference states only `requested_from` and `forced`. Audited with string values only. |
| | `account_deletion_review_status_v1(task, actor, request, email)` | Task-bound and read-only. Gives a per-candidate verdict in the gate's own terms (`cleared`, `exception`, `review_required`, `erasure_or_hold_required`). Its loop is `assert_admin_erasure_ready_v1`'s loop line for line. It also reports copy-review currency, the legacy-media count (the claim listing's predicate) and `ready`. |
| | `apply_account_deletion_reviews_v1(task, actor, request, email, reviews)` | 1–100 decisions in one transaction. Accepts only `remove` and `retain`. Each decision goes through the **existing** `apply_admin_record_review_v1`, so task authority, hash compare-and-set and request membership are re-checked there. |
| Rollback | `…05_account_deletion_review.rollback.sql` | Drops only the 3 functions. Recorded tasks, controls and reviews stay (they are the legal record). |
| Service | `backend-logic/moderationArch/privilege/accountDeletionReviewService.js` | List, open, read, apply and attest. It opens the sealed address the way the cleanup worker does, passes it for matching only and never returns it. It drops staff `ip_address` and `session_id` from audit rows on the screen. Decisions go out in batches of 50 (the API client has a 10 s request timeout; a 50-record batch takes about 3.5 s). Controls follow the rules (below). The attestation reuses the CLI's `composeReason` and `verifiedRetentionDays`. |
| Standing policy | `backend-logic/roraArch/contracts/accountCopyReviewPolicy.v1.json` | What the root signs on every deletion. It is hashed as exact bytes (`eda5d186…54b8`), and every unverified fact says **UNVERIFIED** (backups: PS-OPS-INFRA-036; processors: O-6, O-11). |
| Inventory | `roraArch/services/accountCopyInventoryService.js` | Takes a precomputed legacy-media count outside a claim. Anything that isn't a non-negative integer stays `unknown`. Unchanged inside a claim. |
| Routes | `privilegeRouter.js` | `GET /deletion-requests`; `POST|GET /deletion-requests/:id/review`; `POST /deletion-requests/:id/records`; `POST /deletion-requests/:id/copy-review`. |
| Capability | `privilegePolicyGate.js`, `privilegeSafetyGuard.js`, `privPortalRouteAllowlist.js` | `review_account_deletion` is root-only, needs step-up and an execution intent, and is on the portal allowlist (the 4 shapes only). |
| Portal | `rora-admin-portal/src/screens/DeletionRequestsScreen.jsx`, `src/lib/deletionReview.js`, `App.jsx`, `portal/destinations.js` | The "Deletion requests" screen (People workspace, root only). |

**Control rules for a decision.**
- A record whose existing review is still current keeps its purpose and dates: a deletion review never shortens or extends a retention decision already made.
- Otherwise:
  - the purpose follows the kind (note → `safety_case`, audit → `security_accountability`, audience → `product_measurement`);
  - the dates follow that purpose's enabled rule, or 30 days without one;
  - audience days never expire before the snapshot itself would (day + 366 days).
- `retain_cleared` adds `erasure_cleared` with a task-scoped reference.
- Redaction, correction and holds are not offered here. They stay with `scripts/legalAdminRecords.mjs`.

**Step-up binding.** Every mutation consumes a fresh action-bound intent, and its scope binds exactly what the reviewer saw:
- `{requestId, step:'open'}`;
- `{requestId, taskId, step:'records', reviewsSha256}`, a sha256 over sorted `kind\tkey\thash\tdecision` lines. The portal builds the same text; parity is tested;
- `{requestId, taskId, step:'copy_review', outcome, nextReviewAt, reasonSha256}`.

The actor always comes from the session. A body `actor` is ignored (tested).

**The attestation's honesty rules.**
- An outcome is required.
- `copies_outstanding` needs the reviewer's own reason.
- The standing reason is used only when the automated inventory is **clean**. Otherwise the reviewer writes their own.
- There is no verified backup window, so the reviewer must name a next review date: more than 1 hour and at most 400 days ahead.
- The evidence reference is `portal:account-deletion-review:<id>:copy-inventory-v1:<sha256 of the inventory found>`.
- Reasons must name stores, actions and references, never the person; the screen says so. The database cannot enforce it.

**Unchanged:**
- `claim_account_purge_v2`, `assert_admin_erasure_ready_v1`, `purge_account_database_v2` and `record_account_copy_review_v1`;
- the L1 legal hold (`account_child_safety_hold_v1`), `runCleanupPrerequisites` and the existing `/users/:id/erase`.

Nothing weakens a gate. The purge still runs from the scheduler, or from Erase on the account page once the review says `ready`.

### 1.3 Proof

| Label | Command | Result |
|---|---|---|
| disposable-DB | `node tests/accountDeletionReview.pgproof.mjs` (docker `postgres:17`; live text from `tests/fixtures/accountDeletionReviewLive-2026-10-29.sql`, generated from the read-only capture by `evidence/catalog/d1-review-fixture.py`) | **11/11** (`evidence/d1/account-deletion-review-pgproof.json`) |
| fixture | `npx vitest run tests/accountDeletionReview.test.mjs` (the real router via supertest) | **15/15** |
| regression | the 8 suites that touch the changed privilege modules (6 vitest files, 102 tests; 2 `node:test` files, 9/9) | all pass |
| legal | `node scripts/checkLegalRelease.mjs` | Only the 4 inherited issues remain, after refreshing the 2 bindings changed (`privilegePolicyGate.js`, `privilegeRouter.js`). `activationAllowed=false`. |

**The disposable-DB checks run as the API role (`SET ROLE service_role`):**
- **Negative control (the defect):** without 05, `service_role` cannot open a `privacy_request` task (`permission denied`).
- **Open:** refused for an admin, a suspended root, a missing request, a cancelled request and a request with no subject. The task is bound to the request's subject, lasts 72 hours and is reused on repeat. Its audit row targets the platform with string values only.
- **Status:** refused for another root, for another request's subject and for an expired task.
- **Agreement with the gate itself:** a `review_required` start, everything cleared, a later edit to a note (stale hash), a lapsed review date, and a retained-without-clearance case. Status `ready` and the gate's pass or raise agree on all 5 (`admin_records_review_required` and `admin_records_erasure_or_hold_required` are told apart). An audience day kept as an exception passes only when the copy review lists it.
- **Apply:** refused for 0 or 101 decisions, for `redact`, `hold`, `correct` and empty actions, for a missing control, for another person's note, for a stale hash and for another root's task.
- **Whole chain:** remove the note; clear the audit row and the audience days; the staff gate passes; record `copies_cleared`; status `ready`; the gate passes. The flow's own audit rows did **not** become candidates.
- **Grants:** `anon` and `authenticated` cannot execute any of the 3 functions; `service_role` can. The rollback file drops exactly the 3 functions.

No new table, so the D-066 table read does not apply. The runtime identity's EXECUTE is proved above, and is checked again live at the release.

### 1.4 Release-proposal entry: migration 05

| Item | Value |
|---|---|
| File | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.sql`, sha256 `1bb4d4bbf8dc0f0a3f75cd212aae35da179de13503ecaf1e74beb9713bad593f` |
| Rollback | `…05_account_deletion_review.rollback.sql`, sha256 `eebf436822741082019fc5de6ff0099235a104c65e1f03e2e7f44df7bb3304b1`. Data-preserving: it drops only the 3 functions. |
| Sensitivity | **SENSITIVE** (pre-approved, A3). It lets the API role open a root `privacy_request` task, which only the database owner could do before. It is bounded to open deletion requests' own subjects and to active root accounts. No row is rewritten; no table, constraint, RLS or existing grant changes. |
| Prerequisite reads (read-only) | The 3 names are absent (the 29 Oct capture lists none of them). Re-check `pg_proc` at the grant. `assert_admin_erasure_ready_v1`'s live text equals the fixture's (compare `pg_get_functiondef` with `tests/fixtures/accountDeletionReviewLive-2026-10-29.sql`). If it changed, re-run the proof first. |
| Order | Independent of 01–04. Apply with the release that ships the service and the portal dist. |
| Runtime verification | As `service_role`: `has_function_privilege` is true for all 3, and false for `anon` and `authenticated`. Then the owner, in the portal: Deletion requests → open review on request 3 → the status loads. The read is the backend identity's. |
| Backup | Not destructive. No backup needed for the migration itself. Erasing records through the flow is the owner's per-record decision. |
| Portal dist | `priv-portal-dist` must be rebuilt from this source for the screen to exist (assembly, `check_go admin-portal-build`). |

### 1.5 How requests 3 and 4 complete at the release (the owner, as root, in the portal)

1. Open **Deletion requests**, choose request 3, then **Open review** (step-up).
2. Read each pending note or audit record and choose **Erase** or **Keep, cleared for this erasure**. Tick the audience-day line. **Record decisions** (step-up). Repeat until 0 are pending: a decision can surface new candidates only if the person's handle is a substring of the review's own vocabulary (see limits).
3. **Sign copy review**: choose the outcome, give a reason (own words if the inventory isn't clean) and a next review date (step-up).
4. When the screen says **Ready**, run **Erase** on the account page right away, or let the scheduler claim it. Repeat for request 4.

### 1.6 Limits (do not block the source)

- **Hashes move.** A clearance is bound to the record's hash. An audience day recomputed, or an audit row edited, between the review and the purge makes the gate refuse (`admin_records_review_required`). Run Erase right after the review says `ready`.
- **Substring matching.** Inherited, unchanged. The candidate list matches a handle of 3 or more characters as a substring of every audit payload. A short handle can pull in unrelated audit rows, and, if it is a substring of the review vocabulary (`retain`, `audit`, `kind`, `action`, `assessment`), each round's audit rows become new candidates and the review never converges. The status shows it. The fix would change `admin_privacy_candidates_internal_v1` (the live candidate list), so it is not done here and would be an owner decision if it happens.
- **The review writes 1 audit row per decision.** That is about 365 per erasure, through the existing writer.
- **The standing policy states UNVERIFIED facts** (backup retention and the restore control, PS-OPS-INFRA-036; processor retention, O-6 and O-11). Signing `copies_cleared` over them is the owner's attestation.
- **The portal screen is source and parse-checked only.** It is not built or rendered here (the build is the assembly's), and there is no browser proof yet.
- **Apple revocation** (`revokeAppleForCleanup`) runs during the purge for an account with an Apple token. Requests 3 and 4 predate Sign in with Apple. 703 covers it.

## 2. android's binding request (#1156, `5a839678`)

The 7 entries in `binding-request.json` are refreshed in `shared/legal/release.json`, and nothing else:
- `Auth.jsx`, `main.jsx`;
- `pages/legal/InfoPageFrame.jsx`, `InfoRouteHost.jsx`, `LegalDocument.jsx`, `infoNavigation.js`;
- `vite.config.js`.

Before writing, each `previousSha256` was checked against the current entry and each `requiredSha256` against the blob at `5a839678`; all 14 match. `activationAllowed=false`.

The 4 bound server files this set changes are refreshed too: `privilegePolicyGate.js`, `privilegeRouter.js`, `mainController.js`, `verseController.js`.

**Check.** `node scripts/checkLegalRelease.mjs`:
- on this branch alone it lists the 4 inherited issues plus the 7 client files. This branch still holds the base client blobs, and android's checkpoint isn't merged here (single writer);
- on a combined tree (`git archive 569ac3d4` with the 7 files from `5a839678`) it lists **only the 4 inherited issues**.

## 3. PS-SAFE-API-011: text screening before delivery (P0; supersedes R-015)

**State: OPEN P0, with an accepted partial implementation** (iMac #1168 register correction). The refuse tier is in place before delivery on every person-to-person write path (source + fixture). The term lists, the hold path and the Verse persona bio are still to implement (§3.4). Review fixes: §5.

### 3.1 What was built

- **Engine:** `moderationArch/textSafety/textScreening.js`.
  - Tiers: `refuse` (slurs and threats) beats `hold` (borderline).
  - Matching: **whole words** for languages written with spaces. A term never matches inside a longer word; this is Unicode-aware, so it covers accents, Hangul and Cyrillic. **Whole-term** matching applies when the term is Japanese or Chinese (Han, Hiragana, Katakana), which have no word boundaries.
  - Normalisation: NFKC, case folding, zero-width removal and whitespace collapsing, so full-width or split spellings still match.
  - Term ids only are reported, never the text.
  - Terms: `moderationArch/textSafety/terms/operator.json` (`operator-2026-10-29.1`) holds the **canary** `zqxv-canary-refuse` (refuse tier) and no real term.
- **Gate:** `middlewares/textScreeningGate.js` `screenTextBeforeWrite(surface, fields)`, mounted after validation and **before the handler**. A refused text is never stored, delivered, pushed or indexed.
  - **Fails closed:** a term list that can't be loaded or used answers 503, and nothing is written.
  - The refusal log line carries the surface, term ids and list versions, never the text (tested).

### 3.2 Contract for the client (fixtures: `contracts/text-screening-fixtures.json`, drift-tested against the real gate)

| Outcome | Status | Body | Client |
|---|---|---|---|
| refused | 422 | `{ok:false, code:"content_refused", surface, error:"This message can't be sent", guidelinesPath:"/community-guidelines"}` | Show the decided copy with the guidelines link and keep the draft. Nothing was stored; don't retry automatically. |
| unavailable | 503 | `{ok:false, code:"text_screening_unavailable", surface, error:"This can't be sent right now. Try again."}` | Nothing was stored. Keep the draft; the person may retry (same operation id where the surface has one). |
| held | 202 | `{ok:true, code:"content_held", surface, held:true}` | **Reserved.** This source never emits it. Until the hold path ships, a hold-tier term is refused, which is stricter. |
| allowed | unchanged | The surface's existing success response | — |

**Surfaces (`surface` values):**
- `main_dm`, `verse_dm`, `verse_chat`;
- `main_comment`, `verse_comment`, `verse_card_comment`, `reader_comment`, `showcase_comment`;
- `main_profile`, `verse_profile`.

### 3.3 Where it runs (inventory test: every route below carries the gate with that surface and field, before its handler)

| Router | Routes (field) |
|---|---|
| `roraArch/mainController.js` | `POST /messages/send`, `/messages/send-staged` (`text`); `POST /messages/forward`, `PATCH /messages/:id` (`body`); `POST /messages/look-into/send` (`text`); `POST /messages/verse-reply` (`content`); 3 comment creates and 3 comment edits (`text`); 4 Verse card comment create and edit routes (`body`); `POST /updateProfile` (`bio`) |
| `verseArch/verseController.js` | `POST /dm/message`, `PATCH /dm/messages/:id`, `POST /chat/send`, `PATCH /chat/messages/:id` (`content`); `POST /posts/:id/comments`, `PATCH …/comments/:id` (`text`) |
| `verseArch/recipes/readerRoutes.js` | discussion create and edit (`text`); `PATCH /:id/reader/profiles/me` (`displayName`, `bio`, `links` labels and URLs) |
| `verseArch/recipes/showcaseRoutes.js` | discussion create and edit (`text`) |
| `verseArch/channelHub/send/reliableSendRoutes.js` | reliable send (`body`) |

### 3.4 Still to come (next server-source)

- **Term lists.** The owner decided on a maintained open-source list with severity tiers covering EN, ES, FR, DE, JA, KO and zh-Hant, plus the operator file. The list still has to be chosen, with its licence and tier mapping, and imported. Real slurs go only into fixtures and term files, never into production traffic.
- **The hold path** (`202 content_held`) per surface: save, hide pending review, queue, then release or refuse.
- **The Verse persona bio** written through `/verses/settings` (profile fields inside a settings patch), and making the Verse identity hook fail closed on error.
- **The Main post and Showcase work text** keep their existing synchronous publication gate (they are held) and are unchanged here.

### 3.5 Proof

- **Fixture:** `npx vitest run tests/textScreeningGate.test.mjs`, **40/40**. It covers matching, normalisation, the canary, the fail-closed 503, no text in logs, fixture drift and the 29-route inventory over the real routers.
- **Negative control:** the same test on the pre-set tree (`53088ea5` plus only the engine and gate files) has **29 failures**, every inventory row, while the 11 engine and gate checks pass.

## 4. PS-SAFE-API-012: TAKE IT DOWN notices (P0; D2-L3)

**State: OPEN P0, with an accepted partial implementation** (iMac #1168): intake, the database clock, the alert and the portal record (source + fixture + disposable-DB). Copy removal by hash and the alert re-send are still to implement (§4.4).

### 4.1 What was built

- **Migration 06** `PLATFORM_SWEEP_2026-10-29_06_takedown_requests.sql` adds the `takedown_requests` table.
  - **The database fixes the clock.** A trigger sets `received_at` and `due_at = received_at + 48 hours` at INSERT from its own time, whatever the caller sends. The notice's identity, payload and clock can never change afterwards (`takedown_request_record_immutable`); only the review fields move.
  - **Bounds** are NULL-safe, including a wrong JSON type for the locations.
  - **Uniqueness:** one notice per `client_request_id` and per `reference`.
  - **Grants:** RLS is on with no policy, the live pattern (live: `service_role` BYPASSRLS, `anon` and `authenticated` not, read 29 Oct). `service_role` has SELECT, INSERT and UPDATE and **no DELETE**: the notice is the legal record. `anon` and `authenticated` have nothing.
  - **No account is involved:** no foreign key to `rora`, so the purge manifest is unaffected.
- **Public routes** in `mainController.js`, no account needed:
  - `POST /rora/main/legal/takedown-requests` (strict schema with a honeypot, 5 per hour per address);
  - `POST …/lookup` (60 per hour);
  - `GET …/:reference` (status and dates only, 60 per hour).

  CSRF is **unchanged**: the double-submit applies as for every `/rora/main` write, and the form fetches `GET /rora/main/csrf` first. `server.js` isn't touched.
- **Service** `roraArch/services/takedownRequestService.js`:
  - receipts are idempotent on `clientRequestId` plus a canonical sha256 of the payload; a concurrent insert race is answered with the winner's receipt;
  - references are `TD-` plus 10 characters with no I, O, 0 or 1;
  - **the alert** goes to `RORA_TAKEDOWN_ALERT_EMAIL`, falling back to `RORA_MEDIA_ALERT_EMAIL` (both `rora-contact@rorasocial.com`). It holds the reference and the deadline only, never the requester, locations or description (tested). A failed alert never loses the notice: it is recorded, `alerted_at` stays empty and the portal shows "Alerted: no".
- **Portal:**
  - capabilities `view_takedown_requests` and `decide_takedown_request` (admin and up);
  - routes `GET /takedown-requests` (open notices by deadline, with remaining time and overdue flag; no contact data in the list), `GET /takedown-requests/:ref` (detail, audited **before** it is returned) and `POST /takedown-requests/:ref/decision` (`in_review`, `removed`, `not_found` or `invalid`; audited **before** the change; a closing decision needs a note; a closed notice stays closed);
  - the screen `TakedownRequestsScreen.jsx` in the Moderation workspace; allowlist entries for those 3 shapes only.

### 4.2 Contract for the client (fixtures: `contracts/takedown-fixtures.json`, drift-tested)

**Fields:**
- `clientRequestId`: a uuid the client makes **before** the first submit;
- `requesterRole`: `depicted_person` or `authorized_representative`;
- `signatureName`: 2–200 characters;
- `contactEmail`, plus an optional `contactPhone`;
- `contentLocations`: 1–20 entries, each up to 2048 characters;
- `description`: 1–4000 characters;
- `goodFaithStatementVersion = takedown-good-faith-2026-10-29.1`;
- `goodFaithConfirmed: true`;
- `website`: the honeypot, always empty.

**Responses:**
- 201 receipt `{reference, status, receivedAt, dueAt, replayed:false}`;
- 200 the same receipt (`replayed:true`) for an identical resend;
- 409 `takedown_request_conflict` for the same id with a different notice;
- 400 `validation_error`;
- 429 `takedown_rate_limited`;
- 503 `takedown_unavailable`.

**Ambiguous submit** (timeout or network error):
1. Never treat it as a refusal, and never mint a new id.
2. `POST …/lookup {clientRequestId}`: **200** means received (show the receipt); **404** means not received (resend the **same** body and id).

### 4.3 Release-proposal entry: migration 06

| Item | Value |
|---|---|
| File | `PLATFORM_SWEEP_2026-10-29_06_takedown_requests.sql`, sha256 `f3695e9049d7f181a650222775fb2d7e87224ada9e1f01a728861819c577c93c` (only the header changed from `d7babf81…`: the sensitivity label) |
| Rollback | `…06_takedown_requests.rollback.sql`, sha256 `de4fa0d15dfa9e0a1489174c0fd56e06af695a84dcd11181ce22a6b27eba8b87`. **It refuses while any notice exists** (keep the records; roll back code only). On an empty table it drops the table and the trigger function. |
| Sensitivity | **SENSITIVE (legal semantics)**, labelled in the header per the iMac's #1168 observation. It defines how a legal notice is kept (no DELETE grant; notice fields frozen at receipt), and it holds requester personal data. Covered by the owner's A3 approval. No existing table, RLS or grant changes. The table is new, so the D-066 runtime read applies. |
| Prerequisite reads | Read 29 Oct (`evidence/catalog/d2-takedown-prereq.mjs`): the names are free (table absent, function count 0), `service_role` BYPASSRLS, and the comparable `legal_admin_tasks` has RLS on with 0 policies. Re-check the names at the grant. |
| Runtime verification | After applying: the catalog has the table, its RLS, its trigger and `service_role` SELECT, INSERT and UPDATE with no DELETE. **D-066:** a read through the backend's runtime identity, i.e. `GET /takedown-requests` in the portal (`service_role`), returns an empty list. No test notice is filed in production; the phone and web proof uses the client form only under the owner's word. |
| Environment | `RORA_TAKEDOWN_ALERT_EMAIL` (optional). Without it the alert uses `RORA_MEDIA_ALERT_EMAIL`, which release 1 sets. Owner fact: `rora-contact@rorasocial.com`. |
| Portal dist | The screen needs the `priv-portal-dist` rebuild from this source. |

### 4.4 Still to come (next server-source)

- **Copy removal by media hash.** From the portal decision: remove the named Rora item through the existing moderation removal, find identical copies by the stored media sha256, remove them too, and record the removed subjects on the notice.
- **Re-sending a failed alert** from a scheduled sweep: today only the portal shows "not alerted".

### 4.5 Proof

| Label | Command | Result |
|---|---|---|
| fixture | `npx vitest run tests/takedownRequests.test.mjs` (real routes, benign data) | **10/10** |
| disposable-DB | `node tests/takedownRequests.pgproof.mjs` (docker `postgres:17`, roles mirroring the live attributes) | **7/7** (`evidence/d2/takedown-requests-pgproof.json`): the clock fixed against a forged time; immutability across 7 columns; 15 NULL, empty and wrong-type bounds; uniqueness; the D-066 read with no DELETE; nothing for anon and authenticated; rollback refusal and drop |

**Whole suite after this set:** 3033/3040, the same 7 inherited failures. `mainBatch4MainMessageAttachments.test.mjs` evals the production `send-staged` line, so it now injects the real gate; the inventory preloads its routers outside test timeouts.

**First proof run, a real catch:** RLS with no policy blocks a role without BYPASSRLS. That made me read the live role attributes and mirror them, instead of assuming them.


## 5. Review fixes for the iMac's #1168 (changes-required on `fa6070fd`)

Exactly the review's findings; the accepted 008, 012 and 011 subsets carry.

| Finding | Fix | Proof |
|---|---|---|
| **011-A (P0): forward.** The gate screened `body`, which the forward schema never accepts, and the service copies `source.body`. | The gate is removed from the forward route. `messagingService.forwardMessage` screens the **source** text with the same verdict (`textVerdict`), right after the source is authorized and **before** the destination is resolved (a DM thread may be created there), any attachment is staged or any row is written. | `tests/textScreeningReplay.test.mjs`, the real forward service: a canary source gets 422 with the contract for both a friend and a group destination, and **nothing** is resolved, created, staged or inserted; an ordinary source passes the screen. |
| **011-A (P0): staged Look Into.** `POST /messages/look-into/operations/:id/send` had no gate. | Gated on `text`, with the Look Into receipt probe, before `commit_staged_verse_dm_v1`. | Inventory row, plus the replay test below. `mainBatch4StagedLookIntoMessage` (20 tests) runs the real line with the real gate. |
| **011-B (P1): receipt first.** A retry of a committed operation could get 422 or 503. | `screenTextBeforeWrite(…, { existingOperation })`: on reliable routes the gate first asks whether this operation already has a receipt. If so, the handler answers committed, conflict or expired exactly as before; if not, the text is screened; an unreadable receipt store fails closed (503, nothing written). The probes read **existence only**, each keyed exactly as the handler keys its receipt:<br>- `client_operation_receipts` (user, kind, Idempotency-Key): Main send and send-staged, comment creates and edits, Verse card comments, Reader and Showcase discussion creates;<br>- `verse_dm_operation_receipts` (user, route operation id): staged Look Into;<br>- `channel_hub_send_receipts` (actor, **Verse**, action id): Channel Hub. Bound to the Verse, so an action id reused in another Verse is still screened as a new write.<br>Live read-only check (`evidence/catalog/a011-receipt-grants.mjs`): `service_role` can SELECT all three, and the key columns exist. | `tests/textScreeningReplay.test.mjs` runs **11 reliable routes**, each through its **real registered gate and real probe**:<br>- receipt present: the handler is reached;<br>- no receipt: 422;<br>- unreadable store: 503, also for ordinary text.<br>It also checks the exact receipt keys, that a receipt of another user, kind or Verse is not this operation's, and that a malformed id reads nothing. `mainBatch4MainMessageAttachments` (41) runs the real send-staged line with the real gate and probe. |
| **011-C (P2): term ids.** A term with no `id` was logged as its text. | A missing id becomes `term:<16 hex of sha256(term)>`. | Fixture: a no-id term gets the opaque id, and the refusal log never contains the term. |
| **012-A (P2): portal clock.** The clock was a snapshot. | `rora-admin-portal/src/lib/takedownClock.js` computes the remaining time from the fixed `dueAt` and the current time. The screen ticks every 30 s, reloads the list every 60 s, and has a Refresh control with the last-loaded time. | `tests/takedownRequests.test.mjs` (11): the clock advances, turns OVERDUE, and is absent once closed. The screen is parse-checked; the dist is rebuilt at the release. |
| **Register.** | PS-SAFE-API-011 and 012 are back to **open P0**, with the accepted partial implementation and the remaining implementation listed separately (`findings.json` `phase3`). | — |
| **Migration 06 sensitivity.** | The header and §4.3 now label it SENSITIVE (legal notice retention). The sha256 is now `f3695e90…`. | `takedownRequests.pgproof.mjs` 7/7 on the relabelled file. |

**Whole suite after these fixes:** 3054/3061, the same 7 inherited failures.

**Bindings:** `mainController.js` and `messagingService.js` are refreshed. The server-file mismatches are 0; the 7 client entries are unchanged (they match android's `5a839678`).

## 6. Round 2, continued: 011 remainder (Verse persona bio, identity hook) and android's binding request

**Server-work** under RELEASE ORDER. It joins the next `server-source` after release 1's release-source.

### 6.1 android's binding request at `1a9266d5` (`round2-safety-forms/binding-request.json`)

The 6 entries are refreshed exactly: `axios.jsx`, `main.jsx`, `pages/Contact.jsx`, `pages/legal/InfoPageFrame.jsx`, `InfoRouteHost.jsx` and `infoNavigation.js`.
- Before writing, each current entry was checked against android's `previousSha256` and each `requiredSha256` against the blob at `1a9266d5`; all 12 match.
- `activationAllowed=false`.
- On a combined tree (this branch plus android's client files at `1a9266d5`), `checkLegalRelease` shows **only the 4 inherited issues**.

### 6.2 The Verse persona bio (`/verses/settings`)

`patchVerseSettings` persists the settings, **profile included**, before it syncs the profile to the persona, so a check inside the sync would come after a write. The gate therefore sits on the three settings write routes, **before** the runtime context and the handler:

| Route | Screened |
|---|---|
| `PATCH /verses/settings` | `patch.profile.displayName`, `.bio`, `.links` (labels and URLs) |
| `PUT /verses/settings` | `settings.profile.displayName`, `.bio`, `.links` |
| `POST /verses/settings/path` | `profileSettingPathTexts`: the value written under `profile`, `profile.displayName`, `profile.bio` or `profile.links`; any other path is untouched |

These routes have no operation receipts, so screening is immediate. The response is the same 011 contract (`422 content_refused`, surface `verse_profile`).

### 6.3 The Verse identity hook fails closed

`moderateVerseIdentityField` returned `blocked:false` when its engine threw (fail open). It now returns `blocked:true, unavailable:true`. Its callers already refuse before saving:
- Reader notes and setup-generated names now answer **503 `text_screening_unavailable`** ("try again") on `unavailable`;
- the Verse config path (`findFailingVerseIdentityField`) keeps its existing refusal wording during an outage. **Limit:** it fails closed, but says "did not pass" rather than "try again".

### 6.4 Proof

- `npx vitest run tests/textScreeningProfiles.test.mjs`: **6/6**.
  - The 3 settings routes carry the gate before the runtime context and the handler.
  - The canary in a bio, a display name or a link is refused with the contract, and the handler never runs.
  - Ordinary text passes.
  - The path collector covers only profile paths.
  - The identity hook gives `blocked + unavailable` on an engine error, and empty text still passes.
- The existing identity-hook and settings suites (`outreachDraftGenerate`, `modMediaSafetyVerseSend`, `verseB6S2CommandPanelSettings`): 38/38.
- **Whole suite:** 3060/3067, the same 7 inherited failures.
- **Bindings:** `verseController.js` and `translationRoutes.js` are refreshed. No server-file mismatch remains.

### 6.5 011: still to implement

- **The curated term lists** (EN/ES/FR/DE/JA/KO/zh-Hant, tiered). Choosing the open-source list (licence and tier mapping) and importing it is the next 011 step.
- **The hold path** (`202 content_held`) per surface. It matters once a hold tier exists, i.e. with the lists.

## 7. Round 2, continued: PS-SAFE-API-002 and the L1 republish

### 7.1 Release order (coordinator's replacement directive, step 1)

At the start of this turn the reviewed L1 `656d99b1` was republished unchanged as `server-source` (#1176, "Round 1 L1 republish, decoupling"). The iMac carries #1162 by identity, and release-1 assembly (L1 only) becomes eligible. Everything after `fa6070fd` stays `server-work` until release-source 1 is out. Then the #1168 fix set and later goes out as `server-source`.

### 7.2 PS-SAFE-API-002 (owner, 29 Oct): fixed-unverified (source + fixture)

- **`observe` is refused in production.** `publicationGate.gateMode()` honours `RORA_PUBLICATION_GATE=observe` only when `NODE_ENV` isn't `production` (the repo's production convention). In production the gate enforces and logs the refusal once. "A single switch that publishes held content must not exist" now holds in production whatever the variable says.
- **Missing jobs are re-created.**
  - `recreateMissingMediaJobs()` (`mediaReviewRecovery.js`) pages through the gate-held subjects (`pending_review` with a required media check: the same predicate as the Phase 1 live read).
  - It finds those with **no** `moderation_media_jobs` row, rebuilds each from its stored row (`fetchAndNormalize`) and re-queues its media through the existing `queueForMediaReview`. That is an idempotent upsert: one job per subject and URL.
  - Paging is bounded (200 × 5 per tick). A subject gone since is skipped. A failed re-queue is **reported**: the run fails, so the heartbeat shows it, while the others still go. `queueForMediaReview` keeps its send-path behaviour and rethrows only for the sweep.
  - The essential `moderation_media` job now runs the re-creation **before** it wakes the worker.
- **Live context** (read-only, Phase 1): 1 gate-held subject with media, 0 stranded.
- **Proof:**
  - `tests/publicationHoldRecovery.test.mjs` **5/5**: production refuses observe and outside production honours it; only subjects without a job are rebuilt, with the exact hold predicate; skip, failure reporting, bounded paging; the scheduler order;
  - `publicationGateEdits.test.mjs` 53/53;
  - `publicationGate.contract.mjs` all assertions passed;
  - `modMediaSafetyPublicationGate.contract.mjs` 11/11.
- **Whole suite:** 3065/3072, the same 7 inherited failures.
- **Binding:** `accountLifecycleScheduler.js` is refreshed.

### 7.3 012 copy removal by media hash: design read (live, read-only, `evidence/catalog/d2-media-hash-columns.mjs`)

Content hashes exist only on `media_upload_stages`, `channel_hub_attachment_stages`, `channel_hub_message_attachments` and `media_screening_results` (the primary key). `owned_media_objects`, the registry the purge and the fences use, has **no** hash. So "remove identical copies by hash" first needs a per-object hash index:
- a hash column on `owned_media_objects`, filled at admission for new uploads;
- a backfill for existing objects (reading their bytes: an owner grant, like the L1 backfill).

That is the next 012 step, as a migration with its proof. The intake, clock, alert and record are unaffected.

## 8. PS-SAFE-API-010 (B1, owner's middle path): fixed-unverified (source + fixture)

Owner decision, 29 Oct: nudity the classifier quarantined is shown **blurred by default**. Only **root** can reveal it, every reveal is audited, and reveal is **never** available for anything carrying a child-safety code. "Looks like a minor" routes the item into the L4 flow without any download.

| Part | Change |
|---|---|
| Blur | `subjectMediaReviewService.js`: on the queue and held-media byte routes, a subject or admission carrying `adult_policy_violation` gets a **blurred rendition** (`sharp`: down to 32 px, back up to at most 480 px, blurred, JPEG, `private, no-store`, same-origin), never the original. A video has no blurred preview and stays withheld until revealed. The ordinary review audit row still precedes the bytes. |
| Reveal | `?reveal=nudity` serves the original **only to the root tier**, with a **required** audit row `quarantined_media_revealed` written before **every** reveal (no dedupe window). No audit row, no bytes. An admin or moderator asking to reveal is refused (404) and the refusal is recorded. `describe…` tells the portal `blurred`, `revealTier` and `canReveal`. |
| Child safety | The MAIN-B5 C5-6.7 root reveal is **removed**: `decideSubjectMediaReview` withholds child-safety bytes at every tier, flag or not, and `/reports/:id/media` answers `child_safety_withheld` for every tier. The case workflow (record the NCMEC referral) is unchanged and needs no viewing. |
| Portal | `QuarantineControls.jsx` (queue item and held-media panel): a blurred notice, "Reveal original (root, audited)" for root, and "Looks like a minor", which opens a child-safety case via the existing `POST /safety/cases` (admin and up). An open case withholds the media from every tier, so nothing is downloaded. `ChildSafetyReports.jsx` no longer offers any reveal. |

**Proof:**
- `node --experimental-test-module-mocks --test tests/subjectMediaReview.test.mjs`: **18/18**. It covers:
  - child-safety bytes withheld for moderator, admin and root, with the old flag;
  - a moderator gets the blurred bytes only (no original stream; private, no-store);
  - only root reveals, with one required audit row per reveal, and no audit means no bytes;
  - a video gets no preview;
  - the **real** blur on a generated, benign colour-and-text image gives a small JPEG.
- `mainBatch5ChildSafety.test.mjs` is updated to the B1 rule (withheld at every tier). With `modMediaSafetyHeldMedia` and `childSafetyL1Chunk2`: 44/44.
- **Whole suite:** 3065/3072, the same 7 inherited failures.
- **Binding:** `privilegeRouter.js` is refreshed.

**Limits:** the portal screens are parse-checked only (dist rebuilt at the release; no browser check here). The L4 case flow's completion is PS-SAFE-API-013 and is unchanged.

## 9. §4 contracts first: PS-AGE-API-031 (store age signal) and PS-AGE-API-903 (minor push quiet hours)

The iMac (#1150) and android asked for these before their next native increments. This set publishes the **contracts and the server's rules**, with fixtures drift-tested against the real functions. The endpoints, storage and enforcement come next (§9.3).

### 9.1 031: `roraArch/contracts/storeAgeSignal.js`, `contracts/age-signal-contract.json`

- **One signal shape for both bridges**: `platform`, `source` (`apple_declared_age_range` or `google_play_age_signals`), `status` (`shared`, `declined`, `unavailable` or `error`), nullable `lowerBound` and `upperBound`, `provenance`, `consentStatus`, `observedAt`, `appVersion`. The schema is strict: the platform must match the source; bounds only on `shared`; no inverted bounds; no extra fields.
- **Lowest-age rule (16-2):** a shared signal maps to a band from its **lowest possible age**. An upper-only range (the store's bottom range) counts as under 16. The effective band is the lowest of the birthday and every shared signal:
  - `under_16`: sign-up refused, an existing account restricted;
  - `16_17`: minor mode;
  - `unknown`: protected like a minor.
- **declined, unavailable and error never become an adult signal.** They add no band, so the birthday decides. This answers the iMac's "none of those unknown states may silently become an adult signal".
- **Consent revoked (16-3)** restricts the account. A client report can only restrict, never lift.
- **Native guidance:** iOS asks Declared Age Range with thresholds 16 and 18, so the ranges map exactly onto the bands. The status mapping is given for both stores.

### 9.2 903: `roraArch/contracts/minorQuietHours.js`, `contracts/quiet-hours-contract.json`

- **Windows, in the device's local time:**
  - overnight 00:00–06:00, every day (owner 16-8);
  - school 08:00–15:00, Monday–Friday, September–May. This is the server's reading of California SB 976 (H&S Code §27002). **The statute text is UNVERIFIED here**: the official and secondary sites refuse automated fetches. The coordinator's 16-16 check confirms it, and changing a window is a change to one policy object.
- **An unknown or invalid IANA zone suppresses a minor's push** (fail-safe). Only the push alert is suppressed; the in-app notification stays. Adults are unaffected.
- **Clients send `timeZone` on every registration and launch.** Clients don't suppress anything themselves: the server decides before dispatch.

### 9.3 Next server-source (implementation)

- Migration 07: `account_age_signals` (latest signal per user and platform; a deletion-manifest entry for its foreign key to `rora`) and `push_installations.time_zone`. Each gets a disposable-DB proof and the D-066 read.
- `POST /rora/main/account/age-signal`, and `ageSignal` on the two sign-up completion routes (under 16 is refused).
- `timeZone` on `POST /push/installations`, and the quiet-hours check in push dispatch eligibility for minor accounts.
- The store revocation endpoints: Apple and Google notification configuration is UNKNOWN (owner supplies, O-15 and the console facts).

### 9.4 Proof

`npx vitest run tests/minorSignalsContracts.test.mjs`: **18/18**. It covers:
- every published case for both contracts;
- the schema refusals;
- that no non-shared status can produce a band;
- that a birthday under the minimum beats any store signal;
- the window boundaries (05:59 quiet, 06:00 allowed, 14:59 quiet, 15:00 allowed);
- that the published version equals the policy object's.

No existing code changed, so the whole-suite result at `e30445d2` stands. No bound file changed.

## 10. §9.3, first part: storage, the age-signal endpoint and the push time zone (031, 903)

Published as **server-work**: server-source `bd51af75` is under the iMac's review, and a newer server-source would supersede it. This set joins the next one.

| Part | What |
|---|---|
| Migration 07 | `PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.sql` (sha256 `64574250e5e47413aa9125b5d0bb6385ba25d7444c476c9b3c0db0e112d4cd87`). **SENSITIVE**: age data about possible minors.<br>- `account_age_signals`: the latest signal per account and platform. The table's CHECKs mirror the contract: platform/source pairing, bounds only when shared, bounds order and range, enums. RLS on; service_role SELECT, INSERT, UPDATE and DELETE; nothing for anon or authenticated. Its foreign key to `rora` is ON DELETE CASCADE **and** classified PURGE in the deletion manifest in the same change, so the purge's `unclassified_account_reference` guard stays satisfied.<br>- `push_installations.time_zone`: nullable, 1–64 characters. |
| Rollback | `…07_age_signals_time_zone.rollback.sql` (sha256 `c5593a40f89aca25649250351ba100070596d6a284c27fb4457a46ba136f713c`). It **refuses while any signal exists**; on an empty table it drops it. It **keeps** `time_zone` (the old code ignores it). |
| Endpoint | `POST /rora/main/account/age-signal` (signed in; 30 per hour; strict `storeAgeSignalSchema`). It upserts the latest signal for the platform, reads the birthday's status (`AGE_STATUS_COLUMNS`, never the date on the request path) and every stored signal, and answers `{ ok, ageStatus: { band, minorMode, restricted, refused, consentRevoked } }` by the lowest-age rule. A failed write is 503 and claims nothing. |
| Push | `pushRegisterSchema` accepts `timeZone` forgivingly: a malformed value is dropped, never a failed registration. After a successful registration, `recordInstallationTimeZone` stores the zone on **that account's own** installation; an invalid zone is stored as unknown (NULL). It is best effort: a failed write leaves the zone unknown, which only ever suppresses a minor's push. |

**Proof:**
- `node tests/ageSignalsTimeZone.pgproof.mjs`: **7/7** on postgres:17, through `service_role` with BYPASSRLS as live. It covers:
  - the D-066 store, upsert per platform and read;
  - 11 constraint refusals;
  - nothing for anon or authenticated;
  - the delete cascade;
  - the `time_zone` bounds;
  - the rollback refusing while a signal exists and dropping the empty table while keeping `time_zone`.
- `npx vitest run tests/ageSignalService.test.mjs`: **7/7**. It covers:
  - the lowest-age rule through the service;
  - declined never adult;
  - revoked restricts; store under-16 refuses;
  - 503 and 404;
  - the manifest classification;
  - the forgiving `timeZone` schema;
  - the own-installation write, with an invalid zone stored as unknown.
- `minorSignalsContracts` 18/18.
- **Whole suite:** 3090/3097, the same 7 inherited failures.
- **Bindings:** `accountDeletion.js` and `mainController.js` are refreshed.

**Next (§9.3, second part):**
- the quiet-hours check in push dispatch eligibility for minor accounts (`effectiveAgeStatus` × `quietHoursActive` per installation);
- `ageSignal` on the two sign-up completion routes (under 16 refused);
- making the `restricted` state bind in the product;
- the store revocation endpoints (console facts UNKNOWN, O-15).

**Release 2 entry for migration 07:**
- **Prerequisite reads:** `to_regclass('public.account_age_signals')` is NULL; `push_installations` has no `time_zone`.
- **After applying:** the catalog shows RLS, the grants, the 3 named CHECKs and the column.
- **D-066:** read `SELECT count(*) FROM account_age_signals` as `service_role`.
- **Live purge guard:** `purge_account_database_v2`'s manifest guard reports 0 unclassified foreign keys (the `tests/verseB6S2AccountPurgePgProof.mjs` pattern).

## 11. §9.3, second part (a): quiet hours at dispatch, the age signal at sign-up (903, 031)

Published as **server-work**. Server-source `bd51af75` is still under the iMac's review, so this joins the next server-source.

| Part | What |
|---|---|
| 903 at dispatch | `pushDispatchService.evaluateEligibility` reads the account's effective age status (`readEffectiveAgeStatus`, the lowest-age rule) after the account and category switches.<br>- **Not adult** (16-17, unknown, refused, so anything with `minorMode !== false`): `quietHoursActive` runs on the installation's `time_zone`; quiet answers `{ suppress: true, reason: "minor_quiet_hours" }`.<br>- **Unknown zone** (NULL or invalid): quiet.<br>- **Age status unreadable:** `{ retry: true, reason: "age_status_unavailable" }`, never a speculative send (the module's existing rule for mutable facts).<br>- Only the push alert is suppressed; the in-app notification row is untouched (contract `effect`). Adults are unaffected. |
| Installation reads | `time_zone` is an optional column in `withBindingColumns` with the same missing-column fallback as `session_ref`: before migration 07 the zone reads as unknown, which only ever suppresses a minor's push. |
| Before migration 07 | `readEffectiveAgeStatus` reads a missing `account_age_signals` (42P01 / PGRST205 naming that table) as **no signals**: none can have been stored, so the birthday alone decides. Without this, deploying the code before 07 would have made every push retry. Any other signal read failure stays 503 / retry. The release order still applies 07 first. |
| 031 at sign-up | `ageSignal` (the contract's `storeAgeSignalSchema`, optional) on `POST /auth/signup/complete-profile` and `/auth/oauth/complete-profile` (the OAuth schema is the same object).<br>- **Under 16 by the signal** (a lower bound under 16, or Apple's upper-only bottom range): `assertSignupEligibility` records a **rejected** decision (sticky for the session, no birthday hash) and answers **403 `eligibility_review_required`**, exactly like an under-16 birthday. Nothing is written: no user, no reservation, no signal.<br>- **Otherwise** (16-17, adult, declined, unavailable, error): the account is created as today, and the signal is stored for it (`recordAgeSignal`) so the lowest-age rule applies from the first request. A failed store is logged (`code` only) and not fatal: the app re-sends at launch (`POST /account/age-signal`).<br>- A malformed signal is 400 `validation_error` from the existing `validate` middleware. |

**Proof (fixtures; mock signals only, never a real minor):**
- `node --test tests/pushDispatch.test.mjs`: **32/32**. The new 903 cases:
  - 05:00 Los Angeles: a minor is suppressed `minor_quiet_hours`, an adult is accepted;
  - 21:00 Tokyo: a minor is accepted;
  - a NULL zone is suppressed;
  - an unknown age band in the New York school window is suppressed;
  - an age status that throws retries `age_status_unavailable`.
- The other push harnesses inject `ageStatus` and still pass:
  - `pushNotificationsV2.test.mjs` **38/38**;
  - `pushNotificationsV2.pgproof.mjs` **16/16**;
  - `pushAccountReplacement.pgproof.mjs` **20/20** (`--experimental-test-module-mocks`).
- `npx vitest run tests/signupBirthday.test.mjs`: **15/15**, 7 new. Both providers:
  - an under-16 signal (upper-only and 13-15) refuses an adult birthday with 403, records the sticky rejection, and writes no user and no signal;
  - 16-17, declined and unavailable signals create the account and are stored for it;
  - no signal stores nothing;
  - a failed store keeps the account (201) and logs only the code.

  The schema accepts the contract's signal and rejects four malformed ones.
- `tests/ageSignalService.test.mjs`: **8/8**. The new case: a missing table (PGRST205, 42P01) means the birthday decides; a timeout or another table's error stays 503.
- **Whole suite:** 3097 pass, the same 7 inherited failures (essentialScheduler 1, privacyResponse 1, privilegeStress 2, runtimeControlsRealtime 2, verseB6CommandPanelOps 1).
- **Bindings:** `signupCompleteProfileSchema.js`, `authOnboardingService.js` and `signupEligibilityService.js` are refreshed. `checkLegalRelease` reports no backend mismatch; `activationAllowed=false`.

**For the clients (android, iMac):**
- send the signal as `ageSignal` in the completion body when the bridge has one;
- handle 403 `eligibility_review_required` there as they already do for an under-16 birthday;
- send `timeZone` (IANA) on push registration.

Contracts updated: `contracts/age-signal-contract.json` (`status`, `endpoints.signUp`) and `contracts/quiet-hours-contract.json` (`status`).

**Limits:**
- Dispatch reads the age status per delivery (2 reads). That is acceptable at current volume; a cache would have to expire on a new signal.
- The `restricted` state (revoked consent, a store under-16 after sign-up) is answered by the endpoint but not yet enforced across the product. That is part 2b.
- Store revocation notifications: console facts UNKNOWN (O-15).
- The SB 976 school window is still marked UNVERIFIED (§9).

**Next (§9.3, part 2b):**
- bind `restricted` in the product: refused or revoked accounts held like an under-16 birthday through the existing hold path;
- the revocation endpoints, once O-15 supplies the console facts.

## 12. Review fixes for the iMac's #1194 (changes-required on `bd51af75`)

Task `server-address-review`, exec `server-mvty3a95-tt7ps`. Exactly the four findings in `imac/server-review-bd51af75.md` (fetched at `24642749`, sha256 `6151f1a8…`, matching the input), plus the two server-work commits made after `bd51af75` (`24dd6cee`, `15057990`: §10-§11), which this server-source carries for review. The accepted #1168 subsets and the carried proofs (05, 06) are untouched.

### 12.1 PS-SAFE-API-011: both profile bypasses (P0, stays open for the term lists and hold path)

| Finding | Fix |
|---|---|
| `profile..bio` passed the gate (literal-path compare) and the writer stored it as `profile.bio` | New `verseArch/shared/settingsPath.js`: ONE parser (`settingPathParts`, empty segments dropped, as the writer always did), used by `setNestedSettingValue`, `deleteNestedSettingPath` and the gate's `profileSettingPathTexts`. `setVerseSettingPath` also refuses a noncanonical path (`400 Invalid path`) before any read or write. That closes the same literal-compare gap for the `profile.pfp`/`profile.banner` media branch. |
| Audit of the synced text fields | `normalizeProfileSettingsPatch` also syncs `username` to the persona. `username` is now screened on all three settings routes (PATCH, PUT, path). |
| `PATCH /:verseId/channel-hub/profile/me` unscreened | `saveChannelHubMemberProfile` screens the normalized patch's text (`profilePatchTexts`: `identity.displayName`, `content.bio`, `content.music` note, artists, genres; pictures and paint carry no text):<br>- the screen runs after membership, field authority and normalization, and before the resource authority and any write;<br>- only a NEW mutation is screened: a retained idempotency key goes to the DB authority unscreened (replay, or `IDEMPOTENCY_KEY_REUSED`), as on every reliable route;<br>- a no-op save writes nothing and isn't screened;<br>- the handler passes the contract's `surface: "verse_profile"` and `guidelinesPath` through. |

**Proof:**
- `node tests/channelHubProfileSave.mjs` **32/32**, 6 new checks:
  - a canary in each text field is 422 `content_refused` with no write;
  - ordinary text saves;
  - a screen that throws is 503 `text_screening_unavailable`;
  - a committed save's retry replays from its receipt, and the same key with other text is `IDEMPOTENCY_KEY_REUSED`;
  - a non-member's canary is 403 (authority first);
  - a no-op isn't screened.
- `vitest tests/textScreeningProfiles.test.mjs` **8/8**: six noncanonical spellings screened and refused through the REAL registered gate; the writer uses the shared parser; the handler refuses `profile..bio` and `.profile.pfp` with 400.
- Other Channel Hub harnesses: adversarial 41/41, contract parity 20/20, projection 52/52.

### 12.2 PS-SAFE-API-010: the final check before bytes, and the item-scoped reveal (P1)

| Finding | Fix |
|---|---|
| `sendBlurred` returned before any recheck (async download and render) | One `stillServable()` per request re-reads authority, recomputes the serving mode from the CURRENT codes, and re-checks the object identity. `sendBlurred` calls it after rendering and before the first byte; false means refused (404, no bytes). |
| The original stream's `beforeResponse` ignored the serving mode | The stream uses the same `stillServable()`. An ordinary item that gains `adult_policy_violation` before the first byte is refused; so is a blurred item whose code was cleared (any mode change fails closed, never served under the earlier mode or reveal audit). |
| Admission path | The same check, plus the admission's revision, and the mode recomputed from the CURRENT admission's codes. |
| Portal reveal not item-scoped (`ContentDetailScreen`, `HeldMediaDecisionPanel`) | `rora-admin-portal/src/lib/revealScope.js`: the reveal is stored as the key of the item it was pressed on (subject, admission, revision) and applies only while the current item has that key. The detail screen also clears it on every load. |

**Proof:**
- `node --experimental-test-module-mocks --test tests/subjectMediaReview.test.mjs` **24/24**, 6 new race tests with benign text buffers and mocked case rows:
  - blur with a child-safety case added mid-render;
  - blur with the code cleared, the object replaced, or the item closed;
  - original with nudity arriving before the first byte;
  - root reveal with a case or object change, plus steady state;
  - admission original with a nudity code, revision, child-safety hold or release;
  - admission blur with a case, a code removal or a revision, plus steady state.
- `vitest tests/portalRevealScope.test.mjs` **3/3**: a navigation sequence on the helper, plus both components pinned to it by source. The portal has no DOM test environment here, so this is source + helper proof, not a rendered-browser claim. The two JSX files parse (esbuild, no output written); the dist rebuild stays a release step.

### 12.3 PS-SAFE-API-002: eventual coverage and isolated dispatch (P2)

| Finding | Fix |
|---|---|
| Page zero every tick, "has a job" applied after the limit | **Migration 08** `PLATFORM_SWEEP_2026-10-29_08_missing_media_jobs.sql` (sha256 `47ff444050005441e5b3eb02786b16e94722161e566438b36ed05d29f593101b`; NOT sensitive: one read-only function, no table, row, RLS or grant change on an existing table). `held_subjects_missing_media_jobs_v1(p_after_type, p_after_id, p_limit)`:<br>- returns held subjects with NO job, in keyset order, filtered BEFORE the limit (bounded 1..1000);<br>- STABLE, SECURITY INVOKER, `search_path` pinned;<br>- EXECUTE for service_role only.<br>The sweep calls it with a keyset cursor that carries across ticks and wraps at the end, so a subject that keeps failing never holds later ones back. |
| Before 08 is applied | PGRST202/42883 falls back to the bounded scan, whose page now also rotates across ticks. Logged once per process. |
| Recreation failure blocked the dispatch | `runModerationMediaMaintenance()` (the scheduler's `moderation_media` job): the dispatch of EXISTING jobs runs even when recreation fails, and the run then fails with the recreation error (truthful heartbeat; nothing swallowed). |

**Rollback:** `…08_missing_media_jobs.rollback.sql` (sha256 `63c718632c6705d57f6328366f9c9d79640855a5963446a45ad8473b9ec0c915`) drops the function; nothing is stored.

**Proof:**
- `node tests/missingMediaJobs.pgproof.mjs` **7/7** on postgres:17, through service_role with BYPASSRLS as live (D-066-style runtime call):
  - only held-without-job subjects, in keyset order;
  - the keyset is strictly-after, and the limit applies after the filter;
  - bounds (NULL/0/negative → 200, above 1000 → 1000);
  - the REAL sweep over the real function across three ticks, past four persistently failing subjects;
  - anon and authenticated denied; STABLE, INVOKER, `search_path`; callable in READ ONLY;
  - the rollback drops it with no row changed.
- `vitest tests/publicationHoldRecovery.test.mjs` **10/10**:
  - the function path;
  - repeated ticks past failures;
  - the pre-08 rotating scan reaches a subject behind a held-with-job block;
  - dispatch runs when recreation fails;
  - dispatch failure reported;
  - counts merged.
- **Live read** (read-only, counts only; `evidence/catalog/r002-missing-jobs-prereq.mjs`): key columns are text NOT NULL; `idx_mod_subject_unique` and `moderation_media_jobs_subject_url_uidx` lead with `(subject_type, subject_id)`; the function name is free; 1 held subject, 0 missing a job.

### 12.4 PS-AGE-API-031: provider correlation and the pinned Play mapping (P1, stays open)

Google Play Age Signals **0.0.4** (`com.google.android.play:age-signals:0.0.4`), documentation read 29 Oct 2026:
- "Request age signals";
- "Understand age signals responses";
- "Revoked app approvals".

**Migration 07 was amended before any application** (it is in no database and was not in the reviewed `bd51af75`). New sha256: `d3e5abe01814ecd3045f6cefff9a36f26226b03b79608faf3c3743d8222d4c3b`; the rollback is unchanged (`64574250e5e47413aa9125b5d0bb6385ba25d7444c476c9b3c0db0e112d4cd87`).

**Audit mismatch:** §10 listed these two hashes swapped. At `24dd6cee` the migration was `c5593a40…` and the rollback `64574250…`.

| Part | What |
|---|---|
| Wire mapping | Pinned in the contract (`nativeMapping.android`, `nativeGuidance.android`) and in `playAgeSignalsToWire()`. `requestAgeSignalsAccess().ageSignalsStatus()` maps as:<br>- `SHARED` → `checkAgeSignals()`: `shared`, bounds = `ageLower`/`ageUpper` (both null: shared, no band), `ageRangeSource` tier and its provenance, significant change, `installId`;<br>- `NOT_SHARED` → `declined`;<br>- `VERIFICATION_REQUIRED` → `verification_required`;<br>- `AgeSignalsException` → `error`;<br>- no Play Store → `unavailable`.<br>No outcome collapses into an age. |
| Rule | `verification_required` adds no band and keeps minor protections over an adult birthday (`verificationRequired`). A pending or declined significant change is carried as `significantChangeBlocked`, not an age. |
| Provider correlation | `installId`, Android only, stored as `account_age_signals.provider_install_id` (CHECK `^[A-Za-z0-9._:-]{1,128}$`, partial index):<br>- **purpose:** ONLY to match Play's "Revoked app approvals" CSV;<br>- **account binding:** the signed-in sender;<br>- **lifetime:** the latest only (replaced by each signal), gone with the row (cascade + purge manifest);<br>- **privacy:** never logged or returned, and excluded from the rule's reads;<br>- **lookup:** `installAccountsForRevocation(ids)` returns account ids. The import flow follows with O-15. |
| Schema | Play fields are android only; `provenance` must match the tier; date format; enums. |

**Proof:**
- `vitest` 45/45 across `ageSignalService` (12, 4 new), `minorSignalsContracts` (22, 4 new contract cases) and `signupBirthday` (15);
- `node tests/ageSignalsTimeZone.pgproof.mjs` **9/9**, 2 new: the Play fields stored and correlated by installId through service_role, and refused on iOS or when malformed.

### 12.5 Common

- **Negative control** (the new tests copied into a `git archive bd51af75` tree):
  - Channel Hub: 2 of the new checks fail;
  - media races: 5 of 6 fail (the root-reveal-reuse case already held there, so it stays as a regression guard);
  - settings, recovery and portal: 12 fail, and the portal helper doesn't exist.
- **Whole suite:** 3116 pass, the same 7 inherited failures.
- **Bindings:** refreshed `accountLifecycleScheduler.js`, `verseController.js` and `verseService.js`. `checkLegalRelease` shows no backend mismatch; `activationAllowed=false`.
- **Android's binding request:** the latest is still `1a9266d5`'s (applied at `439277bd`). All 69 bound client files equal android's head `51f07743`, so nothing new to fold.
- **Release 2 additions:**
  - **migration 08** (prerequisite read: the function is absent; after: `pg_proc` attributes, EXECUTE grants, and a service_role call);
  - **migration 07's new sha**;
  - the **portal dist** rebuild now also carries the reveal scope.

## 13. §9.3, second part (b): the restricted state binds; Play revocations; android's freeze refresh

Published as **server-work**: server-source `65d3093d` (#1201) is under the iMac's review. This joins the next server-source.

### 13.1 PS-AGE-API-031: a restricted status holds the account

| Part | What |
|---|---|
| Migration 09 | `PLATFORM_SWEEP_2026-10-29_09_store_age_hold_reasons.sql` (sha256 `221ee772cc7a913a81f0511687980b7666b066439c889f4d115aa7bba9849264`). **SENSITIVE (listed separately):** it widens the reasons the legal eligibility hold accepts.<br>- `hold_account_eligibility_v1` gains `store_signal_under_16` and `store_consent_revoked`. The five birthday reasons, the sticky `confirmed_*` rule and the grants are unchanged.<br>- Closure still needs an operator's `confirmed_*` finding; lifting is still the operator's review (`review_account_birthday_v1/v2`).<br>- The live definition is patched in place, and the patch refuses unless the exact five-reason list occurs once (drift guard). Re-running it is a no-op. No row is written. |
| Rollback | `…09_store_age_hold_reasons.rollback.sql` (sha256 `f344992aec791086506801b8f16343357bbc8f04ebd3e62faa9904faa0d93ef7`). It refuses while any account is held for a store reason; otherwise it restores the exact original definition. |
| Live read | Read-only (`evidence/catalog/r031-hold-reasons.mjs`; names, hashes and counts only):<br>- one definition (`pg_get_functiondef` sha256 `366d273f…`) whose reason list equals the repo's, occurring once;<br>- no CHECK on `rora.eligibility_review_reason`;<br>- readers: `close_confirmed_underage_account_v1` (requires `confirmed_*`) and `review_account_birthday_v1/v2` (clear the hold);<br>- 0 accounts held;<br>- EXECUTE for service_role only. |
| Binding | `recordAgeSignal`: when the effective status is `restricted`, the account is held through that function. Reasons:<br>- `store_signal_under_16`;<br>- `store_consent_revoked`;<br>- `self_declared_under_16` when the birthday decides.<br>`requireAuth`, the session guard and push eligibility already enforce the hold. A hold that fails answers **503 `age_hold_unavailable`**: the signal is stored, and the app re-sends at launch, so it is never a false success. A later signal never lifts a hold. The sign-up path stores through the same function, so a revoked signal at sign-up holds the new account; a failed store there is logged, and the app re-sends. |
| Play revocations | `applyPlayRevocations(installIds)`:<br>- correlates through `installAccountsForRevocation`, marks the matched Android signals `consent_status = revoked`, and holds each account `store_consent_revoked`;<br>- returns counts only (`submitted`, `matched`, `held`), never ids;<br>- if any hold fails, the run fails with the counts (idempotent re-run).<br>The operator's CSV import route and portal screen are next; the console access is O-15. |

**Proof:**
- `node tests/storeAgeHoldReasons.pgproof.mjs` **8/8** on postgres:17, applied to the repo's original function through service_role:
  - before 09, the store reasons are refused;
  - after 09, both store reasons hold (flag, reason, reference) and nothing else moves;
  - the birthday reasons still work, and an unknown reason is refused;
  - `confirmed_under_16` stays sticky and `confirmed_under_13` overrides;
  - anon and authenticated are denied; SECURITY DEFINER and `search_path` are unchanged;
  - a re-run is a no-op, and a drifted definition is refused;
  - the rollback refuses while a store hold exists, then restores the exact original definition with rows untouched.
- `vitest`: `ageSignalService` 16/16 (4 new: which reasons hold and which don't, the birthday-decides reason, the hold failure 503, revocations with counts only and a partial failure), `minorSignalsContracts` 22/22, `signupBirthday` 15/15.
- **Whole suite:** 3120 pass, the same 7 inherited failures. `checkLegalRelease`: the 4 inherited issues only, no backend mismatch. `activationAllowed=false`.

**Release 2 entry for migration 09:**
- **Before:** re-read the live definition. Its five-reason list must occur exactly once; the migration refuses otherwise.
- **After:** `pg_get_functiondef` contains the seven-reason list, EXECUTE for service_role only, and `prosecdef` true.
- **Runtime check:** none on a real account (holding one is a write). The service_role call is proven on the disposable database only.

### 13.2 Android's freeze request (#1199)

The server-owned Command Panel freeze: `embedded.resources.http.viaImportedHelper` gains `externalHttp` and `openResourceUrl`. This is android's PS-SEC-WEB-402 resource-URL guard (`0dd24a76`): links are validated at creation and again at navigation (http/https only, no credentials). It is a client-side check that adds no request.
- **How:** read from a throwaway regeneration of this backend-logic plus android `51f07743`, and applied structurally. The regeneration otherwise moved only informational line numbers (127 `line`, 207 `verseNavLine`), which were not applied. Logged in `tests/commandPanelFreeze/README.md` ("PLATFORM-SWEEP reconciliation 1").
- **Combined tree:** freeze **9813/9813**, operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0); scanner contract 24/24.
- **On the server branch alone:** a client older than `51f07743` fails by exactly this comparison. That is intended.

**Next:**
- the privileged CSV import route and portal screen for Play revocations (root-only, audited, counts only);
- then 011 (term lists, hold path), 012 (hash index, alert retry), and the rest of §4/§5 in the KEEP MOVING order.

## 14. §9.3, second part (c): the operator's Play revocation import (031)

Published as **server-work**: server-source `65d3093d` (#1201) is still under the iMac's review. This joins the next server-source.

| Part | What |
|---|---|
| Capability | `apply_store_age_revocations`: **root** only. It needs step-up and an execution intent (`STEP_UP_REQUIRED`, `EXECUTION_INTENT_REQUIRED`), because every matched account is held. |
| Route | `POST /priv/age-signals/revocations` `{ installIds, intentToken }` (portal allowlist: that one exact shape).<br>- The capability is checked first.<br>- A malformed submission (empty, more than 5000 ids, any entry that isn't a Play install id) is 400 **before** the intent and before any read.<br>- The intent binds `{ step: "apply", count, installIdsSha256 }`. The digest covers the unique valid ids, sorted and newline-joined; the portal builds the same text.<br>- A required audit row `store_age_revocations_applied` is written with counts and the digest only, **before** the change.<br>- Then `applyPlayRevocations` runs (§13).<br>- The response is `{ ok, submitted, matched, held }`, never ids. A failed hold is 503 `revocation_hold_incomplete` with the counts; re-submitting the same list is safe. |
| Portal | `rora-admin-portal/src/screens/StoreRevocationsScreen.jsx` at `/store-revocations` (root destination, "people" workspace):<br>- input: upload Play's "Revoked app approvals" CSV, or paste it, or paste a plain list with one id per line;<br>- `lib/storeRevocations.js` reads an `installID` column (BOM, CRLF and quotes handled; other columns ignored), folds duplicates and counts rows that aren't ids;<br>- the screen shows the counts, then asks for step-up and the intent, submits, and shows the counts that come back;<br>- the ids are never displayed after submission or stored by the portal. |

**Proof:**
- `vitest tests/storeRevocationsRoute.test.mjs` **8/8**, through the REAL privilege router (supertest) over an in-memory double:
  - one allowlisted shape; the capability is root-only and intent-bound;
  - an admin is refused before anything is read or written;
  - six malformed bodies are refused before the intent and any read;
  - without an intent nothing happens, and the intent scope equals the portal's digest (parity, order-independent);
  - the audit comes first with counts and digest only (no id anywhere in the audit or the response), then 2 signals are marked revoked and 2 holds go out (the iOS row is untouched);
  - a partial failure is 503 with counts, and a re-submit completes;
  - the CSV and plain-list parsing.
- `privilegeContract` 29/29, `intelligenceMutations` 14/14.
- The control-plane observability contract exits 1 and the automation contract exits 0, identically on the unchanged HEAD (`git archive`), so there is no change.
- **Whole suite:** 3128 pass, the same 7 inherited failures.
- **Bindings:** `privilegePolicyGate.js` and `privilegeRouter.js` refreshed. `checkLegalRelease` shows the 4 inherited issues only; `activationAllowed=false`.
- The portal files parse (esbuild, no output). There is no rendered-browser proof; the dist rebuild is a release-2 step.

**Limits:** getting the CSV needs the owner's Play Console access (O-15). Apple's equivalent stays UNKNOWN.

**Next:** 011 (the multilingual term lists with tiers, and the hold path), then 012 (the hash index with copy removal, and the alert retry), then §4/§5 in the KEEP MOVING order.

## 15. 012: failed alerts re-sent; 011: the term-list and hold decisions needed

Published as **server-work**: server-source `65d3093d` (#1201) is still under the iMac's review.

### 15.1 PS-SAFE-API-012: a failed TAKE IT DOWN alert is re-sent until accepted

| Part | What |
|---|---|
| Behaviour | `retryTakedownAlerts()` (`roraArch/services/takedownRequestService.js`):<br>- picks every OPEN notice (`received` or `in_review`) whose `alerted_at` is NULL, oldest first, 20 per tick;<br>- re-sends with `alertTakedownReceived`, the same mail: reference and deadline only, no requester or content details;<br>- `alerted_at` is set only after the provider accepts;<br>- delivery is at least once: a send whose `alerted_at` write fails is sent again;<br>- any refusal fails the run (`takedown_alerts_pending`, after trying the rest), and an unreadable table is `takedown_alerts_unreadable`;<br>- the outcome carries no counts, so the public worker summary never reveals notice activity. |
| Schedule | The essential job `essential.takedown_alerts`, under the existing lease. The live lease function accepts any `^essential\.[a-z_]{1,50}$` name and creates its state row on first claim (catalog evidence `essential-worker-def`). |
| Proof | `vitest tests/takedownRequests.test.mjs` **15/15**, 4 new:<br>- only open never-alerted notices, oldest first, bounded;<br>- a refusal fails the run after trying the rest, and an unreadable table fails;<br>- the real alert marks `alerted_at` only on acceptance;<br>- the scheduler registers the job.<br>Whole suite: 3132 pass, the same 7 inherited failures. `accountLifecycleScheduler.js` binding refreshed; `checkLegalRelease` shows the 4 inherited issues only. |
| Remaining 012 | Copy removal by media hash needs a hash column on `owned_media_objects`, set at admission, and a **backfill** of existing objects. That is a sensitive rewrite of media history, so it is an owner-grant item (design in §7.3). |

### 15.2 PS-SAFE-API-011: the list choice and the hold path need a coordinator decision

**The owner's requirement (Part 4):** a maintained open-source list WITH severity tiers, plus the operator file, covering at least EN, ES, FR, DE, JA, KO and zh-Hant.

**What exists** (repositories read 29 Oct 2026):

| List | Licence | Languages | Tiers | Notes |
|---|---|---|---|---|
| `dsojevic/profanity-list` | MIT | English (+ emoji) | severity 1-4, tags `racial`, `lgbtq`, `religious`, `sexual`, `shock`, `general` | The only tiered one found. Maintenance unclear (one commit shown). |
| LDNOOBW (`List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words`) | CC BY 4.0 | 28 languages, including en, es, fr, de, ja, ko, zh | **none** | Built for autocomplete suppression ("what wouldn't we want to suggest"). Mostly sexual and profane vocabulary, not slur-specific. The zh file appears to be Simplified, not Traditional. |
| `surge-ai/profanity` | — | — | — | The repository page returned 404 on 29 Oct; not assessed. |

**No single list meets "tiered + seven languages".**

**Recommendation (option A):**
- **refuse tier:**
  - English: `dsojevic` entries tagged `racial` or `lgbtq` with severity ≥ 3;
  - ES/FR/DE/JA/KO/zh-Hant: a per-language operator slur file, seeded from LDNOOBW (attribution kept in the file) but containing only the entries a fluent reviewer marks as slurs or threats;
  - zh-Hant: Traditional forms derived with OpenCC tables (Apache-2.0) at import.
- **Not filtered:** mild and medium profanity and sexual vocabulary. Refusing LDNOOBW wholesale would refuse ordinary adult speech.
- **hold tier:** empty at launch. Hold-tier terms are currently REFUSED (422), which is stricter.
- **Needs from the owner:** who does the per-language curation (a reviewer per language), and whether an unreviewed list may ship.
- **Option B:** a hosted classifier for the borderline tier. That makes user text go to a new processor, with privacy-manifest, processor-list and terms consequences.

**The hold path (202 `content_held`):** a real hold must be decided BEFORE delivery side effects (realtime fanout, push, notification). Today's post-write moderation hooks run after the write, and some are fire-and-forget, so they cannot carry a hold without a race. Doing it right means each of the eleven gated routes stores the item in a held state, invisible to others, before fanout, plus a moderator release. **Recommendation:** ship refuse-only, keep the hold tier empty (stricter), and schedule the per-surface hold path as its own reviewed chunk if the owner wants borderline holding at launch.

**Decision requested (coordinator/owner):**
1. option A, B or another source;
2. who curates the non-English slur files;
3. refuse-only at launch, or the per-surface hold path now.

Until then 011 stays open P0 on the list/hold items; the gate, receipts, canary and fail-closed behaviour carry.

## 16. Review fixes for the iMac's #1209 (changes-required on `65d3093d`): 031 requests A-C, 903 request D

Published as **server-source** (task `server-address-review`). It carries every commit since `65d3093d`: §13 (`d188eea6`), §14 (`b2ef22de`) and §15 (`0b43d911`), which the iMac has not reviewed yet. The accepted 011, 010 and 002 subsets are unchanged. **Migrations 07 and 09 were amended before any application:** they are in no database.

### 16.1 A: protection is retained across reports (PS-AGE-API-031, P1)

| Part | What |
|---|---|
| Rule | `storeAgeSignal.js` `mergeAgeSignal(existing, report, receivedAt)`. A report is merged into the stored record, never written over it.<br>- Order: `observedAt`, capped at receipt time (a future-dated report cannot make itself the newest).<br>- No evidence (declined, unavailable, error, shared without bounds): the established evidence stays.<br>- More protective evidence (under 16 < 16-17 = verification_required < adult): always taken, whatever its age (the restrict-only direction).<br>- Equally protective: taken when not older.<br>- **The transition to adulthood** (defined separately): the ONLY weakening a report can make. Strictly newer 18+ evidence replaces a 16-17 or verification_required record. An under-16 record is never lifted by a report. The lowest-age rule still runs across the birthday and both platforms, so a 16-17 birthday stays in minor mode.<br>- Consent `revoked` is sticky. No report clears it; the Play import marks the Android record.<br>- `received_at`, `last_report_status` and `app_version` describe the latest report. |
| Concurrency | `accountAgeSignalService.mergeIntoRecord`: read, merge, then write under `revision`. A writer that loses the race re-reads and merges again; a concurrent first insert hits the key (23505) and merges. The service makes 4 attempts, then answers 503 (the app re-sends). Each round at least one writer wins, so up to 4 simultaneous reports always all apply. |
| Authorized resolution | `reset_account_age_signal_v1(user, platform)` (migration 07; SECURITY INVOKER, `search_path=public`, EXECUTE for service_role only). It clears one record's retained evidence and revocation and moves the revision. It runs in the owner-granted direct session until a root portal action wraps it (not built this turn). Lifting the hold itself stays the operator's eligibility review. |
| Privacy | Unchanged purposes. The rule reads only age columns; no installId on the record; no ids in responses or logs. |

### 16.2 B: every active installation stays correlated (031)

| Part | What |
|---|---|
| Storage | New table `account_age_install_ids (user_id, provider_install_id, first_seen_at, last_seen_at)`, primary key per account and installation, index on `provider_install_id`, RLS on, service_role only. FK to `rora` ON DELETE CASCADE **and** classified PURGE in the deletion manifest. `account_age_signals.provider_install_id` and its index are removed. |
| Rules | - A report without an installId (an error, another device's report) never removes an association.<br>- A repeat report refreshes `last_seen_at`.<br>- Retirement: beyond the 20 most recently seen per account, the oldest are deleted.<br>- Account deletion removes them all.<br>- One installation used by two accounts correlates to both (Play's id is per Google user and device).<br>- `installAccountsForRevocation` reads only this table. `applyPlayRevocations` marks every matched account's Android record revoked (sticky) and holds the account. |
| Failure | A failed association write answers 503 (re-send; idempotent). |

### 16.3 C: a protective sign-up signal is never simply lost (031)

| Outcome | Behaviour (both password and social completion) |
|---|---|
| stored | Up to 3 attempts (`SIGNUP_SIGNAL_ATTEMPTS`); 201 as before. |
| not stored, adds no protection | The signal changes nothing over the birthday (`signalAddsProtection`): 201 as before, logged by code. |
| not stored, protective | The account is **held** through `hold_account_eligibility_v1`: reason `store_signal_unrecorded`, or `store_consent_revoked` for a revoked consent. The answer is 201 with `ageSignalPending: true`, and the session and response user carry `eligibilityReviewRequired: true`. `requireAuth` refuses every route except the legal/logout routes and exactly `POST /account/age-signal` for exactly that reason. The next stored store answer (a band or verification_required, not restricted) calls `release_store_signal_unrecorded_hold_v1`, which lifts only that reason. A no-evidence report keeps the hold. A later restriction replaces the reason, and no release lifts it. |
| hold fails too | 503 `age_signal_unavailable` with `accountCreated: true`. No session is granted, and the legal acceptance is **not** recorded, so every sign-in stays gated (`legal_acceptance_required`). The social path links the OAuth identity first, so the account can be signed into again. |

**Migration 09 amended:**
- an eighth reason, `store_signal_unrecorded`;
- the new function `release_store_signal_unrecorded_hold_v1(bigint)` (SECURITY DEFINER, `search_path=public`, service_role only);
- the rollback refuses while any account is held for one of the three store reasons, drops the function and restores the exact original definition.

### 16.4 D: a failed zone refresh never leaves an older zone trusted (PS-AGE-API-903, P1)

| Part | What |
|---|---|
| Freshness | Migration 07 adds `push_installations.time_zone_reported_at`. `recordInstallationTimeZone` stamps every write. `currentInstallationTimeZone(row)` returns the zone only if it was recorded at or after the installation's `last_seen_at`. Every registration path (create, attach, replace token, renew) refreshes `last_seen_at` before the zone write, so a registration whose zone write failed leaves the older zone **not current**: unknown, which is quiet for a minor. |
| Registration | Every successful registration records the zone it carried: absent or malformed is unknown (the schema now catches a malformed value to `null`, not `undefined`). The answer says so truthfully: `registration.timeZoneRecorded` (false on a failed write). The registration itself stands. |
| Dispatch | `evaluateEligibility` uses only `currentInstallationTimeZone`. A restricted or held account (under 16, revoked consent, an unstored sign-up signal) gets no push at all: `age_restricted`. This also closes the reviewer's second push fixture, which they had carried to part 2b. |
| Audit mismatch (corrected) | §10's claim "a failed write leaves the zone unknown" was **false** at `65d3093d`: the old value survived. It is true only now, through the freshness rule. |

### 16.5 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/ageSignalService.test.mjs` (in-memory tables with the record key as a 23505 trigger and both hold functions modelled) | **40/40**, 23 new. The reviewer's 7 reproductions are inverted into required outcomes, plus verification_required retention, the transition (and a stale minor restricting again), never out of under 16, future dating, two interleaved races (newer and older), the concurrent first insert, the bounded-attempt 503, B (transient, second device, revocation through device A, a shared installation, retirement of the 21st, association failure 503) and C (release only by the stored store answer, revoked never released, a restriction replaces the reason, a failed release keeps the hold, 503). |
| `npx vitest run tests/signupBirthday.test.mjs` | **21/21**, 6 new: both handlers, a failing store (fixture). Held: 3 attempts, 201 `ageSignalPending`, review flags, legal saved. Hold failing: 503, no session user, no legal, identity linked (social). A retry that succeeds is normal; a lost revoked signal holds. |
| `node --test tests/pushDispatch.test.mjs` | **34/34**, 2 new. The reviewer's D scenario (Tokyo recorded, a later refresh without a zone, 05:00 LA / 21:00 Tokyo): suppressed `minor_quiet_hours`; recovery through a recorded LA (quiet) or Tokyo (sent); adults unaffected. Restricted, held and under-16: `age_restricted`. |
| `node --test tests/pushNotificationsV2.pgproof.mjs` (postgres:17 + PostgREST v14, the real models) | **17/17**, 1 new: real registration, a zone write refused by a fixture trigger, a real re-read reads unknown, the real dispatcher suppresses the minor and not the adult, and the next recorded zone restores dispatch. |
| `node tests/ageSignalsTimeZone.pgproof.mjs` (07) | **11/11**: the D-066 store and revision check through service_role; 13 constraint refusals; Play fields; several installIds per account and one installation for two accounts; nothing for anon or authenticated (tables and reset); RLS on both; the reset; cascade on both; the zone columns; the rollback refusing for either table, then dropping both tables and the reset and keeping both zone columns. |
| `node tests/storeAgeHoldReasons.pgproof.mjs` (09) | **10/10**, 2 new: the unrecorded hold, and a release that lifts only that reason (store, birthday and `confirmed_*` untouched; a later store hold replaces it); SECURITY DEFINER and `search_path`; anon/authenticated denied; the rollback refusing for an unrecorded hold, then restoring the exact original definition and dropping the function. |
| `node tests/ageSignalSequences.pgproof.mjs` (new; the REAL service through `pgRestSubset` on 07+09 and the repo's original hold function, service_role, two connections) | **9/9**: A (three no-evidence reports, revision 4; sticky revocation and the operator reset; older adult vs the transition; the 16-17 birthday; never out of under 16; a real two-connection race and 4 concurrent first reports all applied, revision 4), B (transient, second device, revocation via A, retirement, deletion), C (the release, revoked never released). The run first exposed a fixture difference: the pg driver returns `date`/`timestamptz` as Date objects where PostgREST returns text. The proof now parses them as text, and `mergeAgeSignal`/`currentInstallationTimeZone` use `getTime()`, so a Date keeps its milliseconds. `pgRestSubset` is not PostgREST. |
| The reviewer's own fixtures on the new tree (`evidence/r2-review-65d3093d/reviewer-fixtures-on-new-tree.txt`) | - **Push, 2 of 2:** no longer reproduce. The behavioural assertions now fail: the push is not accepted.<br>- **Age, 7 of 7:** fail inside their double, which models the old upsert path (`insert is not a function`). That is not a behavioural result; the same seven sequences are the protective cases above, on both the double and real Postgres.<br>- **Sign-up, 2 of 2:** fail at their "called once" assertion (now 3 attempts); the outcomes are proven above. |
| `legalAuthBoundary` (the real `requireAuth`) | **9/9**, 1 new: the unrecorded-signal hold lets exactly `POST /account/age-signal` through. Every other route or method, and every other hold reason (both other store reasons, birthday, `confirmed_*`, none), stays `eligibility_review_required`; the route keeps the legal gate. |
| `minorSignalsContracts` (contract drift) and `storeRevocationsRoute` (fixture moved to the install table, plus an iOS row that must stay untouched) | 22/22 and 8/8 |
| Other push suites | `pushNotificationsV2.test` 38/38, `pushAccountReplacement.pgproof` 20/20, `pushLogoutRegistrationRace.pgproof` 19/19 |
| **Whole vitest suite** | **3162 pass**, the same 7 inherited failures (essentialScheduler 1, privacyResponse 1, privilegeStress 2, runtimeControlsRealtime 2, verseB6CommandPanelOps 1). The `legalAuthBoundary` case above was added after that run and run on its own. |
| Bindings | Refreshed `requireAuth.js`, `accountDeletion.js` and `authOnboardingService.js`. android's latest head `c3ef9c96`: all 69 bound client files already equal it, so nothing new to fold. On the combined view (this backend + android's client) all 349 bindings match; `checkLegalRelease` on the server branch alone shows the 4 inherited issues plus the 8 client files only android's tree carries. `activationAllowed=false`. |
| Receipts | `evidence/r2-review-65d3093d/*.pgproof.json` (the logs are gitignored) and `reviewer-fixtures-on-new-tree.txt` |

**Negative control:** the reviewer's evidence at `65d3093d` (`reviewer-age-signup.log`, `reviewer-push.log`) is the before state. Copying the new tests into that tree fails at import: the new exports don't exist there.

### 16.6 Release 2 entries (replace §10/§12/§13 for 07 and 09)

| Migration | sha256 | Rollback sha256 | Sensitivity |
|---|---|---|---|
| 07 `PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.sql` | `7088adc0424d65a5c070af712b8513e4e5daf289a7b7256f8094ca227912a1de` | `5722d1fa5f9924d44f942ed7b2f61d384e0ef771af0eb842626d892252f35c5e` | **SENSITIVE**: age data about possible minors, two new tables, a new function |
| 09 `PLATFORM_SWEEP_2026-10-29_09_store_age_hold_reasons.sql` | `7a31cf6a00d5a378788ac9c45bb220cd713904998ac870a2f498f79a4f629442` | `6d36d199a510aa45380725d319647328d8b3942509816382a3f8f938e7e33f16` | **SENSITIVE (listed separately)**: three new hold reasons, plus one function that lifts one of them |

- **Before 07:**
  - `to_regclass` is NULL for both tables;
  - `push_installations` has neither zone column.
- **After 07:**
  - RLS on both tables; the grants; the named CHECKs;
  - `reset_account_age_signal_v1`: EXECUTE for service_role only;
  - both zone columns exist.
- **D-066 for 07:** run `SELECT count(*)` on both tables as service_role.
- **Live purge guard:** 0 unclassified foreign keys (two new keys, both PURGE).
- **Before 09:** re-read the live definition. Its five-reason list must occur exactly once.
- **After 09:**
  - the definition carries the eight-reason list;
  - `release_store_signal_unrecorded_hold_v1` exists, with `prosecdef` true and EXECUTE for service_role only.
- **Runtime check for 09:** none on a real account (holding one is a write).
- **Order:** apply 07, 08 and 09 before the backend deploy. Without 07 a signal answers 503 and the birthday decides. Without 09 a store hold answers 503, and a protective sign-up signal that cannot be stored ends in the "hold fails" outcome.

### 16.7 For the clients (android, iMac)

- **Sign-up:** handle 201 with `ageSignalPending: true`. The account is held; send the same signal again on `POST /account/age-signal` straight away, and the answer releases the hold once the store's answer is stored.
- **Sign-up 503:** `age_signal_unavailable` with `accountCreated: true` means "sign in again later". Show nothing about age.
- **Age-signal answer:** `ageStatus.restricted` is now also true while the account is held.
- **Push registration:** send `timeZone` on every registration. The answer carries `registration.timeZoneRecorded`; when it is false, re-registering at the next launch is enough.

### 16.8 Limits (do not block the source)

- The operator reset has no portal action yet (it runs in the direct session). Apple revocation facts are still UNKNOWN (O-15). The SB 976 school window is still UNVERIFIED.
- More than 4 simultaneous reports for one account and platform can answer 503, and the app re-sends. One app sends one report per launch.
- Two different store identities on one platform for one account can flip between minor and adult on alternate launches. The flip always errs protective, never adult on stale data.
- Minor-mode consumers other than push (014: DMs, feed, discovery) are not built yet; they read the same effective status.
- The sign-up "hold fails" outcome leaves the account gated by legal acceptance only. Once the user accepts, it is unprotected until the app's next launch report. That needs the database to accept the account, then refuse 3 signal writes and the hold write in a row.
- §12.4 said 45 tests across its three suites; the actual count was 49 (the reviewer's correction, accepted).

## 17. Client-facing contracts first (coordinator order after #1209): 011 held text, 717 upload status, 905/901/902 gates, 057 app version

Published as **server-work**. Server-source `7d5d944b` (#1217) is under the iMac's review; this joins the next server-source. The coordinator's direction: the clients wait on shapes, not implementations, so each shape is published as soon as it is fixed. Two are implemented here as well (717 status, 902 lock). android's binding request at `7088168b` is applied (§17.6).

### 17.1 PS-SAFE-API-011: the held state (`contracts/held-text-contract.json`)

The coordinator decided on 29 Oct (under the owner's Part 4 decision):
- option A, curated per-language seeds;
- build the hold path now;
- refuse = dsojevic severity 3-4 plus threat phrases;
- hold = ambiguous or reclaimed terms (severity 1-2);
- one canary per tier.

| Part | Shape |
|---|---|
| Submit | **202** `{ok:true, code:"content_held", surface, held:true, heldId, target:{type,id}, message:"This message can't be sent until it's reviewed.", guidelinesPath:"/community-guidelines"}`. Same request, path and operation id as the surface. A retry with the same operation id returns the same 202 and `heldId` (receipt-first). |
| Sender view | The held text shows only in the sender's own view, marked as waiting for review; never as sent. The composer clears, and the client never re-sends it. A held edit leaves the existing content in place; a held bio keeps the current bio. Nobody else sees anything: no surface row, realtime, push, notification, search or feed entry. |
| Read | `GET /rora/main/held-text?surface=&targetType=&targetId=`: the caller's own held items (at most 50), so a reload can render them. |
| Decision | A moderator decides in the portal (root, or admin with the review capability), audited; never automatically.<br>- **Release:** the original write runs as the sender, with the original operation id, after re-checking current authority, so normal delivery follows. Inbox event `held_text_released`.<br>- **Refusal, failed release, or expiry after 14 days:** inbox event `held_text_refused` ("This message can't be sent" plus the guidelines link). |
| Retention | The held text exists only while held; it is cleared at the decision. The decision record (term ids, versions, decision, times, moderator) is kept 1 year. Deletion purges both. |
| Privacy | A held DM or chat text is visible to the reviewing moderator. **The privacy text must say so** (D8, for the coordinator). |
| Until it ships | A hold-tier term is refused with 422 (stricter); no 202 is emitted. The canary `zqxv-canary-hold` is added with the implementation. |

**Design note:** held text waits in a queue, not in the surface tables. Release performs the original write, so the 11 gated routes keep their existing delivery code. Holding inside each surface table instead would need a hidden state on 11 surfaces and their readers.

### 17.2 PS-FUNC-IOS-717 server half: upload identity, status and removal (`contracts/upload-status-contract.json`), IMPLEMENTED

| Part | What |
|---|---|
| Identity | `uploadId` = the `idempotencyKey` of `POST /verses/:id/showcase/media`. The same id with the same bytes is a safe retry (replayed). With different bytes it is 409. A new file gets a new id. |
| Status (new) | `GET /verses/:id/showcase/media/uploads/:uploadId`: owner only, read-only, `no-store`.<br>- Resource id: derived by the deterministic `profileIntakeResourceId`.<br>- Storage stage: keyed by `uploadRegistryKey`, a new single derivation in `shared/stagedMediaUpload.js` that the stage path now also uses.<br>- States: `absent`, `in_flight` (a live stage without a Resource: retry the same upload), `staged` (`review: pending/clear`, plus the media descriptor), `bound` (part of a saved Work), `discarded` (`cleanupStatus`).<br>- A failed read is 503 `SHOWCASE_MEDIA_UPLOAD_STATUS_UNAVAILABLE`, **never** absent. Another account's read of the same id is absent (ids are namespaced by the account and its persona). |
| Removal | `DELETE /verses/:id/showcase/media/:resourceId` is unchanged; its outcomes are now written down. 200 is idempotent (retries the byte removal). 404 means confirm with the status read first. 409 means it became part of a Work. |
| `ca58256e` reconciliation | Live, read-only (`evidence/catalog/r717-upload-reconcile.mjs` with results; existence and status enums only). **absent:**<br>- no storage stage (stage rows are kept 30 days after cleanup, so none was ever reserved);<br>- no Resource row (`verse_resources` rows are never hard-deleted by code, and the read included deleted rows);<br>- no Work references it;<br>- the account has 0 staged Work images in Verse 215.<br>**There is no server residue.** The only residue is the iPhone's local draft; discarding it needs no server call. |

**Proof:**
- `vitest tests/showcaseUploadStatus.test.mjs` **8/8**. It runs the real intake, discard and status read over in-memory tables and covers:
  - absent; in_flight (reserved or stored; expired, cleanup or cleaned read as absent);
  - staged pending, then clear (the real intake stores every new upload held);
  - bound; discarded/complete;
  - cross-account isolation;
  - the failed-read 503s, 400 and 403;
  - the shared key derivation on the 717 coordinates;
  - the route mounted GET-only behind `requireAuth`.
- `verseB6S2ResourceIntegrity` 71/71 alongside.
- `stagedMediaUpload` 4/4, `operatorMediaUpload` 1/1, `mainBatch4UploadTransport` 17/17, `chatAttachmentLimits` 31/31 (node).
- `showcaseCanonicalRuntimeContract` 35/36, `verseResourcesContract` 129/131, `verseResourcePrivateStorageContract` 30/33: **the same failures at HEAD `7d5d944b`** (`git archive` comparison, identical failure lines), so inherited.

### 17.3 Sign-up and account gates (`contracts/signup-gates-contract.json`)

| Item | State | Shape |
|---|---|---|
| **902** birthday lock (owner 16-5) | **IMPLEMENTED** | `POST /auth/complete-birthday` still fills only a missing birthday. An account that already has one now gets **409** `birthday_locked` (`birthdayRequired:false`, contact address) instead of a silent 200. A repeat of a successful completion gets the same 409, which the client treats as done. An under-16 date still holds the account first (unchanged). No settings or profile field carries the birthday. Corrections are the operator's review. |
| **905** country gate (G-1) | shape | Signal: `CF-IPCountry`; XX, T1 or absent is refused while enforced. List: `signupRegions.json` `countries`, the 12 from countries.md, **UNKNOWN here (coordinator supplies)**. Applies to new accounts only (eligibility, signup start, the OAuth new-account branch, both completions). Refusal: 403 `country_not_available` "Rora isn't available in your country yet." The probe adds `available`/`code` to the existing `GET /auth/signup/mode`. Sign-in is unaffected. |
| **901** state gates (16-11) | shape | Signal: `cf-region-code` with US. Needs Cloudflare's visitor-location managed transform: **UNKNOWN whether enabled (O-7/O-8)**. List: `gatedUsStates` MS and TN (owner text, 29 Oct); NE and FL pending 16-16.<br>- Applies to 16-17 accounts only: sign-up 403 `region_requires_adult`; sign-in from a gated state 403 with no session.<br>- US without a region header: 428 `region_required`, and the client resends with `region`. The header wins.<br>- Nothing is stored. |

**Both gates depend on G-0** (the origin locked behind Cloudflare, O-8). Until then the location headers can be forged.

**Proof (902):** `vitest birthdayCompletion` 17/17 across the three birthday suites (1 new); `tests/birthdayLock.test.mjs` **3/3** (new, the real model: saved, existing, never overwritten, under review).

### 17.4 PS-COMPAT-API-057: minimum app version (`contracts/app-version-contract.json`)

| Part | What |
|---|---|
| Header | The EXISTING `X-Rora-Client: platform=…; app=<version>+<build>; contract=1; caps=…`. It is parsed on every request by `installedClientMiddleware`, and bundled builds already send it (`axios.jsx`). No new header. The web sends nothing and is never gated. |
| Policy | `backend-logic/roraArch/contracts/appVersionPolicy.json` (reviewed source, no environment variable), per platform `{ minimumVersion, storeUrl }`. `null` means no floor. The final release sets both to its version (owner C4). |
| Gate | A declared iOS or Android client below the minimum gets **426** `{ok:false, code:"update_required", platform, minimumVersion, storeUrl, message:"Update Rora to keep using it."}` on every `/rora/main` and `/verses` request.<br>- Exempt: the policy probe, `/health`, the legal catalog, logout.<br>- A declared mobile client with a missing or unparseable `app=` counts as below the minimum once one is set (fail closed).<br>- Never retried. |
| Probe | `GET /rora/main/app/version-policy?platform=` → `{minimumVersion, storeUrl, updateRequired}`. |
| Release builds | `VITE_MOBILE_APP_VERSION` must be the store version (android and the iMac). |

### 17.5 Not yet

- **(6) 400:** the `share-card-redirect.js` wiring in `shareMetaHtml.js`, plus the CSP origin check. The API, media and LiveKit origins are deployment values: **UNKNOWN, owner supplies** (names only through the relay).
- The implementations of 011 hold, 905, 901 and 057.
- The 011 term-list curation (refuse seeds from dsojevic and LDNOOBW, OpenCC for zh-Hant, third-party notices).

### 17.6 Common

- **android's binding request at `7088168b`** (`round2-age-signals/legal-binding-request.json`): applied. `Register.jsx` and `RegisterComplete.jsx`, both hashes equal to android's bytes.
- **Refreshed backend bindings:** `authOnboardingModel.js`, `birthdayService.js`, `stagedMediaUpload.js`, `verseResourceService.js`, `showcaseRuntimeService.js`.
- **Combined view** (this backend plus android `7088168b`): all 349 bindings match. `activationAllowed=false`.
- **Whole vitest suite:** 3175 pass, the same 7 inherited failures. The non-vitest files it lists are the usual node:test files.
- **Live read:** one, `r717-upload-reconcile.mjs` (READ ONLY transaction, rolled back; statuses and counts only).

## 18. Review fixes for the iMac's #1220 (changes-required on `7d5d944b`): 031 requests A and C, 903 request D

Published as **server-source** (task `server-address-review`, exec `server-mvu15w92-2vyvs`). The delta from `7d5d944b` also carries `8948152e` (§17, the client-facing contracts, sent as server-work #1224 and not yet reviewed) and `4b36f01d` (the release 1 deploy verification, docs only). #1209 B and every accepted subset in the iMac's §2 table are unchanged. **No migration changed:** 07 (`7088adc0…`) and 09 (`7a31cf6a…`) are byte-identical to §16.6, so their proofs (07 11/11, 09 10/10) carry.

### 18.1 A: the Play importer takes part in the revision check (PS-AGE-API-031, P1)

| Part | What |
|---|---|
| Defect (iMac `reviewerAgeRaces`) | `applyPlayRevocations` set `consent_status='revoked'` without moving `revision`, so a routine report that had read the record before the import still matched its revision predicate and wrote its older consent back. With the import's hold failing too, the account ended unrestricted. |
| Fix | `accountAgeSignalService.revokeOnRecord`: the importer revises each matched account's Android record with the same read, revise and write-under-revision loop as `mergeIntoRecord` (`revision + 1`, `.eq("revision", read)`, up to `MERGE_ATTEMPTS`, then 503 `age_signal_unavailable`). An already revoked record is left alone (re-submitting the same list changes nothing). An account with a kept installation but no Android record gets one holding only the revocation (status `unavailable`, revision 1; a concurrent first report hits the key and re-merges). All records are revised before any hold, as before. |
| Effect | A report that read the record before the import loses its revision race, re-reads and merges against `revoked`, which is sticky. Its merged status is restricted, so it also places the `store_consent_revoked` hold: when the import's hold failed, the racing report itself re-establishes it. |

### 18.2 C: a protective sign-up signal is held from the account's first statement (031)

| Part | What |
|---|---|
| Defect (iMac `reviewerSignupRecovery`) | The hold was a separate write after the account existed. When the signal store and the hold both failed, only the unrecorded legal acceptance gated the account, and an ordinary legal acceptance then opened it. |
| Fix | `authOnboardingService.signupAgeHoldReason(signal, birthDate)` decides the hold **before** the account exists: a signal that adds protection over the birthday (`signalAddsProtection`) gives `store_signal_unrecorded` (`store_consent_revoked` for a revoked consent). `createUserAndSetSession` then creates the account through `authOnboardingModel.insertUser` with the hold in the **same insert** (`eligibility_review_required`, reason, start time, a fresh reference: the four columns `hold_account_eligibility_v1` writes). There is no window without protection and no separate hold write that can fail. `holdForUnrecordedSignal` and the 503 `accountCreated` outcome are removed. |
| Release | Only `recordAgeSignal`, after the store's answer is **stored**, may lift `store_signal_unrecorded` (`release_store_signal_unrecorded_hold_v1`), and now only when that answer keeps the account protected (`minorMode` true: 16-17 or verification_required). A no-evidence or **adult** answer keeps the hold for the operator's review. A revoked consent is never released by a report. Legal acceptance, sign-in, birthday completion and launch retries never touch the hold; `requireAuth` lets a held account reach only the legal/logout routes and exactly `POST /account/age-signal` for exactly that reason (unchanged). |
| Completion answer | Signal stored: the hold is already released (or kept, for a revocation) and the 201 reflects the real state. Not stored: 201 with `ageSignalPending: true`, `eligibilityReviewRequired: true`; the legal acceptance is recorded as usual (it lifts nothing). Social: the identity is linked in every outcome. |
| Inventory | `signupAgeHoldRecovery.test.mjs` walks every backend source root: the only direct write of `eligibility_review_required` in JS is this creation insert; every other change goes through the reviewed SQL functions. |

### 18.3 D: a zone is valid only for the registration that carried it (PS-AGE-API-903, P1)

| Part | What |
|---|---|
| Defect (iMac `reviewerPushRace`) | The zone write stamped its own completion time and filtered only by installation and account, so registration A's delayed write landed after B's refresh with a newer stamp and was read as current. |
| Generation | Every registration write (create, attach/transfer, replace token, renew) sets `last_seen_at` from `pushInstallationModel.registrationStamp()`: microsecond precision, strictly increasing within the process, so two registrations inside one millisecond still differ. That value is the registration's **generation**. `attachInstallation` carries it on its result as a non-enumerable `registrationGeneration` (never in the response body). |
| Write | `recordInstallationTimeZone({ installationId, userId, timeZone, generation })` writes `time_zone` and `time_zone_reported_at = generation` **only while the row still carries that generation** (`.eq("last_seen_at", generation)`), and returns `{ zone, recorded }`. A delayed write from an older registration matches nothing. No generation, no write. |
| Read | `currentInstallationTimeZone` compares the stamp with `last_seen_at` in whole microseconds (`stampMicros`, any offset, 0-6 fraction digits): a zone is current only while no later registration refreshed the row. Unknown stays quiet for a minor. |
| Answer | `registration.timeZoneRecorded` is false on a failed **or superseded** write; the registration itself stands. |

### 18.4 Proof

| Evidence | Result |
|---|---|
| **The iMac's own reproductions on this tree** (`b1546f84`, copied unchanged into `tests/`, run, removed) | - `reviewerAgeRaces.pgproof` (docker postgres:17, real service, two connections): **0/2**, both fail at their `BUG:` assertions (revoked consent kept; restriction kept). The defect no longer reproduces. `evidence/r2-review-7d5d944b/imac-reviewerAgeRaces-on-new-tree.json` and `reviewer-fixtures-on-new-tree.txt` (the logs are gitignored).<br>- `reviewerPushRace`: fails at its first step ("Missing expected rejection"): its zone writes name no generation, so the corrected writer writes nothing. Not a behavioural result; the same sequence with generations is the adapted test below.<br>- `reviewerSignupRecovery`: 500 inside its double, which models only the `save_user` path (a protective sign-up is now created through `insertUser`). Not a behavioural result; the adapted sequence is below. |
| `node tests/ageSignalSequences.pgproof.mjs` (real service through `pgRestSubset`, migrations 07 + 09, service_role, two connections) | **11/11**, 2 new: importer vs a report that read first (revocation kept, revision 3, hold kept); the same with the import's hold failing (revocation survives, the racing report re-establishes the hold). C steps now start from the creation hold; an adult answer keeps it. `evidence/r2-review-7d5d944b/ageSignalSequences.json`. |
| `npx vitest run tests/ageSignalService.test.mjs` | **46/46**, 6 new: the two importer races (with "one report write matched nothing" asserted, so the interleave really happened), the no-record revocation, an adult answer not releasing, the generation write (older generation matches nothing and revives nothing), same-millisecond generations. |
| `npx vitest run tests/signupAgeHoldLegalRecovery.test.mjs` (new; the iMac's harness verbatim, adapted only so the account insert is modelled as the row it writes) | **2/2**, both REAL completion handlers: three failed signal writes → 201 `ageSignalPending`, account held in its insert; a later signed-in session (fixture) is refused, the REAL legal handler accepts, and `/feed` and `/auth/complete-birthday` are still refused; only `POST /account/age-signal` passes. |
| `npx vitest run tests/signupAgeHoldRecovery.test.mjs` (new; the REAL `insertUser`, `requireAuth` and `recordAgeSignal` over memoryTables) | **5/5**: one insert carries the hold; refused after legal acceptance; no-evidence and adult answers keep it, a stored 16-17 answer releases it; a revoked hold is never released; the write inventory. |
| `npx vitest run tests/signupBirthday.test.mjs` | **23/23**: both handlers create a protective sign-up held in the insert (never `save_user`); stored → ordinary 201; never stored → 201 pending, legal recorded; revoked → held without pending; adult and no-evidence signals → ordinary creation. |
| `node --test tests/pushDispatch.test.mjs` | **36/36**, 2 new: the reviewer's sequence over memoryTables with generations (A 11:59:00, B 11:59:01 failing, A's delayed write matches nothing, the LA quiet hours suppress the minor), and recovery by the next generation. |
| `node --test tests/pushNotificationsV2.pgproof.mjs` (postgres:17 + PostgREST v14, the real models) | **17/17**: each real registration's result carries its generation and never in the body; B's write refused by a fixture trigger reads unknown; **A's delayed write through real PostgREST matches nothing** and does not revalidate; the next registration's zone restores dispatch. The microsecond `eq` round-trips through PostgREST. Summary in `evidence/r2-review-7d5d944b/reviewer-fixtures-on-new-tree.txt` (the log is gitignored). |
| Other suites | `storeRevocationsRoute` 8/8 (fixture rows now carry `revision`; the importer's per-record revised writes; re-submission writes nothing), `legalAuthBoundary` 9/9, `minorSignalsContracts` 22/22, `takedownRequests` 15/15; `pushNotificationsV2.test` + `pushDispatch` 73/73 together; `pushRegistration`, `pushAccountBoundaries`, `pushCurrentEligibility`, `pushContract`, `pushRecoveryContract`, `pushProviders`, `pushProviderConfig` 109/109 (node); `revokeSessionPushDetach` 4/4, `mobilePushProof` 3/3 (vitest). |
| **Whole vitest suite** | **3190 pass**, the same 7 inherited failures (essentialScheduler 1, privacyResponse 1, privilegeStress 2, runtimeControlsRealtime 2, verseB6CommandPanelOps 1). |

**Negative control:** the iMac's evidence at `7d5d944b` (`reviewer-age-races.json`: 2/2 reproduce) is the before state; the same files on this tree no longer reproduce (above).

### 18.5 Release 2 and bindings

- **Migrations:** unchanged from §16.6. One order note changes: without 09, a sign-up created held for a protective signal cannot be released by its report (the release function is absent), so it stays held. Apply 07, 08 and 09 before the backend deploy, as planned.
- **Legal bindings:** refreshed `authOnboardingModel.js` and `authOnboardingService.js`. **android's binding request at `05eba9b2`** (`round2-birthday-lock/legal-binding-request.json`) applied: `SettingsPage.jsx`, `Contact.jsx`, `BirthdayCompletion.jsx`, `BirthdayFields.jsx`, each release value equal to the request's `previous` before and to android's bytes at `ad5b1884` after (`Register.jsx` and `RegisterComplete.jsx` were already applied in §17). Combined view (this backend + android `ad5b1884`): **all 349 bindings match**. On the server branch alone, `checkLegalRelease` shows the 4 inherited issues plus the 14 client files only android's tree carries. `activationAllowed=false`.

### 18.6 For the clients (android, iMac)

- **Sign-up:** the 503 `age_signal_unavailable` / `accountCreated: true` outcome no longer exists (existing handling is harmless). A protective signal that could not be stored still answers 201 with `ageSignalPending: true`: send it again on `POST /account/age-signal`. An adult answer there does not release the hold.
- **Push registration:** `registration.timeZoneRecorded` may now also be false when a newer registration superseded this one; re-registering at the next launch is enough. No request change.

### 18.7 Limits (do not block the source)

- Generations are unique within one server process; two API processes stamping the same installation in the same microsecond could share one. The service runs one process today.
- A sign-up whose protective signal is never stored, followed only by adult answers, stays held until the operator's review (deliberately protective).
- Carried unchanged: the operator reset has no portal action; Apple revocation facts UNKNOWN (O-15); the SB 976 school window UNVERIFIED; minor-mode consumers other than push (014) not built.

## 19. Round 2: Shield credential trim (#1235), G-0 origin lock, G-1 country gate (905)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu1cuhe-hj8en`). Base `35a36bb9` (the #1220 server-source, still under the iMac's review). Receipts: `evidence/r2-g0-g1/README.md`.

### 19.1 Arachnid Shield credentials are trimmed (#1235, CHILD-SAFETY-L1)

| Part | What |
|---|---|
| Defect | android's release-1 check (#1235) met `http_401` on every scan. `createArachnidShieldMatcher` built the Basic header from the raw `ARACHNID_SHIELD_USERNAME` / `ARACHNID_SHIELD_PASSWORD` values; `configured()` already trimmed for the enabled check, so a value pasted with a trailing space or newline counted as configured but authenticated with the padding. |
| Fix | `mediaArch/knownContent/matchers/arachnidShield.js`: both values are trimmed before the header is built. Never logged. Whitespace-only stays not configured (the stage holds). |
| Proof | `childSafetyL1Stage` +1 (padded credentials give the exact Basic header of the clean ones; whitespace-only is not enabled); the four L1 vitest suites 44/44. Negative control: the new test fails on `35a36bb9`. |
| Release | Not in release 1 (`662e3cf2`). The owner is re-entering the credentials, which alone clears #1235 if the padding was the cause. This fix ships with the next release. |

### 19.2 G-0: the API origin locked behind Cloudflare (PS-SEC-INFRA-047)

| Part | What |
|---|---|
| Design (coordinator, 29 Oct) | A Cloudflare Transform Rule adds a secret request header; the API refuses any request without it. Enforced only when its Railway variable is set; the Railway healthcheck is exempt; ships inert. |
| Code | `backend-logic/shared/originLock.js`, mounted in `server.js` right after request-ID and request logging, before helmet, CORS, the media boundary, body parsing, every router and `/health`. Header `x-rora-origin-auth`; variable `RORA_ORIGIN_LOCK_SECRET` (at least 32 random characters; shorter is enforced with a warning that names no value). Compared as SHA-256 digests with `crypto.timingSafeEqual` (constant time, any length). The header is deleted from the request in every case, so no handler or log sees it. Refusal: `403 {ok:false, code:"origin_not_allowed", message:"Forbidden."}`, logged by request logging (method and status only). |
| Exempt | `GET`/`HEAD /health` (Railway's healthcheck reaches the container directly; `/health` is aggregate-only). `/internal/*`: the bearer-authenticated non-browser interfaces (the in-process observer on loopback, the connector poller, the audience service). Some call over Railway's private network, and none reads location. |
| Proof | `tests/originLock.test.mjs` **6/6** (real middleware, real Express): inert without a secret (header still stripped); correct value passes (trimmed) and never reaches the handler; missing, wrong, prefix, longer and case-changed values get 403 and nothing echoed; exemptions exact (`POST /health` and `/healthz` refused); short-secret warning; `server.js` mount order. |
| Embed worker | Coordinator's question: one passive `GET /moderation/capabilities` without credentials on `adorable-analysis-production.up.railway.app` gives **401**. The production worker refuses unauthenticated work, so it is not added to G-0. Its unauthenticated `/debug/*` routes stay under PS-SEC-INFRA-045. Also recorded there: `_check_auth` fails **open** if the token variable is ever unset. |
| Owner steps (Round 3 grant, in this order) | 1. Generate a random secret (at least 32 characters) and keep it in the password manager.<br>2. Set `RORA_ORIGIN_LOCK_SECRET` in Railway. Never press the dashboard Deploy: the guarded SHA deploy picks it up.<br>3. In Cloudflare, add a Transform Rule (Modify Request Header, Set static) `x-rora-origin-auth` = the secret, for every request to `api.rorasocial.com`.<br>4. Confirm Railway's healthcheck path is `/health`.<br>5. Confirm `RORA_PUBLIC_MEDIA_ORIGIN` (names only through the relay) is a Cloudflare-proxied host.<br>Order: the Cloudflare rule before or together with the variable, so proxied traffic is never refused.<br>Verification: a direct `--resolve api.rorasocial.com:443:<Railway edge IP>` request gets 403, the normal URL 200, `/health` 200. |

### 19.3 G-1: sign-up only from the 12 approved countries (PS-GEO-API-905)

| Part | What |
|---|---|
| Data | `backend-logic/roraArch/contracts/signupRegions.json` (data only; a re-check changes no code): `countries` US, CA, AR, CL, CR, TT, JP, KR, HK, SG, NZ, CH; `gatedUsStates` MS, TN with their basis; `enforceCountryGate: true`. |
| Rule | `roraArch/contracts/signupRegions.js`: `CF-IPCountry`, trimmed and upper-cased. While enforced, absent, `XX`, `T1` or malformed counts as not approved (fail closed). Enforced only when `NODE_ENV=production` and the data switch is on: a development or test server has no Cloudflare in front. The country is never stored, logged or echoed. |
| Where | `assertSignupEligibility` is the single gate every new-account path already passes: the birthday screen, email start, email verify, the OAuth new-account branch and both completions. The country check runs first, so a refused visitor leaves no eligibility decision, pending profile or account. Sign-in of an existing account never passes here. |
| Answers | `403 {ok:false, code:"country_not_available", message:"Rora isn't available in your country yet."}`. The OAuth new-account branch redirects to the error URL with `?error=country_not_available`. Probe: `GET /auth/signup/mode` adds `available` (and `code` when false). |
| Proof | `tests/signupCountryGate.test.mjs` **11/11**:<br>- the data;<br>- the header rules (the 12 pass; GB, DE, FR, BR, IN, AU, ID, VN, CN, RU, XX, T1, malformed and absent do not);<br>- not enforced outside production or with the switch off;<br>- the four handler paths refuse with nothing read, recorded or created, and no country echoed;<br>- absent header refused;<br>- an approved country completes (201);<br>- the REAL OAuth callback redirects with `country_not_available` and creates no pending profile. |
| Prerequisite | Cloudflare IP Geolocation must be ON for the zone, or every new sign-up is refused. **UNKNOWN (owner supplies):** the O-7 token cannot read zone settings (error 10000). It is a release-2 checklist item. |
| Depends on | G-0 being active. Until then a direct request can forge `CF-IPCountry`. |

### 19.4 Common

- **Bindings:** refreshed `server.js`, `mainController.js`, `authOnboardingService.js`, `signupEligibilityService.js`. Android has no commit after `ad5b1884` (its `05eba9b2` request was applied in §18). Combined view: all 349 match. Server branch alone: the 4 inherited issues plus the 14 android-only client files. `activationAllowed=false`.
- **Whole vitest suite:** 3208 pass, the same 7 inherited failures. Related node:test files: 48 pass, 0 fail.
- **Contract:** `contracts/signup-gates-contract.json` is now version `.2`: 905 implemented, the list set, the IP Geolocation prerequisite.
- **Not yet (next):**
  - **901** state gates: sign-up 403 and 428 fallback, sign-in 403 for 16-17 in MS/TN. The data is already in `signupRegions.json`. Needs Cloudflare's visitor-location managed transform: UNKNOWN (owner supplies).
  - **904**, built because the coordinator treats it as in force.
  - Then, per the KEEP MOVING order: 057 implementation, grants 004/016/017, 015/025/032/045/054/022/023, 034, 048, 055/021, 036; and 011's term lists and hold path.

## 20. Round 2: PS-AGE-LEGAL-901 US state gates (owner 16-11)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu7pmu6-aeiqb`). Base `c68a7c29` (§19). The contract is `contracts/signup-gates-contract.json`, now version `.3`.

| Part | What |
|---|---|
| Data | `signupRegions.json`: `gatedUsStates` MS and TN, each with its basis (the coordinator's 16-16 check of 29 Oct), and a new switch `enforceStateGates: true`. Data only; enforced in production only. |
| Rule | `signupRegions.js` `stateGateOutcome`.<br>- Only a 16-17 person (the effective band under the lowest-age rule) can be gated. Adults are never asked.<br>- Only US visitors (`CF-IPCountry` US) are checked.<br>- The state comes from `cf-region-code`. Without that header, a self-declared `region` (two letters) is the fallback.<br>- Without either: `region_required` where asking is possible (sign-up), otherwise allowed (sign-in). |
| Sign-up | `regionGateService.signupRegionRefusal`, in both completion handlers right after the birthday is validated, before the pending signup is read or any account is created.<br>- The band is computed from the submitted birthday and store signal: an adult birthday with a 16-17 signal counts as 16-17.<br>- Answers: `403 {ok:false, code:"region_requires_adult", message:"Rora isn't available to people under 18 in your state yet."}`, or `428 {ok:false, code:"region_required", message:"Choose your state to continue."}`. The client resends the same body with `region`.<br>- Schema: `region` is optional, two letters, upper-cased. |
| Sign-in | `regionGateService.signInRegionRefusal`:<br>- Only a visitor whose header names a gated state costs an age read (`readEffectiveAgeStatus`).<br>- A 16-17 account gets no session: password sign-in answers 403 before any second-factor challenge; the second-factor step re-checks (403); OAuth sign-in of an existing identity redirects with `?error=region_requires_adult`.<br>- A failed age read for a gated-state visitor answers `503 age_status_unavailable` (retry), never a session.<br>- Existing sessions are not re-checked per request (contract: at each sign-in). |
| Privacy | The state is never stored, logged or echoed (asserted on the sign-up answers). |
| Dependency | Cloudflare's "Add visitor location headers" managed transform: **UNKNOWN (owner supplies)**. Without it, every 16-17 US sign-up gets the 428 and self-declares, and sign-in is not gated. G-0 must be active, or the headers can be forged. |

**Proof:** `tests/signupStateGate.test.mjs` **13/13**:
- **The rule:**
  - MS and TN refused; CA, NY, FL, NE, UT, LA and TX allowed;
  - adults and non-US visitors allowed;
  - 428 only when asking is possible; the declared fallback works and the header wins;
  - not enforced outside production or with the switch off;
  - the lowest-age band;
  - schema.
- **Both REAL completion handlers:** MS gives 403 with no account; no header gives 428; declared TN gives 403; declared NY gives 201; no state echoed; an adult in MS gives 201.
- **Sign-in:**
  - only a gated-state visitor is read, and a failed read gives 503;
  - **REAL password `login`**: 403 and no session user for a 16-17 account in MS, while an adult in MS signs in;
  - **REAL OAuth callback**: an existing identity in TN is redirected with `region_requires_adult` and gets no session;
  - the second-factor re-check comes before session establishment (source order).
- **Negative control:** on `c68a7c29` the test file fails at import (`regionGateService.js` is new).
- **Whole vitest suite:** 3221 pass, the same 7 inherited failures.
- **Related node:test files** (sessionlessRoutes, mobileArch signupHandoff, handoff and twoFactorHandoff, appleOAuthFlow, oauthStateStore, installedClient, privPortalMount): 48 pass, 0 fail.

**Bindings:** refreshed `signupCompleteProfileSchema.js`, `accountSecurityService.js`, `authOnboardingService.js` and `identityService.js`. Android's head `e1c5351a` is docs only, and the combined view is 349/349. `activationAllowed=false`.

**Next:**
- 904 (Texas SCOPE verified-parent tools; the coordinator treats them as in force);
- then the KEEP MOVING order: 057 implementation, grants 004/016/017, 015/025/032/045/054/022/023, 034, 048, 055/021 and 036;
- the 011 lists and hold path.

## 21. Round 2: PS-OPS-API-057 minimum app version (owner C4)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu7x1qu-co3cd`). Base `1b9ad148` (§20). Contract: `contracts/app-version-contract.json`, now version `.2`. android's `PS-STORE-ANDROID-409` update screen builds on it.

| Part | What |
|---|---|
| Policy | `backend-logic/roraArch/contracts/appVersionPolicy.json` (reviewed source, no environment variable): `{ios, android}: {minimumVersion, storeUrl}`. **Shipped with no floor (both null).** The final release sets both to its own store version (owner C4); `storeUrl` follows the store records (Round 3). |
| Rule | `roraArch/contracts/appVersion.js`:<br>- Compares major, minor and patch from the EXISTING `X-Rora-Client` (`installedClient.js`). The build is compared only when the minimum names one (`1.2.0+40`), and then a non-numeric client build counts as below.<br>- Only a declared `ios` or `android` client is gated. The web app (no header) and an unknown platform never are.<br>- A declared mobile client with a missing or unreadable `app=` counts as below once a floor exists (fail closed).<br>- A malformed minimum means no floor. |
| Gate | `createAppVersionGate()`, mounted in `server.js` right after `installedClientMiddleware`, before cookies, sessions, CSRF and every route. On `/rora/main/*` and `/verses/*` a below-minimum client gets `426 {ok:false, code:"update_required", platform, minimumVersion, storeUrl, message:"Update Rora to keep using it."}` with `Cache-Control: no-store`, and nothing is processed.<br>Exempt: `GET /rora/main/app/version-policy`, `GET /rora/main/legal/catalog`, `POST /rora/main/logout` (HEAD counts as GET). `/health` and media are outside the gate. |
| Probe | `GET /rora/main/app/version-policy?platform=ios\|android` → `{ok, platform, minimumVersion, storeUrl, updateRequired}`. `updateRequired` is computed from the request's own header, so the response is `Cache-Control: private, max-age=300` with `Vary: X-Rora-Client`. Without `?platform` the declared platform is used; with neither, `400 invalid_platform`. |
| Release note | Both apps' release builds must send their store version in `VITE_MOBILE_APP_VERSION` and `VITE_MOBILE_APP_BUILD` (android and the iMac). The final release proposal sets `minimumVersion` to that same version in reviewed source. |

**Proof:**
- `tests/appVersionGate.test.mjs` **8/8**, with the REAL header parser, the REAL gate and probe in Express, and an injected policy:
  - the shipped policy has no floor;
  - version and build comparison, including a malformed minimum;
  - only declared iOS/Android clients are gated, and a missing app= fails closed;
  - 426 on `/rora/main` and `/verses`, uncached;
  - the exemptions, `/health` and media;
  - current builds, the web app and no-floor all pass;
  - the probe, including its cache headers and the 400;
  - the `server.js` mount order (before cookies, passport, CSRF and `attachRoutes`) and the controller route.
- **Negative control:** on `1b9ad148` the test file fails at import (`appVersion.js` is new).
- **Whole vitest suite:** 3229 pass, the same 7 inherited failures.
- **node:test:** `installedClient`, `sessionlessRoutes`, `privPortalMount`, `privPortalProductionBoundary` and mobileArch `transport`: 41 pass, 0 fail.

**Bindings:**
- Refreshed `server.js` and `mainController.js`.
- **Applied android's request at `d43b904f`** (`round2-signup-gates/legal-binding-request.json`): `oauthErrorCopy.js`, `Login.jsx`, `Register.jsx`, `RegisterComplete.jsx`, `BirthdayCompletion.jsx` and `signup-layout.css`. Each now equals android's bytes; `SettingsPage.jsx`, `Contact.jsx` and `BirthdayFields.jsx` already did.
- Combined view (this backend + android `d43b904f`): **349/349**. `activationAllowed=false`.

**Next:**
- 904 (Texas SCOPE verified-parent tools). It needs a parent-verification method (an owner decision) and new tables (a migration); its contract shape is published first.
- Grants 004/016/017; 015, 025, 032, 045, 054, 022 and 023; 034; 048; 055/021; 036.
- The 011 lists and hold path.

## 22. Round 2: one least-privilege grant migration (PS-SEC-DB-004, 016, 017)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu8257v-mzmyi`). Base `d87aef96`. The owner's decision: "revoke anon/authenticated writes and the anon EXECUTE no client path needs, in one reviewed grant migration".

### 22.1 Why it is behaviour-preserving

- The backend's only runtime role is `service_role` (BYPASSRLS). `shared/db.js` refuses to start without its key; the anon key is a development fallback only.
- No client uses the data plane: the realtime contract gives clients no anon key and no Supabase JWT. Rora signs people in with its own sessions, so the `authenticated` role is never assumed in production.
- **Live read, 30 Oct** (`evidence/catalog/r2-grants-plan.mjs` and `r2-grants-anon-policies.mjs`, with results; READ ONLY, rolled back; names and privilege names only):
  - 1014 direct write-class grants to anon/authenticated, on 89 tables, **all with RLS on**; 0 to PUBLIC;
  - 164 policies;
  - the six membership helpers: five take ids and are EXECUTE for anon (direct grant, not PUBLIC);
  - of the 15 permissive policies that could let anon write, all are identity-bound (`auth.uid()` and the like) except the anon waitlist insert, which is intentional.
- With RLS on, an INSERT, UPDATE or DELETE that no permissive policy backs is already refused. Revoking those grants changes no allowed operation.
- TRUNCATE is not subject to RLS, so it is revoked everywhere. REFERENCES and TRIGGER are not needed by any path.

### 22.2 Migration 10

`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-30_10_least_privilege_grants.sql` is generated by `evidence/catalog/r2-grants-generate.py` from the live plan, as an explicit sorted statement list.

| Part | What |
|---|---|
| Revoke | **852 table privileges on 84 tables** from anon and authenticated:<br>- every TRUNCATE, REFERENCES and TRIGGER;<br>- every INSERT, UPDATE and DELETE that no permissive policy for that role (or public) and command (or ALL) backs.<br>Plus **EXECUTE from anon** on `has_active_subaccount_for_versetype`, `is_active_chat_room_member`, `is_active_verse_member`, `owns_verse_of_chat_room` and `shares_active_user_created_verse`. |
| Keep | The 162 policy-backed writes (identity-bound, plus the anon waitlist insert). service_role and PUBLIC are untouched. `get_app_user_id` is unchanged. Function EXECUTE for authenticated is kept, because the authenticated-role policies call those helpers. |
| Drift guard | Refuses if a listed table is missing, or if a permissive policy now backs one of the 350 listed writes (re-plan instead). |
| 004 | All 36 write-class grants on `moderation_subject_state`, `moderation_policy_versions` and `verse_owner_audit_events` are revoked. |
| Rollback (data-preserving) | `…_10_least_privilege_grants.rollback.sql` re-grants exactly the list. No row is read or written either way. |

**Release-2 entry:**

| Migration | sha256 | Rollback sha256 | Sensitivity |
|---|---|---|---|
| 10 `PLATFORM_SWEEP_2026-10-30_10_least_privilege_grants.sql` | `a267c25dbcc5670b6948d2a11192c9a3bd563e70a6ffcf9acb23561c13af6286` | `3f0c812c9ade531597c0d92b3e659ebc46be30ebdc6198eb6409c6c97cc2ad68` | **SENSITIVE (listed separately):** grants on existing tables; pre-approved (A3) |

- **Before:** re-run `r2-grants-plan.mjs` read-only. The grant and policy sets must equal the 30 Oct plan; any difference means re-generating, never editing by hand. The drift guard enforces the policy half itself.
- **After:**
  - the same read shows the 162 kept rows only, and none of TRUNCATE, REFERENCES or TRIGGER for anon or authenticated;
  - the five helpers lose anon EXECUTE;
  - service_role privileges are unchanged.
- **D-066:** no new table. The runtime check is a service_role read and write on one touched table inside a rolled-back transaction, plus `/health`.
- **Order:** independent of 05 to 09. Apply it before or after the backend deploy; no code depends on it.

### 22.3 Proof

`node backend-logic/tests/leastPrivilegeGrants.pgproof.mjs` gives **10/10** (docker postgres:17; receipt in `evidence/r2-grants/leastPrivilegeGrants.pgproof.json`). The disposable database is rebuilt from the live plan: every granted table with RLS on and its exact ACL, every live policy's table, roles, command and permissive flag (expressions replaced by `false`, since the guard reads only those four), and the helpers with their live grantees.

- Counts match live (1014 grants, 89 tables, 852 listed).
- The migration applies: every listed privilege is gone, every kept one remains, and service_role is untouched.
- 004: no write-class privilege remains on the three tables.
- No TRUNCATE, REFERENCES or TRIGGER remains for anon or authenticated.
- 016: the helper grants are as described above.
- **Behaviour:**
  - as anon, TRUNCATE, an unbacked INSERT and a helper call are each refused with 42501;
  - service_role still writes.
- Idempotent on a second run.
- **The rollback restores the exact original ACLs** (tables and functions).
- **Drift guards:** a new policy backing a listed write refuses the migration with nothing changed; a missing listed table refuses it too.

### 22.4 Limits and next

- **Not changed:**
  - anon EXECUTE on the other functions (188 live), which needs a per-function review: some back RLS for policies, others are Supabase internals;
  - sequence grants;
  - Supabase default privileges, so a new table still receives the default grants. Every sweep migration revokes explicitly. Changing the defaults is a separate owner decision.
- **Data-plane HTTP exposure** (016): UNKNOWN (owner supplies the VPS firewall fact).
- **Bindings:** no bound file changed. Combined view with android `d43b904f`: 349/349. `checkLegalRelease` on the server branch alone: the 4 inherited issues plus the 17 android-only client files. `activationAllowed=false`.
- **Next:**
  - 904 contract shape (an owner decision on parent verification);
  - 015, 025, 032, 045, 054, 022 and 023;
  - 034, 048, 055/021 and 036;
  - the 011 lists and hold path.

## 23. Round 2: small hardening (PS-SEC-API-015, 022, 023, 032; PS-SEC-INFRA-045; PS-ADMIN-API-054)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu8gmst-ojoan`). Base `d9032bc2`. Receipts: `evidence/r2-hardening/README.md`.

| ID | Fix | Proof |
|---|---|---|
| **015** CORS dev origins (P2) | `server.js`: `http://localhost:5173` and `http://100.70.158.44:5173` are allowed only when `NODE_ENV` is not production (`DEV_ORIGINS`). The app origins come from the environment list and are unchanged. | `sweepHardening` (the origins appear only in the non-production branch). Passive production CORS check: the web, `capacitor://localhost` and `https://localhost` origins are echoed from the environment list, so removing the pair is safe. |
| **022** test codes (P3) | `backend-logic/test-codes.csv` (two redeemed backer codes) removed from the tree. History is unchanged: no purge (owner: no history rewrite). | `sweepHardening`. |
| **023** legacy session reads (P3) | `RORA_SESSION_LEGACY_READS` defaults to **off**; only an explicit `true` enables plaintext session reads. Live 28 Oct: 0 plaintext rows, so no session is affected. | `sweepHardening`: the source default, and the real `decodeSessionRow` refusing a plaintext row with legacy reads off. |
| **032** legacy upload limit (P2) | `POST /rora/main/upload` gets `rateLimit("create", 60, 10)` before the multipart parser: the same bucket as `/content/create`, so post creation stays 10 per minute whichever route is used. | `sweepHardening` (the route line and its order). |
| **045** embed worker (P2) | `embed-worker/rora_embed_worker.py`:<br>- `_check_auth` fails **closed**: no configured token gives 503 on every protected route, instead of serving everyone;<br>- the token is compared with `hmac.compare_digest`;<br>- `/debug/imports` and `/debug/sys` sit behind the same bearer check.<br>`/health` stays public. | `evidence/r2-hardening/embed_worker_auth_contract.py`: 8/8 cases; every route except `/health` guarded. Negative control on the base: fails (fail-open). Live: the work routes already answer 401 (token set), so the deployed worker keeps working. |
| **054** privileged audit (P2) | `privilegeManagementService.js` (create, suspend, revoke, reactivate, demote, reset credentials, IP allowlist) and `emergencyService.js` (writes disabled, full lockdown, deactivate, mass session revoke, force suspend): each audit row is now a **required** write (`recordAuditEventRequired`) made **before** the change. If it cannot be persisted, the action does not happen: 503 `privilege_audit_unavailable`.<br>Account creation records the intent before the account exists (`targetId` null; the payload names the username and tier).<br>`resetCredentials` validates the new password before the audit, so a refused password leaves no audit row. | `tests/privilegedAuditRequired.test.mjs` **25/25**: for all 12 actions, the required audit comes first and no best-effort audit remains; a failed audit gives 503 with nothing changed; a weak password is refused before any audit or change. |

**Whole vitest suite:** 3259 pass, the same 7 inherited failures. node:test: `privPortalMount`, `privPortalProductionBoundary` and `sessionlessRoutes` 22/22. `realtimeSessionRevocation` 11/12, identical on `1b9ad148` (inherited).

**Bindings:**
- Refreshed `server.js`, `mainController.js` and `embed-worker/rora_embed_worker.py`.
- **Applied android's request at `32f7c44b`** (`round2-app-update/legal-binding-request.json`): `Auth.jsx`, `axios.jsx` and `main.jsx`. Its nine other files already matched.
- Combined view (this backend + android `32f7c44b`): **349/349**. `activationAllowed=false`.

**Release:**
- No migration and no environment variable.
- The embed worker is a separate Railway service, so its redeploy is part of the release-2 deploy list.
- `RORA_SESSION_LEGACY_READS`: if it is set to `true` in Railway (name check only), the owner may remove it. Leaving it set keeps the old behaviour.

**Next:**
- 904 contract shape (an owner decision on parent verification);
- 025 (the dependency round needs package installs: `check_go`);
- 034, 048, 055/021 and 036;
- the 011 lists and hold path.

## 24. Review fixes for the iMac's #1258 (changes-required on `35a36bb9`): 903 request D, 717 request U

Published as **server-source** (task `server-address-review`, exec `server-mvu8hsib-ea42d`). The delta from `35a36bb9` also carries server-work §19–§23 (`c68a7c29`, `1b9ad148`, `454708c5`, `d9032bc2`, `3c49ebf5`) and the release-1 receipt `d87aef96`, none of which the iMac has reviewed yet. **Accepted and carried:**
- 031 A and C;
- #1209 B;
- the 903 delayed-zone subset;
- 902;
- the 717 authority;
- the 011, 901, 905 and 057 shape limits.

**No migration changed.** Coordinator loop control (#1258): fix the class, list every ordering, run every reviewer fixture (§24.3).

### 24.1 D (PS-AGE-API-903): one generation rule for every registration write

| Part | What |
|---|---|
| Defect (iMac `reviewerPushRenewal`) | `touchAttachment` allocated its generation before its update and fenced only on account, revision and label. A same-session renewal that allocated first but landed after a newer renewal put its older generation back, and its delayed zone then matched. |
| Rule | Every registration write (create, renew `touchAttachment`, replace token, attach/transfer):<br>- gets a fresh generation **strictly above the `last_seen_at` it read** (`registrationStamp(now, after)`, microsecond, monotonic in the process, never below the row even if this process's clock is behind);<br>- is **fenced in the database write itself**: `.lt("last_seen_at", generation)`. No caller can move a row's generation back, whatever it passes.<br>A zone write applies only while the row still carries its own generation (§18). Dispatch trusts a zone only while its stamp is the current generation. |
| Superseded renewal | When a same-binding renewal or rotation is fenced out, the service re-reads the row. Still this account's, same revision, same session label, refreshed since the read: the renewal is **superseded**. It answers 200, writes nothing, and carries **no generation**, so no zone is recorded and `timeZoneRecorded` is false. Anything else (a transfer, a relabel, a detach) remains `conflict` and is decided again from a fresh read, as before. |
| Every ordering (A older, B newer, one installation) | 1. W_A W_B Z_A Z_B → Z_A matches nothing; B's zone stands (accepted subset).<br>2. W_A W_B, Z_B fails, Z_A → Z_A matches nothing; zone unknown, quiet (accepted subset).<br>3. A allocates, W_B Z_B, W_A lands → **W_A fenced** (superseded); B's zone stands (the reviewer's case).<br>4. Case 3 with Z_B failing → W_A fenced; zone unknown, quiet.<br>5. Replace token: A's older rotation lands after B's renewal → fenced; neither the token nor the generation regresses.<br>6. Attach/transfer allocated before B's renewal landed → fenced → conflict → decided again.<br>7. Logout (detach) between W_A and Z_A → Z_A matches nothing (`user_id` cleared); the next registration needs its own zone.<br>8. Create, Z, renew, late Z(old) → the old zone matches nothing; unknown until the renewal's own Z.<br>9. Two creates of one token → the unique index answers 23505 → decided again (unchanged). |

### 24.2 U (PS-FUNC-IOS-717): truthful states and a cleanup handle

| Part | What |
|---|---|
| Defects (iMac `reviewerUploadStatus`) | Expired, `cleanup` and `cleaned` stages answered `absent`, although expiry is not deletion: a failed removal leaves the stage in `cleanup` with its bytes, and the registry refuses reuse of those keys (`media_upload_expired`). A discarded upload answered `retry_required` without the Resource id the documented retry needs. |
| States (`uploadStageState`, following the stage SQL) | - **absent:** only with no Resource AND no stage row (never received, or cleaned and purged 30 days later); the same uploadId may be retried.<br>- **in_flight:** reserved or stored and unexpired, or published.<br>- **expired:** `cleanupStatus` is `pending` for reserved/stored past expiry or `cleanup` (the cleanup job holds or is removing the bytes and retries on its own), or `complete` for `cleaned`. The same uploadId is refused; pick again under a new one.<br>- **Unknown stage status:** 503, never absent. |
| Cleanup handle | `discarded` now carries `media.resourceId` (the owner's own deterministic id; the status read is owner-only). The idempotent `DELETE /verses/:id/showcase/media/:resourceId` retry works from the uploadId alone after a restart or a lost receipt. Another account cannot use it (404). |
| The upload's own answer | An expired uploadId at `POST /verses/:id/showcase/media` is now **410 `SHOWCASE_MEDIA_UPLOAD_EXPIRED`** (definite), not a generic 502 `UPLOAD_FAILED`. |
| Contract | `contracts/upload-status-contract.json` version `.2`: `absent` (proven), `expired`, the discarded handle, the 410. `contracts/quiet-hours-contract.json` version `.2`: the generation fence and the superseded renewal. |

### 24.3 Proof

| Evidence | Result |
|---|---|
| `node --test tests/pushDispatch.test.mjs` | **44/44**. 8 new (real model over memoryTables, delays injected at the database boundary, a recording provider):<br>- orderings 3 (the reviewer's) and 4 (newer zone failing) through dispatch: LA quiet hours suppress the minor; an adult is unaffected;<br>- replace token (a synthetic fixture key for `sealToken`), attach/transfer, logout, create/renew;<br>- the clock floor;<br>- **the REAL `attachInstallation`**: a superseded same-binding renewal answers 200 without a generation. |
| `node --test tests/pushNotificationsV2.pgproof.mjs` (postgres:17 + PostgREST v14, the real models) | **17/17**, with a new overlap step: two REAL registrations of the same binding, the older paused after allocating. It is fenced out **through real PostgREST** (the microsecond `lt` round-trips), answers 200 with no generation, the generation never moves back, LA stands, and the minor is suppressed. |
| `pushAccountReplacement.pgproof` and `pushLogoutRegistrationRace.pgproof` (real PostgREST, `--experimental-test-module-mocks`) | **20/20** and **19/19**: transfer, replacement and logout races are unchanged under the fence. |
| Other push node suites | `pushRegistration`, `pushNotificationsV2.test`, `pushAccountBoundaries`, `pushRecoveryContract`, `pushCurrentEligibility`, `pushContract`: **126/126**. |
| `npx vitest run tests/showcaseUploadStatus.test.mjs` | **12/12**, 4 new:<br>- `expired`/pending and complete for every stage state, unknown → 503;<br>- **the real cleanup worker with a failed removal** reads expired/pending, a later success reads complete, and only after the purge does it read absent;<br>- the upload's 410;<br>- **the lost receipt:** discarded/retry_required carries `media.resourceId`, the DELETE retry by that id completes, and another account is refused. |
| **Every iMac reviewer fixture on this tree** (`evidence/r2-review-35a36bb9/reviewer-fixtures-on-new-tree.txt`) | - `b1546f84` age races: 0/2 defect assertions hold.<br>- `62b9597a` age races (protection assertions): **2/2 pass**.<br>- `62b9597a` push renewal: the older renewal is fenced and returns null, so the defect precondition cannot be reached (behavioural).<br>- `62b9597a` upload status: both defect assertions fail (expired/pending; the handle is present).<br>- `b1546f84` push race and sign-up recovery: harness-level since `35a36bb9` (old signatures, a `save_user`-only double); their adapted sequences pass. |
| **Negative control** (the new tests on `3c49ebf5`) | The 6 new 903 tests and the 5 upload tests fail there. Orderings 7 and 8 (logout, sequential renew) pass on the base too: they were already safe. |
| Whole vitest suite | **3263 pass**, the same 7 inherited failures. |

**Bindings:** refreshed `verseResourceService.js`. android's latest request (`32f7c44b`, `round2-app-update`) was already applied in §23, and android has no newer commit. Combined view (this backend + android `32f7c44b`): **349/349**. `activationAllowed=false`.

### 24.4 For the clients

- **Showcase upload recovery:** handle `expired` (new uploadId; never retry the same one) and the 410 `SHOWCASE_MEDIA_UPLOAD_EXPIRED`. For `discarded`/`retry_required`, retry `DELETE` with `media.resourceId` from the status.
- **Push registration:** `timeZoneRecorded` may be false when a newer registration of the same device superseded this one. Re-registering at the next launch is enough.

## 25. Round 2: PS-SAFE-API-011 curated term lists (refuse and hold tiers, seven languages)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu8ofof-fsz18`). Base `2c34e54a` (the #1258 server-source, under the iMac's review). Coordinator decision of 29 Oct under the owner's Part 4 decision: option A (open-source lists), curated seed, the hold tier, one canary per tier. Provenance and reproduction: `evidence/r2-011-terms/README.md` and `build_terms.py`.

| Part | What |
|---|---|
| Files | `backend-logic/moderationArch/textSafety/terms/`: `en.json` (321), `es.json` (13), `fr.json` (14), `de.json` (13), `ja.json` (9), `ko.json` (10), `zh-Hant.json` (10), plus `operator.json` (the canaries `zqxv-canary-refuse` and **`zqxv-canary-hold`**). All are loaded by `textScreening.js` (`TERM_FILE_NAMES`). A file that fails to load still fails closed. |
| Sources | English from `dsojevic/profanity-list` (MIT, pinned commit). es/fr/de/ja/ko seeded from LDNOOBW (CC BY 4.0, pinned commit). Entries written by Rora are marked `operator`. zh-Hant: Traditional forms written explicitly; LDNOOBW zh holds no identity slur, so nothing is seeded from it. **OpenCC was not run:** it needs a package install through `check_go`, and the selected Chinese terms are either identical in both scripts or written in Traditional form. Attributions: `terms/THIRD_PARTY_NOTICES.md`. |
| Curation | Only identity-targeting slurs and threat phrases. General profanity and sexual vocabulary are **not** filtered.<br>**refuse:** dsojevic slurs at severity 3-4, unambiguous slurs in each language, and direct threats ("I will kill you" and equivalents).<br>**hold:** reclaimed, ambiguous or severity 1-2 identity terms, and self-harm incitement phrases ("kill yourself"), where context decides.<br>**Excluded entirely:** words with an everyday meaning, because matching is language-agnostic and the hold tier is refused until the hold path ships. Examples: Spanish/Portuguese *negro*, *pansy*, *sissy*, *dyke* (a dike; Dyke Road), *hajji* (an honorific and a name), the French *pédale* and *tapette*, German *Fidschi* (Fiji), Japanese ホモ (ホモ・サピエンス) and 支那 alone (支那そば), and religious words such as *hell*, *damn* and *Jesus*. dsojevic's identity and community terms are dropped too (*enby*, *cishet*, *twink*…). Every exclusion is recorded in `build_terms.py`. |
| Ids | Opaque: `<lang>.<tier>.<NNN>`; never the term (011-C). Logs and audits carry ids only, as before. |
| Matching | Unchanged for Latin scripts (whole words, NFKC, case-folded) and for Japanese/Chinese (whole term). **New for Korean:** a Hangul term needs a word START but may be followed by an attached particle (짱깨가, 짱깨는), which the owner's whole-word rule would otherwise miss. Inside a longer word it still does not match. |
| Hold tier | The terms are in place. Until the per-surface hold path ships (the `held-text` contract shape is fixed; the implementation is next), a hold-tier term, including `zqxv-canary-hold`, is **refused** with 422 (stricter), as the contract states. |

**Proof:**
- `tests/textScreeningTermLists.test.mjs` **26/26**. The REAL loader and matcher over the REAL files; the test reads terms from the data and never spells one out.
  - The 8 files load, with their versions.
  - Per language: both tiers, opaque ids, the language, a pinned source and the licence.
  - Both canaries.
  - **Every listed term is caught at its tier or stricter**, bare and inside a sentence (upper-cased, or in Japanese brackets).
  - **A benign corpus in all seven languages is allowed:** the everyday words near the exclusions, identity self-descriptions ("I'm gay", "trans rights", "ich bin schwul") and "white power cable".
  - The Korean particle rule, with no match inside a longer word.
  - Latin whole-word behaviour.
  - Recorded limit: a hyphenated compound starting with a listed word is caught ("Neger-Debatte").
- The existing text-screening suites (`textScreeningGate`, `textScreeningReplay`, `textScreeningProfiles`) pass: **94/94** with the term-list test. One assertion was updated: the loaded versions are now operator plus seven languages.

**Correction to `2c34e54a`:** that server-source bumped `contracts/quiet-hours-contract.json` `version` to `…10-30.2`. `minorSignalsContracts` pins that field to the policy object's version (`minor-quiet-hours-2026-10-29.1`; the windows did not change), so **1 test fails at `2c34e54a`**. This commit restores the version string; the freshness text stays. `minorSignalsContracts` passes 22/22 again.

**Whole vitest suite:** 3288 pass. The failures were the same 7 inherited, plus that one contract test, which passes after the correction.

**Bindings:** no bound file changed. Combined view with android `32f7c44b`: 349/349. `activationAllowed=false`.

**Not yet (next):**
- the per-surface **hold path**: the held queue (a migration), 202 `content_held` on the 11 gated routes, the sender's read, the portal decision, release via the original write, the 14-day expiry and the inbox events;
- a native-speaker review of the six non-English files;
- OpenCC for zh-Hant if more Chinese terms are added.

## 26. Round 2: PS-SAFE-API-011 hold path, part 1 (holding and the sender's read)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu9h6ah-1sbxd`). Base `7da87e96` (§25). Contract: `contracts/held-text-contract.json` (status updated: part 1 implemented).

| Part | What |
|---|---|
| Migration 11 | `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql`: the table `public.held_texts`.<br>- One row per held write: surface, route method and path, kind (create/edit), target, the operation key, the request (params, body, the screened text), the text digest, term ids and list versions, state, and created/expires (14 days)/decided/retain_until.<br>- **The text exists only while held** (`CHECK ((state='held') = (request IS NOT NULL))`, both sides never NULL), and a decided row carries its decision time and retention end.<br>- Receipt-first unique index on (user, surface, operation key).<br>- RLS on, no policy, service_role only.<br>- `user_id → rora` ON DELETE CASCADE, **and classified PURGE in the deletion manifest** (`accountDeletion.js`), so the purge guard keeps passing.<br>- Rollback (data-preserving): refuses while any row exists, then drops. |
| The gate | `screenTextBeforeWrite`, the one middleware on every gated route (no handler changed): when a text's strictest match is **hold** and the request carries no uploaded file, the request is stored (`heldTextService.holdRequest`) and the answer is **202** `{ok, code:"content_held", surface, held:true, heldId, target, message:"This message can't be sent until it's reviewed.", guidelinesPath}`. The handler never runs, so nothing is delivered, pushed or indexed.<br>- A refuse-tier term still wins (422).<br>- A request with an uploaded file stays refused (422, stricter): attachments are not kept for review.<br>- A storage failure fails closed (503 `text_screening_unavailable`).<br>- The receipt check still runs first, as before. |
| Receipt-first | The operation key is the `Idempotency-Key` header, the route's `:operationId`, or the body's `actionKey`. A retry with the same key returns the **same** `heldId`, one row. |
| Read | `GET /rora/main/held-text?surface=&targetType=&targetId=` (requireAuth, rate-limited, no-store): the caller's **own** items still held, newest first, at most 50, with their text. Decided items and other accounts' items are never listed. A malformed query gets 400; an unavailable store gets 503. |
| Targets | Per surface, as in the contract: `main_thread` / `main_message` (edit), `verse_dm_thread` / `verse_dm_message`, `verse_channel`, `post`, `verse_card`, `verse_post`, `reader_work`, `showcase_work`, `profile`, `verse_profile`. |

**Release-2 entry:**

| Migration | sha256 | Rollback sha256 | Sensitivity |
|---|---|---|---|
| 11 `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql` | `1bd65dfd21e86c449a63a1e3fe07a0b11d2ff18026022e0a4674b58d52a0077e` | `24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c` | **SENSITIVE (listed separately):** a new table holding users' undelivered text for moderator review |

- **Before:** `to_regclass('public.held_texts')` is NULL.
- **After:** RLS on, 0 policies, the grants above, the named CHECKs and indexes, and the FK with CASCADE. The live purge guard reports 0 unclassified foreign keys.
- **D-066:** `SELECT count(*) FROM held_texts` as service_role.
- **Order:** apply before the backend deploy. Without the table, a hold-tier text answers 503 (fail closed).

**Proof:**
- `tests/heldTextHold.test.mjs` **7/7**: the REAL gate and term lists in Express, with the REAL store over in-memory tables. Only the canaries are used.
  - 202 with the held id and target; the handler never runs; the text is kept only in the row.
  - Receipt-first: the same id, one row.
  - Refuse wins (422); ordinary text passes; an edit is recorded as kind edit with its target.
  - A request with a file gets 422 and nothing is stored; a store failure gets 503.
  - The read returns the caller's own held items only, with filters; decided rows and the other account's are excluded; a bad query gets 400.
  - The target mapping for every surface.
- `node tests/heldTexts.pgproof.mjs` **8/8** (docker postgres:17; receipt `evidence/r2-011-hold/heldTexts.pgproof.json`):
  - applies twice (idempotent);
  - catalog: RLS, no policy, exact grants;
  - **D-066: the REAL store holds and reads back through service_role** (`pgRestSubset`, not PostgREST), with the 14-day expiry;
  - receipt-first in real SQL;
  - anon and authenticated refused 42501;
  - every CHECK (no text once decided, held always has text, decision shape, surface, method, size);
  - account deletion cascades;
  - the rollback refuses with rows, then drops.
- **Whole vitest suite:** 3296 pass, the same 7 inherited failures.

**Bindings:**
- Refreshed `mainController.js` and `accountDeletion.js`.
- **Applied android's request at `ec57baee`** (`round2-server-age-recovery/legal-binding-request.json`): `Auth.jsx`, `Register.jsx`, `RegisterComplete.jsx` and `BirthdayCompletion.jsx`. Its five other files already matched.
- Combined view (this backend + android `ec57baee`): **349/349**. `activationAllowed=false`.

**Part 2 (next):**
- the portal decision: root, or admin with the review capability; required audit; the held text visible to the moderator;
- **release as the original write:** the stored request replayed through the route's own middleware stack as the sender, after re-checking the sender's current account state, with requireAuth replaced by that check;
- the inbox events `held_text_released` and `held_text_refused` (the `event_type` CHECK needs a migration);
- the 14-day expiry job and the 1-year retention purge.

## 27. Review fixes for the iMac's #1270 (changes-required on `2c34e54a`): 901 request S, 054 request A

Published as **server-source** (task `server-address-review`, exec `server-mvu9kbhk-3vj3o`). The delta from `2c34e54a` also carries server-work §25 (`7da87e96`, the 011 term lists) and §26 (`0f38d6b1`, the 011 hold path part 1, migration 11), which the iMac has not reviewed yet. **Accepted and carried:**
- 903 D and 717 U (#1270);
- 031 A and C, #1209 B, the 903 delayed-zone subset, 902, the 717 authority, and the 011, 901, 905 and 057 shape limits.

**No migration changed.** Coordinator directive: fix both as classes, fold in every ready Round 2 item, run every iMac reviewer fixture (§27.3).

### 27.1 S (PS-AGE-LEGAL-901): a 16-17 account with no known US state declares one before any session

| Part | What |
|---|---|
| Defect (iMac `reviewerStateFallback`) | With neither the Cloudflare region header nor a declared state, a 16-17 US visitor's sign-in by password, OAuth or second factor created a session: the gate refused only a KNOWN gated state, so a missing state passed. |
| Rule (`regionGateService.signInRegionDecision`) | One decision for every sign-in path, after every factor succeeds and before any session:<br>- not a US visitor, or an adult: **allowed**;<br>- a known non-gated state (header, else the login body's `region`): **allowed without an age read**;<br>- a known gated state (MS, TN) with a 16-17 band: **refused** 403 `region_requires_adult`;<br>- **no known state** with a 16-17 band: **region_required** 428 `{ok:false, code:'region_required', message, confirmPath:'/rora/main/auth/region'}`;<br>- the age read fails for a visitor who needs one: **unavailable** 503 `age_status_unavailable`.<br>Never a session in the last three. |
| Pending sign-in | `beginRegionConfirmation(req, userId, via)` holds the sign-in in THIS session for 10 minutes (`pendingRegionSignIn {userId, via, at}`), removes any `session.user` and saves. The user id is taken only from the session, never from the request. |
| `POST /rora/main/auth/region` `{region}` | `mainController.js`: CSRF as for login, rate limit `auth-region` 10 per 15 minutes. No pending sign-in, or one older than 10 minutes: 401 `region_confirmation_expired`. A malformed state: 400 `invalid_region`. A gated state: 403 and the pending sign-in ends. Any other state: `establishSessionForUserId` (which regenerates the session, clearing the marker) and 200 `{message, user, successful:true}`, as a login. A failed age read: 503, and the pending sign-in stays. |
| Every path | **Password** (`identityService.login`): refused or unavailable answers before any second-factor challenge; region_required holds `via:'password'`.<br>**Second factor** (`accountSecurityService.verifyTwoFactorLogin`): decides again after the code is consumed; holds `via:'two_factor'`.<br>**OAuth, existing identity** (`authOnboardingService`): refused or unavailable redirects `?error=<code>`; region_required without 2FA holds `via:'oauth'` and redirects `?error=region_required`; with 2FA the challenge runs first and the second-factor step decides. |
| Login body | `loginSchema`: optional `region`, two letters, used only when the header is absent. |
| Contract | `contracts/signup-gates-contract.json` version `.4`: `stateGates_901.signIn` (the 428 fallback) and the new `signInClientWork` (§27.4). |

### 27.2 A (PS-ADMIN-API-054): truthful, correlated audit outcomes

| Part | What |
|---|---|
| Defect (iMac `reviewerAuditOutcomes`) | §23 wrote the required row BEFORE the change, under the completed action's name. A change that then failed, or failed part-way, left a record saying it happened, and a created account's record had no id, so the account was not findable by it. |
| Rule (`moderationArch/privilege/auditedChange.js`) | 1. A **required** `privileged_change_attempted` row (`payload.action` names the change). If it cannot be written, nothing changes: 503 `privilege_audit_unavailable`, as before.<br>2. The change runs as named steps.<br>3. **Success:** the completed row under the ORIGINAL action name, so every existing reader that filters by e.g. `account_suspended` now sees only completed changes. It carries the final target id (creation: the **new account's id**) and `completedSteps`.<br>4. **Failure:** a `privileged_change_failed` row with `completedSteps`, `failedStep` and the error code; the original error is rethrown.<br>All rows of one invocation share a `correlation_id` (the existing column; no migration, and `action_type` has no CHECK). |
| Result-recording failure | If the completed or failed row cannot be written, the error is logged, and the attempt stays **unresolved**, never completed: `unresolvedPrivilegedAttempts(events)` lists attempts with no correlated outcome. A change that succeeded still answers success and carries `auditCompletion:'unrecorded'`. Best-effort auditing is not restored anywhere. |
| Scope | All 12 actions: create, suspend, revoke, reactivate, demote, reset credentials and IP allowlist (`privilegeManagementService.js`); writes disabled, full lockdown, deactivate, mass session revoke and force suspend (`emergencyService.js`). Two-step actions name both steps, e.g. `suspend_account` then `invalidate_sessions`. A weak new password is still refused before any row. |

### 27.3 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/privilegedAuditRequired.test.mjs` | **45/45**. For every action:<br>- success: attempt, steps, completed row, one `correlation_id`;<br>- the first step fails: attempted + failed, no completed row;<br>- a partial failure: `completedSteps` and `failedStep` recorded;<br>- the attempt cannot be written: 503, nothing changed.<br>Plus: the result row fails after success (`auditCompletion:'unrecorded'`; the attempt reads unresolved); the failure row cannot be written (the original error still rethrown, attempt unresolved); creation's completed row carries `new-1`; a weak password is refused before any row. |
| `npx vitest run tests/signupStateGate.test.mjs` | **19/19**, 6 new:<br>- the decision rule;<br>- the REAL password login: 428, a pending sign-in and no `session.user`; then TN gives 403 and ends it, and NY completes it (200);<br>- the login body's `region`;<br>- the REAL OAuth callback: `?error=region_required`, then CA completes it;<br>- the REAL second-factor step: 428, then MS gives 403;<br>- authority: a `userId` in the body is ignored; expired gives 401, malformed 400.<br>Two §20 tests were updated for the new decision (two reads; the source order checks `signInRegionDecision`). |
| **Negative control** (both new files on `0f38d6b1`) | `signupStateGate`: **8 fail** (the 6 new and the 2 updated). `privilegedAuditRequired` cannot load (`auditedChange.js` does not exist there). On this tree: 64/64. |
| **Every iMac reviewer fixture on this tree** (`evidence/r2-review-2c34e54a/reviewer-fixtures-on-new-tree.txt`) | **f1d6e81c (this review):**<br>- `reviewerStateFallback`: 3/3 defect assertions now fail (no session for missing state, declared TN, existing OAuth);<br>- `reviewerAuditOutcomes`: 13/13 defect assertions now fail;<br>- `reviewerUploadStatus` 2/2 and `reviewerPushRenewal` 1/1 **pass** (acceptance of U and D);<br>- `reviewerPushSql.pgproof` (docker postgres:17) **2/2 pass**.<br>**62b9597a:** age races 2/2 pass (protection); upload status: 2 defect assertions fail; push renewal: the older renewal is fenced (null), so the defect precondition cannot be reached.<br>**b1546f84:** age races 0/2 defect assertions hold; sign-up recovery and push race: harness-level (old signatures), their adapted sequences pass. |
| Whole vitest suite | **3322 pass**, the same 7 inherited failures. |
| node:test for the changed services | 17 files, 75 tests. **Inherited** (identical on `0f38d6b1`): `confidence`, `mediaMechanicalMigration.contract`, `realtimeMechanicalFrontend.contract`, `realtimeSessionRevocation`, `settingsContract.contract`, `verseContainmentCoverage.contract`.<br>**Expected cross-territory:** `authOAuthContract` reports **1 of 88** checks failing on this tree alone: the new OAuth code `region_required` has no entry in `rora-frontend/src/main/utils/oauthErrorCopy.js`, which android owns. It passes on `0f38d6b1`. It clears when android ships the entry (§27.4), and the combined R must pass it. |

**Also:** `contracts/upload-status-contract.json`: the `discarded` example no longer shows a `renditionKey` that the response never carries (`verseResourceService.js` returns `media:{resourceId}` only). The example is documentation only, so the version is unchanged.

**Bindings:** refreshed `mainController.js`, `loginSchema.js`, `identityService.js`, `accountSecurityService.js` and `authOnboardingService.js`. android has no commit after `ec57baee` (applied in §26), so there is no new cumulative request. Combined view (this backend + android `ec57baee`): **349/349**. `activationAllowed=false`.

### 27.4 For the clients (android: the login fallback contract)

- **Password and second factor:** on 428 `region_required`, show a US-state picker and send `POST confirmPath {region}` with the same session cookie and CSRF token as the login. Then:
  - 200: a completed sign-in;
  - 403 `region_requires_adult`: the existing refusal copy;
  - 401 `region_confirmation_expired`: back to sign-in;
  - 400 `invalid_region`: fix the input;
  - 503: retry.
- **OAuth:** the landing `?error=region_required` needs an `oauthErrorCopy.js` entry whose action opens the same picker. The pending sign-in lives in the session cookie, so no token travels in the URL.
- A login body may carry `region` when the app already knows the state.
- Adults and non-US visitors never see this. Enforcement is production-only (`stateGatesEnforced`).

**Release:** no migration and no environment variable from this section. Release-2 entries are unchanged (migrations 05-11 as listed in §1.4, §4.3, §12, §16.6, §22 and §26).

## 28. Round 2: PS-SAFE-API-011 hold path, part 2 (the decision, release as the original write, notices, expiry, retention)

Published as **server-work** (task `server-fix-continue`, exec `server-mvu9rlaz-pl96c`). Base `fc6c3cf7` (§27). Contract: `contracts/held-text-contract.json` version `.2`. The iMac reviews it with the next server-source.

### 28.1 What changed

| Part | What |
|---|---|
| Release as the ORIGINAL write (`moderationArch/textSafety/heldTextRelease.js`) | The stored request (method, the path it was sent to, the body **as sent**, and only the `Idempotency-Key` and `X-Rora-Client` headers) is dispatched **as the sender** into the router that served it: `mainController` at `/rora/main`, or `verseController` at `/verses`, with the reader, Showcase and Channel Hub routers it mounts.<br>It first passes `emergencyMiddleware`, the one app-level gate with authority meaning (writes disabled, lockdown). Express then matches the route itself, so **every router-level gate** (Verse containment, telemetry, recipe gates) and **every route middleware** runs again:<br>- **`requireAuth` runs for real** against a fresh synthetic session holding only the sender's session user and no cached verdict, so the sender's CURRENT account decides: missing, banned, suspended, pending deletion, legal acceptance, age, eligibility hold;<br>- membership, blocks, the thread and the target are the handler's own checks;<br>- the rate limit is the sender's own;<br>- `validate` runs on the body exactly as sent (`validate.js` now keeps `RAW_BODY`, a Symbol, before replacing the body);<br>- the original operation id travels as it did, so a reliable route answers a repeat from its receipt.<br>Transport-only app middleware (origin lock, CORS, cookies, the session store, CSRF, the client-version gate) is not run: this request does not arrive over HTTP and creates no session. The session user comes from the new `identityService.loadSessionUserForId` (the same builder and missing-profile rule as sign-in; `establishSessionForUserId` now uses it). |
| The text gate (`textScreeningGate.js`) | It admits exactly the approved text (its digest) on exactly the approved surface for the release's own synthetic request (`HELD_TEXT_RELEASE`, an unregistered Symbol only the dispatcher sets). Any other text or surface gets 409 `held_text_mismatch`. No client request can carry the marker: the same text from the client is held again. |
| Outcomes (`heldTextService.releaseHeldText`) | - **2xx:** `released`.<br>- **A definite refusal** (3xx, or a 4xx other than 429): `release_failed`, with the route's code as `decision_detail`; nothing was written.<br>- **429 or 503:** back to `held`, nothing written; the moderator gets 503 `held_text_release_retry`.<br>- **An error, another 5xx, or no answer within 30 s:** stays `releasing`, **IN DOUBT**; the moderator gets 409 `held_text_release_in_doubt`. It is never refused, never expired and never decided automatically. Only a release may follow, after the 10-minute stale window, with the same operation id.<br>- **A `202 content_held` answer** is never counted as released (`held_again`).<br>The release also fails cleanly when the route or its gate no longer exists, or the sender's account is gone. |
| Claim and fence | A release claims the row (`held` → `releasing`, with `release_claimed_at` and `release_claimed_by`). A second release or a refusal meanwhile gets 409 `held_text_release_in_progress`; a claim older than 10 minutes can be taken over. Every write after the claim is fenced on the claim time, so a release that lost its claim records nothing (503 `held_text_outcome_unrecorded`). |
| Refuse | `held` → `refused`: nothing written, the text cleared. A second decision gets 409 `held_text_already_decided`. |
| The sender's notice | An inbox **`moderation_notice`** (the existing event type, so no vocabulary, CHECK, push or client registry change) from "Rora Moderation", once per item and outcome (key `held_text_<id>_<state>`).<br>- `action_payload.kind` is `held_text_released` or `held_text_refused`;<br>- `reason` is released, moderator, release_failed or expired;<br>- a released notice carries `navTarget` to the place; a refused one carries the guidelines path.<br>`notified_at` is set after the write; a notice that fails is re-sent by the job. The sender's read lists `releasing` items as held, and drops decided items. |
| `essential.held_texts` | Under the existing lease. The name matches the live guard `^essential\.[a-z_]{1,50}$`.<br>1. An item still `held` past `expires_at` (14 days) becomes `expired` (treated as refused): the text is cleared and the sender is told.<br>2. Notices not yet sent are sent.<br>3. Decision records past `retain_until` (1 year) are deleted.<br>A `releasing` item is never expired. There are no counts out, and any failure fails the run after trying the rest. |
| Portal | **Routes:**<br>- `GET /held-texts`: the queue, oldest first, with the text; the read is recorded first (`held_text_queue_read`, a count, never text), else 503; no-store;<br>- `POST /held-texts/:id/release` and `/refuse`.<br>**Capabilities:** `view_held_texts` and `decide_held_text`, admin and root (the queue shows DM text).<br>**Allowlist:** the three shapes only.<br>**Audit:** each decision is a correlated audit (`auditedChange`): attempted, then `held_text_release` or `held_text_refusal` with `outcome` (released, release_failed with its detail, refused), or a failed row with the code (retry, in doubt, conflict). The names are deliberately neutral, so a failed release never sits under a "released" label.<br>**Screen:** `rora-admin-portal/src/screens/HeldTextsScreen.jsx` (destination "Held text"): Release, Refuse, and "Retry release" for an in-doubt item; Refuse is hidden while one is running or in doubt. The served portal is the committed dist: the rebuild is a release-2 step. |
| 054 class, carried to my own route | The TAKE IT DOWN decision (§12) wrote `takedown_request_decided` BEFORE the change, the same class as #1270 A. It is now `auditedChange`: attempted, then decided only when recorded, else failed with the code (an invalid or closed decision included). |
| Migration 11, amended before any application | Production read-only (`evidence/catalog/r011-held-prereq.mjs` with results): `held_texts` is **absent** live, `inbox_events_valid_event_type` admits `moderation_notice`, and `inbox_events` has no `target_type` CHECK.<br>**Added:**<br>- state `releasing`;<br>- `release_claimed_at` and `release_claimed_by`;<br>- `decision_detail` (`^[a-z0-9_]{1,80}$`);<br>- `notified_at`.<br>**CHECKs**, each side a non-NULL boolean:<br>- the text exists only while `held`/`releasing`;<br>- decided ⇔ `decided_at` and `retain_until`;<br>- only `releasing` carries a claim;<br>- only a decided row can be notified.<br>**Indexes:** the queue (`held`, `releasing`), expiry and unnotified. |

**Release-2 entry (replaces §26's migration 11 line):**

| Migration | sha256 | Rollback sha256 | Sensitivity |
|---|---|---|---|
| 11 `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql` | `1c80be289f2bec629f9042e9fca5fb244c62373222ef9b7f9b4e67245c09005a` | `24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c` (unchanged) | **SENSITIVE (listed separately):** a new table holding users' undelivered text for moderator review, plus its decision records (1 year) |

- **Order:** apply before the backend deploy. Without the table, hold-tier text answers 503 (fail closed), the queue answers 503, and the job fails its run.
- **Also in release 2:** the `priv-portal-dist` rebuild, now with the Held text screen. `check_go` refuses the build inside relay turns, so it runs in the owner-granted session from reviewed source. There is no environment variable.

### 28.2 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/heldTextRelease.test.mjs` | **24/24**. The REAL gate and term lists, `validate`, `requireAuth` with its REAL session guard, the REAL emergency middleware, the REAL store and dispatcher, in a production-shaped router at `/rora/main`:<br>- kept as sent: the raw body (`threadId:"2"`), path, route and only the operation header;<br>- **released:** the handler runs once as user 30 with the session user, the body validated as sent (`threadId: 2`) and the same operation id; the row keeps no text, carries decided_by, released and a 365-day retention; one notice (kind, nav, key);<br>- the same text from the client is held again;<br>- an edit is released with its params;<br>- **the sender's current state decides** (7 cases): banned, suspended, pending deletion, legal, eligibility hold, a router-level gate (containment-like), the handler's own refusal. Each gives release_failed with the route's code; nothing is written (the handler is reached only in the last case); the sender is told "can't be sent";<br>- deleted sender; changed stored text (409 mismatch); a vanished route;<br>- **retry:** 429 and writes disabled (the REAL emergency middleware) go back to held, with no notice, and a later release succeeds;<br>- **in doubt** (raises, 500, timeout): stays releasing with its text; a second release or a refusal gets 409; the queue flags it after 10 minutes; the expiry job never decides it; the takeover releases it with the same operation id;<br>- **fencing:** a lost claim records nothing;<br>- the classification table, including `held_again`;<br>- refuse, and a second decision (409);<br>- the sender's read across releasing;<br>- the job: expiry, a not-due item untouched, the 1-year purge, no counts out; a failed notice is sent by the next run, exactly once. |
| **Negative control** (the release admission removed from the gate, in a scratch copy) | **8 fail**: every release is held again (`held_again`), so the admission is what releases. |
| `npx vitest run tests/heldTextPortal.test.mjs` | **11/11**. The REAL privilege router (CSRF as in production), the REAL store, the REAL `auditedChange`:<br>- access: admin and root only; mod gets 403 with nothing changed; the allowlist admits exactly 3 shapes;<br>- the queue read is recorded as a count and never text; no-store; an unrecordable read shows nothing (503);<br>- release → attempted (the row still held at audit time), then `held_text_release` outcome released (released at audit time), with one correlation id;<br>- release refused by the route → completed with outcome release_failed and the code;<br>- retry and in doubt → attempted + failed with the code, no completed row, and the row held or releasing;<br>- refuse, then refuse again → attempted + failed 409;<br>- the attempt unrecordable → 503, no claim, no notice;<br>- the completion unrecordable → `auditCompletion: unrecorded`, the attempt unresolved;<br>- a malformed id → 404 before any audit. |
| `npx vitest run tests/heldTextRoutes.test.mjs` | **6/6**, on the REAL `mainController` and `verseController`:<br>- `routes.js` mounts them at the release mounts;<br>- the walk finds **32** gated routes, exactly as many as the five route files declare, each (method, path) once per mount;<br>- every contract surface has one;<br>- **a release dispatched into the real routers** (main comment, Verse DM, reader comment) passes their real router-level middleware and reaches the real `requireAuth`, which refuses an account that no longer exists (401 `session_user_missing`): nothing written. |
| `node tests/heldTexts.pgproof.mjs` (docker postgres:17; receipt `evidence/r2-011-hold/heldTexts.pgproof.json`) | **11/11**. The original 8, plus:<br>- the amended shapes: releasing without a claim or text, held with a claim, notified while undecided, a bad detail, releasing with a decision are all refused (23514);<br>- **D-066, the REAL decision path through service_role:** the claim, the fence on the claim time (timestamptz equality round-trips), released / refused / release_failed rows valid against every CHECK, the notice marker, in doubt kept with its text, 409 inside the window, the takeover after it;<br>- **the job in real SQL:** expiry CHECK-valid, a releasing item untouched, a record past its year deleted. |
| `tests/takedownRequests.test.mjs` | **15/15**. The decision test now asserts the correlated trail: a refused decision (no note) is attempted + failed with no "decided" row; the decided row comes after the change, with the attempt's correlation id; a closed notice is attempted + failed 409. |
| Whole vitest suite | **3363 pass**, the same 7 inherited failures. |
| node:test (files importing the changed modules) | 35 files. The 15 failing files fail identically on `fc6c3cf7`. `realtimeSessionRevocation` is flaky on both trees (11/12 or 12/12 across 3 runs each). `authOAuthContract` 87/88, as §27 says (android's `region_required` copy). |

**Bindings:**
- Refreshed `privilegePolicyGate.js`, `privilegeRouter.js`, `accountLifecycleScheduler.js` and `identityService.js`.
- android's head `6207a371` (held comments) changes no bound file and carries no binding request; per the cadence, its cumulative request comes with its candidate.
- Combined view (this backend + android `ec57baee`, or `6207a371`): **349/349**. `activationAllowed=false`.

### 28.3 For the clients

- **No new inbox event type.** A decision reaches the sender as a `moderation_notice`, which already renders as "Rora Moderation" with its message.
- **Optional (android):** navigate a released notice via `action_payload.target` / `navTarget`, and link `guidelinesPath` on a refused one. When `GET /held-text` no longer lists an item, drop it from the local held view.
- The privacy text must say that a held text, DM text included, is visible to the reviewing moderator (D8, carried).

### 28.4 Limits

- **In doubt on a non-reliable route.** Verse DM send, Verse chat send, Verse post comments, `/messages/look-into/send` and `/messages/verse-reply` have no operation receipt. A release that raised after its write and is then retried can write twice, as a client's own retry of those routes can today. Reliable routes, and every edit or profile write (idempotent), cannot.
- An in-doubt item keeps its text until a moderator retries the release. It is listed in the queue as "release did not finish".
- A real-handler replay per surface is proven at device/install level in release 2. Here: every route found on the real routers, real router-level middleware and real `requireAuth` reached, and the full mechanics on a production-shaped router.
- **Next (Round 2):** the 904 shape (owner decision on parent verification), 025 (`check_go`), 034, 048, 055/021 and 036.

## 29. Review fixes for the iMac's #1278 (changes-required on `fc6c3cf7`): PS-SAFE-API-011 H1-H4

Published as **server-source** (task `server-address-review`, exec `server-mvuaw257-0j8sn`). The delta from `fc6c3cf7` also carries server-work §28 (`91676c46`, hold path part 2: decision, release, notices, expiry, retention), which the iMac has not reviewed yet. **Accepted and carried:**
- 901 S and 054 A (#1278);
- 011 term-list mechanics;
- 903 D, 717 U, 031 A/C/B, 902, the origin/country/version mechanisms, hardening, migration 10.

**Migration 11 amended again** (still unapplied live; release 2).

### 29.1 The corrections

| Finding | Correction |
|---|---|
| **H1** a held operation was not resolved before screening or delivery | **Status-first, in the operation's own namespace.** The gate now resolves, in order:<br>1. the committed normal receipt (unchanged, 011-B);<br>2. a **held record of the same operation**, before any screening, whatever this request's text now is (ordinary, empty, or allowed by a newer list);<br>3. only then screens.<br>**Namespace (`operation_scope`):** the namespace of the write it stands for, i.e. `client_operation:<kind>` for the Idempotency-Key kinds (main_message, main_comment, main_comment_edit, profile_verse_comment(_edit)), `verse_dm_operation` for the staged Look Into `:operationId`, `channel_hub:<verseId>` for the actionKey per Verse, else the route. Unique per (user, scope, key).<br>**Binding:** a keyed fingerprint (`request_hash`, the reliable layer's verifier) over the canonical surface, method, route, params, body and allowed query.<br>**Answers:**<br>- the same request: held or releasing → 202, the same held id; released → 200 `held_text_released` (`committed:true`); refused, release_failed or expired → 422 `content_refused` with `state`;<br>- a different request → **409 `idempotency_conflict`** (the reliable layer's code and copy) with the held id.<br>**Concurrent attempts:** concurrent holds of one request share one record. A normal write that commits while the hold is being stored is detected by a second receipt probe after the insert: the held copy is closed (`release_failed`/`operation_committed`, both timestamps, no notice) and the request is answered from the receipt.<br>The held record is read through the same database handle as the route's receipt probe. |
| **H2** staged images accepted into a text-only hold | `holdBlocker`: media in **any** supported form is never held. That covers uploaded files, `stagedAttachments` (send-staged and the staged Look Into operation, which declares its slots in the body), `attachments` (Main DM, Channel Hub), `gif`, `mediaUrl` and `media`, checked on both the validated and the as-sent body. Such a request is refused 422 `content_refused` with **`reason: hold_with_attachments`**; nothing is stored, and the draft keeps its media and staged uploads (their own expiry and cleanup apply). |
| **H3** lost target and context | **A route table** (`HELD_ROUTES`), keyed by surface, method and router path, covers exactly the 32 gated routes; the real routers are walked and compared as sets. Each entry gives:<br>- **target**, the identity the write acts on: an edit names its message or comment (`verse_chat_message:77`, `verse_comment:88`, `main_comment`, `verse_card_comment`, `reader_comment`, `showcase_comment`, `main_message`, `verse_dm_message`); a create names its thread, post, work, channel or profile; a Verse profile is its id or `predefined:<verseType>`;<br>- **context**: the Verse id/type picked as `verseRuntimeContext` does (params, query, body, meta), plus thread, post, work, comment, message, lane and reply identities.<br>The stored request keeps **only the runtime's query fields** (`verseType`, `verseId`), and the release replays them. No other query value, header (beyond `Idempotency-Key` and `X-Rora-Client`), cookie or credential is stored. The submit answer and the sender's read carry `target` and `context`.<br>Route-specific rules: a profile save holds **only the bio**, since the form always resends the image URLs and a release must never restore older images; a full settings replacement (`PUT /verses/settings`) is refused (`hold_full_replace`); a settings patch with anything besides profile text is refused (`hold_with_other_changes`); an unmapped gated route is never held. |
| **H4** half-populated decision records | `held_texts_decided_shape` states both cases explicitly: undecided ⇔ both timestamps NULL; decided ⇔ both present. All four NULL combinations were proved per state class.<br>Also: `created_at` and `expires_at` now take **one** clock reading (`now()`, `now() + interval '14 days'`), so the reviewer's expiry check gives drift **0** in a daylight-saving zone (America/Chicago across 1 November). |
| Also (same root as H1) | `text_digest` is now a **keyed** verifier (`held-text`, per account and surface), like `request_hash`. A plain hash of short private text kept for a year in the decision record could be reversed by a dictionary, the reason the reliable layer keys its fingerprints. The release admission compares the keyed digest. The CHECKs require the verifier format. |

**Release-2 entry (replaces §28's migration 11 line):**

| Migration | sha256 | Rollback sha256 | Sensitivity |
|---|---|---|---|
| 11 `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql` | `79a5a4252e04c3772447718d4f93ea65fa178763031713aa1f1a8afca08109d6` | `24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c` (unchanged) | **SENSITIVE (listed separately):** users' undelivered text for moderator review, plus its decision records (1 year) |

The keyed digests use the existing `RORA_VERIFIER_KEY_*` keyring that the reliable layer already requires live. There is no new variable; without the key, a hold fails closed (503).

### 29.2 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/heldTextIdentity.test.mjs` (new) | **25/25**. The REAL gate, term lists, receipt probes and store; the receipt-first unique index modelled.<br>**H1:**<br>- changed text and thread → 409 with the original held id, one row;<br>- the exact request after a list change → 202, the same id, no write;<br>- ordinary or empty text → 409, and a new operation id writes;<br>- namespaces: create vs edit kinds, Channel Hub per Verse (a different body in the same Verse → 409), different accounts;<br>- concurrent holds → one row, one id;<br>- a committed receipt still answers first;<br>- a normal commit racing the hold → the held copy closed (`operation_committed`, both timestamps, notified) and the receipt answers;<br>- decided outcomes (refused, release_failed, expired → 422; released → 200);<br>- an unreadable held record → 503.<br>**H2:** staged attachments, message attachments, a GIF, the staged Look Into, Channel Hub attachments and a chat media URL → 422 `hold_with_attachments`, nothing stored; the reviewer's unit form; profile save bio-only; settings rules; unmapped route.<br>**H3:** the chat edit target and context; the comment edit's query context in the row and the read; only runtime query fields kept (a query token and an Authorization header are not stored); predefined vs self-created profile targets. |
| `heldTextHold` / `heldTextRelease` / `heldTextPortal` / `heldTextRoutes` | **7/7, 25/25, 11/11, 7/7**. The release now also proves the stored query is replayed (`verseType`, `verseId` only). `heldTextRoutes` adds the set equality of `HELD_ROUTES` with the 32 gated routes on the real routers. |
| `node tests/heldTexts.pgproof.mjs` (docker postgres:17, runtime session America/Chicago; receipt `evidence/r2-011-hold/heldTexts.pgproof.json`) | **13/13**:<br>- receipt-first in real SQL: the same request resolves to the same id; a different one gets 409 `idempotency_conflict`; one row; scope `route:main_dm POST /messages/send`;<br>- **H4:** decided rows accept only both timestamps, held rows only neither (4 combinations each);<br>- **the reviewer's expiry check:** drift exactly 0;<br>- the rest as §28 (the decision path through service_role, the job in real SQL, CHECKs, grants, cascade, rollback). |
| `tests/mainBatch4StagedLookIntoMessage.test.mjs` | **20/20** (17 had failed closed with 503) after its database double answers the gate's new held-record read (no held record) through the same handle. Its MAIN-B4 assertions are unchanged. |
| **Every iMac reviewer fixture on this tree** (`evidence/r2-review-fc6c3cf7/reviewer-fixtures-on-new-tree.txt`) | **e5a5b03b:**<br>- `reviewerHeldBoundaries` **7/7 defect assertions now fail, each for the behavioural reason** (409, 202 held receipt, 409, holdable false, `verse_chat_message:77`, query stored, `predefined:aesthetic`);<br>- `reviewerHeldSql` is harness-level (its raw INSERT omits the new NOT NULL `operation_scope`); the **adapted copy** (only the new columns added) shows **both H4 inserts refused by `held_texts_decided_shape`** and the store/read accepted with drift 0;<br>- `reviewerAuditOutcomes` **13/13** and `reviewerStateFallback` **3/3** pass (acceptance).<br>**f1d6e81c, 62b9597a, b1546f84:** as in §27 (defects absent, acceptances pass, the same two harness-level files). |
| Whole vitest suite | **3390 pass**, the same 7 inherited failures. |

**Bindings:** no bound file changed. android's cumulative request at `7edbe7bc` (`android/legal-binding-request.json`, 9 files) already matches every entry. Combined view (this backend + android `7edbe7bc`): **349/349**. `activationAllowed=false`.

### 29.3 For android (held-text contract `.3`)

- **Retries** of a held operation answer status-first:
  - 202 `content_held` (the same held id) for the same request;
  - 409 `idempotency_conflict` (with `heldId`) for any changed request: recover the held item, then send under a NEW operation id;
  - 200 `held_text_released` (`committed:true`);
  - 422 `content_refused` with `state` once decided.
- **Media:** a hold-tier draft with media (files, staged attachments, GIF, attachments) gets 422 `content_refused` with `reason: hold_with_attachments`. Keep the draft and its media; do not treat it as held.
- **Where to render:** the submit answer and `GET /held-text` carry `target` and `context`.
- **Profile save:** holds only the bio.
- **Verse settings:** PUT is refused (`hold_full_replace`); a PATCH with non-profile changes is refused (`hold_with_other_changes`).

## 30. PS-SAFE-API-011 held-text contract `.4`: android's #1275/#1281 answers (operation GET and cancel, lost and unkeyed edits, native edit correlation, mixed profile saves)

Published as **server-source** (task `server-fix-continue`, exec `server-mvubd20m-gwrsj`). Base `cdfc2419` (§29, under the iMac's review). Coordinator directive: settle the client contract in the H1-H4 source and answer android's open questions, so one contract serves both clients and the iMac. **The delta from `cdfc2419` is small and covers only these answers.**

### 30.1 What changed

| Question | Answer (implemented) |
|---|---|
| **#1281: held results through `GET /rora/main/actions/main_message/:id`** | `operationService.getOperationResult`: the committed receipt answers first, then the tombstone, both unchanged. An operation that was **held** then answers from its held record, exactly as a retry of the same request would:<br>- **202** `content_held` (`held:true`, `state:'held'`, operationId, heldId, kind, target, context, heldFields, notApplied, createdAt, expiresAt);<br>- **422** `content_refused` with `state` (refused, release_failed, expired);<br>- **404** `operation_cancelled` (withdrawn);<br>- **410** `operation_committed_unavailable` (released, receipt gone).<br>This covers every reliable kind (main_message, main_comment(_edit), profile_verse_comment(_edit)). |
| **#1281: cancellation, including decision and expiry** | `cancelOperationRequest`: a committed receipt answers first, unchanged (the real result, never recalled).<br>- A **held operation of any reliable kind is withdrawn** (nothing was written): 200 `{state:'cancelled', held:false, heldId, operationId}`.<br>- `main_message` is also tombstoned through the existing `cancel_client_operation_v1`, so the operation can never commit later (the database's second fence; the held record already refuses every later request of that operation at the gate).<br>- A release in progress: 409 `held_text_release_in_progress`.<br>- Already decided: the status above.<br>- Never held and not cancellable: 400 `operation_cancel_unsupported`, unchanged.<br>After a release the route's own receipt answers (200 committed); a refusal, failed release or expiry answers 422 with `state`; the inbox notice says which. |
| Other namespaces (staged Look Into, Channel Hub, route keys, unkeyed) | `GET /rora/main/held-text/:heldId` returns the caller's own record in any state: the text only while held, the route's code for `release_failed`, and 404 for anyone else's. `POST /rora/main/held-text/:heldId/withdraw` (CSRF as every write; rate-limited) answers 200 cancelled, 409 in progress or already decided (with `state`), or 404. `GET /rora/main/held-text?operationId=<uuid>` filters the own list by operation. |
| **#1281 / #1275: a lost unkeyed edit; native edit correlation** | **Keyed (recommended):** every gated edit may send `Idempotency-Key`. Native Reader/Showcase, Verse DM/chat, Verse post comment and profile edits are bound in their route's namespace (§29 H1). A lost 202 is recovered by retrying the same request with the same key: the same 202 and heldId, or, if the edit had been applied normally, the same edit re-applied (idempotent). `?operationId=` also finds it, and a changed edit under the key is a 409.<br>**Unkeyed:** each request is its own record, correlated by `targetType`/`targetId` (the edited comment or message), `kind:'edit'` and its exact text, newest first.<br>An edit's target is always the edited item (`reader_comment:<commentId>`, `showcase_comment`, `verse_comment`, `main_comment`, `verse_card_comment`, `main_message`, `verse_dm_message`, `verse_chat_message`); context carries its parents. |
| **#1281: mixed profile saves** | **A held save is one unit:** nothing applies now; on release every field in **`heldFields`** applies together; fields in **`notApplied`** are never applied by the release. Both lists are in the submit answer, the list, the item and the operation status.<br>- Main profile: `heldFields ['bio']`; `notApplied` lists the image URL fields carried with a value; an uploaded image is refused (`hold_with_attachments`).<br>- Reader profile: every text field present.<br>- Verse settings: PATCH only with profile text (else `hold_with_other_changes`), PUT refused (`hold_full_replace`), `/settings/path` one path. |
| Migration 11 (still unapplied) | A new state **`withdrawn`** (decided: text cleared, both timestamps, `decision_detail='sender_withdrawn'`, `notified_at` set because no notice is owed). The unnotified index includes it. |

**Release-2 entry (replaces §29's migration 11 line):** 11 `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql`, sha256 `ee4399e0ee739bacafb17b198013629776c29656e05d320aa05bfb3bff8efe07`, rollback `24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c` (unchanged). **SENSITIVE** (listed separately).

### 30.2 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/heldTextOperations.test.mjs` (new) | **10/10**. The REAL gate, store, operation service and handlers:<br>- **status:** `GET /actions/main_message/:id` gives 202 held (heldId, target, heldFields), then 422 / 410 / 404 for refused / released / withdrawn, and 404 when never held; another account sees `operation_not_found`; a committed receipt answers first (410 committed, no heldId) even with a held record present;<br>- **cancel:** a held message is withdrawn (text cleared, both timestamps, notified) and tombstoned exactly once through `cancel_client_operation_v1`; a retry of it then answers 404 `operation_cancelled` and is never written; a held comment is withdrawable (no tombstone kind); a release in progress gets 409; never held gives the unchanged 400;<br>- **own item:** any state, text only while held, the `release_failed` reason; others get 404;<br>- **withdraw:** cancelled, again gives 409 with state cancelled; others get 404; the list is empty;<br>- **native edit with a key:** the reader edit target, context and same-key retry give the same heldId; `?operationId` finds it; a changed edit gets 409;<br>- **unkeyed edits:** two records, correlated by target and text;<br>- **mixed profiles:** Main `heldFields ['bio']`, `notApplied ['pfpUrl']`, stored bio only; the Reader profile holds both fields together. |
| `node tests/heldTexts.pgproof.mjs` (docker postgres:17, America/Chicago) | **14/14**: the §29 13, plus **withdrawal in real SQL** through service_role (operation status 202 with heldFields; withdrawn CHECK-valid, cleared, decided, retained, notified, `sender_withdrawn`; the status reads cancelled; a second withdrawal gets 409). |
| Touched suites | `heldTextIdentity` 25/25, `heldTextHold` 7/7, `heldTextRelease` 25/25, `heldTextPortal` 11/11, `heldTextRoutes` 7/7, `msgMediaSafetySend` 48/48, `feedBatch2CommentRecovery` 9/9, `mainBatch4StagedLookIntoMessage` 20/20. |
| Doubles adjusted | `feedBatch2CommentRecovery` mocked the whole database (`{}`); it now also mocks the held store (never held). `msgMediaSafetySend`'s generic double answers `maybeSingle` with an array: the held reads now treat anything but one row object as no record (`oneRow`), which is more robust anyway. |
| Whole vitest suite | **3400 pass**, the same 7 inherited failures. |
| node:test (files importing `mainController`, `operationService` or the held store) | 19 files. The 8 failing files fail identically on `cdfc2419`. `authOAuthContract` 87/88 is android's `region_required` copy. |

**Bindings:**
- Refreshed `mainController.js`. android's cumulative request at `7edbe7bc` still matches every entry.
- Combined view (this backend + android `7edbe7bc`): **349/349**. `activationAllowed=false`.

## 31. Review fixes for the iMac's #1289 (on `cdfc2419`) and #1293 (on `f8835044`): PS-SAFE-API-011 R1-R4, held-text contract `.5`

Published as **server-source** (task `server-address-review`, exec `server-mvud1p7d-6xiuj`, input #1293). Base `f8835044`. The two reviews are corrected together, as classes, as the iMac asked: #1289's R1-R4 plus #1293's cancellation, native final-status lookup and field-receipt cases. Accepted subsets are kept unchanged: the Main operation GET; H1 admission identity; H2 media refusal; H3 route table; H4 timestamps; 054; the portal gates; original-route authorization. android's #1291 questions are answered in the same contract.

### 31.1 What changed

| Request | Correction (implemented) |
|---|---|
| **R1: a 503 can mean a committed write** | **Typed outcomes.** `heldTextRelease.classifyAnswer` retries only an answer typed as given before any write (`PRE_WRITE_RETRY_CODES`):<br>- the rate limiter's code-less 429;<br>- 503 `account_status_unavailable`, `internal_auth_unavailable`, `platform_lockdown`, `writes_disabled`, `database_unavailable`, `text_screening_unavailable`, `reliable_operation_unavailable`.<br>Everything else is **in doubt**: a 503 `outcome_unknown`, any other 5xx, a coded 429, an error, no answer.<br>An in-doubt attempt sets `release_in_doubt_at`. Migration 11 CHECK `held_texts_in_doubt_shape` makes the database refuse it on `held`, `refused` and `expired`, so an in-doubt row can never return to `held`. Refusal, withdrawal-as-unwritten and expiry act only on `held`.<br>**Portal:** a decision's error survives the reload (separate load error). The copy states in doubt (replayable or not), retry, unrecorded and committed outcomes, and the notice state (`sent`, `pending`, `none`). The screen no longer says "Nobody else has seen it" for an in-doubt item. `privilegeRouter` returns `replayable` with the in-doubt error. |
| **R1 (#1293): truthful cancellation** | **One function, `cancelHeldWrite`,** used by both `POST /held-text/:heldId/withdraw` and `POST /actions/:kind/:id/cancel`. It gives one outcome across the receipt, the fence and the held record:<br>- **Fenced kinds** (`main_message`, `main_comment`, including native Reader/Showcase discussion creates, which take the same lock and tombstone check in `create_recipe_comment_reliable_v1`): the fence (`cancel_client_operation_v1`) runs **first**.<br>&nbsp;&nbsp;- `committed` → the answer is committed (`{state:'committed', committed:true}`, plus `result` on the reliable cancel); a still-held copy is closed as `operation_committed` with no notice.<br>&nbsp;&nbsp;- `cancelled` → withdrawn. While a release runs, that release's write is refused by the guard and recorded as the sender's withdrawal (no notice). An idle in-doubt release is closed as withdrawn at once.<br>&nbsp;&nbsp;- No answer → **503, nothing claimed**. The retry converges: the fence is idempotent, and a tombstone written before a lost answer reads `cancelled`.<br>- **Other kinds:** a committed receipt answers committed first. The held row's own `held → withdrawn` transition is the fence, because a release must claim `held → releasing` first and a held row never had a possibly-writing attempt. A release running or in doubt gives **409** (no proof of no write).<br>- On the reliable cancel's committed path, a held copy of the committed operation is also closed (`supersedeHeldOperation`). |
| **R2: durable reconciliation** | **Any takeover of a `releasing` row is a reconciliation:** an idle in-doubt row at once, a stale claim (crash) after 10 minutes. It is fenced on the claim it read, so exactly one worker wins. It asks the durable record first and never infers "nothing written" from a later refusal:<br>- the sender's tombstone (reason `client_cancelled`) → `withdrawn`;<br>- a receipt → `released`, with **no second write**;<br>- **no receipt namespace** (every `route:` scope and every unkeyed request) → **no replay**: 409 `held_text_release_in_doubt` / `no_durable_receipt`;<br>- a receipt namespace without the receipt → replay with the **same key** (the receipt makes it at most one write). If not released, the receipt is read again; a refused fenced kind is fenced (reason `held_release_failed`: `committed` → released, `cancelled` → `release_failed`); anything else stays in doubt.<br>**Expiry** (`essential.held_texts`) closes an in-doubt or stale release past its 14 days from the same record, without a write: withdrawn, released, fenced `release_failed` (`release_not_completed`), or the new decided state **`unresolved`** (`outcome_unknown`; text cleared; notice `held_text_unresolved`: "couldn't confirm it was sent, check before sending again").<br>**Refusal and expiry of a held keyed row** whose operation committed by the sender's own write (the gate's supersede race) close it as `operation_committed` first. A refusal then answers 409 `held_text_operation_committed`.<br>**Contract `.5` corrects `.4`'s advice:** a normally applied native edit (no receipt kind) has no durable result, so resending is not safe after an intervening edit. Read the item first. |
| **R3: native final lookup** | `GET /rora/main/held-text/operation?scope=&operationId=`: exact and **namespace-bound** (the unique `(user, scope, key)`), any state, no resubmission. `GET /held-text?operationId=` now includes every state. Every answer carries `operation: {scope, id}`. Contract `.5` publishes **`operationScopes`**, all 32 gated routes' namespaces, pinned against the real routers by `heldTextRoutes.test.mjs`. |
| **R3: field receipts** | One `held_fields` column feeds every answer (the first 202, a retry, the item, the operation lookup, GET /actions, the decided retry and the notice). Before this fix, `heldBody`/`heldResponse` read different shapes. `fieldReceipt` works on the **stored** body and counts key presence, so deliberate clears (`''`, `[]`) are held fields and every unkept sent key is `notApplied` whatever its value. The Reader profile save keeps displayName/bio/links exactly as sent; an `avatar` is never held (`notApplied`), like the Main profile images. |
| **R4: decided context** | `target_context` and `held_fields` are columns kept with the decision record; only `request` is cleared. Decided retries, reads and notices name the place. `notifySender` adds `context` and the field receipt to `actionPayload`, and `context` to a released or unresolved `navTarget`. Delayed notices are covered (maintenance re-sends from the record). |
| **android #1291** | **Unkeyed status:** not exact by construction; find it by target or context list, or send an Idempotency-Key, which every gated route accepts.<br>**Cancel correlation:** by heldId or by operation, with one outcome set.<br>**Reads:** context-key filters (`threadId`, `verseId`, `postId`, ... exact on `target_context`), `states=all`, `limit` 1-100, and cursor pagination. A page never splits one instant, and `nextCursor` is null when complete. |
| Migration 11 (still unapplied anywhere) | Adds `target_context`/`held_fields` (NOT NULL objects, 4 KB) and `release_in_doubt_at` (CHECK above), state `unresolved`, the unnotified index including `unresolved`, and index `held_texts_releasing`. sha256 `c3880cc33e2354fd35a05f3f3eb2a690109065ff3b8c3775c18a19604b96c4dd`; rollback unchanged `24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c`. |
| `operationIdentity.cancelOperation` | Optional `reason` passed as `p_reason` (the function's own parameter). The client cancel keeps the default `client_cancelled`, so existing call arguments are unchanged. |

**Release-2 entry (replaces §30's migration 11 line):** 11 `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql`, sha256 `c3880cc3…96c4dd`, rollback `24cf33f1…40ed2c`. **SENSITIVE** (private undelivered text, moderation and retention; listed separately). The absent-table prerequisite still applies: `CREATE TABLE IF NOT EXISTS` would not upgrade an older table, and no version has been applied live. The live catalog read, D-066 runtime read and rollback check run at the owner-granted release.

### 31.2 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/heldTextReconcile.test.mjs` (new, 24 tests) | **24/24.** The REAL gate, store, dispatcher, requireAuth, operation service and handlers run against a synthetic writer that models the receipt trigger, the insert guard and `cancel_client_operation_v1` from its SQL.<br>**R1:** the classifier table; commit + 503 `outcome_unknown` → in doubt, refuse 409, the sender's cancel answers **committed**, expiry closes **released**, one write; release-again reads the receipt, with no second dispatch.<br>**#1293 cancel:** commit during cancel (fence `committed`) → committed + copy closed + GET committed; commit before cancel → the same; lost fence response (before and after the tombstone) → 503, record held, the retry converges; the direct withdrawal honours `committed` and refuses on a fence error; cancel during a running release → the fence wins and the release records withdrawn (no write, no notice); an idle in-doubt cancel → withdrawn at once; a receiptless release in doubt → 409.<br>**R2:** an unkeyed edit in doubt is never replayed over a later edit, then closes **unresolved** with a context-bearing notice; a later legal denial with an earlier commit → released; no commit + denial → `release_failed` only after the fence (tombstone `held_release_failed`, later write refused); a receiptless create → no duplicate; a crash after commit → 409 while fresh, then a stale takeover → released with one write, and receiptless → unresolved; concurrent stale workers → exactly one wins; a late handler answer records nothing; a held keyed copy committed elsewhere → never refused or expired as unsent.<br>**R3:** the lost native 202 → the exact lookup finds **refused** (wrong scope 404, another account 404, missing scope 400, no POST); the profile field receipt is equal first, on retry, on read, decided and in the notice; clears are applied and reported, avatar notApplied; context filter and cursor chain are complete, ties included.<br>**R4:** a Verse chat edit with query-only context keeps target and context through release, retry and notice; overlapping ids (Main 77 and Verse chat 77) stay distinct through refusal and a delayed notice. |
| Negative control (`evidence/r2-review-f8835044/negative-control-f8835044.txt`) | The same file on exact `f8835044`: **23 fail, 1 pass**. The pass is the concurrent stale takeover, a property the base already had. |
| `node tests/heldTexts.pgproof.mjs` (docker postgres:17, America/Chicago; receipt `evidence/r2-011-hold/heldTexts.pgproof.json`) | **17/17.** The disposable database now also has `client_operation_receipts`, a minimal `main_messages`, the **REAL migration 10** (tombstones, `cancel_client_operation_v1`, the insert guard, `record_client_operation_v1`) and the receipt trigger. New steps:<br>- **CHECKs:** in-doubt is refused on held, refused and expired, and allowed on releasing, released, release_failed, unresolved and withdrawn; context and field-receipt shape, size and NOT NULL;<br>- **R1/R2 through service_role:** a real commit and its receipt in one statement, then an in-doubt answer → refuse 409 → `cancelHeldWrite` with the real fence → `committed` → reconciliation → released with **0** dispatches and one message; no write + refused replay → `release_failed` with tombstone `held_release_failed` and a later real insert refused **RMS10**; a held cancel → withdrawn and a later insert refused RMS10;<br>- **R3/R4:** context and fields survive refusal, the exact lookup finds the decided row, the context filter and cursor chain run through real SQL (`@>`, `<`, `=` on the database's own timestamp text).<br>Updated steps: a receiptless in-doubt row is not replayed (0 dispatches) and not refused; maintenance closes a stale receiptless release **unresolved**; withdrawal uses the real fence (tombstone `client_cancelled`). |
| iMac reviewer fixtures on this tree (`evidence/r2-review-f8835044/reviewer-fixtures-on-new-tree.txt`, `reviewer-r2-detail.txt`) | `reviewerHeldRelease` (#1289) **5/5** and `reviewerHeldOperations` (#1293) **5/5** defect assertions **no longer hold**. Each fails at its defect line:<br>- 503 is now in doubt, not retry;<br>- the unkeyed replay and the later-denial `release_failed` both stop at in doubt;<br>- GET answers 202 held, not 404;<br>- decided context is kept, not `{}`;<br>- the retry fields are equal;<br>- the operationId read lists the refused item;<br>- clears are counted;<br>- both cancellations answer committed. |
| Touched suites | `heldTextOperations` 10/10 (3 assertions moved to `.5`: `held:false` on withdraw; Main `notApplied` lists every unkept field; `main_comment` cancels through its fence), `heldTextRelease` 25/25 (the in-doubt case now reconciles and replays the same key), `heldTextRoutes` 8/8 (+ the scope-table pin), `heldTextIdentity` 25/25, `heldTextHold` 7/7, `heldTextPortal` 11/11, `feedBatch2CommentRecovery` 9/9 (its held-store stub gains `supersedeHeldOperation`), `mainBatch4StagedLookIntoMessage` 20/20, `msgMediaSafetySend` 48/48. |
| Whole vitest suite | **3424 pass**, the same 7 inherited failures: `essentialScheduler`, `privacyResponse`, `privilegeStress` ×2, `runtimeControlsRealtime` ×2, `verseB6CommandPanelOps`. The 60 failing files are the `node:test` files vitest cannot load (inherited). |
| node:test importing the changed modules | `appleOAuthFlow` 13/13, `chatAttachmentLimits` 31/31, `realtimeSessionRevocation` 12/12 (11/12 on the extracted `f8835044` base: the known inherited one). The pgproofs that only import `mainController` through `messagesProofApp` were not rerun: that file gained one GET route and its import. |
| Portal | `HeldTextsScreen.jsx` parses as JSX (an in-memory esbuild transform, no output). The `priv-portal-dist` rebuild remains a release-2 step for the owner-granted session (`check_go` refuses `admin-portal-build` in relay turns). |

**Bindings:**
- Refreshed `privilegeRouter.js` (`11e2190b…`) and `mainController.js` (`0322ccb2…`).
- Combined view (this tree + android head `22dafa0d` client files): **346/349**. The 3 mismatches are exactly android's pending `Auth.jsx`, `Login.jsx` and `oauthErrorCopy.js`, which arrive with its cumulative candidate request under the cadence directive (#1291 sent no intermediate request).
- `activationAllowed=false`.

### 31.3 Not changed, and limits

- Release semantics for a **first** attempt's definite 3xx/4xx (`release_failed`) are unchanged; the iMac accepted them for a first release. Only a refusal **after** an in-doubt attempt now needs durable proof.
- The receipt namespaces' "same transaction" property is read from their SQL: the receipt triggers, `mutate_owned_*_comment_v2`, `create_recipe_comment_reliable_v1`, `commit_staged_verse_dm_v1` and the Channel Hub reliable send. Only `main_message` (with the real migration 10) is executed end to end in the pgproof; the others are fixture-modelled.
- An unfenced receipt kind whose replay is refused with no receipt stays in doubt until expiry, then closes `unresolved`, because no fence exists for it. This is truthful but delays the decision; no replay can duplicate it.
- No phone, live, production, build or install action. MAIN UI TOUCHED: none.

## 32. Review fixes for the iMac's #1301 (changes-required on `de0dae8a`): PS-SAFE-API-011 R2 terminal outcomes and R2/R3 committed projection, held-text contract `.6`

Published as **server-source** (task `server-address-review`, exec `server-mvuepfdd-ptxxv`, input #1301, owner retry a3; attempts a1/a2 ended without any side effect). Base `de0dae8a`. Only #1301's findings are addressed. Accepted subsets are kept unchanged: R1 classification and cancellation, R2 prior-release reconciliation, R3 lookup and fields, R4 context, original-route authority, and H1-H4, 901, 054, 903, 717 and 031.

### 32.1 The class, and why a read cannot close it

A keyed held write shares its operation id with the ordinary write it stands for. A request of the same operation can already be past the gate when the copy is held. Its commit can therefore land before, during or after any decision about the held copy. The iMac showed both halves:

- the first release ignored a commit that came before it;
- a refusal read the receipt, then decided; a commit between the two still produced `refused` plus a notice.

Any check-then-decide in the service has that window. So the decision is no longer the service's: **the database takes it, under one lock per operation**.

### 32.2 What changed

| Request | Correction (implemented) |
|---|---|
| **R2: terminal outcomes as one class** | **Migration 11's write fence** (one lock per operation: `pg_advisory_xact_lock(hashtextextended('held-op:<user>:<scope>:<operation id>', 0))`):<br>- `held_text_decision_fence`, BEFORE UPDATE on `held_texts`. It fires when a `held`/`releasing` row in a receipt namespace (`client_operation:<kind>`, `verse_dm_operation`, `channel_hub:<verseId>`) is decided as `refused`, `release_failed`, `expired`, `withdrawn` or `unresolved`. It takes the lock, waiting for a write still in flight, then reads in fresh statements:<br>&nbsp;&nbsp;- a receipt → the row is recorded **`released` / `operation_committed`** (notified, so no notice);<br>&nbsp;&nbsp;- the sender's `client_cancelled` tombstone → `withdrawn`;<br>&nbsp;&nbsp;- otherwise the decision stands.<br>- `held_text_receipt_fence`, BEFORE INSERT on `client_operation_receipts`, `verse_dm_operation_receipts` and `channel_hub_send_receipts`. Each receipt is written in its write's own transaction. The fence takes the same lock and refuses (**SQLSTATE `RMS11` `operation_decided`**) when the operation's held row was decided as not written (`refused`, `release_failed`, `expired`, `withdrawn`). That rolls the whole write back, so "not written" stays true.<br>**The service acts on what the database recorded** (the UPDATE's own returned row), with no pre-read:<br>- **moderator refusal** → `refused` (notice), or 409 `held_text_operation_committed`, or `withdrawn` (no notice);<br>- **expiry** → `expired` (notice), or released/withdrawn (no notice);<br>- **cancellation** in every receipt namespace without a reliable-layer tombstone (`main_comment_edit`, `profile_verse_comment(_edit)`, the staged Look Into, the Channel Hub) → `cancelled` or `committed`. Fenced kinds keep the accepted fence-first path.<br>**First release:** the durable record is read **before any dispatch**, for a first claim exactly as for a takeover:<br>- tombstone → `withdrawn`;<br>- receipt → `released` / `operation_committed`, nothing dispatched, no notice;<br>- an unreadable record → back to `held` (503 retry), nothing attempted.<br>A route's refusal of the attempt is recorded as `release_failed` **through the fence**, so a commit during the attempt still reads committed. A takeover's refused replay in any receipt namespace now goes through the same fence: the old reliable-layer tombstone `held_release_failed` is gone, because GET /actions read that tombstone as "cancelled". **A stuck release at expiry** in a receipt namespace is decided by the fence (`release_failed`/`release_not_completed` or released), never `unresolved`. Only rows with no receipt namespace (unkeyed, route-keyed) can close `unresolved`.<br>The Channel Hub scope uses the canonical integer Verse id, so the held row and the receipt name one operation. |
| **R2/R3: a superseded copy reads committed** | `supersedeHeld` (the gate's hold-then-receipt race, and the reliable cancel's committed path) records **`released` / `operation_committed`** (was `release_failed`). Every projection carries the same two derived fields:<br>- **`committed`**: `true` when released; `false` when refused, `release_failed`, expired or cancelled; `null` while held or unresolved;<br>- **`reason`**: `operation_committed` for a superseded copy.<br>The projections are the 202/200/410/404/409/422 answers (`outcomeAnswer`: retry, GET /actions with no receipt, cancel), the item, the exact operation lookup, the list and the portal queue (`durability: "fenced"` for every receipt namespace). The portal says "Not sent again: the sender's own write ... already went through" for a release that comes back `operation_committed`. |
| **Contract `.6`** (`contracts/held-text-contract.json`) | `terminalOutcomes` (where, namespaces, per-decision path, ordering) and `answers['#1301 one terminal outcome per operation (.6)']`. They cover:<br>- committed, not-written and unknown, each with `committed`;<br>- a write in flight refused with `RMS11`: the route's ordinary definite failure, then recover status-first and never resend under the same id;<br>- updates to `decision`, `retry`, `item` and `withdraw`.<br>The client guidance: treat `released` (any reason) as sent, and `committed:false` as "nothing written, and nothing can be". |
| Migration 11 (still unapplied anywhere) | **Prerequisite checked** in the migration: the three receipt tables and `client_operation_tombstones` must exist, or it refuses and changes nothing. **SENSITIVE (listed separately):** new triggers on three **existing** tables. They refuse only a write whose operation's held copy was already decided as not written. Applying them reads and rewrites no row. The fence functions are not executable by PUBLIC, anon or authenticated. sha256 `34adac572a5a330a1d09412652f3447ddf389920d3f110c9787f2d1487e046f2`. **Rollback** `ae34d544fcbe8b108e871e755cef01868116aee0f9bffd82a9bbcac7e52e3934`: still refuses while any row exists, because the fence must stay with every decision; otherwise it drops the three receipt triggers, the table and both functions. |

**Release-2 entry (replaces §31's migration 11 line):** 11 `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql`, sha256 `34adac57…7e046f2`, rollback `ae34d544…c4b3934`. SENSITIVE (private undelivered text, moderation and retention; and the receipt-table triggers). The prerequisites are read at the grant:

- `held_texts` is absent;
- the three receipt tables and the tombstones exist;
- no trigger named `held_text_receipt_fence` exists.

Today's read-only read (`evidence/catalog/r2-1301-fence-prereq.mjs` with results; `transaction_read_only=on`; names and types only) shows:

- the key columns are `bigint`/`uuid`/`text` as the trigger reads them;
- **no non-internal trigger** exists on any of the four tables;
- `held_texts` is absent, and so are both fence functions.

Apply 11 before the backend deploy. The table and its fence arrive in one transaction, so the code never runs against an unfenced table. After applying: the live catalog check (columns, constraints, indexes, RLS, grants, the four triggers) and the D-066 runtime read through `service_role`.

### 32.3 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/heldTextReconcile.test.mjs` | **40/40**. The 16 new cases use the memoryTables model of the fence (`tests/helpers/heldTextFenceModel.mjs`; memoryTables gains a `beforeUpdate` hook; the synthetic writers pass the receipt fence):<br>- **first release:** commit before, with authorization denied now → released/`operation_committed`, **0** dispatches, no notice (the reviewer's fixture); commit during a refused attempt → the same; no write → `release_failed` + notice, and a later write is refused;<br>- **refusal and expiry:** commit before / during → `operation_committed`, no notice; nothing written → refused/expired + notice, and a later write is refused; the reviewer's refusal interleaving finds **0** receipt reads to race;<br>- **a stuck release at expiry** → `release_failed`, and the earlier attempt landing late is refused;<br>- **cancellation in `main_comment_edit`:** commit before / during → committed; else cancelled, and the in-flight edit is refused;<br>- **projections:** a superseded copy reads committed on the exact lookup, item, list, GET /actions and retry, also after the receipt's retention; `committed:false`/`null` on the other states.<br>Five existing expectations moved to `.6`: the state `released` (three), and no tombstone on the fenced reconcile, plus RMS11 and `content_refused` on GET. |
| Negative control (`evidence/r2-review-de0dae8a/negative-control-de0dae8a-vitest.txt`) | The same file on exact `de0dae8a`: **10 fail, 30 pass**. The failures are every first-release, during-decision and projection case. |
| `node tests/heldTexts.pgproof.mjs` (docker postgres:17, America/Chicago; receipt `evidence/r2-review-de0dae8a/heldTexts.pgproof.json`) | **20/20.** New steps:<br>- the migration **refuses without its prerequisites**;<br>- the catalog has the four triggers, and the functions are not executable by PUBLIC/anon/authenticated;<br>- **one terminal-outcome class with real connections**: a writer on a second connection holds its transaction open (its message and receipt written through the real migration 10 trigger, uncommitted) while the decision runs on the runtime `service_role` connection. A third connection watches `pg_locks` until the decision waits on the advisory lock; then the writer commits:<br>&nbsp;&nbsp;- the first release (403 attempt), the refusal and the expiry each come back released/`operation_committed`;<br>&nbsp;&nbsp;- the withdrawal of a staged Look Into hold (`verse_dm_operation_receipts`) answers **committed**;<br>&nbsp;&nbsp;- the reverse order: a refusal inside an open transaction makes a writer wait, then fail **`RMS11`**, with **0** messages;<br>&nbsp;&nbsp;- the before-cases give the same outcomes, with **0** dispatches for the first release;<br>&nbsp;&nbsp;- the Channel Hub refusal makes its receipt fail `RMS11`;<br>&nbsp;&nbsp;- another person's operation, and an unrelated one, are never fenced;<br>&nbsp;&nbsp;- the exact lookup and the operation status read committed;<br>- the **rollback** keeps the fence while rows exist, then removes the triggers and functions; the receipt tables work as before.<br>Updated step (b): a refused replay is `release_failed` with **no** tombstone, and a later insert gets `RMS11`. |
| Negative control (`evidence/r2-review-de0dae8a/negative-control-de0dae8a-pgproof.txt`) | The same proof on exact `de0dae8a`: **5 fail, 15 pass**. The failures are the prerequisite, catalog, fenced-reconcile, terminal-class and rollback steps. |
| iMac #1301 fixtures on this tree (`evidence/r2-review-de0dae8a/`) | **`reviewerHeldTerminal.test.mjs`: 2/2 defect assertions no longer hold.** The first release now returns `released`/`operation_committed`, notice `none`.<br>In the unmodified harness (memoryTables runs no triggers) the second case's refusal records `refused`: that decision is now the database's. With only the fence model added (`reviewerHeldTerminal.adapted.test.mjs`, a 3-line diff), the refusal is rejected `operation_committed` and the row is `released`.<br>**`reviewerHeldTerminal.pgproof.mjs`:** unmodified, it stops at the new prerequisite (`held_texts prerequisite missing`). Adapted with the two minimal receipt tables, **2/2 defect assertions no longer hold**:<br>- **0** dispatches;<br>- the injection point (a receipt read before the refusal) **no longer exists**; the real during-decision interleaving is the pgproof's open-transaction step above. |
| Earlier reviewer fixtures on this tree (`prior-reviewer-fixtures-on-new-tree.txt`) | `reviewerHeldBoundaries` (#1278) 7/7, `reviewerHeldOperations` (#1293) 5/5 and `reviewerHeldRelease` (#1289) 4/5 defect assertions no longer hold.<br>The fifth ("a later auth denial declares release_failed although the earlier in-doubt release wrote") passes **in that harness only**: its synthetic writer commits a keyed Main message without the receipt that `record_client_operation_v1` writes in the same transaction. With the receipt modelled plus the fence model (`reviewerHeldRelease-cdfc2419.adapted.test.mjs`): **5/5 no longer hold**. The real-SQL equivalent (pgproof R1/R2 (a)) passes.<br>The re-adapted `reviewerHeldSql` (#1278) now creates the prerequisite tables: both H4 inserts are refused, and the D-066 store works (PostgreSQL 17.11). |
| Touched suites | `heldTextIdentity` 25/25 (the supersede expectation moved to `released`). Together with the reconcile, release, operations, portal, routes, hold and gate suites, plus `feedBatch2CommentRecovery`, `mainBatch4StagedLookIntoMessage`, `mainBatch4MainMessageAttachments` and `textScreeningReplay`: **256/256** across 12 files. |
| Whole vitest suite (run after the last contract edit) | **3441 pass**, the same 7 inherited failures: `essentialScheduler`, `privacyResponse`, `privilegeStress` ×2, `runtimeControlsRealtime` ×2, `verseB6CommandPanelOps`. The set of failing files equals the §17 baseline's (59 files that vitest can't load, inherited). |
| node:test importing the changed modules | `chatAttachmentLimits` 31/31, `appleOAuthFlow` 13/13. `realtimeSessionRevocation` (with `--experimental-test-module-mocks`) gave 12/12, 12/12 and 11/12 on this tree, and 11/12 then 12/12 on the extracted `de0dae8a` base: one timing-dependent case, inherited and flaky on both trees. |
| Portal | `HeldTextsScreen.jsx`: one copy constant and one condition. The `priv-portal-dist` rebuild remains a release-2 step for the owner-granted session. |

**Bindings:** no bound file changed: `heldTextService.js`, the migration, the tests, the contract and `HeldTextsScreen.jsx` are not in `release.json`. So `checkLegalRelease` on this tree gives the same result as on `de0dae8a`: the 4 inherited issues, plus the client files bound to android's hashes, which the iMac verified as 349/349 combined with android `7edbe7bc`. android has sent no new cumulative binding request since (#1304: "cumulative request unchanged, candidate only"), so none is applied. `activationAllowed=false`.

### 32.4 For android and the iMac (contract `.6`)

- **`released` means sent**, whether reason `released` or `operation_committed`. Show it as sent and never offer resend. An `operation_committed` copy is the sender's own write; the held text itself was not used.
- **Every answer and item now carries `committed`:**
  - `true` → sent;
  - `false` → nothing was written and nothing can be: keep the draft, and a new send uses a NEW operation id;
  - `null` → held, or unresolved: read the place.
- **A request already in flight when its held copy was decided** gets the route's ordinary definite failure: the database refused it with `RMS11`, and the route says nothing was written. Recover through the status reads; never resend under the same id.
- **Nothing else changes for the clients:** the shapes from `.5` are kept, and the exact lookup, cursor pages and context filters are unchanged.

### 32.5 Not changed, and limits

- Only `main_message` (with the real migration 10 receipt trigger) and the staged Look Into and Channel Hub receipt tables (minimal key-column tables) run end to end in SQL. The comment-edit and Profile comment receipts are written by their v2 functions/trigger, which insert into `client_operation_receipts`, so the same trigger applies. That is read from their SQL, not executed here.
- A request refused by `RMS11` gets each route's existing generic definite failure; no route was changed to name it. The contract tells the clients to recover status-first.
- No phone, live write, production, build or install action. The only production access was the read-only catalog read above. MAIN UI TOUCHED: none.

## 33. Round 2: PS-AGE-API-904, the parent link (Texas SCOPE ch. 509; owner option A), part 1: the contract, migration 12 and the link lifecycle

Published as **server-work** (task `server-owner-input`, exec `server-mvv5b7ks-9oh4x`, owner #1316). It starts from android's `parent-link-contract-request.json` at `ee970269` (#1314) and the owner's decision (directive #214). The iMac passed `eeb15315` (#1311): the 011 held-text line is closed for review on source.

### 33.1 The contract (`contracts/parent-link-contract.json`, version `parent-link-2026-10-30.1`)

Every item in android's request is answered. The shapes are fixed for all parts; the `implemented` block says which parts are built.

| Request item | Answer |
|---|---|
| Endpoints, envelopes, capability flags | `GET /rora/main/parent-link` returns `asTeen` (eligibility `canInvite` with reasons; the open invitation or link) and `asParent` (invitations to me, active links, capacity 5).<br>Writes:<br>- `POST /invitations`;<br>- `POST /invitations/:id/cancel`, `/accept`, `/decline`;<br>- `POST /links/:id/end`;<br>- `GET /operations/:operationId`;<br>- `GET /links/:id/events`.<br>Controls, usage and data have fixed shapes and are marked contract-only. |
| State diagram and authority | `invited → active → ended`; `invited → declined / cancelled / expired`. Final states never move. **Confirmation 1** is the teen's invitation; **confirmation 2** is the parent's acceptance. One open link per teen; at most 5 active links per parent; an invitation is open exactly 168 hours. Any other account gets 404 for every id. |
| Identifiers and fields | The teen submits an **exact username** only (no search, no contacts). Before acceptance, the teen sees only what they typed. After acceptance, each side sees the other's id, username, display name and avatar. The teen always sees the parent's controls and the event log. |
| Eligibility | **Teen:** effective band `16_17` under the lowest-age rule, not restricted or held. The region gates only the **start**:<br>- the Cloudflare state header, else the declared state (the 901 fallback);<br>- data `parentLinkRegions: ["US-TX"]` in `signupRegions.json`.<br>**Parent:** effective band `adult` (birthday 18+ and no store signal under 18; declined or unavailable signals don't block), no `verification_required`, not restricted, held, banned or pending deletion, no block either way.<br>**Every parent-side refusal is the same 422 `parent_unavailable`,** so the invite can't be used to learn another account's age or status.<br>Eligibility is checked again at acceptance (lost → closed `expired` / `eligibility_changed`). The maintenance job ends a link when the teen stops being a known minor (`teen_adult`), or when the parent stops being an adult account in good standing (`parent_ineligible`, `account_deleted`). |
| Settings, purchases, §509.052 | Locks on the `privacy` settings keys, **only to equal or more private** values. A locked key makes the teen's own PATCH answer 409 `setting_locked_by_parent`.<br>Purchases: `offered: false`, because Rora has none.<br>The §509.052 duties are listed `alterable: false` with the reason: Rora offers no purchases, ads or precise location, and no sale for anyone. **Owner question open:** may a verified parent loosen any 16-17 protection? The default here is no. |
| Time use | Foreground heartbeats, credited at most the time since that session's last heartbeat and capped at 60 s, so repeats add nothing. The day is local in the heartbeat's IANA zone. A missing day is `seconds: null, complete: false` (unknown, never 0). The limit is 15-1440 minutes in steps of 15, **server-enforced** (423 `parent_time_limit_reached`) with a named list of exempt routes. Usage is kept 30 days and deleted when the link ends. |
| Data review, download, delete | Review: in-app categories; the content of messages is never shown. Download: a synchronous JSON attachment, with no stored export. Delete: scopes `profile_text`, `avatar`, `usage`. **Deleting data never deletes the account**, and a child-safety legal hold is never touched. Every one is logged. |
| Operation identity and recovery | Every write needs an `Idempotency-Key` and `confirm: true`. The function records (account, operation id, keyed fingerprint, answer) **in the same transaction as the change**:<br>- the same key and body → the recorded answer;<br>- a different body → 409 `idempotency_conflict`;<br>- a lost answer → `GET /operations/:id` first (404 = nothing was changed by it), then read the state, and never resend blindly.<br>A stale write answers 409 with the current item. |
| Notices | `platform_notice` (an existing type; no new vocabulary and no inbox CHECK change), with `actionPayload.kind` `parent_link_invited / accepted / declined / cancelled / expired / ended / controls_changed` and `navTarget {route: 'parent_link'}`. **When authority ends, the client clears** every cached control, usage and teen-data view. |
| Fixtures | 21 cases: eligibility, two-party confirmation, wrong account, expiry, eligibility loss, lost answer and restart, capacity, ending, turning 18, limits, unknown usage, data deletion. |
| Legal text | "A teen in Texas can link a parent's adult Rora account; both accounts confirm; Rora checks the parent account is an adult account by its birthday and, where available, the app store's age signal; Rora does not verify identity documents." Then only the tools as built. |

### 33.2 What is built (part 1)

- **Migration 12** `PLATFORM_SWEEP_2026-10-30_12_parent_links.sql`, sha256 `1ebb52d72191df210cc5de67ebb22baa7ca08b3a7a0b8f282ddd689104e78f24`; rollback `87884055e5b73ab8fe2dc27e4cfe224834b444bd029bde55f57f26a08b8d51bb`. **SENSITIVE** (it relates a known minor's account to another account and logs both sides; listed separately).<br>- `parent_links` has a shape CHECK in which every branch is non-NULL-safe, a no-self-link CHECK, and partial unique indexes (one open link per teen).<br>- `parent_link_events` is both the log and the operation record (a whole-or-absent operation CHECK; system events have no actor).<br>- `parent_link_apply_v1` (SECURITY DEFINER; EXECUTE service_role only) makes every change under locks per operation, per teen and per parent.<br>- service_role has **SELECT only** on both tables, so no change bypasses the function.<br>- RLS is on with no policy; anon and authenticated have nothing.<br>- The user ids cascade on account deletion, and the deletion manifest classifies both tables PURGE.<br>- The rollback refuses while any row exists.
- `roraArch/services/parentLinkService.js`: eligibility, the uniform `parent_unavailable`, the region rule, shaped answers (decorated with current names; the recorded state is never changed), status-first operation reads, the event log with a strictly-older cursor, notices, and the `essential.parent_links` maintenance job (registered in `accountLifecycleScheduler`; its name fits the live claim guard).
- Eight routes on the main router: `requireAuth`, rate limits `parent-link-read` 60/min and `parent-link-write` 20/min, and the global CSRF.
- `signupRegions.json`: `parentLinkRegions` (data only).
- Test helper: `pgRestSubset` gains `ilike` (PostgreSQL ILIKE with its default escape), the same lookup the identity model uses for usernames.

### 33.3 Proof

| Evidence | Result |
|---|---|
| `node tests/parentLinks.pgproof.mjs` (docker postgres:17; the runtime session in America/Chicago; receipt `evidence/r2-904/parentLinks.pgproof.json`) | **18/18.** The REAL service and the REAL `readEffectiveAgeStatus` (birthdays plus a store signal), as service_role, over real SQL:<br>- the migration is idempotent; the catalog (RLS, SELECT-only grants, EXECUTE only service_role, no PUBLIC);<br>- **D-066:** an invite through service_role → `invited`, US-TX, exactly 168 hours, the parent told;<br>- the same key → the same 201 (one row); a different body → 409; the operation read works; another account and an unknown id read nothing;<br>- a second invite → 409 `invitation_open`; an adult → 403; outside TX or outside the US → 422; no state → `region_required`; no `confirm` → 400;<br>- **the same `parent_unavailable`** for an unknown name, an under-18 store signal (adult birthday), a ban, a pending deletion, a 16-17 account and blocks in both directions;<br>- a wrong account and the teen themselves can't accept (404); the parent accepts, both confirmations are recorded, and the teen is told; each side's read is correct;<br>- the log is read by both sides; an outsider gets 404;<br>- **two concurrent invitations on two connections → exactly one open row**;<br>- decline and cancel with notices; a final state never moves;<br>- acceptance after 168 hours → closed `not_accepted`; after the teen turns 19 → closed `eligibility_changed`;<br>- 5 active links, then a 6th accept → 409 capacity (the invitation stays open);<br>- end by the teen → the parent is told; a second end → 409; the log is closed;<br>- **maintenance:** an expired invitation, and a teen who turned 18 → system end `teen_adult`, both told;<br>- CHECKs refuse bad shapes; service_role's direct UPDATE and INSERT → 42501;<br>- account deletion cascades;<br>- the rollback refuses with rows, then drops everything. |
| `npx vitest run tests/parentLinkRoutes.test.mjs` | **4/4.** The REAL main router has exactly the 8 routes, each `requireAuth` → rate limit → the service handler. A change without an Idempotency-Key → 400 before any read. An outage → 503 with Retry-After. An unknown operation → 404; a malformed id → 400. |
| Whole vitest suite (after the last edit) | **3445 pass**, the same 7 inherited failures (`essentialScheduler`, `privacyResponse`, `privilegeStress` ×2, `runtimeControlsRealtime` ×2, `verseB6CommandPanelOps`); the set of failing files equals the baseline's. |
| Bindings | Refreshed exactly the three bound files changed: `accountDeletion.js` (`a0c1b4e1…`), `mainController.js` (`22544d4e…`), `accountLifecycleScheduler.js` (`0309b75f…`). `checkLegalRelease`: the 4 inherited issues plus the client files bound to android's hashes (unchanged). `activationAllowed=false`. android sent no new cumulative request (#1314: "unchanged, candidate only"). |

### 33.4 Next (904 part 2, then Round 2)

- **904 part 2:** controls (settings locks, enforcement in `settingsService`), time use (migration 13: usage days and sessions; heartbeat; 423 enforcement), data review, download and delete. This is the order the clients need.
- **Then:** 400 wiring, 025 (the critical `proxy-addr` advisory first, under `check_go`), 034, 048, 055/021, 036, and fix or retire the 7 inherited failures and the flaky `realtimeSessionRevocation` (#217).
- **Release 2 needs:** migration 12 (apply before the backend deploy; after: the live catalog check and the D-066 runtime read).
- **Owner question:** may a verified parent loosen any 16-17 protection? The contract default is no.

## 34. Round 2: PS-AGE-API-904 part 2: the parent's controls, the teen's time use and the §509.103 data tools (contract `.2`)

Published as **server-work** (task `server-fix-continue`, exec `server-mvv5u80m-wbnow`, input #1318 `7b988a02`). Every part of the 904 contract is now built on source. Contract `parent-link-2026-10-30.2` marks each part implemented and adds:

- the PUT's partial semantics;
- the heartbeat's first-beat rule;
- the enforcement cache windows and the exempt routes;
- the data-deletion scope details (`profile_text` = display name reset to the username, plus the bio; profile links are not a separate stored field).

No shape was removed.

### 34.1 What changed

| Part | Implementation |
|---|---|
| **Migration 13** `PLATFORM_SWEEP_2026-10-30_13_parent_controls.sql` (requires 12; sha256 `f2877250e28c468b7a2787de1c8a23ee199a4b907d45b3fdb1ff50e889ac4e5b`; rollback `ae66ec1dfe70e81d52b3adfb2509be207b9a21826bc0c9650fca284a7003bb08`) | **SENSITIVE** (a known minor's daily usage and the settings a parent locks).<br>- `parent_link_controls`: privacy locks; a daily limit of 15-1440 in steps of 15; a revision.<br>- `account_usage_days` and `account_usage_sessions`.<br>- `parent_link_controls_v1`: revision compare-and-set; the operation record goes in `parent_link_events` in the same transaction; replay and conflict as in 12.<br>- `parent_link_record_v1`: review and download logged with no operation; deletion with its operation.<br>- `record_usage_beat_v1`: per-account lock; a session's first beat credits 0; later beats credit min(60 s, the time since that session's last beat); over 300 s sets `gap`; only for an active linked teen. Its output names (`day`, `zone`) differ from the table's columns.<br>- `parent_link_usage_retention_v1`: 31 days.<br>- `parent_link_delete_usage_v1`.<br>- **Trigger `parent_link_closed_cleanup`:** when a link leaves `active`, it deletes that link's controls and the teen's usage at once.<br>- RLS is on with no policy; service_role has SELECT only; EXECUTE is service_role only.<br>- The deletion manifest classifies the three tables PURGE.<br>- The rollback refuses while any controls or usage row exists. The order is 13 then 12 (12's rollback refuses while 13's tables depend on it). |
| **Controls** (`parentControlsService.js`) | `LOCKABLE` lists six privacy keys, each lockable only to equal or **more private** values.<br>GET (either side) gives effective, `lockedTo` and allowed per key, `purchases {offered:false}`, and the §509.052 items `alterable:false` with reasons.<br>PUT (the parent only): Idempotency-Key and `confirm`; the revision is checked first; the locked values are **applied to the teen's settings first** (through `settingsModel.updateSettingsDocument`, only ever toward more private, so a failure after it can't loosen anything); then the controls and their operation record go in together. A replay draws the recorded controls. 409 for a stale revision (with the current controls), 422 `control_not_allowed` (loosening, an unknown key, a bad limit), 404 for the teen or an outsider. The teen gets `parent_link_controls_changed`. |
| **The teen's own settings save** (`settingsService.updateSettings` via `parentLockReads.js`) | A patch changing a locked key → **409 `setting_locked_by_parent`** {key, lockedTo}, and nothing is saved. Every saved document carries the locked values. If the locks are unreadable → 500 and nothing is saved, never a save that skips them. |
| **Time use** | `POST /rora/main/usage/heartbeat` (rate limit 10/min).<br>`GET /parent-link/links/:linkId/usage?days=1..30` (either side): a day with no record is `seconds: null` (unknown, never 0); `complete` is false for today and for a day with a gap; the limit status includes `resetsAt` = the next local midnight, searched over the zone so daylight saving can't shift it.<br>**Enforcement in `requireAuth`** (`parentTimeLimit.js`, which imports only the database client and the logger): the supervised set is read every 60 s and usage every 15 s. A teen at the limit gets **423 `parent_time_limit_reached`** {resetsAt} on everything except the exits (parent link, heartbeat, `GET /settings`, blocks, legal, auth, account, logout, report, csrf, app version, takedown). **It never throws:** an unexpected failure applies no limit to that request (logged), so it can never lock anyone out of authentication. |
| **Data (§509.103)** | `GET .../data` and `.../data/download` (the parent only; rate limit 10/min) return the account (username, email, created, birthday or its sealed band), profile, privacy settings, age records (bands and sources only) and usage days. **Content is counts only:** posts, comments and messages sent; contents are never shown. Each read is logged (`data_reviewed`, `data_downloaded`), and both sides see the log. The download is an attachment with no stored export.<br>`POST .../data/delete` {scopes: `profile_text` / `avatar` / `usage`}: deletes exactly those scopes (idempotent), then records the operation; the teen gets `parent_link_data_deleted`. **Never the account**, and never the child-safety evidence store. |
| Routes | 7 more on the main router (each `requireAuth` → a rate limit → the handler), 15 in total with part 1. |
| Maintenance | `essential.parent_links` also runs the usage retention. |

### 34.2 Proof

| Evidence | Result |
|---|---|
| `node tests/parentControls.pgproof.mjs` (docker postgres:17; America/Chicago; receipt `evidence/r2-904/parentControls.pgproof.json`) | **14/14.** The REAL services as service_role:<br>- 13 refuses without 12; 12 then 13 (13 twice);<br>- the catalog;<br>- controls read by both sides, 404 for an outsider;<br>- the write: locks applied first, then recorded, the teen told;<br>- replay, conflict, stale revision, loosening, unknown key and bad limit refused; the teen can't write;<br>- the settings lock helpers;<br>- **the heartbeat:** 0 on the first beat, +30 after a 30 s gap, +0 on a repeat, +60 (capped) and `gap` after 10 minutes; an unsupervised account records nothing; an invalid zone → UTC with `timeZoneKnown: false`;<br>- the usage read: today, then unknown (null), then a recorded day, then null;<br>- **the 423 gate:** none below the limit; a content request at the limit is refused; the exits stay open; `PATCH /settings` is refused; other accounts are never checked;<br>- data review and download logged; the teen and an outsider get 404;<br>- data deletion: name reset, bio and avatar cleared, usage deleted, the account kept, a replay answers the record, `account` refused 400;<br>- rollback 13 refuses with controls present;<br>- **ending the link deletes the controls and usage at once:** locks gone, the heartbeat records nothing, no limit;<br>- retention; rollback 13 leaves 12. |
| `node tests/parentLinks.pgproof.mjs` (now applies 13 as the release will) | **18/18.** The rollback step proves the order: 12's rollback refuses while 13's tables depend on it; 13 then 12. |
| `npx vitest run tests/parentLockSettings.test.mjs` | **4/4.** The REAL `updateSettings`: a locked key → 409, nothing saved; another change saves with the locks imposed; no link → unchanged; locks unreadable → 500, nothing saved. |
| `npx vitest run tests/parentLinkRoutes.test.mjs` | **4/4.** 15 routes on the real router (14 parent-link plus the heartbeat), each `requireAuth` → rate limit → handler. The 7 writes without a key → 400 before any read. |
| Regression found and fixed in this turn | The first whole-suite run showed `legalAuthBoundary` 2 failures: its logger double has no `warn`, and the gate's log call threw from inside its own catch. The gate is now **total** (a guarded logger, and an outer catch returns no limit). Rerun: `legalAuthBoundary` passes. |
| node:test importing `requireAuth` or `mainController` | `appleOAuthFlow` 13/13, `chatAttachmentLimits` 31/31, `pushLogoutRegistrationRace.pgproof` 19/19, `pushAccountReplacement.pgproof` 20/20. `realtimeSessionRevocation` 11/12 is the known flaky case (#217). |
| `node tests/settingsDocumentUpdate.contract.mjs` | 7/7 (every settings writer still goes through `updateSettingsDocument`). |
| Whole vitest suite (after the fix and the last edit) | **3449 pass**, the same 7 inherited failures; the set of failing files equals the baseline's. |
| Bindings | Refreshed the four bound files changed: `requireAuth.js` (`637e4e3f…`), `settingsService.js` (`f39c0321…`), `accountDeletion.js` (`01ffc26a…`), `mainController.js` (`d76ccff2…`). `checkLegalRelease`: the 4 inherited issues plus the android-bound client files (unchanged). `activationAllowed=false`. |

### 34.3 Next, and limits

- **Next (Round 2):** 400 wiring, 025 (the critical `proxy-addr` advisory first, under `check_go`), 034, 048, 055/021, 036, and the 7 inherited failures plus the flaky test, each fixed or retired with a reason (#217). Then the one Round 2 server-source.
- **Release 2:** migrations 12 then 13, both before the backend deploy, each followed by the live catalog check and a D-066 runtime read.
- **Limits:**
  - The settings lock path runs through `settingsModel.updateSettingsDocument`; in the SQL proof that writer is a recording stub. The real settings document writer is proven elsewhere (`settingsDocumentUpdate` 7/7).
  - The 423 can begin up to 15 s after the limit is reached (the usage cache window), and a change to the supervised set takes up to 60 s.
  - **Owner question:** may a verified parent loosen any 16-17 protection? Default: no.
- No phone, production, build or install action. MAIN UI TOUCHED: none.

## 35. PS-AGE-API-904: the owner's decision of 30 Oct (a verified parent may loosen Rora's own 16-17 defaults), contract `.3`

Published as **server-work** (task `server-fix-continue`, exec `server-mvv6br1n-33q3h`, input #1322 `2a9a1269`).

**The decision:** a linked, verified parent MAY LOOSEN Rora's own 16-17 defaults (DMs from followed accounts, the feed, discovery and similar), not only tighten them. The rails:

- never anything SCOPE §509.052 or another law requires;
- never beyond what an adult account can choose;
- every change recorded and the teen notified;
- when the link ends for any reason, every loosened setting returns to the teen default.

The owner accepted the fake-parent risk.

### 35.1 What changed

| Part | Change |
|---|---|
| Controls (`parentControlsService.js`) | `CONTROLS` is keyed by path. For each path it holds every value an adult can choose (the schema range), a strictness rank and the **16-17 default**: `agePrivacyDefaults.js` (profile friends, DMs friends, friend requests friends_of_friends, personalisation and learning off), else the schema default.<br>The paths:<br>- six `privacy.*` keys;<br>- three `verseSystem.data.*` personalisation and learning keys (the personalised feed, 16-7);<br>- two **minor-mode rules** that are not settings: `minorMode.dmsFromFollowedOnly` and `minorMode.adultDiscovery` (16-6, 16-9). These are read through `minorModeRulesFor` by the PS-SAFE-API-014 consumers, which are not built yet.<br>`LOCKED_BY_LAW`: push quiet hours (SB 976 / NY SAFE), and no purchases, ads, precise location or sale (§509.052). These are shown with reasons, and no path exists to change them. A value no adult can choose (e.g. `specific` without an allow-list) → 422. |
| Order of writing | **Now record first, then apply:** the controls, their **`restore_on_end`** (each loosened path with its default) and the operation record go in one transaction, and the values are applied to the teen's settings document afterwards. The reason: with loosening allowed, the old order (apply first) could leave a loosened setting with no record to restore it. A failed apply → 503; a retry with the same Idempotency-Key answers the record and applies again (idempotent). The teen's own save also imposes the values. |
| Migration 13 (amended, still unapplied anywhere) | `parent_link_controls.restore_on_end` (a JSON array, at most 4 KB). `parent_link_controls_v1` takes `p_restore`. **The close trigger** first writes every `restore_on_end` path back into the teen's `rora_main_settings` document (only paths under `privacy` or `verseSystem`, depth 2-3, only the recorded default; `updated_at` is bumped, so a concurrent save retries), then deletes the controls and usage. It runs in the same transaction as the end, **for any end reason** (teen, parent, system). The migration now also requires `rora_main_settings`. sha256 `b878c3038e594deea084f82c08ec18aa9661b679fe02bc8eb23622b8b0fe25de`, rollback `da9754666581f1b18ead7b5198b54ad8ee38934a410f9c086eb81d536a42ea8b`; SENSITIVE (it now writes the existing `rora_main_settings`, only those paths, only toward the default). |
| The teen's settings save | `parentLockReads.js`: `settingsLocksFor` (flat paths; minor-mode rules excluded), `lockRefusal` (any depth), `imposeLocks`. `settingsService.updateSettings`: 409 `setting_locked_by_parent` with the full path, and the parent's values are imposed on every saved document, a loosened one included. |
| Contract `parent-link-2026-10-30.3` | **`changedIn3.forAndroid`:**<br>- the PUT body is `controls` (flat paths) instead of `settings.privacy`;<br>- the answer is keyed by path, each `{effective, lockedTo, allowed, minorDefault, loosened, kind}`, plus `lockedByLaw` and `restoreOnEnd`;<br>- the new paths;<br>- the teen's 409 key is the full path;<br>- reload the teen's settings after `parent_link_ended`.<br>The legal-text line now names the loosening and the return to defaults. |

### 35.2 Proof

| Evidence | Result |
|---|---|
| `node tests/parentControls.pgproof.mjs` (docker postgres:17; receipt `evidence/r2-904/parentControls.pgproof.json`) | **15/15.** New step: **the parent loosens** (DMs from everyone, the personalised feed on, adult discovery on, DMs-from-followed off). The result:<br>- revision 2; `loosened: true`;<br>- `restoreOnEnd` = [DMs → friends, personalisation → false];<br>- the teen's document holds the loosened values and no `minorMode` key;<br>- `minorModeRulesFor` returns both rules;<br>- the event lists the loosened paths, and the teen is told.<br>The settings-save step uses the loosened locks (any-depth refusal for a `verseSystem` path).<br>**The ending step (ended by the TEEN):** in the real database, the trigger put DMs back to `friends` and personalisation back to `false`, **kept the tightened `profileVisibility: private`**, and cleared the minor-mode rules, the controls and the usage. The catalog step uses the new function signature. All earlier steps carry. |
| `node tests/parentLinks.pgproof.mjs` | **18/18** (its schema gains `rora_main_settings`, now 13's prerequisite). |
| `npx vitest run tests/parentLockSettings.test.mjs tests/parentLinkRoutes.test.mjs` | **8/8.** The real `updateSettings` carries a loosened value and a `verseSystem` value, never a `minorMode` key; a locked path → 409. |
| Whole vitest suite (after the last edit) | **3449 pass**, the same 7 inherited failures; the set of failing files equals the baseline's. |
| Bindings | Refreshed `settingsService.js` (`9f16becc…`). `checkLegalRelease` is unchanged (the 4 inherited issues plus the android-bound client files). `activationAllowed=false`. |

### 35.3 Limits and next

- **PS-SAFE-API-014 is not built.** The minor-mode consumers (DMs only from followed accounts, no personalised feed, kept out of adult discovery) are not built yet. When they are, they must read `minorModeRulesFor` and the teen's settings, so a parent's choices apply. Until then, the two `minorMode.*` rules are recorded and returned, but nothing enforces their defaults.
- **Quiet hours are kept as law-locked.** SB 976 allows verifiable parental consent; the conservative choice is recorded and can be revisited by the owner.
- **Next (Round 2):** 400 wiring, 025, 034, 048, 055/021, 036, the #217 tests and 014. Then the one Round 2 server-source.
- No phone, production, build or install action. MAIN UI TOUCHED: none.

## 36. Round 2: the 7 inherited whole-suite failures and the flaky test, each fixed (#217)

Published as **server-work** (task `server-fix-continue`, exec `server-mvv6jgjr-0mnkr`, input #1324 `c6ec95a5`). The coordinator's rule from #1309: a release carries no known red or flaky test. **None was retired: each is fixed**, and the cause is recorded in one line. No product code changed in this chunk; every cause was in a test or its harness. The code each test guards was already right.

| Test | Cause (one line) | Fix |
|---|---|---|
| `essentialScheduler` "durable leases, scheduled ticks, failure retry and restart operate with legal activation false" | The embedded Postgres binaries load libraries by soname, but the package ships only versioned files; its own postinstall (which links them inside `node_modules`) did not run on this host, so `initdb` exited 127 (`libpq.so.5`, then `libssl.so.1.1`). | New `tests/helpers/embeddedPostgresLibs.mjs`. It creates exactly the links the package's `pg-symlinks.json` lists, in a temp directory **outside** `node_modules` (never edited), and prepends it plus the package's `native/lib` to `LD_LIBRARY_PATH`, which `initdb` and `postgres` inherit. The package exports only its entry point, so the helper walks up to the root. Linux only; idempotent. |
| `privacyResponse` "refuses a shared directory, symlink and excessive retention" | `mkdir(…, {mode: 0o755})` is masked by the process umask (0077 here), so the "shared" directory was really private (0700) and the product check correctly accepted it. | An explicit `chmod(…, 0o755)` after `mkdir`, so the directory is shared whatever the umask. The product's refusal of a shared directory now runs, and passes. |
| `privilegeStress` "step-up fallback pressure …" | The raw step-up fallback was removed from `requireExecutionIntentOrStepUp` (a hardening: every high-blast action needs a fresh, action-bound execution intent), so every request got 403 `execution_intent_required`. | Now "intent-bound pressure records success and failure run lifecycles": one intent per job, with the job's own scope. It still proves 10 successes, 10 failures, and every run closed. |
| `privilegeStress` "targeted session revocation pressure …" | The same removal; the case still sent only a step-up token. | One `revoke_sessions` intent per target session, bound to the session id and the owning account. It still proves 12 revoked, only those, no global invalidation. |
| `runtimeControlsRealtime` "account bans are enforced on the next authenticated platform request" | Its database double predates `requireAuth`'s fresh account checks (the eligibility row, the deletion lifecycle, legal acceptance), threw on `rora`, and the request ended 503 before the ban check. | The double now answers an eligible adult account, no pending deletion and no parent link, and legal acceptance is mocked current. The ban is now what decides, and it does: 403 `account_banned`, session cleared. |
| `runtimeControlsRealtime` "account suspensions are enforced …" | The same. | The same; 403 for a suspension. |
| `verseB6CommandPanelOps` "every Showcase panel action has a case in the wall host" | A count floor of 7, stale since CP-05 (`de849ad19` moved `add-material` from the wall to the Materials page). The server tree and android's current client both have 6 actions, each with a host case. | The floor is now 6, with the reason in a comment. The invariant stays as the loop: every provider action has a host case. |
| `realtimeSessionRevocation` (node:test) "(a) signing out closes that session's streams at once" (flaky) | It timed from before the logout request to after its answer. The handler ends the streams **first**, then awaits the bounded push detach, which in this harness reaches an unreachable database, so the answer's latency varied and the case failed now and then. | It now times when the streams **end** (the property: promptly, not at the 5 s heartbeat), not when the answer arrives. |

### 36.1 Proof

| Evidence | Result |
|---|---|
| Whole `vitest run` (`SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-key`) | **3456/3456 tests pass, 0 failed files, exit 0** (715 files). Before: the same 3456 tests minus the 7 above, and 54 "failed files". |
| The 54 "failed files" | None of them was a failing test. They were **node:test suites** that vitest tried to collect (47 "No test suite found", 7 "mock.module is not a function"). They run under `node --test` through their own npm scripts. New `backend-logic/vitest.config.mjs`: vitest's default excludes, plus every file in the backend tree that imports `node:test` (found by its import). So a whole `vitest run` measures exactly the vitest suites; no npm script passes a node:test file to vitest. |
| All 54 node:test files under `node --experimental-test-module-mocks --test`, one by one (`evidence/r2-217-node-tests.txt`) | **579 pass, 0 fail.** The pgproofs among them need docker, which is available here. |
| The once-flaky case | `realtimeSessionRevocation`: **8/8 clean runs** in a row (before: 2 failures in 6). |
| Bindings | No bound file changed (tests, a test helper and the vitest config only). |

**Result:** every backend test runner is green, with no known red or flaky test, ahead of the Round 3 release-source (#1309, #217).

## 37. PS-SAFE-API-011 follow-up from android #1326: the Reader curator profile screened before its write; two refuse-only profile surfaces (held-text contract `.7`)

Published as **server-work** (task `server-fix-continue`, exec `server-mvv74lsy-3uqp2`, input #1328 `03cd2ccd`; android's `profile-screening-followup.json` at `c668d287`, coordinator directive).

| Request | Correction (implemented) |
|---|---|
| (1) **The Reader curator profile write had no pre-write gate.** `readerRoutes.js` curator PATCH → `updateReaderCuratorProfile` → `verseModel` wrote, then fire-and-forget moderation ran. | `PATCH /verses/:id/reader/curator/me` now runs `screenTextBeforeWrite("verse_profile", ["displayName", "bio", "links"])` **before** the handler: the name, the bio, and each link's label and URL. It fails closed: an unusable screen → 503 `text_screening_unavailable`. Refused → 422 `content_refused`. The service is never called. |
| (2) **Curator and Channel Hub member profile: no held-operation contract.** | **Decision: both are refuse-only**, so no client invents a namespace. Hold-tier text is refused, never held, with reason `hold_refuse_only_surface`:<br>- the curator route's `HELD_ROUTES` entry (target `verse_curator:<verseId>`, context `verseId`) is never holdable;<br>- the Channel Hub save (already screened before its write inside `profileSaveService`) now names the same reason in its `textScreening` for a hold-tier verdict.<br>Contract `.7`: `refuseOnlySurfaces` gives both routes their screened fields, refusal and outage answers, "nothing written", and operation identity (the curator save: none, unkeyed as before; Channel Hub: its own receipt, unchanged). `notHeld.reasons` gains `hold_refuse_only_surface`, and the `operationScopes` table gains the curator route, pinned against the real routers. |

### 37.1 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/curatorProfileScreening.test.mjs` (the REAL reader router; the curator service a spy) | **7/7.** The refuse canary in the name, bio, link label and link URL → 422 and **0** service calls; the hold canary → 422 `hold_refuse_only_surface`, 0 calls; an unusable screen → 503, 0 calls; ordinary text → 200, one call with the exact patch. |
| Negative control (`evidence/r2-1326-negative-control-03cd2ccd.txt`) | The same file on exact `03cd2ccd`: **6 fail, 1 pass** (only the ordinary save). |
| `node tests/channelHubProfileSave.mjs` | **33/33**, with a new check: hold-tier text → 422 with `reason: hold_refuse_only_surface`, nothing written. The earlier refuse, outage, replay and authority checks carry. |
| `npx vitest run tests/heldTextRoutes.test.mjs` | **8/8.** The route table covers every gated route (now including the curator route), and the contract's `operationScopes` equals the real namespaces. |
| Whole vitest suite (after the last edit) | **3463/3463, 0 failed files** (717 files). |
| Bindings | No bound file changed (`readerRoutes.js`, `heldTextService.js` and `profileSaveService.js` are not in `release.json`). |

### 37.2 Limits

- The curator save stays unkeyed, as before. A lost answer of a refused or allowed save is recovered by reading the profile; no operation lookup applies.
- No phone, production, build or install action. MAIN UI TOUCHED: none.

## 38. Round 2: PS-SEC-WEB-400 server half (the share card redirect without inline script); PS-SEC-DEP-025 prepared, stopped at `check_go`

Published as **server-work** (task `server-fix-continue`, exec `server-mvv7b8sn-11cg0`, input #1331 `bfc406cb`).

### 38.1 400: the share card's redirect is android's external script

| Change | Detail |
|---|---|
| `shareArch/shareMetaHtml.js` | The inline `<script>window.location.replace(…)</script>` is gone. Every card (full, Verse, generic) now ends with `<script src="<public web origin>/share-card-redirect.js" defer></script>`. That is android's `rora-frontend/public/share-card-redirect.js` (on `android/platform-sweep`), which reads `al:web:url` and follows only an allowed Rora share path with `rora_web=1`. The plain links stay usable without it. New exports: `SHARE_REDIRECT_SCRIPT_PATH`, `shareRedirectScriptUrl(origin)`, and `shareCardCsp(origin)`. |
| `shareArch/shareController.js` | Both HTML answers of the public share entry (the card and the error page) now carry their own **Content-Security-Policy**: `default-src 'none'; script-src <public web origin>; img-src https: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. There is no `'unsafe-inline'`. An unset or non-https origin falls back to `'self'`. This only adds a header; nothing that existed was relaxed. |
| Deployment | The script is served by the web build (android's `public/`). The share HTML loads it from `FRONTEND_ORIGIN` / `PUBLIC_SITE_ORIGIN` (`publicSiteOrigin()`, existing names). It needs the combined release: on the server tree alone, the script file is android's. |

**Proof:**

- `npx vitest run tests/shareCardRedirectScript.test.mjs`: **3/3**.
  - All three builders emit the external script from the origin, with no inline `<script>` and no `location.replace`.
  - The CSP has no inline or eval, and an unsafe origin falls back to `'self'`.
  - The REAL public entry route sends the card AND an error page with that exact header.
- The five existing share suites: **107/107** unchanged.
- Whole vitest: **3466/3466, 0 failed files**.
- No bound file changed.

**The CSP origin check (#1208)** stays as §17.5 says. The app's `connect-src` origins (API, media gateway, LiveKit) are deployment values: **UNKNOWN, owner supplies**, by name only. android's web CSP owns them. The share page's own CSP needs only the public web origin.

### 38.2 025: the dependency advisories (prepared; the install is refused in this task)

`npm audit --omit=dev` (read-only, today): 1 critical, 6 high, 1 moderate. **Every fix is non-major:**

| Package | Now | Fixed | How |
|---|---|---|---|
| proxy-addr (critical, IP spoofing via IPv4-mapped IPv6) | ≤2.0.7 | patched | transitive (express 5): `npm audit fix` |
| axios | 1.18.0 | 1.21.0 | direct |
| multer (DoS) | 2.3.0 | 2.5.0 | direct (the upload path) |
| sharp (librsvg) | 0.35.4 | 0.35.5 | direct (the media path) |
| body-parser (DoS) | 2.3.0 | 2.4.0 | direct |
| zod (oversized-input memory) | ^4.3.6 | the patched 4.x | direct |
| follow-redirects, qs | transitive | patched | `npm audit fix` |

**`check_go("backend-dependency-update")` was refused:** `server-fix-continue` allows only `admin-portal-build`. Routing around it is not allowed. **Coordinator decision needed:** allow `backend-dependency-update` in a server task (or the next assembly). It runs `npm install axios@1.21.0 multer@2.5.0 sharp@0.35.5 body-parser@2.4.0` plus `npm audit fix` (no `--force`) in `backend-logic`, then the upload and media suites and the whole vitest. The lockfile change then ships in the Round 2 server-source.

## 39. Round 2: PS-MON-API-034, the logger keeps scrubbed error messages and word codes; an error tracker (inert until the owner sets its DSN)

Published as **server-work** (task `server-fix-continue`, exec `server-mvv7hc09-85adz`, input #1334 `ea100253`). PS-SEC-DEP-025 still waits for the coordinator's decision on `backend-dependency-update` (§38.2).

| Defect (034) | Correction (implemented) |
|---|---|
| **Every error message was dropped** (`serializeError` kept the type, a pattern-checked code and frames only), so a failure's log said what failed but never why. | `serializeError` now adds **`message`**, scrubbed harder than free log text by the new `sanitizeErrorMessage`. It applies `sanitizeLogText` (URLs, bearer and session credentials) plus: `token`/`secret`/`key`/`password` assignments; e-mail addresses; the database's `Key (column)=(value)` detail; quoted literals; opaque tokens of 24+ characters; and digit runs of 4+. The wording stays, at most 300 characters. An empty message is absent. |
| **Lowercase `code` fields were dropped** (`held_text_unavailable`, `operation_decided`, …). | `minimizeLogFields` and `serializeError` keep a code that is snake_case **words only** (`/^[a-z]{2,}(?:_[a-z]{2,}){1,7}$/`). An opaque token (digits or mixed case) still never matches, so it is still dropped. |
| **No error tracker.** | New `shared/errorTracker.js`, with no SDK and no new dependency:<br>- a **Sentry-compatible envelope** over HTTPS (Sentry, or a self-hosted GlitchTip, which accepts the same envelope);<br>- it receives exactly **the minimised event** the logger writes: the logger's `logMethod` hook passes its minimised arguments for `error` and `fatal` only;<br>- at most 30 a minute, a 3 s timeout; it never throws and never logs;<br>- the release is `RAILWAY_GIT_COMMIT_SHA`;<br>- **inert unless `RORA_ERROR_TRACKER_DSN` is set**: an owner step, with the provider's choice. A self-hosted GlitchTip on the VPS adds no new processor; Sentry would join the named processor list in the privacy text (coordinator, D8). |

**Not in this chunk:** routing sustained worker failures to the owner by e-mail. The heartbeat and the media / L1 alerts exist; the tracker carries every `essential.*` failure once its DSN is set.

### 39.1 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/errorLogging034.test.mjs` | **15/15.** Seven message cases (a quoted constraint, the `Key (email)=(…)` detail, an e-mail, a long number, an opaque token, a URL with `code=`, a plain sentence kept as is), the cap, and the word-code rule (5 token shapes dropped, `ETIMEDOUT` kept).<br>The DSN shape; inert without a DSN.<br>**Through the real logger:** info is not sent; an error is sent once to `/api/<project>/envelope/` with the key header and a level/release/environment/context/code event, its exception value scrubbed, and **no sentinel** in the body or the log line (password, cookie and a quoted secret).<br>30 a minute, the next minute resumes, and a failing endpoint never throws. |
| `npx vitest run tests/logPrivacy.test.mjs` | **2/2 updated.** The sentinels moved from the whole message into a quoted literal and a `token=` assignment, so the cases still prove that private text never reaches the sink. They now also assert the scrubbed message (`insert failed: "[value omitted]" [credential omitted]`). This follows the owner-triaged 034 fix: keep the message, scrubbed. |
| Whole vitest | **3480/3480, 0 failed files.** |
| Bindings | Refreshed `shared/logPrivacy.js` and `shared/logger.js` (bound). `checkLegalRelease` is unchanged (4 inherited issues plus the android-bound client files). `activationAllowed=false`. |

**Release entry:** `RORA_ERROR_TRACKER_DSN` (optional; an owner step: choose Sentry or a self-hosted GlitchTip; without it the tracker sends nothing).

## 40. Round 2: PS-SAFE-API-014, minor mode enforced on the server (16-6, 16-7, 16-9); PS-SEC-DEP-025 recorded as a release grant step

Published as **server-work** (task `server-fix-continue`, exec `server-mvv7nr1p-7cl5t`, input #1336 `51be25f4`). Contract: `contracts/minor-mode-contract.json` (**minor-mode-2026-10-30.1**).

**Who is in minor mode:** every account the server treats as minor mode under `effectiveAgeStatus`:
- 16-17 by birthday;
- 16-17 by a store signal (the lowest-age rule);
- an unknown age;
- a restricted account.

An adult account has no rule; its own settings decide. A linked parent (904) can loosen each rule through the parent-link contract .3 controls (`minorMode.*`, `verseSystem.data.*`). Without an active link, the defaults apply, and a link's end restores them (migration 13).

One module, `roraArch/services/minorModeRules.js`, answers for one account (`minorModeFor`) or for a list of candidates seen by one viewer (`hiddenFromViewer`). It reads the birthday, the store signals and the parent's controls. Two batch reads were added, `readEffectiveAgeStatuses` and `parentLocksForMany`.

| Rule | Before | Now (implemented) |
|---|---|---|
| **16-6: DMs only from accounts they follow** (Rora: friends, the mutual connection the teen accepted) | A default only: `directMessagePolicy: friends` was set at creation, and a 16-17 account could change it to `everyone`. Existing direct threads were never re-checked. | `checkDirectMessagePolicy` reads a minor-mode recipient's `everyone` as `friends`. The sender gets the ordinary friends-only answer, which never reveals the recipient's age. Covered: new conversations, profile shares, Verse DM create and send (these re-check on every send).<br>**Existing Main direct threads:** `checkMinorDirectThread`, checked after the operation receipt so a committed send still answers 201, refuses a non-friend toward a minor-mode account with the same `403 dm_policy_blocked`.<br>The teen writing to anyone is not limited by this rule. |
| **16-7: no personalised feed or recommendations, enforced** | A default only (`allowPersonalization:false` at creation). The teen could switch it on. The Verse "for you" feed and the Aesthetic taste learning ignored the Main switch entirely. | Without the parent's personalisation:<br>- the Verse **"for you" feed serves latest** (`meta.ranking.personalization: "off_minor_mode"`); a search, a chosen aesthetic and "more like this" are the viewer's own request and stay;<br>- **Verse Hub recommendations** use the clamped settings;<br>- the **Aesthetic discovery** suggestions and the explore **taste row** are at their defaults;<br>- **no taste learning**: Verse Hub events, feed events, post interactions, searches and the CLIP blend.<br>Unreadable rules give the non-personalised answer. |
| **16-9: kept out of adult discovery** | None. | A minor-mode account is hidden from any viewer not known to be 16-17 (an adult, an unknown age, or an account still to be verified by the store). It is hidden in:<br>- **people search** (`GET /users/search`);<br>- the **profile-share recipient search**;<br>- **Verse Hub recommendations** (Verses it owns).<br>The exceptions: the viewer is its friend, or its parent allowed adult discovery. An account without a readable status is hidden.<br>Failures: people search answers an empty list; share recipients 503; recommendations keep the predefined Verses only. |
| **The teen's own settings** | They showed the stored value, even when the server would not honour it. | `GET /settings` and `GET /verses/settings-root` return the **enforced** values plus `meta.minorMode {active, limits, adultDiscovery}`. The teen's own patch beyond a limit answers **409 `setting_limited_by_minor_mode`** (the same shape as `setting_locked_by_parent`, plus `allowed`). |
| **904 gap found and closed** | `PATCH /verses/settings-root` wrote `verseSystem.data.*` **without the parent's locks**, so a supervised teen could change a parent-set personalisation value there. | It now answers `409 setting_locked_by_parent` like `PATCH /settings`, and its saved document carries the parent's values. |

**Unchanged and recorded:**
- **The Main feed** is already friends-first or chronological, so it is not personalised.
- **The exact profile lookup** (`POST /pullUser`) is not a list, and profile visibility applies.
- **16-10:** no precise location, ads, purchases or sale of data. All of these were already true.

**Limits (not built here; backlog):**
- Verse member search and the public Verse Library are not filtered by the owner's age.
- An adult's own `allowPersonalization: false` doesn't switch off the Verse "for you" feed (an existing adult-side gap).
- A group can contain members the teen doesn't know: they must be the inviter's friends, not the teen's.

**For android:**
- Handle `409 setting_limited_by_minor_mode` like `setting_locked_by_parent`.
- Optionally, show `meta.minorMode.limits` as disabled choices.
- No other wire change: refusals reuse `dm_policy_blocked`, hidden accounts are absent, and the feed keeps its shape.
- **MAIN UI TOUCHED: none** (server only).

### 40.1 Proof

| Evidence | Result |
|---|---|
| `npx vitest run tests/minorMode014.test.mjs` (new; the REAL rules, DM policy and share search against memory tables) | **25/25.**<br>- **The rules:** adult, 16-17, unknown, restricted, and each parent loosening; learning needs personalisation.<br>- **Settings:** clamping, the limits and the 409; `feedModeFor`.<br>- **From the database:** 16-17 by birthday, by store signal and by unknown age; the parent-loosened teen; the adult. Unreadable rules throw, and the fallback answer is the minor defaults.<br>- **DMs:** a stranger is refused with the ordinary friends-only text; a friend, the loosened teen and an adult are allowed. An existing thread is refused only toward a minor from a non-friend. Unreadable rules deny.<br>- **Discovery:** the hidden set for an adult viewer; none for a 16-17 viewer; an unknown-age viewer is filtered. The share route drops hidden accounts, and unreadable rules answer 503.<br>- **Wiring:** 13 source pins, one per consumer. |
| Negative control | The same file on a copy without the DM-policy and share-search changes: **4 fail** (both DM tests, the fail-closed test and the share route). |
| `npx vitest run tests/parentLockSettings.test.mjs` | **9/9.**<br>- An adult saves `everyone`; a 16-17 account gets 409 for `everyone` and for personalisation on, but may choose `none`; a parent's loosening lets the teen choose `everyone`.<br>- `GET /settings`: the teen sees `friends` / off with its limits; the adult sees the stored values with `active:false`.<br>- **Verse settings:** clamped on read. A save answers 409 for a minor's own loosening and 409 for a parent-set path, and a parent-allowed value saves with the parent's values. |
| Fixture updates | `mainBatch5R3ShareIdentity` and `mainBatch5ProfileCardsSaves`: the fixture accounts get adult birthdays, because an account without one is now (correctly) in minor mode. `msgMediaSafetySend`: the DM-policy stub lists the new export. |
| Whole vitest | **3510/3510, 0 failed files.** |
| node:test touching the changed modules | `modMediaSafetyNormalizer` 11/11. `phase6DmStack`, `verseReadRule` and `phase8bClosureFixes` fail **identically on the base `51be25f4`**: they need an external proof gateway or `RORA_PROOF_STATE`, so the failures are environmental and not counted. |
| Recommendation V2 contract scripts | `recommendationV2Integration` ok, `recommendationV2Longitudinal` ok. |
| Bindings | Refreshed the 8 bound files changed here: `directMessagePolicy.js`, `settingsService.js`, `identityService.js`, `recommendationService.js`, `verseEventService.js`, `verseArch/verseService.js`, `messagingService.js` and `verseRootSettingsService.js`. `checkLegalRelease` is identical to the base (the same 21 issues: 4 inherited plus android's client files). `activationAllowed=false`. |

### 40.2 PS-SEC-DEP-025: a release grant step (coordinator decision #1334)

`check_go` has no override, and no r2 server task allows `backend-dependency-update`. 025 is therefore a **step of the Round 3 release proposal** (precedent #186, like the portal dist build). The status is **prepared, applying at the release 2 grant**.

**In the owner-granted session, before the deploy, in `backend-logic`:**
1. `npm install axios@1.21.0 multer@2.5.0 sharp@0.35.5 body-parser@2.4.0`.
2. `npm audit fix` (no `--force`), for proxy-addr, follow-redirects and qs, and zod within its `^4.3.6` range.

Only `package.json` and `package-lock.json` change.

**Gates before the deploy:**
- whole vitest and node:test green;
- `npm audit --omit=dev` with 0 critical and 0 high.

The receipt records the `package-lock.json` sha256.

## 41. Round 2: PS-OPS-INFRA-048 read-only audit role (migration 14); PS-SEC-CI-055 / PS-SEC-CI-021 CI on every push, history secret scan, `rel.mjs` in the repo with a CI gate (PS-OPS-INFRA-037, O-3); PS-OPS-INFRA-036 off-host copy and recovery runbook

**State:**
- 048, 055, 021 and 037: **fixed-unverified on source**.
- 036: **partially fixed on source**. The off-host copy step and the runbook are built; the destination (O-4) and the restore proof run under the release 2 grant.
- 034's register entry is brought in line with §39 (fixed-unverified).
- **MAIN UI TOUCHED: none.**

### 41.1 PS-OPS-INFRA-048: the read-only audit role (owner C5)

**Migration 14** (`PLATFORM_SWEEP_2026-10-30_14_audit_reader_role.sql`, sha256 `4340564455e4b15c…`; rollback `56cd35d279d0a166…`). **SENSITIVE:** a new login role, so auth semantics. Pre-approved (A3).

**The role, `rora_audit_ro`:**
- LOGIN, NOINHERIT, 3 connections;
- no superuser, createdb, createrole, replication or bypassrls;
- `default_transaction_read_only=on`, 30 s statement timeout, 2 s lock timeout, 60 s idle-in-transaction timeout;
- **no password in git.** The owner sets it in the grant session.

**Schema `sweep_audit`:**
- `row_count(regclass, [time column, since])`: any user relation; system relations and the schema itself are refused.
- `value_counts(regclass, column, [time column, since])`:
  - accepts enum, boolean, or a text column listed in `sweep_audit.countable_columns` (24 status/code columns seeded);
  - refuses more than 100 distinct values or any value longer than 64 characters, so a mislisted free-text column can't leak content.
- Both are SECURITY DEFINER with `search_path=pg_catalog`. EXECUTE is revoked from PUBLIC and granted to the role only.

**What the role can't do:** SELECT any application row, write, or create objects. Catalog and statistics reads work as for any role. It keeps what PUBLIC holds: on live, SELECT on 4 extension/`net` views and tables, and EXECUTE on 1 definer function (`get_app_user_id`), names in the prerequisite read.

**Live prerequisites** (read-only, `evidence/catalog/r048-audit-role-prereq.mjs` with results):
- PostgreSQL 17.6;
- the runner `postgres` has CREATEROLE (not superuser) and owns the database, so it can create the schema;
- both names are free;
- PUBLIC has CONNECT;
- `pg_hba_file_rules` isn't readable, so whether pg_hba admits the new role is **UNKNOWN (owner checks at the grant)**.

**The sweep read client** (`evidence/catalog/ro-client.mjs`):
- uses the role whenever `~/.config/rora-sweep/audit-db.env` exists (`AUDIT_DATABASE_URL`, mode 600 enforced);
- otherwise falls back to the privileged copy, and every result now records `identity` and `sessionRole`;
- with `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, refuses the fallback.

`r048-audit-role-verify.mjs` is the post-apply live check, including the D-066 read as the role.

**Release 2 entry (migration 14):**
- **Prerequisite reads:** the role and schema are absent, and the runner can create roles. The migration's own DO block refuses otherwise.
- **Apply:** any time before or after the backend deploy, since no backend code depends on it.
- **Then:** the owner runs `\password rora_audit_ro`, writes `audit-db.env`, and adds a pg_hba line if the connection is refused.
- **Verify:** run `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 node r048-audit-role-verify.mjs`. Expect `pass: true`: read-only, row read 42501, write 25006, counts work, the runtime identities denied, and the D-066 read of `countable_columns`.
- **Then (owner):** remove `~/projects/rora/backend-logic/.env` from rora-Server. In-repo `rel.mjs` no longer reads it.
- **Rollback:** the paired file drops only the schema and the role. It refuses if the role owns objects or holds an outside grant. No application data is touched.

### 41.2 PS-SEC-CI-055 / PS-SEC-CI-021: CI as a gate (owner C6)

**Triggers.** `Rora Baseline Checks`, `Secret Scan` and the new `Rora Backend Suites` run on pull requests and on every push to `main`, `master`, `server/**`, `android/**` and `ios/**`.
- Superseded runs are cancelled, except on `main` and the release branches `*-r`, whose every commit may be deployed.
- The public-schema exposure job stays on main/PRs: it reads the live catalog through a repository secret.

**`Rora Backend Suites`:**

| Job | What it runs |
|---|---|
| Backend Vitest (whole suite) | The baseline is zero failures (#217), so any red test fails the run. |
| Security Node Suites | The release CI-gate tests, plus 9 migration/security proofs on disposable `postgres:17`: L1 evidence, held texts, deletion review, TAKE IT DOWN, least privilege, the audit role, parent links and controls, age-signal sequences. |
| Legal Artifact Integrity | `assertLegalArtifactIntegrity({verifySources:true})`. Runs only on `*-r`, main and PRs, because server-only and client-only trees each carry the other's binding hashes. |

**`Secret Scan`, history job.** `scripts/security/scan-secret-history.mjs` applies the same rules (now in `secretRules.mjs`) to every line added by every commit in the pushed commit's history.
- `parking*` is excluded by pathspec (020 accepted), so git never hands those files over.
- Reviewed historical hits are keyed by path, rule and **git blob** in `.secret-scanner-history-baseline.json` (180: 176 PS-SEC-REPO-018, 3 PS-SEC-REPO-019, 1 template). No value-derived data is stored, and a cherry-pick of the same content is still recognised.
- The scan is scoped to `HEAD`, so one role's new hit never turns another role's branch red. R carries every merged branch's history.

**Defect found and fixed (021).** The existing tree scan exited `ENOBUFS` on every sweep branch: `git ls-files -z` is 3.4 MB, over `execFileSync`'s 1 MiB default buffer. So the secret scan couldn't pass on any sweep branch.
- With `maxBuffer` set, it found 32 database-URL matches. Classified without printing values: loopback/disposable harnesses, templates, reserved hosts, container-internal fixtures.
- They are allowlisted with reasons, using the scanner's own fingerprint, which is the existing allowlist format.

**Inherited red check fixed (055).** `test:privilege:phase3` (the Admin Control Plane job) failed on the base: `observerArch/contextBuilder.js` passed the whole context through the numeric redaction, which dropped the constant `contract` block (read-only, `versePrivateContentIncluded:false`).
- The fix keeps that constant block; observed data stays numeric-only.
- `legalCompletion` 7/7 is unchanged.
- `intelligenceTiers.verify.mjs` fails identically with and without the change. It isn't in CI, and needs a provider configuration.
- The binding is refreshed.

**`rel.mjs` in the repo (O-3, PS-OPS-INFRA-037):** `infra/release/rel.mjs`, sha256 `83ab9619739f1b2f…`, derived from release 1's `rel-ps1.mjs` (`687a34b4…`). The diff, body only:
- no hard-coded home paths;
- no read of the backend `.env`: Railway via `RAIL_TOKEN=cli` or `RAILWAY_PROJECT_TOKEN`;
- the fingerprint key at `REL_FINGERPRINT_KEY` or `~/.config/rora-release/fingerprint-key`;
- a `ci <sha>` command;
- **`deploy` first requires the CI gate.**

**The CI gate** (`infra/release/ciGate.mjs`, sha256 `547d0ad29e19a071…`) requires every required workflow, and each named job, to have passed in a **push** run on the **exact** commit.
- The newest run decides, so a later red run is never hidden.
- A skipped job is not a pass, so the legal job must have run (on `*-r`).
- It reads GitHub with `REL_GITHUB_TOKEN` or `~/.config/rora-release/github-token` (mode 600), and never prints the token.

**Dependabot.** `.github/dependabot.yml` covers the 7 npm lockfiles, embed-worker pip and Actions, grouped minor/patch. GitHub reads it from the default branch, so it is active after the seal.

**Not added:** CodeQL. It isn't in the owner's C6 list, and code scanning on a private repository needs GitHub Advanced Security.

**Proof (local):**

| Check | Result |
|---|---|
| `node --test infra/release/ciGate.test.mjs` | **10/10.** All green passes. Refused: a missing run, another commit, a PR run, a later failure, unfinished, skipped or absent legal job, a malformed SHA, no token. A GitHub error names no token. Job names are pinned against the workflow files. |
| `rel.mjs ci` refusal paths | A malformed SHA and a missing token each give `FAIL` with a constant message. |
| The 9 proofs, run as the workflow runs them | All pass: 28, 20, 11, 7, 10, 19, 18, 15, 11. |
| Baseline backend jobs | `check:syntax`, `test:protected-data` 80, privilege phase1 144, phase2 33, phase3 (passes after the fix), phase4 15, `test:privilege`, `test:command-panel-phase6`: all exit 0. |
| `test-secret-scanner.mjs`, `test-secret-history.mjs` | Pass: history found after deletion, redacted, parking excluded, blob baseline survives a cherry-pick, a new hit fails, ref scoping, allowlists. |
| Tree scan / history scan | Pass: 29,969 files; 2,258 commits of HEAD. |
| Whole vitest | **3510/3510, 0 failed files.** |
| Workflow YAML | Parses; job names match `ciGate.REQUIRED`. |

**Not proven here:**
- No GitHub Actions run was read. rora-Server has no GitHub API token or `gh`, so whether Actions is enabled for the repository and within its minutes is **UNKNOWN (owner supplies)**.
- This push is the first branch push that triggers the new workflows.
- **For release 2:** R must have green runs of all three workflows before `rel.mjs deploy` accepts it. If Actions can't run, the deploy is refused, and the owner decides. No agent routes around the gate.
- The frontend lint/build job on R runs android's client: android owns it.

### 41.3 PS-OPS-INFRA-036: the off-host copy and the recovery runbook (owner C1)

**Off-host copy.** `infra/vps/recovery-backup.py` gains a configured `offhost` step. After each successful point:
- it runs `rclone copyto --immutable` to the owner's remote;
- it verifies by reading the copy back and comparing sha256 (or by listed size, for a list-only credential);
- it records `offhost` in the status file;
- failures are constant codes, never provider text.

**Review signal:**
- `offhost_copy_failed`, `no_offhost_copy` and `newest_offhost_copy_older_than_a_day` (26 h) open review;
- review **escalates** after 36 h, because only the off-host copy survives host loss;
- a job without `offhost` keeps its exact status shape.

**Supporting changes:** `install-recovery.sh` notes a missing rclone. The example config carries `"offhost": null`.

**Runbook** (`infra/vps/recovery-runbook.md`):
- what a point holds;
- key custody (the private key is never on the VPS; the owner keeps it in the password manager plus an offline copy);
- off-host setup, with a write-only VPS credential and provider lifecycle retention;
- the **restore to a different host**, with the existing tools: fetch, decrypt and hash check (`recovery-backup.py --decrypt`), fresh authority (`exportRestorePrivacy.mjs`), quarantine container and import (`restoreQuarantine.mjs`), storage manifest check, counts against `rora_audit_ro`, destroy;
- RPO/RTO definitions and the receipt.

The runbook states what it does **not** prove: promotion to production, and PITR.

**Proof:** `unshare -r python3 infra/vps/test_recovery_retention.py` **17/17**, the 9 existing tests plus 8 off-host ones:
- copy and read-back, and list verification;
- a corrupt read-back fails;
- provider text is never stored;
- missed copies keep the last good copy and escalate at 36 h;
- a failed backup copies nothing;
- invalid remotes are refused before any call;
- the unconfigured shape is unchanged.

**Owner and grant steps (release 2):**
1. **O-4:** the destination, plus a write-only credential for the VPS and a read-only one for the restore host; lifecycle retention ≥ 30 days.
2. The key in the password manager, plus an offline copy.
3. **In the grant session:**
   - install rclone;
   - write `/etc/rora-recovery/rclone.conf` (600);
   - add `offhost` to the config;
   - run `install-recovery.sh` from R;
   - one `systemctl start rora-recovery.service`, then `offhost.state=copied`.
4. **The restore proof** on rora-Server per runbook §4, with the owner's key: the receipt, the measured RTO, the recorded RPO; then `keyRecoveryTested` confirmed.

### 41.4 Bindings and limits

**Bindings:**
- `backend-logic/observerArch/contextBuilder.js` is refreshed. It is the only bound file changed.
- Android's cumulative binding request isn't folded here: no android client-source candidate exists yet (directive: once, with the candidate).
- `activationAllowed=false`.

**Limits:**
- 048's PUBLIC-held privileges are those every role has.
- The temp-table refusal comes from the read-only default, not a revoke: a temp table is session-local.
- The history scan doesn't inspect merge-conflict resolutions (`git log -p` shows no diff for merge commits). Their content comes from scanned commits, except for hand-edited conflict text.

## 42. Round 2: unknown-age accounts and the way out of minor mode (#1340); 707 log correlation; 041 code side; 056; CI minutes (#225); portal dist; android's six bindings

**State:** server-side work for the Round 2 server-source, **committed locally only**. The SSH agent on rora-Server holds no key this turn (`Permission denied (publickey)`), so nothing could be fetched or pushed (§42.10). **MAIN UI TOUCHED: none.**

### 42.1 Unknown-age accounts and minor mode (PS-SAFE-API-014 follow-up, coordinator from #1340)

**Live count** (read-only, `evidence/catalog/r014-unknown-age-counts.mjs` with results; counts only):

| What | Count |
|---|---|
| Accounts | 43 |
| Age known (a birthday in either representation) | 12 |
| **Age unknown** (no birthday at all) | **31** |
| 16-17 by a plain birthday / minor by the sealed flag | 0 / 1 |
| Store age signals | none yet: `account_age_signals` is created by migration 07 at release 2 |
| Unknown-age accounts by role | 31 `user` (no system or seed accounts) |
| Signed in within 90 days / created within 60 days | 0 / 0 (28 have no recorded sign-in) |
| Own Verses / authored posts / Verse memberships | 1 owner of 1 Verse (of 85) / 8 authors of 12 posts / 19 members |
| Held for eligibility review | 0 (the column is NOT NULL, default false) |
| Pending deletion | 0 |
| **Owner-controlled accounts 28 and 30** | both present, **both with a known age** |

**The way out of minor mode already exists, and nothing silent happens to an active adult:**
- `requireAuth` answers `403 birthday_required` on every non-recovery route for an account with no known age (`middlewares/requireAuth.js`, unchanged since before the sweep). Such an account can't use Rora until it adds a birthday.
- The client shows the birthday step. `POST /auth/complete-birthday` saves it once (`birthdayService.js`, 902 lock): a second date answers `409 birthday_locked`, and an under-16 date is held for review, never saved.
- Minor mode is read fresh on every decision (`minorModeRules.js`: no cache). An adult birthday gives adult rules on the very next request. A 16-17 birthday keeps minor mode, correctly.

**What the 31 dormant accounts see at release 2, until they sign in and add a birthday:**
- they are hidden from adults in people search, profile-share recipients and Verse recommendations;
- strangers can't start a DM with them;
- the 1 Verse one of them owns leaves adult Verse recommendations.

Nothing changes for any account with a known age.

**Proof:** `tests/minorModeUnknownAgeExit.test.mjs` **3/3**, with the REAL rules, completion handler and save model on memory tables:
- before: minor mode, hidden from an adult, `birthday_required`;
- an adult date once: adult rules and visible again on the next read, then `birthday_locked` for a second date;
- a 16-17 date keeps minor mode;
- an under-16 date answers `eligibility_review_required` and saves nothing.

**Release 2 entry:** re-run `r014-unknown-age-counts.mjs` before the deploy and record it. The owner confirms that the account they use day to day has a birthday (28 and 30 do).

### 42.2 PS-UX-IOS-707: one read-only log correlation

`evidence/r707/r707-log-correlation.mjs` (Railway's read-only log query, CLI login; aggregates only) covers deployment `8bb1a0cd` (`76f721a6`, live then), 2026-10-29 00:00-01:10Z:
- 1,835 completed requests: 200 ×1,383, 204 ×303, 206 ×91, 404 ×32, 304 ×10, 201 ×7, 409 ×6, 401 ×2, 202 ×1. **No 5xx, none over 5 s** (max 1.96 s).
- **Around the iPhone's failed preview and retry** (00:10:42.871Z), from 00:09:30 to 00:12:00: 87 completions (62 ×200, 19 ×204, 6 ×404), max 1.8 s. Two aborted GETs at 00:11:35 and 00:11:57, open for 670 s and 200 s, so long-lived connections closing, not a page load.

**Result:** no server-side failure or slow request is visible near the iPhone's timeout. The request most likely failed before reaching the API, or was abandoned by the client.

A definitive match isn't possible: **the request logs carry no route**. The serializer keeps `req.route`, which isn't set where pino-http serializes. That is new finding **PS-MON-API-061** (P3, backlog): record the route pattern and accept a client request id. 707 stays deferred per the owner's triage.

### 42.3 PS-LEGAL-API-041: the code-side settings

- **`deployed_scheduling`:** new `roraArch/services/maintenanceOperatorAlert.js`, wired into the essential scheduler.
  - When a maintenance job fails three claimed runs in a row over at least ten minutes, it emails the operator inbox. This covers `essential.account_deletion` (the purge; a request waiting for the root review is named as a likely cause), takedown alerts, known-content recovery and the rest.
  - Reminders come every six hours while it keeps failing, and a success resets the count.
  - The route is `RORA_MAINTENANCE_ALERT_EMAIL`, falling back to the live `RORA_MEDIA_ALERT_EMAIL`. That is the takedown precedent, so no new variable is needed at release 2.
  - The message carries the job name and a constant code only. It never throws into the scheduler, and a missing route is logged once.
  - The binding for `accountLifecycleScheduler.js` is refreshed.
- **`absence_and_removal`:** the legal case watch already emails (`shared/legalCaseAlerts.js`). On rora-Server, `~/.config/rora/legal-case-watch.env` has `RORA_LEGAL_ALERT_SEND=false` (read: names and the send flag only), so its alerts reach only the local journal. **Owner step:** set it to `true`, with the address set to the platform mailbox. The sender also needs the privileged `.env` (§42.4).
- **`origin_and_cdn`:**
  - The O-7 token can't read cache rules, transform rules, Workers routes or zone settings: 403, codes 10000 and 9109 (`evidence/r041/r041-origin-cdn.mjs` with results).
  - **Passive HTTP** (`evidence/r041/r041-passive-cache.txt`): an arbitrary `.jpg` path on the API host answers `cf-cache-status: DYNAMIC` twice, so the default-bypass rule is in effect (Cloudflare's extension caching would have cached it). `/media/v1/o/…` answers `BYPASS` under the origin's `no-store`, so the media rule respects the origin.
  - The rule configuration itself needs a token with Cache Rules, Transform Rules, Workers Routes and Zone Settings read (**owner, O-7 re-scope**), or the owner's screenshots.

The other 041 facts stay with the owner and coordinator: O-6, O-9, O-10, the advance notice and the texts.

### 42.4 Correction to PS-OPS-INFRA-048 (§41.1)

The legal case watch and the privacy-delivery expiry timers run on rora-Server from `~/projects/rora/backend-logic` (user timers, read 30 Oct). They import `shared/db.js`, which loads that checkout's `.env` and refuses to start without the service key.

So **removing the privileged `.env` copy would stop the legal deadline watch.** That release step now waits until those two timers move (to the data VPS or Railway) or get their own scoped environment. **Owner decision.**

The sweep's own reads still move to `rora_audit_ro` (migration 14).

### 42.5 PS-SEC-API-056: Verse link resources are http(s) only (server half of android PS-SEC-WEB-402)

- **At create:** the one content check both create paths call before any insert (`validateResourceTypeContent`) now refuses anything but an absolute http(s) address without credentials, with `422 URL_INVALID`. It reuses the Channel Hub account-link policy, so every Verse link follows one rule. The update schema carries no `url`.
- **At projection:** `shapeResource` projects `url: null` for a legacy row with another scheme. No data is rewritten.
- **Proof:** `tests/resourceLinkUrl056.test.mjs` **4/4**: `javascript:`, `data:`, `file:`, `vbscript:`, scheme-relative, relative, credentials, spaces and malformed values are all refused; http(s) passes unchanged; other types are unaffected; the projection filters.
- The resource contract scripts `verseResourcesContract` (2 ✗), `hybridClubResourceAdaptersContract` (11 ✗), `verseResourcesEndToEndContract` and `verseResourceModerationContract` show **identical** results with and without the change. They are inherited and not in CI.
- The `verseResourceService.js` binding is refreshed.

### 42.6 CI minutes (coordinator #225; owner fact: GitHub Free, Actions enabled, 2,000 minutes a month)

- `Rora Backend Suites` (whole vitest, security proofs, legal integrity) now runs only on `**-r`, main, pull requests and `workflow_dispatch`.
- Role-branch pushes keep Baseline Checks and Secret Scan.
- Every job has a tight `timeout-minutes`: 10-20 on role branches, 30 for the whole vitest on `*-r`. Superseded role-branch runs are cancelled.
- `ciGate.test.mjs` **11/11** pins the rule.
- The release gate is unchanged: R's push on `server/platform-sweep-r` runs all three workflows.

### 42.7 The admin-portal dist (Round 2 screens)

`check_go admin-portal-build` answered GO, with the verified state recorded. Then `npm ci` (from the unchanged lockfile) and `npm run build` in `rora-admin-portal`.
- **Output:** `backend-logic/priv-portal-dist`, `index-CN5x1g36.js` and `index-CcOtrPp8.css`, replacing the 76f721a6 build. That build carries the deletion review, takedown, store-revocation, held-text and reveal-scope screens.
- `privPortalMount` and `childSafetyL1Stage` pass **16/16**.
- `verify:production-layout` needs the protected-data keys and fails identically on the base.
- The dist isn't legally bound. A secret scan of the three files is clean.

### 42.8 Legal bindings

- **Android's cumulative request** (`legal-binding-request.json`, the six files the iMac's #1352 names: `Auth.jsx`, `pages/Login.jsx`, `main/utils/oauthErrorCopy.js`, `blocks/features/settingsBlock.jsx`, `AestheticPhoneSettings.jsx`, `AestheticPhonePostFocus.jsx`) is applied from **android `7249896a`**. Every `required` equals the file there, and every `current` equals this branch's value.
  - Android's candidate `7f1d6b11` couldn't be fetched (§42.10). Android reports its delta from `7249896a` as tests and docs only, and the iMac reports all six hashes equal at `7f1d6b11`.
  - **Before pushing, the next turn re-checks the six against `7f1d6b11` and amends if any differs.**
- **Server refreshes:** `accountLifecycleScheduler.js` and `verseResourceService.js`.
- **Combined view** (android `7249896a` client plus this server tree): **349/349 bindings match.** `activationAllowed=false`.

### 42.9 Owner decisions recorded

- **PS-U.05:** no backfill of existing media. The owner states the stored images are stock imagery with no user uploads. Closed by owner decision; nothing is scanned. The pinboard item is the coordinator's to close.
- **PS-SAFE-INFRA-007** (O-11): the Arachnid portal exposes no rate-limit control or published limit. The safeguard is the bounded 429 Retry-After handling, already proved. Proposed **closed by evidence** (register: verified).

### 42.10 Register reconciliation, and what is still open

- **Register brought in line with the work already done:**
  - 011: fixed-unverified (iMac pass #1311, plus §37);
  - 031: fixed-unverified;
  - 047: fixed-unverified (inert until the owner's grant steps);
  - 057: fixed-unverified;
  - 056: fixed-unverified (§42.5);
  - 012: stays **open**, partially fixed;
  - 041: stays open; code side in §42.3;
  - 048: correction in §42.4.
- **Still open: PS-SAFE-API-012 copy removal by media hash.** It is part of the owner's P0 decision. It needs a hash on `owned_media_objects`, set at admission (a migration), and removal of identical copies at the portal decision (§7.3).
  - Under the owner's no-backfill decision, only uploads after release 2 would carry the hash.
  - This is the next server item; the coordinator decides whether release 2 waits for it.
- **Not done this turn:**
  - the client-contract review of android `7f1d6b11`, because the commit can't be fetched;
  - the push of this work. The SSH agent holds no key.

  Both need the owner's agent reload.

### 42.11 Proof summary

| Check | Result |
|---|---|
| `minorModeUnknownAgeExit` | 3/3 |
| `maintenanceOperatorAlert` (rule, fallback, never throws, scheduler wiring) + `essentialScheduler` (embedded Postgres) + `legalCompletion` | 13/13 |
| `resourceLinkUrl056` | 4/4 |
| `ciGate.test` | 11/11 |
| `privPortalMount` + `childSafetyL1Stage` | 16/16 |
| `accountLifecycleWorker.pgproof`, `deletionWorkerRun.pgproof` | not run: they need an isolated stack from a recovery point (`--state`); identical at the base |
| Live, read-only | `r014-unknown-age-counts` (counts), `r707-log-correlation` (aggregates), `r041-origin-cdn` (403s), passive cache headers |
| Legal | `checkLegalRelease` on this tree: the 4 inherited issues plus client files that now match android's tree; combined view 349/349 |
| Whole vitest | **3522/3522, 0 failed files** |

## 43. Client-contract review of android `7f1d6b11` (review-pass)

**Scope:** the delta from `b5c927f4`, the pre-fix base whose client equals installed `ccee4b3f`. The backend, admin portal and shared trees equal my reviewed `eeb15315` (empty diff), so the review covers the 122 changed client files outside tests. That is a targeted security sweep plus contract checks, not a line-by-line approval of every file.

**Security** (ASVS 5.0.0 L2), over the 4,300 added lines:
- **HTML sinks:** none (no `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `srcdoc` or `javascript:`).
- **Navigation:**
  - The share-card redirect (`public/share-card-redirect.js`) follows only an allowlisted origin, the strict `/s/…` path, `rora_web=1`, with no credentials and no fragment.
  - Resource links open through `externalHttp` (http(s), no credentials), the same rule as server 056.
  - The guidelines links use `rel="noopener noreferrer"`.
- **CSP** (`vercel.json`, 400 client half):
  - `default-src 'none'`, `script-src 'self'`, `script-src-attr 'none'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, plus `X-Frame-Options`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`.
  - The client connects only to `VITE_API_BASE_URL` and LiveKit, both listed; `https:` sources cover `wss:` under CSP3.
  - Sign-in forms submit by script and OAuth starts with a GET redirect, so `form-action` doesn't block sign-in.
- **Static legal pages** are rendered at build time by React from repo content only (escaped).
- **Android:**
  - The data extraction rules exclude every domain for cloud backup, device transfer and cross-platform transfer, and `fullBackupContent=false` (401).
  - The manifest adds only those rules and the Play Age Signals library.
- **Browser storage:** the TAKE IT DOWN form keeps its payload in this tab's `sessionStorage` before the POST, so a retry reuses the same request id. That payload holds the claimant's name, email, optional phone and description.
  - It is cleared on receipt or on an editable refusal. Nothing goes to account storage.
  - This is a deliberate, documented exception to ASVS V14.3.3 (no sensitive data in browser storage): it prevents a lost or duplicated legal notice from a signed-out claimant, and it is tab-scoped and short-lived. Advisory, not blocking.

**Contract truth:**
- **Auth providers (703):** the server answers one boolean per provider; Apple is offered only when the server reports it ready.
- **TAKE IT DOWN (012):** the same endpoints and lookup, role values, statement version, `TD-` receipt and error codes as the server schema.
- **Gates (905, 901, 902):** `country_not_available`, `428 region_required` (sign-in fallback), `region_requires_adult` and `birthday_locked` are all the server's codes.
- **App update (057/409):** `426 update_required` and `/rora/main/app/version-policy`. No replay after a refusal; auth, Retry and CSRF replay never own a 426.
- **Held text (011, contract `.6`):** a receipt only for `202` `content_held` with `held:true`, a UUID `heldId` and an exact scope match, so a review is never shown as delivery. Contract `.7` follows in the later delta.
- **Play age signals (405/031):** the mapping equals contract `age-signal-2026-10-29.2`: statuses; tiers to provenance (A self, B guardian, C/D verified); lower-cased significant-change status; `installId`.
- **Showcase removal (717):** only `discarded:true` with `complete` or `retry_required` is accepted, and the draft is kept otherwise, as in contract `upload-status-2026-10-30.2`.

**Bindings:**
- Android's request at `7f1d6b11` lists the same six hashes as at `7249896a`.
- The 69 client bindings in server `5677e76c` equal the files at `7f1d6b11`.

**Limits:**
- the guarded ordinary build is still pending: it needs the consumable server-source with these bindings;
- A16 and iPhone physical proofs;
- the later 904/014/profile `.7`/share-CSP delta;
- no live verification.

## 44. Round 2: PS-SAFE-API-012 copy removal by media hash (coordinator decision on #1359: release 2 waits for it); bindings for the Round 2 server-source

**State:** PS-SAFE-API-012 is **fixed-unverified on source** (source + fixture + disposable DB). Its last open part, removal of known identical copies, is built. **MAIN UI TOUCHED: none** (admin portal only).

### 44.1 Where the image hash comes from (a correction to §7.3)

§7.3 said `owned_media_objects` has no hash, so a new column and a backfill would be needed. That reading missed the link that already exists:
- **Every user upload** goes through `uploadToBucket` → `stageMediaUpload` → `reserve_media_upload_v1`. That function inserts the `owned_media_objects` row and a `media_upload_stages` row with the **server-computed sha256** and the new `object_id`, in one transaction. This covers posts, messages, profiles, Verses, resources and Look Into.
- A stage row is kept while its object exists. `2026-09-10_media_case_retention.sql` deletes only stages whose storage object is gone and unreferenced.
- **Live, read-only** (`evidence/catalog/r012-copy-removal-prereq.mjs` with results):
  - 35 of 35 live uploaded objects carry a stage hash, and none lacks a stage;
  - Channel Hub attachments carry their own sha256 (8 of 8);
  - `media_storage_references` maps objects back to content for 11 tables;
  - the stage table has no index on `sha256`.

So the hash **is recorded at admission** for every upload, going forward, with nothing to backfill. The owner's no-backfill decision holds: historical stock objects (no stage) are counted as `unhashedObjects`, never matched by guess. **No new column and no change to the live upload path.**

### 44.2 What changed

**Migration 06 amended** (not applied yet; release 2), sha256 `8b1d278bda4f2587…` (was `f3695e90…`); rollback sha256 `9554242aaee61b57…` (was `de4fa0d1…`):
- `takedown_requests.removal_record jsonb` (an object or null).
- The record trigger now also refuses:
  - a change to a removal record once written;
  - a removal record on any status other than `removed`.
- Two plain indexes on existing tables: `media_upload_stages (sha256) WHERE object_id IS NOT NULL` and `channel_hub_message_attachments (sha256)`.
- The rollback drops the two indexes too; the indexed tables and their data stay.
- **Sensitivity unchanged:** SENSITIVE (legal semantics), pre-approved.

**`moderationArch/privilege/takedownCopyRemoval.js` (new):**
- `parseNamedSubjects`: 1-20 named items, of the seven moderation subject types that carry content, with ids in their shape. Own-property lookups, so `__proto__` is refused like any unknown type. That bug was caught by the test.
- `findIdenticalCopies` (read-only), the chain:
  1. the named items' live objects;
  2. their admission hashes;
  3. every live owned object with the same hash;
  4. every active reference to those objects, mapped to its moderation subject;
  5. any reference that isn't a subject (a Verse resource, cover or Verse, a Channel Hub message) is listed under `manual`, for a person.

  A lookup failure refuses with 503, so a removal never runs on a partial list.
- `resolveTakedownSubjectOwner`: posts and comments through the report path's resolver; messages and profiles are read here. It is only used when an item has no moderation state yet.
- `removeTakedownContent`: copies are found **before** anything is removed, then the named items and the copies are removed. Every outcome is recorded (`removed`, `already_removed`, `not_found`, `failed` with a constant code). `complete` is true only when every **named** item is removed or was already removed.

**Portal route `POST /takedown-requests/:ref/decision`:**
- `removed` now requires `subjects` and the `remove_content` capability.
- The whole flow runs inside the correlated audit (`auditedChange`): validation, then the `remove_takedown_content` step, then the `decide_takedown_request` step.
- Each item is removed by the router's existing `performContentRemoval`: guard, admission, moderation event, audit, reason code `illegal_content`, note `TAKE IT DOWN <reference>`. An item with no state row first gets one, as the report decision does (never replacing a row written meanwhile).
- The media gateway already refuses a removed subject's bytes (`legal_media_authority` checks `visibility_state`), and the state change invalidates the CDN.
- **When a named item can't be removed:** `502 takedown_removal_incomplete` with the record. The notice stays open, and the audit shows attempted, then failed, with completed step `remove_takedown_content`.
- **Otherwise** the notice closes as `removed` with `removal_record` stored, and the audit payload carries `copiesRemoved` and `copiesOutstanding`.

**Notice service:** `validateTakedownDecision` is shared, `decideTakedownRequest` requires a removal record for `removed`, and the detail read returns `removal_record`.

**Portal screen** (`TakedownRequestsScreen.jsx`):
- "Removed" asks for the items, one per line as type and id;
- after a decision, or an incomplete one, it shows each named item's outcome, the copies removed and outstanding, and the items to remove by hand;
- a closed notice shows its stored record.

The dist is rebuilt under `check_go admin-portal-build` (`index-DN5D5aj_.js`).

### 44.3 Proof

| Check | Result |
|---|---|
| `tests/takedownCopyRemoval.test.mjs` (new; the real finder, resolver and orchestration on memory tables) | **8/8.**<br>- Copies found across posts and Verse profiles; a Verse resource and a Channel Hub message listed for a person.<br>- Not copies: the named item itself, an inactive reference, a deleted object, another hash.<br>- A historical object counted as unhashed.<br>- A lookup failure is a 503.<br>- Subject parsing, including `__proto__`.<br>- Owner resolution for the message and profile types.<br>- Find-before-remove ordering; outcomes; the incomplete rule; failed copies counted outstanding; raw error text never stored.<br>- `removed` requires the record, which is stored. |
| `tests/takedownRequests.test.mjs` (route) | **15/15**, including:<br>- `removed` without items: `takedown_subjects_required`; a bad id: `takedown_subjects_invalid`.<br>- A named item not found: 502 with the record, the notice still `received`, the audit failed at `remove_takedown_content`.<br>- An already-removed item: 200, `removal_record` stored, the decided audit with both steps and the counts. |
| `node tests/takedownRequests.pgproof.mjs` (disposable PostgreSQL 17, through `service_role`) | **9/9.** Two new checks: the record is written once with `removed`, then frozen (a change or a null refused; on another status refused; a non-object refused); the two indexes exist, and the rollback drops them while the indexed tables stay. |
| `privPortalMount` + `childSafetyL1Stage` (rebuilt dist) | 16/16 |
| Whole vitest | **3530/3530, 0 failed files** |

### 44.4 Release 2 entry (replaces §4.3's file hashes)

- Migration 06: `8b1d278bda4f2587…`; rollback `9554242aaee61b57…`. Re-read the names at the grant: `takedown_requests` absent, and the two index names free.
- **D-066:** the portal list as `service_role` (§4.3). The removal path writes only through the existing moderation tables.
- **No production notice is filed for a test.** The copy path is proven on fixtures; a live proof runs only on the owner's benign item under the owner's word.

### 44.5 Limits

- **Copies match by exact bytes** (sha256), as the owner decided. A re-encoded or cropped copy is a different hash: a person finds those through the notice's locations. Perceptual matching is not built.
- **Items listed under `manual`** (Verse resources, covers, Channel Hub messages) are removed by a person with the existing tools; the record counts them as outstanding.
- **At most 200 copies per decision.** ~~Beyond that, `copiesTruncated` is set and deciding again removes the next ones.~~ **Corrected (iMac #1377 R3):** that sentence was false at `ef6d8c8a`: a run with failed, hand-only or truncated copies still closed the notice, and the closed notice refused a further decision. The continuation that makes it true is §47.3.

### 44.6 Legal bindings for the Round 2 server-source (directive replacing #226)

- **Android's cumulative `legal-binding-request.json` at `dcef3550`** (android's branch head when this source was published; the last published client-work is `205fe738`, #1363) lists 8 files: the six of #226, plus `rora-frontend/src/main/settings/SettingsPage.jsx` and `rora-frontend/src/MainShell.jsx`.
  - Every `required` hash equals the file at `dcef3550`.
  - The six were already applied; the two new ones are folded here.
- **Server refreshes:** `privilegeRouter.js`.
- **Combined view** (android `dcef3550` client plus this server tree): **349/349**. `activationAllowed=false`.

## 45. PS-AGE-API-904 contract truth (android #1366, coordinator directive): the parent-link version and the operation result

**State:** fixed on source, **after** the Round 2 server-source `ef6d8c8a` (#1369) was published. This is a small additive delta for the iMac's review and android's incorporation. **MAIN UI TOUCHED: none.**

**What was wrong** (android's report at `c6ec95a5`, confirmed in code):
1. `PARENT_LINK_VERSION` was still `parent-link-2026-10-30.1`, and the contract's own `GET /parent-link` example said `.1`, while the published contract is `.3`.
2. `GET /parent-link/operations/:id` returned `operation.result` as the item fields only. The contract says `result` is "the original answer body", and a same-key retry answers `{ ok: true, operationId, …item }`. **The code was wrong.**

**What changed:**
- `PARENT_LINK_VERSION = "parent-link-2026-10-30.3"`, equal to the contract's `version`.
- **Every** parent-link answer now carries `version`: success and refusal alike, through the shared `handler`/`send`, the data download and `/usage/heartbeat`. It is additive: no other field changes.
- `operation.result` is now exactly the body a same-key retry answers: `{ ok: true, operationId, …item }`. Also additive: `ok` and `operationId` were added inside `result`; the item fields are unchanged.
- **The contract** (`contracts/parent-link-contract.json`, still `.3`): the overview example says `.3`; a new `envelope` entry states the version rule and records this clarification; `operations.lostAnswer` and the operation endpoint describe the result exactly.

**For android:** clients that ignored those fields need no change. `version` is now present on every answer, and `operation.result` gains `ok` and `operationId`.

**Proof:**
- `tests/parentLinkRoutes.test.mjs` (with `parentLockSettings`) **14/14**: the version equals the contract's, and refusals (400, 503) and a success answer carry it.
- `node tests/parentLinks.pgproof.mjs` **18/18**: `readOperation(...).result` deep-equals the same-key retry body.
- `node tests/parentControls.pgproof.mjs` **15/15**.
- Neither changed service file is legally bound.

## 46. Binding check against android's final request (`5cb1ac07`, BOUND FILES FINAL: yes) and the Round 2 delta server-source

**State:** no change needed. The Round 2 delta server-source is **`bc7626fe`** exactly (coordinator note for exec `server-mvvgvx5i-p8nmg`). It is a delta from `ef6d8c8a` (#1369): §45 (the 904 contract truth) plus this check. **MAIN UI TOUCHED: none.**

**The check:**
- android's cumulative request `docs/reports/platform-sweep-2026-10/android/legal-binding-request.json` at **`5cb1ac07`** (`boundFilesFinal: true`, base `dcef3550`) lists **8** files. Its `required` hashes are unchanged from the request at `dcef3550` that `ef6d8c8a` folded.
- **8/8** `required` hashes equal the sha256 of the file bytes at `5cb1ac07`.
- **8/8** equal `shared/legal/release.json` `sourceBindings` at `bc7626fe`. So `release.json` is not amended.
- **Combined view** (the `rora-frontend/**` bindings read at android `5cb1ac07`, every other binding read at `bc7626fe`): **349/349**, with 69 frontend bindings taken from android. `activationAllowed=false`.
- `node scripts/checkLegalRelease.mjs` on the server tree alone: the 4 inherited issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`), plus 21 `source_mismatch` entries, every one under `rora-frontend/`. Those frontend files are android's bytes, and they resolve in the combined view and at assembly.

**For android:** incorporate `bc7626fe` (not `ef6d8c8a`) once. Your bound files need no further refresh unless incorporation changes one.

## 47. iMac #1377 R1-R4 and #1379 (server-address-review 11 of 12): the 904 authority boundary, atomic data deletion, a fail-safe time limit, and 012 copy continuation

**State:** a new Round 2 server-source, a delta from `ef6d8c8a` (it includes `bc7626fe`, §45-§46). Register items:
- **PS-AGE-API-904:** fixed-unverified on source (R1, R2, R4 and the #1379 wording).
- **PS-SAFE-API-012:** fixed-unverified on source (R3).

**MAIN UI TOUCHED: none.** The portal screen changes (admin only); its dist is rebuilt at the grant.

**Contract:** `parent-link-2026-10-30.4` (`changedIn4` lists the client impact).

### 47.1 R1: the parent's settings, the controls, the restoration and the record in one transaction

**What was wrong** (`ef6d8c8a`): the controls RPC committed first; a separate Node settings writer applied the values afterwards, with no link or revision check. Four results followed:
- an end, or a newer revision, could interleave;
- a null unlock dropped the restoration record without restoring the value;
- a parent purge cascaded the link away without the close trigger.

**Also found while fixing it:** the live settings table carries `guard_age_settings_v1`, read read-only from production on 30 Oct (`evidence/catalog/r904-settings-guard-prereq.mjs` and its results; definitions, names and counts only). The guard refuses a protective (minor) account's looser privacy value unless `privacy_choices` holds that exact value. So the old path, with no choice record, would have answered 42501 on production for every loosened guarded path.

**Fix: migration 13** (not applied anywhere; release 2):
- **`parent_link_controls_v1`** keeps its signature. Under the operation lock and the link's row lock (`FOR UPDATE`), in one transaction, it:
  1. checks the revision;
  2. validates each restore entry (a locked, settings-shaped path with a value);
  3. writes the controls;
  4. calls the new internal **`parent_link_settings_write_v1`**, which:
     - writes the parent's privacy choice records (source `parent_link_v1`) for loosened guarded paths;
     - removes the choice records of released paths;
     - writes every parent setting value into `rora_main_settings`;
     - writes back the 16-17 default of every previously loosened path the parent no longer sets;
     - sets `updated_at = clock_timestamp()`;
  5. records the operation, with `restored` in the event detail.
- **The fence.** A removed setting lock with nothing left to write still moves `updated_at`. So the teen's own save (`save_main_settings_choices_v1`, compare-and-set on `updated_at`), and every `updateSettingsDocument` writer, is refused as stale if it read before the parent's commit. It then re-reads.
- **Unlock (null):** a loosened value returns to the default at once. A stricter value stays as the teen's own.
- **`parent_link_release_v1`** restores, removes the choice records, then deletes the controls and the usage. It is used by:
  - the existing `AFTER UPDATE` close trigger;
  - a new **`BEFORE DELETE` purge trigger** (`parent_link_purged_cleanup`, active links only).
  - When the teen's own account is the one purged, nothing is restored: its settings go with it. This was proven on the live cascade shape, without error.
- **Grants:** both internal functions have EXECUTE for nobody (owner only). `parent_link_delete_usage_v1` is removed (replaced, see §47.2).

**Service:** `writeControls` loses the `applyLocks` seam and the replay re-apply. The commit is the apply.

### 47.2 R2: deletion is atomic; the status read can't claim "nothing changed" while a change runs

- **`parent_link_delete_data_v1`** does all of the following in one transaction:
  1. the same-key replay and fingerprint check, under the operation lock;
  2. the link's row lock and the active/parent check;
  3. **`account_child_safety_hold_v1`**: under a hold, outcome `held` → 409 `data_deletion_unavailable`. Nothing is erased or recorded, and no reason is disclosed (the same rule as the purge);
  4. the erasure of exactly the scopes;
  5. the record.
- A failure anywhere erases nothing. `deleted` comes back sorted.
- **`parent_link_record_v1`** now records reviews and downloads only (no operation).
- **`parent_link_operation_v1`** tries the operation's lock with `pg_try_advisory_xact_lock_shared`. Every parent-link change holds that lock until its transaction ends, so:
  - `in_progress` → 409 `parent_link_operation_in_progress`;
  - otherwise the record, or absent (404 "nothing was changed by it" is then true).
- **Migration 13's prerequisites** now also require `privacy_choices`, `user_profiles` and `account_child_safety_hold_v1(bigint)`. All three are live; the last is from release 1.

### 47.3 R3: copy removal continues until it is truly complete (migration 06)

- **New table `takedown_removal_runs`**, append-only:
  - RLS on; the API role has SELECT and INSERT only;
  - a trigger refuses UPDATE and DELETE for everyone;
  - a CHECK requires `complete` to equal "the record's `namedOutstanding` and `copiesOutstanding` are numbers equal to 0, and `copiesTruncated` and `scanLimited` are false". A missing or malformed count can only be incomplete.
- **`record_takedown_removal_v1`**, under the notice's row lock:
  - appends the run;
  - closes the notice as `removed` (with `removal_record` = the run's record plus `run`) **only** for a complete run;
  - otherwise moves `received` to `in_review`. The deadline never changes;
  - a closed notice records nothing more.
- **The clock trigger** also refuses `removed` without a record and a complete run.
- **The finder:**
  - pages every lookup (500 per page, at most 20,000 rows, then `scanLimited`);
  - chunks the in-lists;
  - **skips copies whose moderation state is already `removed`**, so each run moves past the last one. It counts those as `copiesAlreadyRemoved`, and `copiesRemaining` beyond the batch of 200.
- **A run is complete only when nothing is outstanding:**
  - every named item and copy is removed or was already removed;
  - every hand-only item is attested by the operator (`manualResolved`, in this run or an earlier one, and only for items the lookup lists);
  - nothing is truncated or cut short.
- **Route:**
  - every `removed` decision is a run: `remove_takedown_content`, then `record_takedown_removal`;
  - an incomplete run answers **409** `takedown_removal_incomplete` (was 502) with the record, `run` and `noticeStatus`;
  - the detail read lists `removal_runs`;
  - `decideTakedownRequest` refuses `removed` (only a run closes it).
- **Portal screen** (source only): the run history, and a "removed by hand" tick per outstanding hand-only item. Each item is checked first (`already_removed`), so nothing is removed twice blindly.

### 47.4 R4: the time limit fails safe (`parentTimeLimit.js`, `requireAuth.js`)

- **Exits first:** the exits are decided from the request alone, before any read, so they stay open whatever fails.
- **A known reached limit stays 423** until its `resetsAt`, even when the usage refresh fails.
- **Otherwise an unestablished limit answers `503 parent_time_limit_unavailable`** (`Retry-After: 5`) on non-exempt work. That covers:
  - an unreadable usage;
  - a cold start with the supervised set unread, for an account that is not a known adult (a link ends when its teen turns 18; a known adult passes; a retry follows after 5 s);
  - an unexpected failure.
- **Unchanged:** a missing table means nobody is supervised, and after a successful read a failed refresh keeps the last set.

### 47.5 #1379 wording

- **Contract `envelope.rule`:** the version is on every **handler** answer.
- **`envelope.middlewareRefusals`:** requireAuth (401 and its account-state refusals), CSRF 403, rate limit 429 and the time-limit gate keep their shapes, with no `version`. No middleware was relaxed.

### 47.6 Proof

| Check | Result |
|---|---|
| D `node tests/parentControls.pgproof.mjs` | **28/28.** Disposable PostgreSQL 17 with the LIVE guard, the learning queue and the save function (definitions from the catalog evidence) and the live cascades, through `service_role`. Lock-held schedules use a third connection and `pg_locks`. Covered:<br>- R1 guard: 42501 without a choice; the parent's value persists with one.<br>- R1a: unlock → friends at once; end → friends.<br>- R1b: the end holds the lock → the write is 409; nothing written; status absent.<br>- R1c: two revision-0 writes race → one applies; the stored value equals the controls; superseding in order removes the old choice.<br>- R1, teen writer: a stale save gets 40001; after a re-read it saves with the locks; the unlock fence moves `updated_at`.<br>- R1d: a parent purge restores; the teen's own purge succeeds without restoring.<br>- R2a: a failure inside the transaction → 503, nothing erased, absent; the same key then completes once.<br>- R2b: the end holds the lock → 409, nothing erased, no record.<br>- R2c: same key, two payloads at once → one erases, the other 409, one record.<br>- R2d: changed data before a retry is never erased.<br>- R2e: an in-progress status gives 409.<br>- Hold: 409, nothing erased, no reason disclosed.<br>- R4 on real tables.<br>Earlier checks unchanged. Receipt: `evidence/r2-1377/parentControls-pgproof.json` |
| D `node tests/parentLinks.pgproof.mjs` | **18/18** (13's prerequisites added to its setup) |
| D `node tests/takedownRequests.pgproof.mjs` | **12/12.** New checks:<br>- `removed` only through a complete run; incomplete runs keep the notice open with the same `due_at`; a closed notice records nothing;<br>- the completeness CHECK refuses 7 complete-but-not-done records (outstanding, truncated, cut short, missing, string or null counts) and an all-zero incomplete one; a note is required to close;<br>- append-only for the API role (grants) and the owner (trigger); anon and authenticated get nothing;<br>- D-066 read;<br>- the rollback refuses while a run exists. |
| I `tests/takedownCopyRemoval.test.mjs` | **12/12.** Includes the iMac's two schedules, now fixed: 4 outstanding stays incomplete and the next run completes; with 201 copies the first run is incomplete with 1 remaining and the second skips 200 and completes. Also paging past one page and attestation rules. |
| I `tests/takedownRequests.test.mjs` | **15/15** (incomplete 409 with run 1 and `in_review`; the second run closes; runs listed) |
| I `tests/parentTimeLimit.test.mjs` (new) | **7/7** (the iMac's R4 case, day boundary, exits, cold start, last-set refresh, link end, missing table) |
| I `tests/parentLinkRoutes.test.mjs` | **15/15** (version `.4`; in-progress 409; the envelope boundary: requireAuth's 401 has no version and the contract says so) |
| iMac fixtures on this tree (negative controls; a REPRO "passes" only while the defect exists) | `evidence/r2-1377/`. **Parent boundary** (adapted only for 13's new prerequisites and to close a link left open, so each step stands alone):<br>- R1a, R1d and R4 no longer reproduce (friends, friends, 423 reached);<br>- R1b, R1c, R2a and R2b injected at seams that no longer exist (the Node settings writer; `parent_link_record_v1` on the deletion path; `from('rora').update`). Their lock-held equivalents are the schedules above;<br>- the catalog check names the removed `parent_link_delete_usage_v1`.<br>**Takedown:** both reproductions fail (incomplete).<br>**Envelope (#1379):** 1/1 still shows the 401 without a version, which the contract now states.<br>**Earlier 054 audit fixture:** its defects still don't reproduce. |
| Whole vitest (after the last code and contract edit) | **240 files, 3544/3544**, 0 failed (`evidence/r2-1377/whole-vitest-summary.txt`) |
| node:test touching requireAuth or the routers | `appleOAuthFlow` + `chatAttachmentLimits` + `realtimeSessionRevocation` **56/56**; `privPortalMount` **10/10**. `authOAuthContract` is 0/1 on the server tree only: `region_required` has no copy in the server tree's `oauthErrorCopy.js`. The same holds at `bc7626fe`, and android's `5cb1ac07` file carries it (the combined tree passes the copy check) |
| Legal | `checkLegalRelease` on the server tree: the 4 inherited issues, plus 21 `source_mismatch`, all `rora-frontend/` (android's bytes). Combined with android `5cb1ac07`: **349/349**, `activationAllowed=false` |

### 47.7 Release 2 entry (replaces the 06 and 13 hashes in §44.4 and §16.6/§41)

- **Migration 06:** `0cd677c8f3b090a2…` (was `8b1d278b…`); rollback `c684db80994525e0…` (was `9554242a…`).
  - Before applying: re-read that `takedown_requests` and `takedown_removal_runs` are absent and the two index names are free.
  - After: the D-066 read of `takedown_removal_runs` as `service_role`.
- **Migration 13:** `d05c910120beb8a6…` (was `b878c303…`); rollback `39ee128c0b9ed63e…` (was `da975466…`).
  - Before applying: re-read `privacy_choices` (columns, primary key), `guard_age_settings_v1` (md5 `1a77f191…`), `save_main_settings_choices_v1` (md5 `f4f6a57f…`) and `account_child_safety_hold_v1(bigint)` as in `r904-settings-guard-prereq`. If a definition changed, stop and re-prove.
  - **SENSITIVE:** it now also writes `privacy_choices` and `rora_main_settings` rows (parent-controlled paths only), and adds a `BEFORE DELETE` trigger on `parent_links`.
- **Portal dist:** the portal source changed, so the dist rebuild is a grant step. `check_go admin-portal-build` is refused in `server-address-review`.
- **Legal bindings refreshed:** `requireAuth.js` and `privilegeRouter.js`. Android's bindings are unchanged (`5cb1ac07`, §46).

### 47.8 Limits

- **Settings serialization covers every compare-and-set writer.** The file fallback `writeFileSettings` (dev only, when the table is missing) is outside it.
- **The cold-start fail-safe uses the request's age decision:** an account aged out but not yet unlinked by maintenance passes during a cold-start outage.
- **The takedown scan stops at 20,000 rows per lookup** (`scanLimited` keeps the notice open: engineering then).
- **Attestation records the operator's word** for hand-only items, audited with the run.
- **Not live:** everything here is source, fixtures and disposable databases.

## 48. iMac #1387 (server-address-review 12 of 12): the first-save fence, durable takedown work, the stale supervision set, and the uncertain 503

**State:** a new Round 2 server-source, a delta from `ef6d8c8a` (it includes `bc7626fe` and `cd266dfe`). Register items:
- **PS-AGE-API-904:** fixed-unverified on source (R1, R2 wording, R4).
- **PS-SAFE-API-012:** fixed-unverified on source (R3).

**MAIN UI TOUCHED: none.** The portal screen changes (admin only); its dist rebuild is a grant step.

**Contract:** `parent-link-2026-10-30.5` (`changedIn5`).

**#238** (the timestamp-only events cursor) is not in this source: a review turn, tracked P3, per the coordinator.

### 48.1 R1: the first settings save, and every other blind writer

- **The gap.** The live `save_main_settings_choices_v1` treated `p_expected IS NULL` ("I read no row") as "accept whatever row exists now". So a teen's first save could overwrite the row a parent's controls had just created.
- **Read-only catalog check** (`evidence/catalog/r904-settings-fence-prereq.mjs` and its results):
  - 43 settings rows, **0 without a timestamp**, so NULL can only mean "no row read";
  - the save function's text has no CR; its md5 is `f4f6a57f…`;
  - only three functions write `rora_main_settings`: this save, `reapply_age_privacy_v1` (protective, so tighter only) and `set_verse_favourite_v1` (favourites only);
  - EXECUTE on the save is granted to `service_role` only.
- **Fix: migration 13** now replaces that one branch:
  - **NULL inserts the row if none exists. A row someone else created is refused `40001 settings_changed_reload`, like any stale timestamp.** A row without a timestamp (none live) is still accepted.
  - Everything else is the live text.
  - **Drift guard:** the migration replaces the function only if its current text is exactly the reviewed one (md5 after removing CRs) or already this version (marker `#1387 R1`); otherwise it stops.
  - Grants are kept (`CREATE OR REPLACE`).
  - The rollback restores the reviewed live text, proven by md5.
- **Every writer.** The repo's blind-write contract (`settingsDocumentUpdate.contract.mjs`) scanned a fixed list of directories and missed `pushArch`. Its `savePushPreferences` read the document and wrote it whole with `upsertSettingsRow`, so it could put back a value a parent changed in between.
  - It now uses `updateSettingsDocument` (compare-and-set, retried on 40001).
  - The contract now scans every `*Arch` directory and `shared`.
  - The only blind upsert left is the signup bootstrap, which runs before any link can exist.

### 48.2 R3: the removal work is durable (migration 06)

- **New tables:**
  - `takedown_removal_hashes`: the notice's image hashes, append-only;
  - `takedown_removal_work`: one row per named item, copy and hand-only copy; outstanding until it settles as `removed`, `gone`, `attested` or `withdrawn` (a withdrawal needs its reason); a settled row never changes and no row is deleted (trigger).
- **`plan_takedown_removal_v1`** records the hashes and the items found **before anything is removed**, under the notice's lock. An item already recorded keeps its state. It answers every item of the notice.
- **`record_takedown_removal_v1(reference, actor, record, settle, note)`:**
  1. settles only planned, outstanding items;
  2. counts what is still outstanding **from the durable work**;
  3. writes those counts and `complete` into the run record (so the completeness CHECK holds by construction);
  4. appends the run;
  5. closes the notice only when nothing is outstanding and the scan was not cut short.

  A run that claims zero outstanding is not believed. The old `(…, p_complete boolean, …)` overload is dropped.
- **Grants:** runs, hashes and work are written only by the two functions; the API role has SELECT only, so it can no longer INSERT a run.
- **Route and finder:**
  - the lookup searches by the named items **and every hash the notice recorded**;
  - the run works through every outstanding item (all named items, at most 200 copies), each checked before it is removed;
  - a copy that no longer exists is `gone`;
  - a named item not found stays outstanding until the operator withdraws it (`withdraw: [{itemKey, reason}]`);
  - hand-only copies settle on the operator's tick.
- **Failure cases:**
  - an interrupted run, or a record that fails after removals, leaves its items outstanding, and the next run checks them first;
  - a cleared seed, or a different named list, erases no obligation.
- **Portal (source):** the outstanding work, hand-removal ticks from it, and a withdrawal box. The detail read answers `removal_work`: counts plus the first 500 outstanding items. Hashes are never answered.

### 48.3 R4: a stale supervision set fails safe

- **The set of supervised teens is *fresh* only for 60 s after a successful read.**
- **When it is stale** (never read, or a failed refresh, a missing table included):
  - an account it lists keeps its limit;
  - an account it doesn't list that is not a known adult answers `503 parent_time_limit_unavailable` until a refresh succeeds (every 5 s);
  - known adults and the exits pass.
- **The pre-migration "missing table = nobody supervised" exception is removed.** Migration 13 is applied before the backend that reads it (the release order).

### 48.4 R2: an uncertain 503

- **The fact:** a change and its record commit together, but the answer can still fail after the commit. In `writeControls` the settings read that shapes the answer can fail.
- **Contract `.5`:**
  - `operations.atomicity`, `controls.partial`, `data.delete.atomic`, fixture 8 and `changedIn4` now say a 503 or a lost answer is **uncertain**: check the operation with the same id first; retry only with the same key and body; never start a new operation because of a 503;
  - `changedIn5` gives android the list.
- **No behaviour change.** The proof shows the recovery: after a post-commit 503, the status read answers the recorded 200, and a same-key retry answers it without a second change.

### 48.5 Proof

| Check | Result |
|---|---|
| D `parentControls.pgproof` | **30/30** (`evidence/r2-1387/parentControls-pgproof.json`). New since cd266dfe:<br>- **R1 first save:** no row → a parent creates it → the teen's null-expectation save gets 40001 and the parent's value stands; a re-read saves; a genuine first save inserts; a second null save gets 40001; the marker is present; grants stay `service_role` only.<br>- **R2 outcome:** a post-commit 503 → the status read gives the recorded 200 → a same-key retry makes no second change.<br>- **Rollback:** restores the save function's md5 `f4f6a57f…`. |
| D `parentLinks.pgproof` | **18/18** (13's new prerequisite installed from the live text) |
| D `takedownRequests.pgproof` | **12/12**. Covered:<br>- work recorded before removals; run-by-run settlement;<br>- **the iMac's closure reproduction:** a run claiming zero outstanding is not believed;<br>- a replanned or different list keeps its obligations;<br>- gone, withdrawn and attested; a cut-short scan stays open; a note is needed to close;<br>- settlement rules: never-planned, unknown state and withdrawal-without-reason refused; settle once; append-only for the owner; a bad hash or key refused;<br>- writes only through the functions, for the API role; D-066 reads of all three tables;<br>- the rollback refuses while work exists. |
| I `takedownCopyRemoval` | **15/15**, including both iMac schedules (cleared seed; a different named item), an undiscoverable copy retried from the work, an interrupted run (nothing removed twice), and 201 copies. |
| I `takedownRequests` (route) | **15/15** |
| I `parentTimeLimit` | **10/10**, including both iMac R4 cases, recovery, a cold missing table, and end and day boundaries |
| I `parentLinkRoutes` + `parentLockSettings` + `minorMode014` | pass (version `.5`) |
| I `settingsDocumentUpdate.contract` | **7/7** (it now scans every `*Arch` directory) |
| I push registration (node:test) | **49/49** |
| Whole vitest (after the last code and contract edit) | **240 files, 3550/3550**, 0 failed (`evidence/r2-1387/whole-vitest-summary.txt`) |
| node:test touching requireAuth or the routers | `appleOAuthFlow` + `chatAttachmentLimits` + `realtimeSessionRevocation` + `privPortalMount` **66/66** |
| Legal | `checkLegalRelease` on the server tree: the 4 inherited issues, plus 21 `source_mismatch`, all `rora-frontend/` (android's bytes). Combined with android `81f8b06b`: **349/349**, `activationAllowed=false` |
| iMac #1387 fixtures on this tree (`evidence/r2-1387/`) | - **R1 first-save REPRO:** no longer reproduces (refused `settings_changed_reload`).<br>- **R2 REPRO:** still shows the 503 with a committed change, which contract `.5` now documents (as asked; no redesign).<br>- **R4 REPROs** (stale empty set, missing table): no longer reproduce.<br>- **Copy REPROs:** their interface changed (`plan` is required), so they were adapted with the durable model, the real `subjectReviewObjects` and a truthful status-first removal. Both no longer reproduce, and a check shows post 20 removed before completion.<br>- **Takedown SQL REPRO:** calls the removed `p_complete` overload. Its adapted equivalent is in `takedownRequests.pgproof`.<br>- Two old candidate time-limit checks fail by design (the behaviour they asserted is what changed). |

### 48.6 Release 2 entry (replaces §47.7's hashes)

- **Migration 06:** `1eec430597dece2b…` (was `0cd677c8…`); rollback `3adaea7980839804…`.
  - Before applying: the names `takedown_requests`, `takedown_removal_runs`, `takedown_removal_hashes` and `takedown_removal_work` are free, and the two index names are free.
  - After: D-066 reads of the three removal tables as `service_role`.
- **Migration 13:** `1c87f91847eab4d4…` (was `d05c9101…`); rollback `e979ea958b324bd4…`.
  - Before applying: re-read the guard (`1a77f191…`), the save function (md5 `f4f6a57f…`, CR-free; 13 refuses on drift) and the hold function.
  - **SENSITIVE:** it also replaces one branch of the live settings save that every settings write goes through. The rollback restores the text.
- **Legal bindings refreshed:** `privilegeRouter.js`. Android `81f8b06b`'s request lists the same 8 files with the same hashes as `5cb1ac07`, so there is nothing new to fold.
- **Portal dist:** a grant step.

### 48.7 Limits

- **`reapply_age_privacy_v1`** (a support birthday correction for a protective age) resets the privacy settings to protective and deletes every `privacy_choices` row, including the parent's. That is tighter, never looser. The controls still name the parent's value until the parent's next change.
- **`upsertSettingsRow`** stays only in the signup bootstrap, before any link can exist.
- **The takedown work list** is answered up to 500 items, and the scan stops at 20,000 rows per lookup (`scanLimited` keeps the notice open).
- **Not live:** everything is source, fixtures and disposable databases.

## 49. iMac #1392 (server-address-review, last r2 cycle): the takedown reads take in every durable obligation, or say they didn't

**Input:** the iMac's changes-required #1392 on `69f930c6` (review `server-review-69f930c6.md` at `04c83c9f`). R1, R2 and R4 were accepted and carry unchanged. R3 (PS-SAFE-API-012) was accepted except for two capped reads. This section fixes that group as a class, on top of `69f930c6`. Criterion: TAKE IT DOWN acceptance as pinned on 28 Oct 2026 (durable continuation, truthful completion); ASVS 5.0.0 L2 (recovery and error handling).

### 49.1 The defect class

Both new reads asked for a fixed prefix of a durable table and treated it as the whole:

1. **The detail** read the first 5,000 work rows of every state, then filtered for outstanding items and counted from that prefix. With 5,000 settled rows first, an outstanding hand-only item vanished: counts said 0 outstanding, and the portal offered no tick or withdrawal for it.
2. **The hash load** read hashes 0–9,999 without ordering or a truncation signal. With 10,001 stored hashes, a copy matching only the omitted one was never found, and the run recorded `scanLimited=false, complete=true`. The database accepted that record and closed the notice.

The same class also sat in the copy finder's `paged()`: it ended a read when a page came back shorter than requested. A PostgREST row cap (`db-max-rows`) below the page size would therefore end it silently. Its chunked reads (stages by key, the registry by id, subject state) had no paging at all.

### 49.2 The fix

**Detail (`takedownRequestService.js`):**
- **Counts:** five exact HEAD counts, one per work state; `total` is their sum. They are never a prefix of the rows.
- **Outstanding items:** read directly (`state = 'outstanding'`, filtered before paging) in `item_key` order, with a keyset cursor (`item_key > after`) on the table's unique key.
  - Each request advances by the rows it actually returned, and only an empty page ends a read.
  - A full page of 500 is followed by a one-row probe, so `nextAfter` is set only when something truly follows.
- **Response:** the detail answers `removal_work: { counts, outstanding, after, nextAfter }`.
  - `GET /priv/takedown-requests/:ref?after=<itemKey>` continues the list; an unknown cursor shape is 400 `takedown_work_cursor_invalid`.
  - Settling items moves the next outstanding ones onto the first page.
- **Removal runs:** keyset-paged on `run_number` the same way.

**Hashes (`loadRemovalHashes`):**
- Every stored hash is read in `sha256` order with a keyset cursor, under any row cap, and the function answers `{ hashes, complete }`.
- **Enforced limit:** `MAX_REMOVAL_HASHES` is 50,000.
  - Past it, `complete=false`. The run then records `knownHashesLimited: true` and `scanLimited: true` and cannot close.
  - The bound is explicit; the list is never a silent prefix.

**Finder (`takedownCopyRemoval.js`):** every multi-row read now follows the same rule (advance by the rows returned; stop only at an empty page).
- **Single-key reads are keyset-paged (`keyed`):** stages, registry and Hub attachments on `id`; subject state on `subject_id` within its type (the unique index). A row leaving the set between pages can't shift another past a boundary.
- **References are offset-paged in primary-key order (`stable`):** their key is `bucket, object_key, source_table, source_id`, and `sync_media_reference_v1` deletes and re-inserts their rows.
  - A read that spans more than one page is read again, and the two key sets must agree.
  - If they don't, a row moved meanwhile: the read answers the second pass's rows and `scanLimited`, so the notice can't close on that run.
  - A single-page read is one SELECT, so it is consistent by itself.
- **Scan limit:** at `MAX_SCAN_ROWS` a one-row probe decides `scanLimited`, so exactly 20,000 rows counts as complete.
- **Hash chunks:** hashes reach the `in()` lookups in chunks of 100, so any number of stored hashes is searched within bounded queries.
- **Record:** version `takedown-removal-2026-10-30.4`, adding `knownHashesLimited`.

**Database backstop (migration 06, `record_takedown_removal_v1`):**
- **The rule:** a run is complete only if its `imageHashes` (the hashes it searched) is a number at least the notice's stored-hash count. That count is taken under the notice's row lock.
- **Why a count check proves set equality:** the plan stores every hash the run searched, so the run's set is a subset of the stored set. Equal counts therefore mean equal sets.
- **What it catches:** a partial hash list (truncated, failed, or from a concurrent run's plan) can never close a notice, whatever it claims. A missing or non-numeric count is never complete (a `CASE`, never NULL).
- **Record:** the run record carries `storedHashes`.
- **Unchanged:** the rollback, grants, the plan function and the tables.

**Portal (`TakedownRequestsScreen.jsx`):** shows "N of M items" outstanding. When a list spans pages, it offers "Next outstanding items" and "First outstanding items", so every outstanding item's tick and withdrawal can be reached. Hand-removal ticks come from the page shown.

**No phone or client contract changes:** these are portal and admin routes only. **MAIN UI TOUCHED: none.**

### 49.3 Proof

| Check | Result |
|---|---|
| D `takedownRequests.pgproof` (postgres:17) | **14/14** (`evidence/r2-1392/takedownRequests-pgproof.json`). New:<br>- **The iMac's SQL closure record** (10,000 of 10,001 searched, `complete: true` claimed): stays `open`/`in_review`; the run record shows `scanLimited: true, storedHashes: 10001, complete: false`. A missing, string or null `imageHashes` stays open. `imageHashes: 10001` closes, with `storedHashes: 10001`.<br>- **The REAL `getTakedownRequest` and `loadRemovalHashes`** through the PostgREST subset as `service_role` with a **333-row cap**:<br>  - 5,000 attested items before 1 outstanding: exact counts `{total 5001, outstanding 1, attested 5000}`, the item listed, `after` continues;<br>  - all 10,001 hashes read in order;<br>  - `max: 10000` answers `complete: false`.<br>- **The earlier closure check** now passes `imageHashes: 2` (the stored count) to close. |
| I `takedownCopyRemoval` | **22/22** (+7):<br>- **Reviewer schedule 1, corrected** (333-row cap): exact counts, and the item listed.<br>- **Pages** (7-row cap): exactly 500 has no next page; 501 continues to the last; settling the first page advances it.<br>- **Reviewer schedule 2, corrected** (333-row cap): all 10,001 hashes read; post 20 found and removed; `complete` only after.<br>- **Enforced hash limit** at `max` and `max+1`.<br>- **The finder under a 7-row cap** answers exactly what it answers uncapped (and 650 copies).<br>- **`MAX_SCAN_ROWS` boundary:** exactly 20,000 is complete; 20,001 is limited.<br>- **A reference deleted between two pages of one read** (post 5000 leaves before page 2, so an offset page 2 skips post 5500): the repeated read disagrees, the scan answers `scanLimited`, and post 5500 is in the answer. An undisturbed 649-row multi-page read agrees (`scanLimited: false`). Against plain offset paging this check fails (5500 missing). |
| I `takedownRequests` (route) | **17/17** (+2):<br>- **The detail under a 333-row cap:** 5,001 items; 1,401 outstanding over 3 pages, none skipped or repeated; settling page 1 advances it; a bad cursor is 400.<br>- **A decision with 5 stored hashes under a 2-row cap** reads all 5 and closes (`storedHashes: 5`). |
| Whole vitest (after the last code and test edit) | **240 files, 3559/3559** (`evidence/r2-1392/whole-vitest-summary.txt`) |
| node:test `test:push` (uses `memoryTables`) | **176/176** |
| **iMac #1392 fixtures, run unchanged** on this tree (`evidence/r2-1392/imac-1392-fixtures.txt`) | - **Both `reviewerDurableReads` REPRO assertions now FAIL**, meaning the defects no longer reproduce: the detail answers `total 5001` with the item, and the hash load answers `{hashes, complete}` with all hashes.<br>- **`reviewerCopyRegression`:** 3/3 pass.<br>- **`reviewerTakedownReadBoundary.pgproof`:** its REPRO now FAILS, because the capped record no longer closes the notice. Its copy of the older closure check also fails by design: that check closes with a record that has no `imageHashes`, which is exactly the tightening. The other 11 pass. |
| Portal screen | esbuild parse/transform of `TakedownRequestsScreen.jsx` (no artifact written). The dist rebuild remains a grant step. |
| Legal | `checkLegalRelease` on the server tree: the 4 inherited issues plus `rora-frontend/` mismatches (android's bytes). Combined with android `be9a22ce` (its cumulative 8-file request, already folded): 349/349, `activationAllowed=false` (§49.4). |

### 49.4 Release 2 entry (replaces §48.6's 06 hash)

- **Migration 06:** `daa0e427622be4a5…` (was `1eec4305…`); rollback unchanged `3adaea7980839804…`.
  - The prerequisite reads and the D-066 reads are as in §48.6.
  - **SENSITIVE** (legal semantics). The change is one stricter closure condition in `record_takedown_removal_v1`.
- **Migration 13:** unchanged, `1c87f91847eab4d4…`.
- **Legal bindings refreshed:** `privilegeRouter.js` (`460ed471…`). Android `be9a22ce`'s request lists the same 8 files with the same required hashes, already in `release.json`, so there is nothing new to fold.
- **Portal dist:** a grant step (the portal source changed again).

### 49.5 Limits

- **The reference two-pass check is a detection, not a snapshot.**
  - Keyset paging over the four-column key would need PostgREST `or()` filters carrying arbitrary object-key text, so the references keep offsets plus the agreement check.
  - The check misses a skip only if the second pass loses exactly the same row by a matching change at the same moment, while the first pass's departed row returns.
  - Any disagreement keeps the notice open.
- **The display order changed:** outstanding items are now listed in item-key order, not first-seen order.
- **Not live:** everything is source, fixtures and disposable databases. Production's actual `db-max-rows` was not read; the fix doesn't depend on it.

## 50. Round 2 carry under revision 3: the #1392 fix re-checked, the open-notice list, and #238

**Input:** the owner's revision-3 `fix-plan` (#1396) and the coordinator's note: close Round 2 only.
- Re-check that the #1392 fix in `34f267ff` (§49, published as #1394, not reviewed under r2) is complete.
- Add #238.
- Publish ONE server-source, a delta from `69f930c6`.
- No CS work in this turn.

### 50.1 The #1392 class, re-checked

I re-read every read in the takedown service and the copy finder for "a fixed prefix of a durable table treated as the whole":
- **Already fixed in §49:** the detail, the hashes, the runs and every finder read.
- **The alert retry job** reads at most 20 open, never-alerted notices per tick, oldest first. A sent alert sets `alerted_at`, so the batch moves on, and a failure fails the run. It progresses by state, so it is unaffected.
- **One more read had the defect: the portal's notice list.** It took `.limit(200)` with no signal that more existed. Every open notice has a running 48-hour clock, so an open notice past the first 200 could be missing from the operator's list.
  - **Fix:** the open list now returns every open notice, in `(due_at, reference)` order, advancing by the rows each answer carried, so a server row cap can't end it early.
  - **The all-notices view** (closed history included) stops at 1,000 and answers `truncated: true` after a one-row probe. The route answers `{ requests, truncated }`, and the portal shows a note when truncated.
- No other bounded read in these modules hides an obligation.

### 50.2 #238: the event log's keyset cursor (PS-AGE-API-904; android #1383)

- **The defect:** `readEvents` paged on a timestamp-only cursor and fetched `size + 1` rows. Events written in one transaction share `now()`, so when more than one event of a tie group fell past the page, the rest of the group was skipped.
- **The fix:** a keyset over `(created_at, id)`, newest first.
  - **The cursor is opaque:** base64url of `{v:1, t, i}`, the last event's instant and id.
  - **Each read** takes the rest of the cursor's instant (`created_at = t AND id < i`), then strictly older instants. It advances by the rows actually returned, so a row cap below the page never ends it early.
  - **`nextCursor`** is set only when a one-row probe finds an older event.
  - **A malformed cursor**, or the old timestamp-only one, answers 400 `invalid_parent_link_request`.
- **Contract:** the shape is unchanged (`nextCursor: string | null`), so `version` stays `parent-link-2026-10-30.5`. `parent-link-contract.json` now describes the cursor on the events route and records the fix under `fixedWithoutVersionChange`.
- **Android:** no change; keep passing `nextCursor` back unchanged. 904 is not live, so no old cursor exists outside development. **iMac:** no change.

### 50.3 Proof

| Check | Result |
|---|---|
| I `parentLinkEventsCursor` (new) | **4/4**:<br>- pages of 4 across a 9-event instant: every event once, in `(created_at desc, id desc)` order;<br>- a 3-row cap, for both sides;<br>- an exact page multiple has no empty last page; page size 1 walks the tie group;<br>- a newer event added between pages is neither repeated nor skipped;<br>- legacy, malformed and wrong-version cursors are 400; an outsider gets 404.<br>**Against the committed `readEvents`, all 4 fail**: the reproduction. |
| D `parentLinks.pgproof` (postgres:17) | **19/19** (+1): 9 events inserted in ONE transaction share one `created_at`. Pages of 4, both plain and through `pgRestSubset` with `maxRows: 2`, give both sides all 11 events in 3 pages, in SQL's `ORDER BY created_at DESC, id DESC`. The runtime session's time zone is `America/Chicago`, so a non-UTC offset round-trips in the cursor (`evidence/r3-carry/parentLinks-pgproof.json`). |
| I `takedownRequests` (route) | **18/18** (+1): 1,405 notices (1,204 open) under a 333-row cap. The open list holds all 1,204 open notices by deadline, with `truncated: false`. The all view answers 1,000 with `truncated: true`, and exactly 1,000 answers `truncated: false`. |
| D `takedownRequests.pgproof` | **14/14**. The real `listTakedownRequests`, through `pgRestSubset` with `maxRows: 2`, lists all 4 open notices in SQL deadline order and leaves out the closed one (`evidence/r3-carry/takedownRequests-pgproof.json`). |
| I `takedownCopyRemoval`, `parentLinkRoutes` | pass (51/51 across the four focused files, `evidence/r3-carry/focused-vitest.txt`) |
| Whole vitest | **241 files, 3564/3564** (`evidence/r3-carry/whole-vitest-summary.txt`) |
| node:test `privPortalMount` (the router changed) | **10/10** |
| Portal screen | esbuild parse/transform (no artifact written) |
| Legal | `checkLegalRelease`: the 4 inherited issues plus android's `rora-frontend/` bytes. Combined with android `be9a22ce`: 349/349, `activationAllowed=false`. |

### 50.4 Release 2 entry

- **No migration changed:** 06 stays `daa0e427…` (§49.4); 12 and 13 are unchanged.
- **Legal bindings refreshed:** `privilegeRouter.js` (`f27c8a19…`). Android `be9a22ce`'s cumulative request (the same 8 hashes) is already folded.
- **Portal dist:** a grant step (the portal source changed again).

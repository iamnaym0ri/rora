# Server delta review — cdfc2419

**Verdict: changes-required / server-review.** Exact source:
`cdfc2419ab393505a918ea17f179452c9b986179`, `server/platform-sweep`, input #1283
(`b1fe3fa8-9686-4a4a-be86-4eebc5f06cf9`). Execution
`imac-mvuc59sg-r25ho`. Review baseline: #1278 on
`fc6c3cf7f582ce4fadb6e910a8735023c25b7e8e`; previous report commit
`e5a5b03bcc29a61c22adcadeefc74b6feccd254a`.

The earlier H1–H4 corrections are present. The newly added held-text decision
and release path still has unsafe recovery and incomplete outcome contracts.
Keep **PS-SAFE-API-011 open P0**; this is not a whole-source pass. The five
reviewer tests assert observed defects, not acceptance. No new finding IDs,
severity changes, or owner decisions are requested.

Scope is the exact 32-file delta, including server-work `91676c46`: held-text
identity, admission, replay, moderator decisions, inbox notice and maintenance;
TAKE IT DOWN audit completion; session-user loading; migration 11; associated
contracts, portal source and four legal bindings. Criteria: owner-approved
Part 4 (29 October 2026), OWASP ASVS 5.0.0 Level 2, Apple 1.2 pinned 28 October
2026, and the standing reliable-action/status-first contract. This is a source,
fixture and disposable-database review, not installed or live verification.

## Corrections required — PS-SAFE-API-011

### R1. HTTP 503 can mean a committed write; it cannot restore the Refuse action

`backend-logic/moderationArch/textSafety/heldTextRelease.js:66` classifies every
503 as `retry`. `heldTextService.js:470` then returns the row to `held`, clears
the claim, and permits refusal and expiry. But the actual media error vocabulary
assigns **503 to `outcome_unknown`** (`shared/mediaErrors.js:28`), and
`roraArch/services/messagingService.js:1086` returns that outcome both for an
unconfirmed commit and a failure after the write committed. This also applies
to text-only Main DMs; the phase handling is not limited to attachments.

Reviewer fixture R1 dispatches through the real gate, auth, dispatcher and
store into a synthetic writer that commits then answers that existing 503
contract. The document remains written, the held row becomes `held`, and a
subsequent moderator refusal succeeds and emits `held_text_refused`.

**Required:** classify typed write outcomes, preserving `outcome_unknown` and
other unproven outcomes as in doubt. A safe retry/refusal requires evidence that
no write occurred, not an HTTP status family. Exercise the real handlers'
response vocabulary. Keep refusal and expiry unavailable until reconciliation
establishes no write.

The portal needs the same truthful distinction. Its `decide` catch sets an
error, then `finally -> load()` immediately clears it
(`rora-admin-portal/src/screens/HeldTextsScreen.jsx:26,35`). Its fixed copy says
“Nobody else has seen it” even for an in-doubt release, and says the sender was
told even when `notice: pending`. These are source observations, not physical
portal proofs. Preserve the action error and display the returned uncertainty
and notice state when correcting R1.

### R2. A stale claim is not a durable write receipt

`heldTextService.js:436` takes over every stale `releasing` row without checking
whether its route has a durable result. The final-record fence protects only
the held row; it does not fence the original write. Replaying an unkeyed edit
can overwrite a later user edit. Replaying receiptless creates can duplicate
content. The server report §28.4 acknowledges duplicate sends, but calls all
edits idempotent; this is not safe with intervening edits.

Reviewer fixture R2 proves an unkeyed Main DM edit commits, answers 500, and
remains in doubt. After a newer edit, stale takeover executes the old edit
again and replaces the newer content. Both attempts have no operation key.
A second R2 fixture proves that, after an in-doubt write, a later legal-consent
denial changes the outcome to `release_failed` and emits refusal even though
the first write remains. Rechecking current authorization is necessary for a
new write; it does not establish the result of an earlier write.

The duplicate-create exposure also has a concrete source path:
`verseArch/verseService.js:9228` inserts a DM, subsequently awaits
`touchDmThread` at 9279, and can answer 500 at 9322; this route has no operation
receipt. No live duplicate or live edit was attempted.

**Required:** reconcile a durable result before replay or final refusal.
Either give held releases a durable, transactionally bound identity for each
write (including edits), or retain an unresolved state without a blind retry
when no such proof exists. Never infer “nothing written” from a later auth,
block, membership, target, or legal denial. Cover receiptless creates, edits
with an intervening update, crash after commit before held-row recording,
concurrent/stale workers, and a late handler response. This must be proven on
fixtures/disposable data before any phone proof; a destructive production
retry is not an acceptable way to discover the result.

### R3. Lost held responses are absent from the authoritative operation read

The gate now correctly returns the same hold on an identical POST retry.
However, the existing authoritative
`GET /rora/main/actions/:kind/:operationId` still consults only normal receipts
and tombstones (`roraArch/reliability/operationService.js:88`). Reviewer fixture
R3 stores a Main DM hold under its operation UUID, then calls the real status
handler: **404 `operation_not_found` while the row is still held**.
`GET /held-text` does not return operation identity and lists only the newest
50 undecided items. It cannot reliably correlate a lost 202 by operation ID,
and a decision disappears from that list.

This leaves Android's explicit lost-response/status-first question unresolved.
A client must not interpret the status read as absence and create another
operation while the original remains eligible for release.

**Required:** provide an owner-authorized lookup by exact operation identity
that distinguishes held/releasing/decided from absent. Integrate it with the
normal recovery contract or document and implement a compatible explicit
lookup, including final outcomes and cancellation semantics. Align the client
before the combined release. Do not require a blind submission to learn status.
This fixture proves the server contract mismatch, not an installed duplicate.

### R4. Decision cleanup removes the context promised by the final receipt

Canonical targets and query context now work during admission, sender read and
replay. On a decision, `decidedPatch` clears the whole request
(`heldTextService.js:379`), including its context. `heldBody` then supplies `{}`
for the final retry. `notifySender` at 487 stores only target type/id, with no
Verse/channel/thread context; that context is also unavailable for notice retry.

Reviewer fixture R4 holds a Verse chat edit with Verse type/id, channel and
message identity, releases it, and retries the same operation. The 200
`held_text_released` answer contains `context: {}`. The inbox event contains
only `verse_chat_message:77`. The contract v3 promises target **and context**
for final outcomes, and the owning Verse/lane is needed to locate the result.

**Required:** retain minimal non-text target context independently of the
request text, and use it for decided receipts and notices, including delayed
notices. Keep the text-clearing guarantee. Verify overlapping identity spaces
and query-only Verse context through decision, not only while held.

## Accepted changes and carried evidence

- **H1 admission subset accepted:** namespace-bound keyed request fingerprints,
  identical retries before screening, changed payload conflicts, and concurrent
  hold uniqueness. R3 concerns recovery reads, and R2 concerns release writes.
- **H2 accepted:** staged attachments, files, GIFs, attachment arrays and media
  URLs refuse with 422 `hold_with_attachments`; text-only profile admission and
  mixed/full-settings refusal are explicit. The draft remains a client concern.
- **H3 admission/replay subset accepted:** the route map matches all 32 gated
  routes; edited targets and query-only Verse context are kept. R4 concerns
  what happens when the decision erases the request.
- **H4 accepted:** both decision timestamps or neither, with all four null
  combinations checked; one transaction clock eliminates expiry drift.
- **054 extension accepted on source:** TAKE IT DOWN uses the same required,
  correlated attempt/completed/failed audit mechanism. Its 15 tests pass.
- Held-text portal reads/decisions require admin/root, retain existing session
  and CSRF gates, and fail closed if the required audit attempt cannot be
  recorded. Queue audit contains a count, not text. Eleven portal tests pass.
- Original-route authorization is rerun for a first release, including current
  account/legal/lifecycle state and router/route gates. No externally supplied
  release override is accepted; the bypass is an internal Symbol plus digest.
  The session-user extraction creates no login session. R2 is an outcome
  reconciliation problem, not a request to weaken authorization.
- Prior 901 S, 054 A, 903 D, 717 U, 031 A/C/B, 902, term-list mechanics and other
  accepted unchanged subsets carry. Release 1 verification #1254 and iPhone
  receipt #1247 carry; nothing was repeated on a phone.

## Migration and verification

Migration 11 is sensitive: private undelivered text and moderation/retention
semantics. The source proposal states the absent-table prerequisite and carries
a server-owned read-only catalog receipt; it is not evidence of live application.
The rollback refuses while any row exists and only drops an empty table. The
reviewer applied both directions only to a fresh disposable database.

| Artifact | SHA-256 |
| --- | --- |
| `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql` | `79a5a4252e04c3772447718d4f93ea65fa178763031713aa1f1a8afca08109d6` |
| `PLATFORM_SWEEP_2026-10-30_11_held_texts.rollback.sql` | `24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c` |

| Proof | Result and limit |
| --- | --- |
| I, focused candidate Vitest | **110/110**, seven suites: identity25, hold7, release25, portal11, routes7, TAKE IT DOWN15, staged Look Into20 |
| I, reviewer `reviewerHeldRelease.test.mjs` | **5/5 defect assertions**, R1, R2 twice, R3, R4; real gate/store/dispatcher and operation GET; memory tables and synthetic durable writer; no claim of actual provider/production mutation |
| D, exact candidate `heldTexts.pgproof.mjs` | **13/13**, real local PostgreSQL **18.4**, America/Chicago; schema/ACL/RLS, D-066 service_role store/read/decision, fingerprint conflict, all timestamp cases, expiry drift0, claim/maintenance shapes, deletion cascade and rollback |
| C, snapshot | **2,469 tracked backend/shared/portal files** match the exact source; only added reviewer test is outside the tracked snapshot |
| C, bindings | **349/349** match server source plus Android **7edbe7bcce84e043a271e4f525ebfa3245a69f1a** for client-bound files; `activationAllowed=false` |
| C, deployment guards | All three Vercel sites retain `git.deploymentEnabled=false`, both reviewed source and own branch |

The local SQL adapter reuses the prior review's `pgproof-local.mjs` and
`pgRestSubset`: real Postgres sessions/constraints, **not PostgREST**. The raw
candidate receipt's `image: postgres:17` is its requested image label; this
review actually substituted local PostgreSQL 18.4, as the adapter log records.
The author separately reports 13/13 on Docker postgres:17 and 3390 passing
Vitest tests with seven inherited failures; those whole-suite results were not
rerun here. Passing focused tests do not constitute a green whole-suite claim.

Reviewed changed code/logs use existing logger utilities and contain no observed
secret values. Synthetic verifier material was generated in memory and not
printed. Test logs are limited to fixture data. No `.env`, forbidden parking
file, production SQL, provider, phone, social action, build, install, migration
on a live host, store record or upload was used. Five inherited untracked entries
are preserved. **MAIN UI TOUCHED: none. Skills used: none.**

## Handoff

Server should correct R1–R4 together, retain accepted subsets, update contract
v3 and add real-handler/disposable proofs of commit uncertainty before publishing
one new exact source. Android should consume the corrected recovery and decided
context contract; no iPhone parity or whole-client verdict is implied here.
PS-3.01 remains in_progress. Other pinboard states carry. No owner action blocks
this review. Production application, live catalog/D-066 checks, portal dist build,
combined phone proof and legal activation remain their existing release gates.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the commit
containing this report. The handoff supplies that exact commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-cdfc2419.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-cdfc2419/

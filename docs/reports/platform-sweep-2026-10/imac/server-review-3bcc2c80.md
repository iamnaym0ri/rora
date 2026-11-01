# Release 2.2 server delta review

**CHANGES-REQUIRED** on `3bcc2c8017e6338ce4e90bdb91bbbb353e511a06`
(`server/platform-sweep-22-r`, input #1638). Five findings below: two P0,
two P1 and one P2. No implementation or production change by the reviewer.

PLATFORM-SWEEP r3 / imac-review-server / `imac-mvx8s96h-ja4r8`.
Causation `3bab45fc-a4d0-44a4-9003-af15b9a73dc7`.
Exact delta: live R2.1 `78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd` to the
reviewed head, fetched from origin. All confirmed R2.1 facets carry, including
#1606 and native #1600. The start check found this review outstanding.
C = source; I = isolated fixture; D = disposable database; P2 = physical phone;
O = owner evidence. Criteria: OWASP ASVS 5.0.0 L2, pinned 28 October 2026,
and the owner's CS-6 / reliable-action / private Verse authority requirements.

## Findings

### R1 — PS-SAFE-API-723, P0: an incomplete or unavailable withhold list authorizes bytes

`backend-logic/mediaArch/withheldObjects.js:40` accepts any array shorter than
10,000 as the complete active set. Migration 24's RPC returns a TABLE
(`..._24_media_recheck.sql:307`), so PostgREST can cap it below the SQL limit.
No total, range, completion token or per-object authoritative result is checked.
The existing repository proof stacks explicitly model a 1,000-row PostgREST cap.

**I reproduction, real Supabase JS with mocked HTTP:** 1,001 active fixture
withholds; HTTP 206, Content-Range `0-999/1001`, first 1,000 rows. Looking up
`fixture-1000` returns **false**, allowing the object. This is a boundary test,
not a claim about the current production count or configured cap.

Two more unknown states fail open: non-array `data` with no error becomes an
empty set; `PGRST202`/`42883` replaces a previously known active set with empty
and marks it fresh. The latter cannot distinguish a pre-migration database from
a temporary schema-cache/function failure after a withhold. The reproduction
loads a known withhold, advances one refresh interval, then gets PGRST202: the
same object becomes allowed immediately, without waiting for the stale limit.

**Required:** make completion authoritative (for example, a scalar per-object
RPC or a bounded envelope with explicit completeness); reject malformed or
incomplete data; retain/refuse known withholds when the function is unavailable.
Any pre-migration compatibility path needs an explicit trustworthy boundary,
not inference from a failed lookup. Test HTTP truncation below the requested
limit and missing-function transitions after a known match.

Evidence: `evidence/server-review-3bcc2c80/fence-reproducer.mjs` and `.json`.
The clean control proves the default database import is valid and makes one
mocked RPC. An earlier exploratory import concern was caused by missing fixture
configuration, was withdrawn, and is NOT a finding.

### R2 — PS-SAFE-API-724, P0: the moderator blur path bypasses the object fence

The new source claims all review bytes use the fenced streamer. In fact,
`moderationArch/privilege/subjectMediaReviewService.js:144` downloads originals
directly; `sendBlurred` at line 159 renders and returns them. Both subject and
admission review branch to it at lines 516 and 697. Their final checks inspect
subject/admission state and object identity, not `media_object_withholds`.
A recheck can match an object without changing every referencing subject's
moderation state, especially an object without one owner.

**I reproduction:** seed an ordinary quarantined image with
`adult_policy_violation`, pin that exact object as withheld, and invoke the real
subject-review handler as its permitted moderator. The object fence answers
true, but the handler downloads once, renders once, bypasses the streamer, and
returns HTTP 200 with the benign fixture's blurred bytes. No illegal or sexual
material is involved; both original and rendered bytes are harmless strings.

The completeness test in `tests/cs6ObjectFence.test.mjs:156` inventories only
`createSignedUrl(s)` calls plus one streamer position. It does not inventory
download-and-render response paths, and therefore passes despite this bypass.

**Required:** fence both blur entry points before download/render and recheck
before returning bytes. Unknown must refuse. Extend the path inventory to the
actual direct-download/transformation response paths, with positive, withheld,
unknown and in-flight-withhold tests. Preserve existing root-only reveal and
child-safety denial rules.

Evidence: `blur-fence.test.mjs`, `blur-fence.txt` (1/1 reproduction assertion).
This is a new object-fence gap, not a reversal of the prior B1 blur approval.

### R3 — PS-SEC-API-725, P1: room status returns private content without current read authority

`verseArch/verseController.js:530` mounts the new status route with authentication
and rate limiting only. `verseService.js:10850` scopes the receipt to the account,
then `ownerRoomOperationMessage` reads and decrypts the message through
`verseModel.getVerseChatMessageForMutation` (`verseModel.js:4717`). It projects
and returns message content, routing and persona metadata without checking
current Verse membership, channel read access, current persona, or the normal
moderation read filter. Owning the operation is not continuing authority over
a private Verse after leaving or losing access.

**I reproduction:** account-scoped receipt plus a private-room message; the
persona resolver is configured to refuse and the moderation filter to return
nothing. The real status handler calls neither, and returns HTTP 200 with the
private fixture text. Source confirms there is no alternate read-authority
boundary in this handler or the model lookup.

**Required:** return content only after the same current target/persona/read
and moderation checks as an ordinary room read. The operation's minimal terminal
receipt may remain recoverable without exposing private content; distinguish
committed-but-unavailable from never received. Cover left/kicked membership,
closed channel, wrong persona and removed/quarantined message cases. Keep cancel
and committed recovery truthful, with no resend on denial or unknown.

Evidence: `room-authority.test.mjs`, `reviewer-vitest.txt`.

### R4 — PS-FUNC-API-726, P1: deleted Hub receipts become permission to resend

`verseArch/channelHub/send/sendReceiptLookup.js:207` returns `not_received` with
`exactReplayAllowed:true` when no receipt and no held-text record remain.
However, `scripts/sql/2026-09-13_protected_conversations.sql:349` deliberately
deletes the Hub receipt when its message is deleted. An ordinary committed send
need not have a held-text record. A sender whose original response was lost can
therefore receive permission to resend a committed-and-later-deleted action.
The contract's warning for a client that already knows it committed cannot
protect a client that never received that result.

**I reproduction:** lookup of a normal committed fixture returns committed;
apply the exact receipt deletion effect of the existing SQL; lookup of that same
action now returns `not_received`, `exactReplayAllowed:true`. The existing send
idempotency key no longer has its receipt to replay. This can recreate deleted
text. The endpoint is read-only, but its new authorization to replay is false.

**Required:** preserve terminal operation evidence across message deletion (or
another equivalent durable tombstone) and return committed-unavailable. An
unproven absence must be unknown, never permission to resend. Exercise the lost
response → deletion from another session → status → attempted replay sequence
against the database, including text-only sends.

Evidence: `hub-replay.test.mjs`, `reviewer-vitest.txt`; deletion SQL above.

### R5 — PS-SEC-DB-727, P2: re-withholding erases the operator's release audit

Migration 24 stores release time, actor and note on the single current-state
row. Its `finish_media_recheck_v1` upsert at line 301 overwrites those fields
with NULL on another match and replaces the earlier withhold time/digest.
There is no append-only object-fence event table or audit insertion in either
withhold/release function. Thus the claim that every withhold and release is
recorded is not durable across a second withhold.

**D evidence:** the exact candidate `mediaRecheck.pgproof` was independently
executed on PostgreSQL 18.4. Its object-fence step first records an operator
release, then re-withholds and explicitly asserts `released_at` and
`released_by` become NULL. Source confirms `release_note` is also erased.
The owner-only release privilege is correct; the lost history is separate.

**Required:** append a durable event for every withhold and release, preserving
actor, reason and chronology while maintaining the current-state row. Test two
complete withhold/release cycles and prove both histories survive. Keep API
roles unable to release or rewrite the audit. P2 alone would not block release;
R1–R4 block this source verdict.

## Accepted facets and verification

These facets need only delta re-review if changed by the corrections:

- **C/D migrations 22–24:** exact forward and rollback hashes match all inputs;
  additive guards and sensitivity documented; RLS enabled; tested privileges
  deny anon/authenticated. Runtime writes use the intended definer functions;
  prescreen claim/finish also intentionally permit `rora_media_worker`.
  Recheck control and release have no API EXECUTE grant; default mode OFF is
  proven. Migration 22's receipt/cancel advisory locks, unique replacement key,
  original-owner/persona/target/failed-state checks and legacy null-column path
  pass. New owner-keyed tables have matching PURGE manifest entries. Production
  D-066 reads and application belong to the owner-granted release, not this review.
- **D rollback safety:** 22, 23 and 24 lock before guards and retain data under
  concurrent writers. PS-SEC-DB-063's six older rollback corrections pass both
  read-committed and repeatable-read schedules plus negative controls. These
  confirmations carry independently of the object-fence/API defects.
- **I presend:** per-owner cache/queue identity, stage-after-L1 enqueue, no
  cross-owner reuse, and error swallowing at the optional prescreen seam pass.
  The worker stores screening results only; no prescreen release/admission
  decision. Its lowest-priority lane and provider-pending result reuse pass.
- **I room/Hub baseline cases:** account scoping, exact request fingerprint,
  replay/cancel/conflict and transient-error mappings pass the supplied fixtures.
  Those passes do not close R3/R4's omitted state transitions.
- **C/I backup wording:** new notice, runbook and default daily retention all
  name about seven days. No new 30-day promise; activation stays false. Provider
  lifecycle, bucket-scoped credential, bucket-lock availability, restore proof
  and whether website-only notice is sufficient remain grant/owner items. No
  user email is sent. Backup implementation itself is unchanged in this delta.
- **C/I worker CI:** new Embed Worker Proofs job is required by ciGate. The
  allowlisted CI proofs run without provider access; 6/6 pass locally.
- **C legal:** all 349 binding hashes independently checked against Git objects;
  exactly 12 bindings changed, all for changed files. Three Vercel guards false.
  No client/native source delta from R2.1; no binding edits by iMac.

Independent results:

| Proof | Result | Scope |
| --- | --- | --- |
| Seven focused candidate Vitest files | 64/64 | I |
| Room + Hub reviewer reproductions | 2/2 defects reproduced | I |
| Moderator blur reproduction | 1/1 defect reproduced | I |
| Fence HTTP/data-state reproduction | clean control + 3 fail-open cases | I |
| verseChatOperations | 23/23 | D, local PostgreSQL 18.4 |
| mediaPrescreen | 10/10 | D, local PostgreSQL 18.4 |
| mediaRecheck | 14/14 | D, local PostgreSQL 18.4 |
| rollbackLockFirst | 33/33 | D, local PostgreSQL 18.4 |
| Embed Worker Proofs --ci | 6/6 files | I |
| Recovery retention | not run past setup | requires Linux root/unshare |

Docker is unavailable on this host. The saved startup-only adapter substitutes
loopback PostgreSQL 18.4 for Docker PostgreSQL 17; exact candidate SQL and proof
assertions are unchanged. All four disposable clusters stop/remove in finally.
The author's PostgreSQL 17 evidence and successful exact-head Security Node
Suites CI are separate from these local results. Cached dependencies were reused; the cached lockfile differs from the candidate
lockfile (versions are recorded in dependency-environment.json). These focused
local results are not an exact-lock install proof; the successful exact-head CI
is separate evidence. No dependency install, app build or production network
call was made.

The attempted 17-test recovery suite fails its root/unshare setup on macOS;
this is an environment limit, not a product defect or a local pass. The author's
17/17 result is carried as author evidence only. We did not elevate or change
that guard. No broad historical suite was repeated locally.

`evidence/server-review-3bcc2c80/ci.json` records exact-head GitHub checks.
The final read shows EVERY required job successful, including the whole Backend
Vitest suite, Security Node Suites, Embed Worker Proofs, legal and both secret
scans. The conditional Public Schema Exposure Gate was skipped as configured. No workflow was triggered or rerun; complete green CI remains a
release gate and cannot override these reproduced defects.

## State, boundaries and next action

Server: address R1–R4 together, respond to R5, add the missing boundary proofs,
refresh only changed bound files, and publish one new server-source. Preserve
R2.1 and all accepted facets above. No production grant is requested here.
Coordinator: register PS-SAFE-API-723/724, PS-SEC-API-725, PS-FUNC-API-726 and
PS-SEC-DB-727 as open; PS-3.01/3.11/3.26 remain in_progress for this review.
PS-SAFE-API-912 is implemented in parts, independently failing these boundaries;
PS-SEC-DB-063 is accepted on source/disposable proofs, live receipt separate.

P2: none new. O: supplied scope/decisions only. No iPhone access, install, social
action, user email, production SQL, migration application, environment change,
deploy, store action, or legal activation. MAIN UI TOUCHED: none. Skills used:
none; GitHub connector used read-only for exact-head CI. Five inherited untracked
entries preserved. Source review is neither installed/live verification nor
owner acceptance. This turn publishes exactly one server-review verdict.

722 context correction from authoritative server #1632 is acknowledged: prior
Aesthetic attempt was not received, no server write. Draft stays intact. The
separately assigned ios-release retry may perform the one authorized fresh
benign Only-me attempt; that action was not performed during this review.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-3bcc2c80.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-3bcc2c80/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

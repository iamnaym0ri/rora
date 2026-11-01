# PLATFORM-SWEEP r2 — server delta review, fc6c3cf7

**Verdict: changes-required / server-review** on exact server-source
`fc6c3cf7f582ce4fadb6e910a8735023c25b7e8e` (#1273). The prior corrections
**S / PS-AGE-LEGAL-901** and **A / PS-ADMIN-API-054** are accepted on source.
The newly added **PS-SAFE-API-011** hold path needs the four related corrections
below before it is a consumable contract. 011 remains its existing open P0;
these are subfindings, not four new register entries or severity escalations.

Task `imac-review-server`, execution `imac-mvuad68p-ga0xl`; causation
`6b155360-71fc-4740-85a4-7e656e65e6c0`. Fetched the exact source from origin.
The review delta is from the last verdict #1270 on
`2c34e54a2c3511da4a0690ec5eaeb777b033e103`, including previously unreviewed
`7da87e96` (term lists) and `0f38d6b1` (hold part 1, migration 11).
The latest verdict was changes-required, so accepted subsets carry rather
than incorrectly describing it as a whole-source pass. The stale Round-1
carry directive concerns a different commit; release 1 remains complete.

Criteria: owner-approved Part 4, **29 October 2026**, 011 and 16-11;
ASVS **5.0.0 L2**, including authorization and audit integrity; pinned Apple
**1.2, 28 October 2026**. No new legal interpretation or state-list decision.
C=source; I=isolated fixture; D=disposable PostgreSQL; P2=physical; O=owner.
P2 and O: none this turn.

## 1. Corrections required — PS-SAFE-API-011

### H1. A held operation is not resolved before screening or normal delivery

**C:** `middlewares/textScreeningGate.js:83–103` checks only normal delivery
receipts, then screens. `heldTextService.js:77–82` finds a held receipt only
when another hold INSERT conflicts. It never compares the persisted digest,
request, method or target. The unique key is `(user_id, surface, operation_key)`;
normal receipt namespaces and Channel Hub Verse scope must also be reconciled.

**I:** three reproductions in `reviewerHeldBoundaries.test.mjs`:

- A held Main DM retried with the same operation ID but different text and
  thread receives 202 with the *old* held ID and target. There is no conflict.
- The exact same held request, with a later list version that allows its text,
  reaches the normal write handler while the original held row remains held.
- Changing the text to an ordinary canary-free message under that operation
  also reaches the handler while the old held copy remains.

The latter fixtures use an explicit absent normal-operation receipt, which
models a held request: no normal write has occurred. They prove the real gate
calls the downstream writer; they do not claim a real message was delivered.
The contract tells clients to clear the composer and promises the same held
receipt on retry. These paths contradict that promise and can leave conflicting
pending/delivery outcomes for one operation. Future moderator release is not
implemented yet and is not claimed as reproduced.

**Required:** make a held outcome part of the operation's authoritative,
status-first resolution before any new screening or write. Bind it to the exact
canonical payload and target in the same namespace as the underlying operation;
return a stable conflict for changed inputs. Cover list changes, empty/ordinary
text, create versus edit, Channel Hub scope, and concurrent hold/normal attempts.
Do not disturb the previously accepted committed-receipt behavior. Coordinate
the recovery response with Android before it relies on 202 as final receipt.

### H2. Staged images are accepted into a text-only hold

**C:** `heldTextService.js:48–52` checks only `req.file` and `req.files`.
`mainController.js:1457` runs this gate on `/messages/send-staged`, whose valid
attachments are described in `body.stagedAttachments`, not Multer files.

**I:** a body accepted by the real `sendStagedMessageSchema`, with one synthetic
PNG slot and the hold canary, gets 202. Its staged-attachment manifest is stored
in `held_texts.request`; the normal handler does not run. No image bytes or
production upload are used in this fixture.

**Expected:** the declared part-1 contract refuses file-bearing requests with
422; attachment lifecycle during review is explicitly not implemented. Recognize
staged attachments and every other supported media form at these routes, retaining
their recovery/cleanup semantics. Audit the Look Into staged operation too:
attachments there can live under the operation rather than in `req.files`.
Do not clear a media draft on a text-only receipt that cannot preserve it.

### H3. Some held records lose the target or the original Verse context

**C:** `heldTextService.js:20–34` maps a chat edit only from channel fields;
it ignores `params.messageId`. Predefined profiles have no numeric `verseId`,
so their target becomes null. Line 74 retains params and body but omits query
context. `verseRuntimeContext.js:73,81` reads query `verseType` and `verseId`.

**I:** three schema-aware reproductions:

- A valid `PATCH /chat/messages/77` returns
  `{type: "verse_channel", id: null}`.
- A valid `PATCH /posts/77/comments/88?verseType=custom&verseId=61` holds the
  edit but stores neither of those query fields. Its body schema contains only
  text, and its params contain only the post and comment IDs.
- A predefined Aesthetic profile-bio setting produces a null Verse target.

The sender's read exposes only `surface`, `target`, `kind`, text and time.
These receipts cannot reliably restore the pending text to the right phone
screen. The missing query also prevents a later release from faithfully
reconstructing the original runtime context. This is already a part-1 storage
and read-contract defect, separate from the acknowledged unfinished decision UI.

**Required:** inventory actual route schemas and contexts, not just surface
names. Store a canonical, sufficient route identity and allowed context fields;
keep work/message/comment/Verse/persona identities distinct. Supply complete
read targets for create/edit and predefined/self-created Verse variants. Do not
persist arbitrary headers or credentials. Release must still reauthorize the
current actor and target, as the part-2 plan requires.

### H4. Migration 11 permits half-populated decision records

**C:** `PLATFORM_SWEEP_2026-10-30_11_held_texts.sql:45` requires:
`(state = 'held') = (decided_at IS NULL AND retain_until IS NULL)`.
For a decided row, this means only that at least one timestamp is present.
It does not require both, despite the migration and proof's stated invariant.

**D:** exact migration on disposable PostgreSQL 18.4 accepts both:

- `state='refused', request=NULL, decided_at=now(), retain_until=NULL`;
- `state='refused', request=NULL, decided_at=NULL, retain_until=now()+1 year`.

These two defect assertions are recorded in `reviewer-held-sql.json`.
A missing retention timestamp can evade the planned retention purge; a missing
decision timestamp loses the decision record. Express the two state cases
explicitly and prove all four timestamp-null combinations. Do this before
migration 11 reaches the owner-granted release. The text-present/held equivalence
itself passed and should remain.

## 2. Accepted corrections and carried evidence

**901 / S:** password, OAuth and the second factor now use one decision. A
known gated state refuses; an unresolved US state for a known minor remains
pending without `session.user`. Confirmation binds the user ID to the session,
has a ten-minute expiry, rate limiting and the existing global CSRF path, and
rotates the session on completion. Prior independent password/no-state,
password/declared-TN and OAuth/declared-TN reproductions now pass as **three
acceptance tests**. Candidate tests cover second factor, adult behavior, header
precedence, unknown-state confirmation, expiry, malformed input and body-ID
rejection. This accepts the requested correction, not all live age assurance.

Android still needs the 428 picker and `/auth/region` call plus the OAuth
`region_required` copy/action. The author explicitly reports the single
cross-territory `authOAuthContract` failure on server alone. Treat it as a
combined-release prerequisite, not a backend-only blocker. No phone sign-in
or account change was performed.

**054 / A:** all twelve privileged actions retain the required durable attempt
before mutation. Success now appends a correlated completed action; failures
name completed steps and the failed step. Creation's successful record carries
the created account ID. A failed outcome write leaves an unresolved attempt;
a successful operation's result flags `auditCompletion: unrecorded`. Existing
policy and step-up guards remain before the new wrapper. The previous thirteen
independent reproductions now pass as **thirteen acceptance tests**. Candidate
45/45 also cover partial mutations, failure of either result-recording path,
required-audit refusal, and weak-password order. No real privileged mutation.
The unresolved helper is a function over event rows; this review does not claim
an independently exercised portal reconciliation UI.

**011 term-list mechanics:** all eight files load at startup, invalid/unreadable
lists fail closed, 390 curated language entries plus two operator canaries,
opaque IDs, tier precedence, Latin boundaries and CJK/Hangul matching pass the
focused suite. Source notices include pinned upstream revisions, licenses and
curation provenance. No real term was sent anywhere. The dictionaries are
context-free and have no fluent-language review; this is a source/fixture
acceptance of mechanics, not certification of linguistic completeness or a
claim that every undesirable text is caught. 011 remains open for the hold
corrections and the declared unfinished part 2.

**Carried unchanged:** 903 D registration ordering, 717 U upload status and
receipt-less cleanup, 031 A/C/B, 902, the prior origin/country/version mechanisms,
security hardening and migration-10 review. The discarded upload example now
correctly contains `resourceId` only. The quiet-hours contract version matches
the unchanged policy again; the touched contract suite passes. These accepted
subsets were not needlessly rerun. Release 1 #1254 carries unchanged; no repeat
upload, deletion or phone receipt.

## 3. Migration and verification receipt

Migration 11 is expressly **sensitive**, with undelivered personal text stored
for review. Its source proposal names the absent-table prerequisite, exact
catalog verification, apply-before-deploy order, D-066 runtime read, and a
rollback that refuses while any row exists. Do not interpret that rollback as
permission to delete records. An empty-table rollback was proved locally;
a production rollback still belongs to the owner's release grant.

- Migration SHA-256:
  `1bd65dfd21e86c449a63a1e3fe07a0b11d2ff18026022e0a4674b58d52a0077e`.
- Rollback SHA-256:
  `24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c`.
- Exact candidate proof locally: **7/8 pass**. The D-066-labelled compound
  check performs and passes the real runtime store write/read, then fails its
  exact `expires_at-created_at = interval '14 days'` assertion. The local
  cluster is America/Chicago and this interval crosses daylight saving time;
  the two defaults also call `clock_timestamp()` separately. This is a
  non-blocking portability flaw in the test, not a failed runtime permission.
- A separate reviewer proof passes the real store write/read as `service_role`
  and checks expiry relative to `created_at + interval '14 days'` (one
  microsecond drift). It separately reproduces both H4 defects. The candidate
  proof's RLS/grants, anon/authenticated denial, repeated application, deletion
  cascade and empty-table/occupied-table rollback checks pass.
- The runtime proof uses two SQL connections in the candidate suite and
  `pgRestSubset`, **not PostgREST**. Local engine is PostgreSQL **18.4**;
  the author's PostgreSQL 17 evidence is not represented as a local run.

| Class | Focused result |
|---|---|
| I, candidate | 164/164 across six changed/touched Vitest suites |
| I, independent acceptance | 901: 3/3; 054: 13/13 |
| I, independent defects | H1–H3: 7/7 assertions reproduce the defects |
| D, exact candidate migration proof | 7/8, timing assertion caveat above |
| D, independent SQL | 2/2 H4 reproductions; real runtime store/read acceptance |
| C, integrity | 2,500 extracted tracked files unchanged; 349/349 legal bindings match server plus exact Android `ec57baee858e54716a8f3036e63999edaaa4d91d`; activationAllowed=false |

Dependencies were reused, not installed: Node 22.23.3, Vitest 4.1.11. All
connections were isolated fixtures or loopback disposable SQL. No production
environment file was loaded. Disposable clusters were stopped and removed.
The prior whole-suite failures reported by the author are not new focused
failures and were not rerun. All new evidence contains synthetic identifiers;
reviewed new logs emit codes/opaque term IDs rather than text or credentials.

## 4. Next step and boundaries

Server: correct H1–H4 together, align the held-text client contract, and publish
one exact source while retaining accepted 901/054 and earlier subsets. The
remaining hold decision/release, notifications and expiry work is explicitly
unfinished; this review does not manufacture its completion or separately
reject merely acknowledged work in progress. No owner action is needed for
these corrections. Android can proceed with the accepted sign-in contract and
should consume the corrected hold semantics before a complete candidate.

No backend/shared-client/native product edits, migration authored for production,
production write, deploy, environment change, build, install, archive, store
operation or social action. Ledger and own findings register unchanged.
Five inherited untracked entries remain. All three Vercel deployment guards
remain false. **MAIN UI TOUCHED: none. Skills used: none.**
No owner acceptance or final-release/batch completion is claimed.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-fc6c3cf7.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fc6c3cf7/

# L1 seal-integrity delta — review pass

**Verdict: review-pass / server-review** for
`656d99b1b9b923d75588c5225a64440763dd5fe0`, delta from
`8a34c002ff2d2b73d9966b2699209c658143569e` reviewed in#1097.
Input#1100 (`a9999da2-fc60-4fad-8472-d5de4009cb3a`), execution
`imac-mvswiesv-ppomo`, task `imac-review-server`.

PS-SAFE-API-714 moves from open to **fixed-unverified**: the SQL NULL bypass is
closed in the reviewed source and independent disposable proof. Production
application and release verification remain due. No new finding. Carry prior
709–713 source/fixture passes and server043/044 from server-review-8a34c002.md,
and all untouched9f0b33fa passes. This review does not reopen the full L1 diff.

Criterion: pipeline-L1 / D2-L5 plus D2-L4, PLATFORM-SWEEP r1 Part3 acceptance
pinned28 October2026, owner database fallback decision29 October, ASVS5.0.0 L2.
The legal requirements here are the supplied batch acceptance criteria.

## What closes714

C/source at the exact candidate:

| Boundary | Reviewed change |
|---|---|
| 01:115–139 | Shared envelope validator returns false on absent/null/wrong-type fields. Digest helper returns NULL for invalid envelopes; callers require true equality. Algorithm, lowercase64-hex digest and required string fields are checked. |
| 01:167,250–257 | Evidence CHECK rejects invalid envelopes; record refuses present-invalid metadata and preserved bytes without a valid seal. Metadata-only records remain intentional. |
| 01:407–415 | Mark refuses null/malformed digest, requires a valid recorded seal and exact digest, then permits idempotent success. Already-marked rows have the same checks. |
| 04:79–85 | Pending seal/digest/bytes checks distinguish metadata-only from sealed records and coalesce unknown comparisons to false. A sealed operation cannot be treated as metadata-only by omitting its digest. |
| 04:118–120 | The delete guard requires settlement to be explicitly TRUE; missing or partial seal metadata refuses cleanup. |
| 01 rollback:46–47 | Drops the validators only after dependent tables/functions, with original refusal gates retained. |

The SQL checks establish metadata/digest consistency, not cryptographic
validity or proof that arbitrary supplied bytes are encrypted. The unchanged
API sealer supplies encryption; its real seal/open round trip remains in the
SQL suite. Base64 field checks are syntactic, not a decryption/authentication
check. The server corrected its stronger plaintext-by-constraint wording.

No JavaScript, portal, shared contract or legal binding changed. New helper
functions have fixed search paths and no anon/authenticated execution grant.
No public evidence access, relaxed authorization, media rendering or additional
log output was introduced. Existing entry-point order, fail-closed admission,
quarantine, reporter/PhotoDNA boundaries and alert restrictions carry.

## Independent verification

Evidence: `evidence/l1-review-656d99b1/`.

- Fetched the exact source. Four supplied artifact SHA256 values match. All
  nine delta files were copied from Git;3911 tracked snapshot blobs match the
  candidate. No environment files were loaded. Existing dependencies were reused
  read-only; product worktree remained untouched.
- **28/28 exact pgproof checks pass** with an isolated loopback PostgreSQL18.4
  cluster, using the same starter override as the previous review. Only
  startDisposablePostgres was replaced; candidate script/SQL unchanged.
  Real service-role RPCs run through pgRestSubset, not live PostgREST.
- **Independent original-counterexample regression:** in a rolled-back fixture
  transaction as service_role, hold(envelope={}) now raises23514;
  record(envelope={}) raises evidence_envelope_invalid; mark(NULL digest)
  raises evidence_digest_invalid. Both pending/evidence row counts remain0.
  Separately39 absent/null/scalar/wrong-type/empty-field envelope cases return
  false and no digest; a valid control returns true. The underlying28 checks
  also pass with this probe injected after migration04.
- The suite includes the new11 invalid-hold cases, record and mark refusals,
  deletion refusal after deliberately bypassing the table CHECK in a rolled-back
  fixture, real handler/recovery with mocked Storage, legal hold across account
  deletion, access rules, runtime service-role reads and rollback/reapply.
- Docker remains unavailable locally. **Server-attributed PostgreSQL17:28/28**;
  the supplied negative-control transcript uses old8a34c002 SQL and fails the
  first714 case after21 prior checks. Its two new helper-grant assertions were
  removed because those functions do not exist in the old SQL. This is read
  evidence, not an independent local17 run.
- Prior independent76/76 vitest and11/11 contracts carry; full suite2968/2975
  with7 inherited failures and server13/15 contracts remain attributed. No
  changed JavaScript justifies repeating those suites. shared/legal is byte-
  unchanged, activationAllowed=false; prior binding/hash checks carry.
- Both owned database clusters stopped and their temporary data directories
  were removed. Seven bounded private-field/credential patterns had0 hits in
  the two local fixture logs. This is not a universal secret scan or live-log
  proof. Only benign text/solid-colour fixtures and mocked matcher responses
  were used; no provider or reporting-network request.

`pgproof-local.mjs` and `pgproof-null-regression.mjs` reproduce with a candidate
`source/` snapshot beside them, its dependencies, and Node22.23.3 using
`--experimental-test-module-mocks`. They start only isolated loopback databases.
No product migration was authored or applied to production.

## Migration, rollback and release boundary

All eight migration/rollback hashes are in migrations.json; changed hashes:

| File | SHA256 |
|---|---|
| 01 | `b3452392c7521b390d2ef329eaf65d280e6ec3ba49b6989faa3ffa558dd57305` |
| 01 rollback | `30d050b2f374c60a20e5a956ee09ab27fe4b89e867652702749560bc76e80a72` |
| 04 | `30a21e5c86d170ce313a9e175e0dac97a5083d1af8010d900a71ea6eaba5878b` |
| 04 rollback, unchanged | `cedabaafc0e4bcf8dda627b256324a0298bcdee758c7b69ea5b219467ff8ed86` |

Sensitive evidence/legal/deletion semantics; the owner's migration grant and
release workflow still apply. No existing row rewrite is added. These are
revisions of unreleased initial migrations, not an upgrade patch for tables
created by a prior rejected version: CREATE TABLE IF NOT EXISTS does not replace
existing constraints. Release prerequisites must verify the expected catalog
and exact CHECK definitions; do not assume a stale applied01/04 is upgraded.

04 rollback refuses with pending evidence; empty rollback restores01 hold bodies
byte-for-byte. 01 refuses while04 exists or evidence/access-log/upload-admission
cases remain, and keeps the private bucket. Empty rollback and reapply pass.
The release proposal must retain its verified-backup, rollback ordering, catalog
and D-066 runtime-read obligations. Production was not queried or changed here.

The source can proceed to server assembly under the coordinator gate. This pass
is not a deployment grant or live acceptance. Prior release prerequisites remain:
Shield environment names/domain verification and owner credentials; actual
mail/recovery-job readiness; Storage/PostgREST behavior and request-body ceiling
(**UNKNOWN, owner supplies**); compiled portal and benign uploads on both phones.
No backfill grant, store submission, legal activation or seal is implied.

## Handoff state

PS-U.04 remains in_progress because release/phone verification is still due.
Register16:10 open(1P0/3P1/6P2),6 fixed-unverified(2P0/4P1).
Only714 changed state. No iPhone/Xcode or social action this turn. Phone stop#1101
and Xcode715 carry; keep own337 until both portal closures. Ledger delta0.
MAIN UI TOUCHED:none. Skills used:none (direct source/disposable SQL review).
Three Vercel guards and five inherited untracked entries preserved.
Context file: `context.md` at this report commit. Last published before this
checkpoint: #1101 atcc4810d6e75d85930b7b317d5521ba25fa6f8be0.

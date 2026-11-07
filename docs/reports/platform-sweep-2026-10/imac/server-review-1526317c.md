# Round 2.2.6 migration 43 trigger correction review

**CHANGES REQUIRED: one verifier coverage defect, PS-SEC-DB-763 (P2).**
Reviewed exact server source `1526317c680143f927ac4eec884809cb4b3575bc`, fetched
from `origin/server/platform-sweep-226`, as a delta from PASS #2184 on
`42eb6073803435c399c5a82dd0dc7f47a39cb5ec`. Task `imac-review-server`, execution
`imac-mw6zc1vl-3sprj`, input #2190 / `12aecb14-7145-448a-b510-600b413f8cd1`.
The earlier product passes carry. This review covers the urgent migration 43
verification/rollback correction requested in #2188, not a new product audit.

## R1 — include indirectly assumable API roles

`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql:23`
builds `api_roles` from direct `pg_auth_members` rows for `authenticator`, plus
`anon` and `authenticated`. It does not enumerate the full set of roles that
the API connection can assume. The new proof's extra-role check also grants
the role directly, so it misses this boundary. The accompanying read-only
catalog script's `authenticatorRoles` query uses the same direct-only lookup.

PostgreSQL 17 permits `SET ROLE` through a chain of memberships whose SET
options are true, independently of whether privileges are inherited. This is
documented in [PostgreSQL 17 role membership](https://www.postgresql.org/docs/17/role-membership.html).
Consequently, the current catalog receipt cannot establish that its three
reported direct roles are the complete assumable set.

Independent sequential fixture, with the exact proposed verify SQL and its
exact `protect_delete()` source:

1. The normal `anon` / `authenticated` / `service_role` fixture passes.
2. Add a non-backend `api_nested` role with BYPASSRLS and storage privileges;
   grant it to `anon` with `INHERIT FALSE, SET TRUE`, and to the migration
   identity. `authenticator` already has `anon` membership.
3. `pg_has_role('authenticator', 'api_nested', 'SET')` returns true. The exact
   proposed verifier still passes both trigger modes.
4. As session identity `authenticator`, `SET ROLE api_nested` succeeds and
   reads the benign private-bucket object.
5. Positive sensitivity control: granting the same role directly to
   `authenticator` makes the verifier reject it with
   `migration_43_verify_api_nested_can_list (trigger active)`.

All five assertions pass. The fixture is
`evidence/server-review-1526317c/role-closure.probe.mjs`; its result records
**PGlite 0.5.11 / PostgreSQL 18.6 WASM**, not native PostgreSQL 17, concurrency
or live evidence. The relevant membership behavior is explicitly documented
for PostgreSQL 17. No production exposure is claimed; the live role closure
is **UNKNOWN** because the supplied catalog query is incomplete.

Required correction: enumerate every applicable non-backend role reachable
through SET-enabled membership (for example, a `pg_has_role(..., 'SET')`
predicate over roles), and use the same complete enumeration in the catalog
receipt. Check the migration identity's ability to SET each role. Extend the
disposable PG17 proof with the indirect/non-inheriting case and a SET-disabled
control, keeping the existing trigger-active/bypassed assertions. Refresh the
read-only catalog receipt to establish the actual live closure. This is a
verifier/proof correction; no product or forward-SQL change is requested.

## Accepted parts of PS-SAFE-DB-116

The diff from #2184 has 21 files: five backend SQL/proof/fixture files and
16 documentation/evidence files. `2e84a834` contributes assembly documentation;
`1526317c` contributes the urgent correction. No forward migration, product,
workflow, client, native or bound file changed. The 357 bindings and
`activationAllowed=false` carry unchanged. The old verify and rollback fixtures
are byte-identical to the superseded scripts.

The two-mode verify is otherwise sound for the roles it enumerates: an
operator control establishes active protection and an effective bypass;
SELECT, INSERT, UPDATE and DELETE are checked under each role; an unexpected
DELETE refusal when the bypass is on and the grant exists fails the check.
The backend role must read the probe. The transaction rolls all probes back.

The rollback locks `storage.objects` before checking emptiness, locks the bucket
row, refuses stored objects and unfinished multipart uploads, and scopes the
delete opt-in to the transaction and the one bucket deletion. The live catalog
records NO ACTION bucket foreign keys for objects, multipart uploads and parts;
the row lock and constraints prevent an unsafe concurrent bucket removal.
Other buckets and files remain untouched. The trigger opt-in matches the
mechanism described by [Supabase's storage security update](https://github.com/supabase/supabase/blob/master/apps/www/_blog/2026-03-05-supabase-storage-performance-security-reliability-updates.mdx).
This is review of the operator rollback script, not authorization to execute it.

Verified SHA-256:

| Artifact | SHA-256 |
|---|---|
| Forward, unchanged | `6dbad947f60b8a40620af5e7cf33c54728221e3c614b2d26ba2320654e2406c6` |
| Verify | `f2050d4a58aa22fa0dc32175ef1d59f9b188885258596459741b69774a4220a1` |
| Rollback | `fe5c5d52d92f6395cbaf37006204d02797ab20ef8333d9e2ef58e32031b40826` |

## Evidence and CI

**C/source and fixture:** independent source/hash checks, the five-assertion
role-closure reproduction above, syntax checks of the changed PG proof and
psql replica driver, and CI gate 11/11. The first CI-gate attempt lacked workflow
files in the selective archive; adding the unchanged exact-source workflows
resolved those two setup errors. No product-test failure was hidden.

**Server-attributed disposable PG17:** `photoDnaRuntimeBucket.pgproof.mjs`
reports 18/18. The live trigger function and trigger-definition MD5s are pinned
to the audit receipt. The old verify and rollback fail with 42501; corrected
scripts pass with protection present and absent. Negative controls cover exposed
list/upload policy, bypass-dependent exposure, ineffective bypass, unexpected
trigger refusal, revoked DELETE grant, direct extra BYPASSRLS role, and inability
to assume that role. Rollback controls cover nonempty objects, unfinished
multipart upload, an object writer in flight, other-bucket preservation,
idempotency and restored protection. The grant-style psql replica independently
reports old exit 3, corrected verify exit 0 with its pass notice, nonempty
rollback refusal, and empty-only removal. These are peer runs, not Mac PG17 runs.

The full Security Node receipt matches all 32 proof names in the exact workflow,
uniquely and in order, with terminal DONE. First L1 proof: 28 checks; final
PhotoDNA/NCMEC/Cloudflare proofs: 18/11/15. Eight proofs do not report a numeric
assertion count; no combined assertion total is inferred. Whole Vitest is
server-reported 4793/4793. The missing indirect-role case explains why those
green results do not establish the full role-denial requirement.

**Exact hosted CI:** Baseline run `42421052037` and Secret Scan `42421052046`
are complete. Backend Syntax, Protected Data Codec, Admin Control Plane,
History Secret Scan and Tracked Source Secret Guardrail are green. Frontend
Lint And Build fails solely on the three folded MainShell/FeedSection/verseNav
bindings; the standing server-only exception applies. Public Schema is
configured skipped. Backend Suites does not trigger on this role branch;
the 32-proof chain above is local server evidence. Combined client and release
heads still require every required hosted job green. CI is not the blocker.

## Handoff and limits

Server: correct R1/763 in the verifier, PG17 proof and catalog receipt, and
publish one new server-source. Carry the accepted trigger/rollback and prior
product passes. Do not reassemble for a grant until the correction is reviewed.
Release `72e9a814` is superseded for migration 43; a corrected combined R and
fresh owner grant/P0 remain necessary. The owner Railway CLI login refresh is
a later grant prerequisite, not a blocker for this correction.

PS-SAFE-DB-116's original trigger mismatch is addressed on source/peer proof;
PS-SEC-DB-763 remains open and blocks this review. The old IDs 756–762 and
PS-FUNC-INFRA-484 retain their accepted states. Live application/catalog/D-066
verification, provider activation and owner phone acceptance remain unclaimed.
PhotoDNA and automated NCMEC remain OFF.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero. Skills used: none.
No product edit, build, install, phone interaction, production read/write,
environment change, provider request or user email. Five inherited untracked
entries remain preserved. Complete resume state is in `context.md`.

Report: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-1526317c.md`

Evidence: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-1526317c/`

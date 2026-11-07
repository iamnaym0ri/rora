# Round 2.2.6 migration 43 role-enumeration correction

Source `1d81fa09a21466b5e567ed527c35292757ef7f04`, fetched from
`origin/server/platform-sweep-226`; delta from reviewed `1526317c` (#2192).
Task `imac-review-server`, execution `imac-mw700smk-pcapg`, input #2194 /
`59ea7ab0-e206-4fe4-959f-ff0559c6b977`. Last complete product PASS #2184
on `42eb6073` carries, as do #2192's accepted trigger and rollback checks.

**REVIEW PASS** at source/fixture scope under the standing server-only CI
disposition. PS-SEC-DB-763 is accepted. No remaining correction is requested.

## Reviewed correction

The verifier now walks SET-enabled membership edges recursively from both API
connection identities: `authenticator` and `supabase_storage_admin`. It does
not depend on INHERIT. `service_role` and paths reachable only through that
backend authority are excluded. Roles reachable by another permitted path
remain included. `UNION` deduplicates the walk. The migration identity must
have `pg_has_role(..., 'SET')` for every target. PostgreSQL below 16 stops.

The expanded live target set includes `authenticator`, which lacks storage
schema USAGE. SELECT, UPDATE and bypassed DELETE now distinguish a genuine
missing privilege/USAGE refusal from an unexpected 42501 despite those
privileges. Privilege checks use OIDs captured before changing roles. The
existing operator controls and active/bypassed checks remain; backend runtime
read and final ROLLBACK remain. This closes the missing-role check without
relaxing database authorization or the requirement to detect an exposed bucket.

Only three non-documentation files changed: verify SQL, its PG proof, and a
hash-pinned copy of the prior direct-only verifier. Thirteen documentation/
evidence files also changed. No forward migration, rollback, product, workflow,
client, native or bound file changed. All 357 bindings and
`activationAllowed=false` carry. Forward SHA-256 remains
`6dbad947f60b8a40620af5e7cf33c54728221e3c614b2d26ba2320654e2406c6`;
rollback remains `fe5c5d52d92f6395cbaf37006204d02797ab20ef8333d9e2ef58e32031b40826`.
The corrected verify is
`fbeb077794dcad68ea3889b4b9c31d974d036cd50029ff1122f79b816c379d65`.

## Evidence

**Independent C/source and isolated fixture:** nine assertions pass against
the exact SQL. The normal live-shaped role fixture passes. The old verifier
still misses the indirectly reachable BYPASSRLS role; the new verifier rejects
it. The role can actually be assumed and read the benign object in the fixture.
A SET-disabled path is excluded and verification passes. A role reached through
the Storage API seed is checked: inability of the operator to assume it stops
verification, and once that permission exists its bucket access is detected.
This uses PGlite 0.5.11 / PostgreSQL 18.6 WASM, sequentially, not native PG17 or
live evidence. Four changed JavaScript proof/catalog drivers pass `node --check`.

**Server-attributed disposable PG17:** 21/21 proof checks. The native proof
reproduces the old f2050d4a false pass and the corrected rejection. It also
covers SET FALSE, inherited-policy access under INHERIT TRUE/SET FALSE,
service-role-only reachability, the Storage API seed, and unexpected 42501
despite SELECT permission. All prior trigger and rollback controls remain.
The psql replica succeeds with the new three-role set both with protection
present and absent; the old trigger failures and empty-only rollback behavior
remain proven. The server's full Security Node receipt contains all 32 expected
PG proof names, uniquely, in exact workflow order, and terminal DONE. First
proof: 28 checks; final PhotoDNA/NCMEC/Cloudflare proofs: 21/11/15. Eight proofs
omit a numeric assertion count, so no total is invented. Server CI gate 11/11
and whole Vitest 4793/4793 carry; the CI-gate implementation/workflow bytes are
unchanged from our prior independent 11/11 pass.

**Server-attributed live read-only catalog:** audit-role receipts at
22:45:46Z and 22:48:55Z on 7 November establish the full SET-enabled role
set by two matching derivations: recursive membership walk and
`pg_has_role(seed, role, 'SET')` over all roles. After excluding backend
`service_role`, verify targets are `anon`, `authenticated`, `authenticator`.
None has BYPASSRLS and the migration identity can SET all three. The two
receipts and the verifier agree. The storage catalog includes the backend role
as an extra informational row; it is excluded from verify targets. The role
closure previously marked UNKNOWN is resolved by these attributed receipts;
this is not a claim that migration 43 has been applied or verified live.

## Hosted CI and disposition

All exact-head jobs are terminal. Baseline run `42422587230` has Backend
Syntax, Protected Data Codec and Admin Control Plane green; Frontend Lint
And Build fails solely on the three folded MainShell/FeedSection/verseNav
bindings. Secret Scan run `42422587597` has both jobs green. The sole failure
is covered by the standing server-only disposition. No other job failed.
The full snapshot and filtered frontend failure lines are in
`evidence/server-review-1d81fa09/hosted-ci.json`.

The standing exception applies only to the server-only branch. The next
combined release must have every required hosted job green. Public Schema
Exposure is configured skipped; Backend Suites does not trigger on this role
branch. Its local PG17 chain above is not described as a hosted result.

## Handoff and limits

PS-SEC-DB-763 is accepted and recorded `fixed-unverified`: source/fixture and
peer disposable proof are complete; installation/live application are unclaimed.
The original PS-SAFE-DB-116 trigger correction and older accepted IDs carry.
No remaining defect from #2192 blocks reassembly; the CI disposition is satisfied.

Coordinator/server: reassemble a new exact combined R with the reviewed 43
scripts, obtain all required hosted jobs green, and publish a new proposal for
a fresh owner grant/P0. `72e9a814` remains superseded for 43. The owner must
refresh the Railway CLI login before that grant. No grant or production action
is implied by this review. PhotoDNA and automated NCMEC remain OFF; live
application/catalog/D-066 and owner phone acceptance remain future evidence.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero. Skills used: none.
No product edit, build, install, phone interaction, production access,
environment change, provider request or user email. Five inherited untracked
entries are preserved. Resume state: `context.md`.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-1d81fa09.md

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-1d81fa09/

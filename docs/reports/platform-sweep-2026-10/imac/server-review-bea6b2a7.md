# Release 2.1 rollback correction review

**REVIEW-PASS** on `bea6b2a7ae93dd6a493eae3ced2c55c7e90e9f21`
(`server/platform-sweep-r`). The only blocking correction from #1601,
**PS-SEC-DB-721**, is accepted on source and disposable-database evidence.
Its register state is **fixed-unverified**, pending the release receipt.

PLATFORM-SWEEP r3 / `imac-review-server` / `imac-mvx18wu6-un77p`.
Input #1604, causation `096db16e-8ce3-4961-9d68-1fb1f68e95fa`.
Scope is ONLY `37f15ac04699ea33df04853db99265b97496b17b..bea6b2a7`.
Criterion: migration data-preservation requirement; ASVS 5.0.0 L2 and Apple
revocation consistency, pinned 2026-10-28. C=source, I=isolated fixture,
D=disposable database, P2=phone, O=owner evidence.

## Accepted correction

The rollback now takes `ACCESS EXCLUSIVE` on `public.oauth_identities` immediately
after its transaction-local lock timeout, before reading the token guard. It
retains this lock through the column DROP, both privilege restorations and COMMIT.
The existing prerequisite to disable Apple before rollback remains in the file.
No authorization, RLS, service-role or preservation guard was removed or weakened.

The independently reproduced schedule from #1601 now refuses safely:

1. A connection acting as `service_role` writes a synthetic token and leaves the
   transaction uncommitted.
2. Another connection receives the exact corrected rollback as one unmodified
   query. The observer sees its ungranted `AccessExclusiveLock`.
3. The runtime writer commits. Rollback acquires its lock, sees the stored value,
   and refuses with `P0001`. Both the column and synthetic value remain.

`evidence/server-review-bea6b2a7/reviewer-rollback-race.mjs` is the prior independent
reproducer with a `fixed` mode that changes the expected outcome, not the SQL or
race schedule. No real account or token is used. The earlier defective-file
reproduction remains in `evidence/server-review-37f15ac0/rollback-race.txt`.

**D: all 16 candidate proof steps pass independently**, including the original
nine migration/ACL/runtime-role checks and seven new concurrency steps:

- exact statement order;
- the single-query race under read committed, repeatable read and serializable;
- a writer held past the timeout: rollback gets `55P03`, then the writer's commit
  retains the value;
- lock ownership after LOCK, guard, DROP and each GRANT, with a later writer
  waiting until COMMIT and then receiving `42703`; original ACL restored;
- a test-only negative control removing the lock line reproduces token loss.

The negative control distinguishes the fix from the old behavior. The author's
separate negative-control log against the old file also fails the race assertion.
No additional product patch was authored by the reviewer.

**Environment limit:** Docker is unavailable here. The existing startup-only
adapter uses cached loopback PostgreSQL **18.4**, with the exact candidate proof
assertions and migration bytes. The author's hash-verified 16/16 PostgreSQL **17**
proof is distinct; this report does not call the local run a production-version
test. Both reviewer disposable clusters were stopped and removed. No dependency
installation, app build or production connection occurred.

## Exact delta and carry

Five files changed: rollback SQL, its proof, the server source report and two
proof logs. All five validated artifact hashes match, including the server
context and register at their separately pinned `7e8570c5` commit.

| File | SHA-256 |
| --- | --- |
| Corrected rollback | `9df8429ac84dafc2e70a54d8cab35b3f7bf61c0b5943afeca6bd48adc803fc34` |
| Migration proof | `225fddb8e1270b17b743b35507e7e8f4669c3b0cff0508a41ae9af77d828d734` |
| Unchanged forward migration | `fa181832d9637a8f622456e4959480340edfbdd0553a6b28e7b4c8f9a6f414ee` |

F1, F2, PS-MON-API-062, the forward migration and its non-use proof carry from
#1601 without re-review. Client, native, worker, admin, portal dist, infra,
workflow and shared trees are identical. The exact package/lock and TRACK_B
column specification are unchanged. No bound file changed: 349 bindings and
`activationAllowed=false` carry by byte identity. No secret was introduced in
this delta or emitted by the local proof logs. Broad suites were not rerun.

CI status is recorded in `evidence/server-review-bea6b2a7/ci.json`; the final
read is appended below. CI on the assembled release must still pass the existing
`rel.mjs ci` gate at the owner-granted release.

## Remaining work and limits

No remaining defect blocks this narrow source verdict. Release 2.1 assembly,
the owner grant, forward migration application and live verification are
separate. Apple provider login and O-16 deletion/revocation proof remain open;
accounts 28 and 30 must never be used for deletion.

PS-SEC-DB-063 is the server's separately recorded P2 for similar guards in older
rollback files. It is outside this exact delta and needs coordinator scheduling.
Assembly also owns the off-site backup, website-only backup wording, and the
PhoneNumber note in store forms. The native PhoneNumber change `35b27392` already
passed the separate server review #1600; this verdict changes no native source.
Android's #1603 release 2.2 checkpoint is a separate contract task.

PS-3.01, PS-3.11 and PS-3.16 remain in_progress. This report records implemented
and independently reviewed source, not installation, live verification, owner
acceptance or seal. P2:none new. I:none separate from the D fixtures. O:carried
scope only. No phone action, install, archive, upload, production SQL, deployment,
environment change, user email or social action; ledger delta zero. The five
inherited untracked entries are preserved. MAIN UI TOUCHED:none.
SKILLS USED:none; GitHub connector for read-only CI, source inspection and
disposable PostgreSQL proofs.

## Final CI read

The exact-head GitHub reads recorded in `ci.json` show Baseline Checks
41252610307 successful (the conditional public-schema job is skipped). Security
Node Suites124689075370, including the disposable PostgreSQL17 migration proofs,
and Legal Artifact Integrity124689074988 are successful. Tracked Source Secret
Guardrail124689075073 is successful. Backend Vitest124689074849 and History Secret
Scan124689074958 are still in progress. Thus the coordinator's note describing
all CI as green is not yet corroborated by this read; no failure is reported.
The source-review verdict passes, while complete green CI remains a release
gate. No waiting, workflow rerun, or production action was used to resolve it.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-bea6b2a7.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-bea6b2a7/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

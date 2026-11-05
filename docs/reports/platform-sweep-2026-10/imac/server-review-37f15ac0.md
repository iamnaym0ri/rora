# Release 2.1 server delta review

**CHANGES-REQUIRED** on `37f15ac04699ea33df04853db99265b97496b17b`
(`server/platform-sweep-r`), delta from live, verified R
`85b10e22ccc7936024b58d116487b95e304f324a` only.
One blocking review defect: **PS-SEC-DB-721 (P1)**, migration21 rollback can
remove an Apple revocation token committed by an in-flight runtime write.
F1, F2, 062 and the forward migration are accepted within this source review.

PLATFORM-SWEEP r3 / `imac-review-server` / `imac-mvx0oq27-ywbr3`.
Input #1596, causation `21274031-f4ec-4ad6-aa7d-c7951060eb3a`.
Prior accepted R facets carry, including server#1575, client#1579/#1580 and
release receipts#1588/#1589/#1591. No re-review of unchanged product behavior.
Criteria: batch migration/data-preservation rules; ASVS5.0.0 L2; Apple privacy
and revocation consistency, pinned2026-10-28; CS1/906 and CS6/912 requirements.
C=source; I=isolated fixtures; D=disposable database; P2=phone; O=owner evidence.

## Blocking finding: PS-SEC-DB-721

File at the candidate:
`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.rollback.sql`.
The guard reads token absence at line19, before line29's ALTER acquires an
exclusive table lock. A transaction does not serialize that earlier read with
writes still in flight.

**Expected:** once any Apple token write commits, rollback refuses and keeps
that value for revocation. **Observed (D):** the exact rollback was submitted as
ONE unmodified query to a disposable cluster while a second connection, acting
as service_role, had updated the fixture token but not yet committed. The guard
saw the previous NULL. The ALTER then waited on the runtime writer's table lock.
After that writer committed, rollback succeeded and dropped the populated column.
The operational instruction to disable Apple first does not itself provide a
database guarantee against a previously started write.

Reproduction and narrow control:
`evidence/server-review-37f15ac0/reviewer-rollback-race.mjs`, `rollback-race.txt`.
The test uses only one synthetic row/value, never real accounts or tokens. It
observes the actual waiting AccessExclusive lock before committing the writer.
With a test-only `LOCK TABLE public.oauth_identities IN ACCESS EXCLUSIVE MODE`
inserted immediately after SET LOCAL and before the DO guard, the same schedule
waits first, then refuses rollback with P0001; the column and value are retained.
No product patch or new migration was authored by the reviewer.

**Required correction:** acquire the table lock before the preservation guard,
retain it through the DROP and ACL restoration, add the concurrent writer proof
to the candidate migration test, update the rollback hash/report, and publish a
new server-source. Keep the operational Apple-disable prerequisite. The existing
sequential populated-column refusal test passes but does not catch this race.
No extra owner decision is needed to correct this reviewed source; application
and any rollback remain owner-granted release operations.

## Accepted portions of the delta

**F1 / PS-SAFE-API-906 (C/I).** Expected/completed/scanned counts now refer to
planned screens, including registered video covers; attachment count must also
match. Original hold reason, source revision, gate equality, hard-policy/text
checks, human-action guard and guarded UPDATE remain identical. The real worker
functions are exercised by 24/24 candidate tests. Five extra reviewer scenarios
prove a cover with manual/remove/retry/pending result, or missing registered
covers, never releases the post. No live scan, video upload or provider call.

**F2 / PS-SAFE-API-912/906 (C/I).** The private part key adds an owner/bucket/
parent-object tag. Separate uploads of identical bytes receive separate parts;
same-upload retry reuses its stage; owners remain separate. The unchanged SQL
reserve function resolves a matching request key first, validates owner and
payload, and returns the stored object key, so older in-flight stages retain
their original key. Nine focused part-store tests pass, including all four new
uniqueness/retry/owner cases and the five storage/registration/error regressions.
Ten unrelated extraction/admission tests in that file were intentionally not
selected; their prior evidence carries. No claim of a new full-suite rerun.

**PS-MON-API-062 (C/I).** New-process state is unchecked until the same config/
evidence-store readiness used by admission completes. Missing configuration and
failed readiness remain holding; no scan, matcher call, upload count or owner
alert is fabricated by the health read. Background reads are deduplicated and
throttled. All four candidate health tests pass. Existing admission authorization
and fail-closed behavior are unchanged.

**Migration21 forward (C/D), PS-STORE-IOS-703 prerequisite.** The supplied audit
receipt records RLS on, no column ACL, exact21 table ACL rows, three SECURITY
DEFINER functions with no anon/authenticated EXECUTE, no view/trigger/publication,
and only the two policy dependencies. Read-only query text is committed beside
it. Independent source search finds no client Supabase access; backend DB startup
requires service_role in production (anon fallback is dev-only and explicit).
The evidence is convincing for revoking these two roles without removing a
supported application path. The reviewer did not connect to production.

The exact forward file revokes only anon/authenticated, preserves service_role
and policies, and adds the nullable text column and exact TRACK_B comment.
TRACK_B hash independently matches
`9671efd9ea625b264d760b21603938e3738901945c02269b24f3cb8905f56100`.
Nine candidate database steps pass independently: baseline access, drift refusal,
forward ACL/column, runtime-role read/write, client42501 denials, repeat refusal,
sequential data-preserving rollback and reapply. This forward acceptance does not
approve the paired rollback or the release grant.

Migration SHA256 `fa181832d9637a8f622456e4959480340edfbdd0553a6b28e7b4c8f9a6f414ee`.
Reviewed defective rollback SHA256
`918b4bc0fa770c0f7183072c3335716aece1024f24f46b636393bb1b227a5e0f`.

## Exact source and verification limits

20 changed files:12 outside docs, confined to the stated worker/API fixes, their
tests, migration/rollback, one CI proof-list addition and one legal binding.
Frontend, admin, backend priv-portal-dist, infra, scripts, landing and waitlist
trees equal R. All349 bindings match; only rora_embed_worker.py's binding changes;
activationAllowed=false. Source/hash checks are in `source-checks.json`.
No secret value introduced in the reviewed delta or emitted by these fixtures.

Local verification:13 Node fixtures (9 part store +4 health),24 candidate worker
tests,5 additional worker failure cases,9 candidate database steps, and the
rollback race/control. Existing exact-lock dependency cache reused; no install
or build. The whole3704-test backend claim is the author's, not rerun here.

**Database environment:** this iMac has no Docker executable. The exact candidate
proof uses the existing reviewer adapter to replace ONLY disposable startup with
loopback PostgreSQL18.4; assertions and migration bytes are unchanged. The author
reports9/9 on PostgreSQL17; the added CI step runs postgres:17. This local proof
is not labeled a production17 run. Both isolated clusters were stopped/removed.
Worker ResourceWarnings concern fixture file handles; no assertion failed.

**CI on the exact head: all three workflows green**, read through the GitHub
connector at2026-10-31T23:19:45Z. Backend Suites41251553958, Secret Scan41251553970
and Baseline Checks41251554045 each completed successfully on37f15ac0.
`evidence/server-review-37f15ac0/ci.json` records exact SHA and URLs. Earlier
reads showed suites pending; those are superseded. Green CI does not cover the
new reviewer concurrency reproduction and does not resolve721. The corrected
source still needs its own green CI run.

## State and next step

Server corrects721 and republishes a narrow delta; accepted F1/F2/062/forward
facets carry unchanged. PS-SEC-DB-721=open/P1;703 remains fixed on native/source
facets but not provider/live complete. PS-3.16 and PS-3.11 remain in_progress.
F1/F2/062 proposed fixed-unverified on reviewed source, pending release/live proof.
Neither migration nor rollback was applied to production. No release permission,
owner acceptance, legal activation or seal claim.

The separate iMac ios-source35b27392/#1595 supplies the PhoneNumber declaration;
that native review/incorporation remains separate from this server verdict.
No shared-client action is required by this delta. Off-site backup, website-only
wording, owner operations, provider703/O16 and store gates remain as assigned.

P2:none. O:carried scope/receipts only. No phone access, install, archive, upload,
production connection or production SQL/write, deploy, environment change, user email or social
action. Five inherited untracked entries preserved. MAIN UI TOUCHED:none.
SKILLS USED:none; GitHub connector read-only CI lookup, source inspection,
Vitest/Python fixtures and disposable PostgreSQL.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-37f15ac0.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-37f15ac0/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

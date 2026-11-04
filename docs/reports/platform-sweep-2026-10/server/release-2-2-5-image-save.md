# Release 2.2.5 — W-22 persisted image-save policy

Task: PLATFORM-SWEEP r3 / server-fix-continue, server-mw1jh71t-bxdsb.a1.
Base: `e2bd8fa64c80e5f5844588fd108d6e8825a38515`, server-work #1928,
message `2d40ab4d-8f10-4862-9076-ae1edc7c02bc`. Source: the commit containing
this report on `server/platform-sweep-22-r`; exact pushed SHA in the handoff.

## Result

PS-FUNC-API-082 / W-22 is **fixed-unverified** in source. Each Verse has a stored
`allowImageSave` preference, default true, with a revision. Only its actual owner
can change it. Existing runtime readers receive the saved value; unknown or
failed policy reads never manufacture permission to save. This prepares the
server side of Command Panel > Content for Android, the sole shared-client
writer. Client integration, independent review, production migration/deployment
and installed checks remain; this is not a live or owner-accepted result.

The latest coordinator review of63daa339 also supersedes the prior W09 native
aggregate. This delta returns that aggregate to **DM-only** and explicitly marks
native/channel/discussion row counts unavailable and excluded. No more W09
native work is scheduled. Existing finding081 carries coordinator alias
**PS-FUNC-API-080b** under supersedes, avoiding duplicate records for one P3.

## Implementation and authority

`backend-logic/verseArch/contentPolicy/` provides GET and PATCH
`/verses/:id/content-policy`, mounted under the existing Verse router and its
containment gate. Existing authentication, session, legal and CSRF middleware
remain. Both methods are declared auth-only; the service enforces the specific
read/write authority. Reads require an authenticated actual owner, active scoped
membership, or the existing active/unpurged predefined persona path. Nonmembers,
wrong-scope/former personas, inactive/missing and quarantined Verses cannot read
it. Read failure propagates; there is no public nonmember endpoint fallback.

PATCH accepts only `{allowImageSave:boolean,expectedRevision:safeInteger>=0}`.
It takes the actor from the authenticated request, never the body or a delegated
role. The SQL function locks the Verse row, rechecks actual ownership, active
status and quarantine, then compares the revision before updating both fields.
Concurrent writes with the same revision yield one success and one conflict;
a change of ownership is checked after the row lock. Stale or maximum revision
cannot overwrite or overflow. The function's execute grant is service_role only.

Responses preserve the early contract: `{verseId,allowImageSave,revision,
capabilities:{canManageContentPolicy}}`. Invalid body400, nonowner403, unavailable
Verse404, stale revision409, rate limit429 and dependency/schema failure503 are
explicit. Reads120/min and writes30/min per actor use the existing limiter;
responses are private,no-store. Unexpected failures use the existing logger.
After a lost PATCH response, GET fresh policy/revision; do not blindly resend
with a new revision. A fresh owner choice may then use that revision.

Reader runtime, Showcase member runtime, Showcase's already-authorized public
wall, and recipe_state (including Hub) project the stored preference. Only the
actual authenticated owner receives canManageContentPolicy=true; the public
wall always receives false. Predefined readers can use GET with their existing
persona authority. Missing schema/state projects both capabilities false;
default true comes from the database migration, not a missing-data fallback.
This preference controls the client's Save action; media read authorization is
unchanged. The dedicated endpoint does not expose owner IDs or other settings.

## Migration 37 and production catalog

Source investigation found no persisted policy or revision field. Before editing
this authority path, the dedicated audit role read the live schema; no personal
rows or production writes. Final catalog receipt at2026-11-04T03:15:32.975Z uses
`rora_audit_ro`, BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY, asserts
transaction_read_only=on, and ROLLBACK. Every catalog query is in
`evidence/release-2-2-5-image-save/catalog.mjs` and `catalog.json`.

Results: five existing requested columns; both new columns absent, no existing
CHECK on verses, no proposed function, five RLS policies,22 ACL entries,
RLS=true/force=false. Existing authenticated owner-update and public/member read
policies stay unchanged. An initial information_schema.role_table_grants lookup
for public.verses returned0 visible rows under the audit identity; that is not
absence of grants. The final pg_class/aclexplode lookup records the actual ACL.
The initial lookup selected grantee/privilege_type for that schema/table; all
other initial queries were the same schema-only queries in the final receipt.

Forward: `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-04_37_verse_content_policy.sql`
SHA256 `2b5e5a7b16ff645e9aa269210316b41bf32caf4fdd5ae63e007cac160c3c5356`.
Rollback: same basename `.rollback.sql`, SHA256
`a08b18234f10994bd24f4ec9039466a2e7c82f8d34cb787f57385a835ad6d15e`.

Additive fields: boolean allow_image_save NOT NULL DEFAULTtrue; bigint
content_policy_revision NOT NULL DEFAULT0 with a nonnegative safe-integer CHECK.
No table, row rewrite, backfill, deletion, DROP, lossy type change or retention
change. PostgreSQL constant defaults preserve existing rows; CHECK validation
scans the table. ACCESS EXCLUSIVE lock precedes guards, lock_timeout5s. The
migration checks provenance before reusing columns/function; reapplication is
proven. **Sensitive component:** a SECURITY DEFINER owner-authority mutation,
with fixed search_path, bounded execution and execute revoked from PUBLIC,
anon and authenticated, granted to service_role. Existing table grants/RLS are
unchanged; new fields inherit that table's existing policies and privileges.

Applied and verified **only on disposable PostgreSQL17** in this work. The owner
pre-approved migration work, but production application remains part of the
combined release grant. No additional approval or production action was taken.
D-066 creates-no-table disposition: no new table, and the proof nevertheless
executes SELECT and the guarded mutator through service_role. Admin-only proof
is not substituted for runtime access.

### Combined release proposal entry

1. Include reviewed migration37 after the existing31–36 package migrations and
   before the API source that consumes the columns. No new environment variable.
2. In the owner-granted direct session, recheck current catalog/provenance and
   apply37 transactionally; record the exact hash and receipt. A lock/guard error
   aborts the transaction; do not deploy code assuming the new schema exists.
3. Verify both column types/defaults/nullability, CHECK, function signature and
   service-only execute grant, and unchanged table ACL/RLS. Record a read of the
   new columns through the backend runtime identity. No new-table D-066 required.
4. Release reviewed combined backend/client by the normal owner grant; verify
   authenticated reader/owner behavior and persisted preference on authorized
   test content, along with installed Save UI. No relay deploy or user email.
5. Rollback: roll API/client back first, then execute the data-preserving rollback
   to revoke the new mutation entry. Retain columns, CHECK, preferences and every
   revision. Reapply restores execution without overwriting values. No destructive
   rollback or backup-dependent deletion is proposed.

## W09 correction and contract

The coordinator's latest stop applies to the exact prior source. The aggregate
no longer calls the Hub adapter and advertises `lookIntoScope:direct_messages`.
DM row/target parity and failure handling carry. Eight prior native-aggregate expectation cases are replaced by two DM-scope
cases because the coordinator withdrew that contribution; separate native
adapter tests remain intact. Native selection payloads and
legacy numeric fields remain compatible, but each native row now has
`unreadAvailable:false, unreadIncludedInTotal:false`; every native target has
`unreadAvailable:false`. These numbers, including zero, must not become measured
badges or section totals. A native adapter failure does not invalidate the
independent DM aggregate; existing row-request failure behavior is unchanged.

The mixed fixture now returns Look Into6 and total8 with Main2; legacy Hub8 is
excluded. Prior14/16 claims in the historical .8 report are superseded here.
081/080b records Hub participation1000, max24 targets, bounded message scan1001,
created_at read semantics and missing Reader/Showcase markers/per-work omissions.
No new native discovery, counters, markers or SQL; runtime counter SQL policy
parity/live load remain unverified. Android should honor the flags and preserve
last-known counts only for a supported temporarily unavailable DM rail.

`walkthrough-2026-11-04.9` updates only unread/imageSave and version. Two .8
native examples are corrected, existing aggregate examples gain the scope field,
and two desired W22 failure/recovery examples are added (53 total). Other package
sections remain unchanged. Contract examples are not implementation proofs.

## Verification and provenance

- I:138/138 Vitest across6 files, including27 new policy-service/HTTP cases and
  three actual runtime projection cases. Existing DM summary/discovery, Reader
  settings, Showcase and Channel Hub recipe-state regressions pass. Source IO
  is isolated; actual handlers/services run. Nonowner/spoofed role, former or
  wrong-scope persona, quarantine, absent columns, strict inputs, errors, rate
  limits, revision conflicts and runtime false/true are covered.
- I:25/25 Showcase tests rerun after extending the same policy to its public wall;
  management remains false and both saved values project. No production mutation.
- I/disposable-DB:9/9 proofs: apply/reapply/defaults, runtime read/unchanged ACL/RLS,
  denied authority/states, persistence/stale write, concurrent same-revision,
  ownership change with a stale-read negative control and observed lock wait,
  invalid/overflow revisions, role execute denial, retained-data
  rollback/reapply. `backend-logic/tests/verseContentPolicy.pgproof.mjs` uses the
  existing disposable helper/cached postgres17 image and removes its own container.
- C/I:12/12 package probes,53 desired examples. node --check and whitespace checks
  pass. Nine input artifact hashes match the exact fetched base. SSH push dry-run
  passed before work. Five own bindings refreshed,357 valid,activationAllowed=false;
  three Vercel guards false. Legal readiness has the same four carried issues,
  no source mismatch. Scoped secret scan reports0 findings (checks.txt).

Test commands and output are in the evidence folder. The sanitized Vitest runner
is `evidence/release-2-2-5-media/run-tests.mjs`; no backend.env/provider credential
or production connection is used by tests. The sole production read uses the
separate audit-role catalog helper; all output is schema names/counts/definitions.

Start check: context, current directives, AGENTS and batch brief read; #1928
already delivered, W22 not yet implemented. Group1926/1927 read together. Exact
Android9a89582003d8aaba9168b15f23156da6e8cd36e6 fetched: W06 website association and
W07 cold recipe consumption progress; no client merge or intermediate binding
fold. Final cumulative binding request remains due with Android's candidate.
The www hosting redirect fix and one final phone parity remain carried.

## Remaining limits and continuation

Next W24 public Reader sharing/canShare, W26 Aesthetic rooms/tracker, then C-PRIV
and P3s; call UI server needs and E2EE groundwork OFF last. No W09 expansion.
PS-3.11 remains in_progress. Full server-source is due when the server package
is complete. Migration37 is source/disposable-proven, not applied live; source
review and release verification remain. No phone/installed/owner acceptance claim.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta0; no reversal due. Skills-used:
none. No production write, deploy, variable change, user email, phone action,
build or install; no check_go-dependent action attempted. All preserved records
and closed recovery evidence remain untouched.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md at the source
commit accompanying this report.

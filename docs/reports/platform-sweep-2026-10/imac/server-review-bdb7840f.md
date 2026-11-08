# Round 2.2.7 canonical staged-post receipt review

**REVIEW-PASS** for server-source `bdb7840f89aa1a6c3337fe2edb2416acdc8cbf33`
on `server/platform-sweep-227`, source-ready #2238. Fetched from the remote and
reviewed as a delta from `3bbac40da93789b631ed4b9cf3172bb4903d8c20` (PASS #2234).
Task `imac-review-server`, execution `imac-mw7m3kw9-pyyh2`, 8 November 2026.
Criterion pins: PLATFORM-SWEEP r4 Part 6 I-03/S-10, coordinator's round 2.2.7
scope, R227-492-CANONICAL-POST, owner invisibility rule #286, D-066 and
composer-stage-2026-11-01.3.

## Scope and result

The delta contains 18 paths: one runtime JavaScript file, migration 47's three
SQL files, three test files and server contracts/reports/evidence. All exported
changed paths match the fetched commit. No call implementation, shared client,
iOS, worker, legal-bound file or existing migration changed. Prior accepted
117/120/487/123/490, 767/768/769 and 124 results carry. No new defect was found;
no duplicate finding is added to the iMac register for android-owned 492.

`backend-logic/shared/composerStagedMedia.js:194` reads the consuming parent by
the authenticated account and exact stage key. Existing stage identity validation
still runs first: account, kind, Verse type, operation, slot and declared source
must agree. The unchanged HTTP handler still checks composer authority and sends
`Cache-Control: no-store`; status is POST so filenames do not enter URL logs.

For a stored or published post stage, the additive consumer receipt identifies
the canonical post recorded by migration 26's atomic single-parent guard. Held
posts remain `posted`; removed posts get only the generic removal state. Deleted
parents are terminal `unavailable`. An unexpected different author gets no post
ID. Consumer/post/moderation read failures produce a transient error rather than
asserting no commit. A published legacy stage without a consumer record remains
`unknown`, with no resend. A missing migration-47 function retains the safe .2
shape. Expired or cleaned stages with a recorded parent return `consumed`, so the
client can recover a committed result after the staging window. Source conflicts
cannot take that expiry recovery path.

Main and Verse post stages share this behavior. Room and reserved-stage status
paths are unchanged. The client must compare every slot's canonical ID, retain
the same staged payload/key for a permitted retry, and treat every `post` or
`unknown` consumer as terminal. It must not infer a post by caption or newest-row
matching. The existing consumer ledger remains tied to stage retention; this
change does not promise a permanent operation log after stage-row deletion.

## Migration 47

`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.sql:27`
adds a STABLE SECURITY DEFINER function with schema-qualified tables and fixed
`pg_catalog, public` search path. It returns only the parent of stages owned by
`p_owner` and selected by 1–6 request keys. Invalid bounds/owner return no rows.
PUBLIC, anon and authenticated EXECUTE are revoked; only service_role receives
the API grant. No table, RLS, table grant or existing row changes.

The read-only verifier rejects a missing function, NULL/faulty configuration,
PUBLIC EXECUTE, missing service-role execution and unexpected table SELECT.
The disposable proof checks actual runtime-identity reads and API-role refusals,
plus negative verifier controls. Rollback drops only the new function and keeps
all consumer rows; reapply succeeds. Existing migration-26 concurrency and
single-parent behavior still passes.

This is a **sensitive definer-read change**, pre-approved by the batch but applied
only within the owner's release grant. No new table is introduced, so D-066's
new-table clause is not triggered; a service_role read is nevertheless proven on
disposable databases. The server's live read-only catalog receipt establishes
the private consumer table, unique stage request key, enabled existing triggers,
no function-name collision and deletion of the parent row. It is prerequisite
evidence, not a post-apply production receipt. The release must apply 47, run its
verifier and record the production runtime read before claiming deployment closure.

## Verification evidence

| Evidence class | Result |
| --- | --- |
| Source / C | Exact delta and five artifact hashes checked; all 18 exported changed paths match git. Legal bytes unchanged: 357 bindings, activationAllowed=false. |
| Fixture / C | Four focused Vitest files pass **94/94**: Aesthetic create/status, composer stage boundaries, room send and Reader file stages. Fifteen supplied consumer fixtures agree with the real status handler's outputs. |
| Independent fixture / C | **15/15** additional checks: Main/Verse parity, each read-failure boundary, wrong-author ID suppression, unusable parent, identity-before-expiry, room/reserved exclusion and absent-function rollback compatibility. |
| Disposable DB / C | Exact migration-26/47 proof passes all **19 step groups** on native PostgreSQL **18.4**. Real SQL and API role; owner scoping, bounds, 42501 denials, concurrency, negative controls, rollback and reapply. PostgreSQL startup alone is adapted; candidate proof unchanged. |
| Hosted disposable PG17 / C | Security Node job **128685570971** passes: ciGate **11/11**, all **33** proof files reached in its fail-fast chain, including all five migration-47 groups and the prior migration-26 groups. |
| Hosted whole suite / C | **4825/4825** tests in **310** files; job **128685570688**. |
| Live prerequisite / peer evidence | Server audit-role read-only receipts `m47-catalog.json` and `m47-posts-catalog.json`, reviewed with their queries; no iMac live connection or write. |

All ten required jobs on the exact source are green, without an exception:
Baseline **42466006796**, Secret Scan **42466006781**, Backend Suites
**42466006856**. The last runs on `server/platform-sweep-227-r` test the same SHA.
This source's actual `evaluateCi` returns **true**. The nonrequired Public Schema
Exposure job is skipped. Both role-branch baseline/secret runs also passed.
Receipts: `hosted-ci.json`, `ci-gate.json`, `hosted-security-summary.txt` and
`hosted-whole-suite.txt` under this review's evidence directory.

The scratch export used lockfile-identical existing dependencies, no .env and
loopback fixture configuration. Local database instances were stopped and their
owned data removed. No full historical local suite was repeated.

## Delivery limits and next action

492's server facet is independently accepted on source/fixtures/disposable DBs;
the shared-client consumption and owner phone testing remain open. Android should
consume composer-stage .3 and its 15 fixtures. The coordinator can continue the
combined-release chain once client/native inputs qualify. Apply migration 47
before the API under the owner's release grant; the new verification hash is
`03eb24ebeee9378229ee139d8ab33dc4176f060a21740efd51c4d1946d27ff38`.

Previous release limits carry: migration 46's production receipt; worker active
policy/affected-hold facts UNKNOWN until owner-release reads; native ba8ca5cab
review #2215; call push backlog PS-FEAT-CALL-PUSH. No phone behavior or owner
acceptance is claimed. Client diagnostics use `/platform/client-errors`; uncertain
transport outcomes must not be written as definite owner-log failures.

MAIN UI TOUCHED: none. Skills used: none. No product edit, build, install, phone
action, production SQL, deploy, environment change, user email or social action.
The five inherited untracked paths remain preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-bdb7840f.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-bdb7840f/

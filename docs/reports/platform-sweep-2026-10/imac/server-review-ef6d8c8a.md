# PLATFORM-SWEEP — server delta review ef6d8c8a

**Verdict: changes-required on `ef6d8c8a41a8a14381ee11d22f2653947babc42b`.**
Input #1369 / `d71224c3-ebab-402d-b44b-c12bf8c06de1`; execution
`imac-mvvgqgu2-uaeb7`. Baseline: last server-review pass #1311,
`eeb1531515f5dc205f9dce9e617fa4d8968caf42`. This is a delta review of the
Round 2 additions in the server report §§33–44. The earlier accepted fixes,
including the held-text terminal fence and Release 1, carry unchanged.

Four corrections block this source's acceptance. R1, R2 and R4 belong to
**PS-AGE-API-904**; R3 belongs to **PS-SAFE-API-012**. Keep 904 partially fixed
and 012 open pending correction; neither is verified. These are refinements
of existing register items, not new duplicate IDs. The iMac's own Phase 1
findings register and social ledger are unchanged. No owner action is needed
to address these code defects.

## Required corrections

### R1 — 904: settings writes escape the active-link/revision boundary

**C/D; blocking, P1 correction.** Criterion: OWASP ASVS **5.0.0 Level 2**
access control; owner decision **30 Oct 2026**, parent changes recorded and
loosened settings restored when authority ends. Source anchors, all at ef6d8c8a:

- `backend-logic/roraArch/services/parentControlsService.js:126`, `:139`,
  `:146`, `:182`, `:197`, `:207`;
- migration `PLATFORM_SWEEP_2026-10-30_13_parent_controls.sql:215`, `:238`;
- `roraArch/contracts/accountDeletion.js:39` and
  `roraArch/contracts/profileVisibility.js:93`.

The controls RPC commits its revision, restoration list and success receipt,
then a separate settings writer applies the captured values. That writer
has no active-link or control-revision predicate. The restoration trigger
only runs on a state UPDATE; deletion cascades skip it. Also, setting a lock
to null removes its restoration entry without restoring the stored value.

Four independent schedules reproduce on the real services and migration SQL:

1. Parent sets profile public, removes that lock, then teen ends the link:
   profile remains public, with no restoration record.
2. Teen ends the link after the controls RPC commits but before its apply:
   the late apply returns 200 and writes public after the end trigger ran;
   the link is ended and its controls are gone.
3. Revision 2 sets private while revision 1's public apply is delayed:
   controls say private, but the stored profile becomes public.
4. Parent account deletion cascades away an active link and its controls:
   the teen's loosened public profile remains public.

Profile visibility readers use the stored document; this is not merely a
stale controls display. The fixture applies settings at the service's
existing `applyLocks` seam using a SQL document write, as the author proof
does. It does not run the production Supabase settings writer. Source review
confirms that writer receives only teen ID and captured locks, with no link
or revision information; its document CAS cannot decide parent authority.

**Required:** serialize the setting mutation, control revision, restoration
and operation outcome with link termination, superseding revisions and
account purge. Cover replay and the teen's own settings saves as writers
under the same authority boundary. Removing a loosened lock must restore it
or retain its restoration obligation. Prove actual settings persistence,
not only a controls row or a successful callback. Reconcile contract .3's
claim that no loosened setting can outlive its restoration record.

### R2 — 904: data erasure precedes the authority check and durable receipt

**C/D; blocking, P1 correction.** Criterion: ASVS **5.0.0 Level 2** access
control and the batch's same-operation/status-first recovery contract.
Source: `parentControlsService.js:308`, `:317`, `:321`, `:338`;
`parentLinkService.js` operation handler; migration 13's
`parent_link_record_v1`.

The initial active-link read is followed by independent profile/name/avatar
writes and a usage RPC. Only afterwards does `parent_link_record_v1` lock
the link and record the operation. Two schedules reproduce:

- Inject a receipt-RPC failure after profile erasure: response 503, name
  reset and bio null, but `readOperation` returns null. The HTTP operation
  endpoint translates that absence into 404 with “nothing was changed”.
- End the link after the service's authority read, before its first profile
  UPDATE: the former parent still erases the bio; the final record then
  rejects with 409 `parent_link_not_active`, leaving no operation record.

Calling repeated deletion idempotent does not resolve this: the teen can
write new data between attempts, and the missing record can cause a retry
to erase that newer data. A same-key/different-payload race likewise reaches
the erasure before the fingerprint is checked under the database lock.
That latter race is a source inference, not an additional executed proof.

**Required:** authorize, check/replay the operation fingerprint, erase the
requested fields and record the terminal answer atomically under the same
link/operation locks. Preserve child-safety holds and account identity.
Test interruption, concurrent end, same-key conflict and changed data before
retry. Status absence must never claim no write after a committed partial
erasure. No real account deletion or profile mutation was performed here.

### R3 — 012: copy failures or truncation close the notice permanently

**C/I; blocking, P0 item remains open.** Criterion: batch TAKE IT DOWN
acceptance requirements pinned **28 Oct 2026**, copy removal and truthful
completion; ASVS **5.0.0 Level 2** error/recovery handling. Source:
`moderationArch/privilege/takedownCopyRemoval.js:198`, `:203`;
`privilegeRouter.js:2508`; `takedownRequestService.js:188`.

`complete` considers only named subjects. Independent fixtures using the
actual finder, orchestrator and notice service reproduce:

- Named post removed; two automatic copies fail and two manual items remain:
  `complete=true`, `copiesOutstanding=4`; the notice closes as removed.
- 201 matching copies: only 200 are attempted; `copiesTruncated=true`,
  `copiesOutstanding=0`, and `complete=true`; the notice again closes.

In both cases another decision returns 409 `takedown_request_closed`.
The removal record is frozen by the new trigger. The report's §44.5 statement
that “deciding again removes the next ones” is therefore not supported.
The portal's record display does not provide durable continuation or clear
the remaining work.

**Required:** retain a resumable outstanding-work state (or a separate
durable copy-removal job) until failures, manual items and pagination are
settled. Keep the original deadline and immutable attempt/audit evidence;
do not rewrite history or silently call truncated work complete. Continue
after loss of an answer without repeating completed removals blindly, and
prove that batches advance beyond already-removed subjects. Update the
portal, contract/report and migration 06 as needed before its release.

### R4 — 904: a known reached time limit disappears on a read failure

**C/D; blocking, P1 correction.** Criterion: owner parent time-limit
requirement **30 Oct 2026** and ASVS **5.0.0 Level 2** fail-safe access
control. Source: `parentTimeLimit.js:65`, `:80`, `:85`; invoked by
`middlewares/requireAuth.js:127`.

A fixture teen has a 15-minute limit and 1,000 seconds recorded. The first
Feed check returns `parent_time_limit_reached`. After the 15-second usage
cache expires, an injected usage read failure returns null, allowing the
same non-exempt Feed request. The known supervised set is still cached.

The report discloses the fail-open behavior, but it does not satisfy the
required server-enforced limit. Auth, link termination, reporting and other
safe exits already have explicit exemptions; preserving those does not
require allowing content on an unreadable policy.

**Required:** keep exempt exits usable, but retain the known reached limit
or answer a stable unavailable response for non-exempt work when policy
cannot be established. Cover cold-start supervision reads, refresh failures,
day boundaries and legitimate link termination. The exact known-limit failure
above is the independently executed case; the other boundaries are requested
regression coverage, not claimed reproductions.

## Accepted delta evidence and limits

The following source facets have no additional blocking finding in this
targeted review. They remain **fixed-unverified on source**, subject to the
corrections above and their existing live/phone gates:

- **011:** curator text is screened before the write; curator and Channel
  Hub profile hold-tier text is refused with the documented .7 contract.
- **014:** the shared rules gate DMs, discovery and personalized feed/learning;
  own settings cannot loosen enforced values. The parent-authorized path
  still needs R1/R2/R4. Friends are the existing mutual connection; unchanged
  public-library/member-search and group-membership limits remain explicit.
- **400 / 056:** external share redirect and strict share CSP; resource links
  accept http(s) without credentials and suppress unsafe legacy URLs.
- **034 / 041:** scrubbed error transport and maintenance alert fixtures pass.
  The tracker is inert pending the owner's DSN/provider step. This is not a
  guarantee that arbitrary future error text can never contain private data.
- **048:** the audit role is nonprivileged, count-only, with a restricted
  function schema; its migration, password gate, runtime read and rollback
  pass on the disposable engine. The existing privileged env removal remains
  a separate operator/scheduling dependency.
- **055 / 021 / 037:** CI gate refuses missing/failed/skipped required jobs on
  the exact push SHA. History scanner fixture proves redaction and excludes
  parking by pathspec. No actual GitHub Actions success or deploy was claimed.
- **036:** off-host copy implementation/runbook reviewed; author 17/17 Linux
  recovery tests carried, not rerun with a weakened root-ownership check on
  macOS. Real off-host copy/key/restore proof remains grant work.

The reported whole-suite 3,530/3,530 is **author evidence**, not a whole-suite
run here. The test-baseline changes preserve targeted intent, including the
separate node:test discovery. This review is not a line-by-line certification
of every artifact or a fresh audit of unchanged security surfaces.

## Independent verification

| Evidence | Result |
| --- | --- |
| I candidate focused Vitest, 11 changed/touched suites | **97/97** |
| D candidate `parentLinks.pgproof` | **18/18** |
| D candidate `parentControls.pgproof` | **15/15** |
| D candidate `takedownRequests.pgproof` | **9/9** |
| D audit-role proof with local startup/HBA adaptation | **19/19**; actual migration/SQL and assertions unchanged |
| I CI gate + history scanner fixture | **11 CI cases plus 1 scanner script**, all pass |
| D reviewer parent-boundary proof | **9 checks**: 2 setup/catalog checks plus **7 reproduced defects** grouped under R1/R2/R4 |
| I reviewer takedown-boundary proof | **2/2 reproductions**, R3 |
| C source identity | 3 input artifacts match; **2,782** extracted tracked blobs match |
| C legal composition | **349/349** server+Android dcef3550 bindings match; all **8** requested hashes verified; activationAllowed=false |

Delta inventory: **120 paths** total; **95** in backend/portal/shared/infra/
scripts/.github, **2** root scanner configuration files, **23** report paths.
The snapshot is extracted under the managed worktree, without merging peer
code. Only reviewer harnesses were added beside the exact snapshot tests.

Disposable engine: **PostgreSQL 18.4**, not the author's PostgreSQL 17 Docker
image. Services use the candidate's `pgRestSubset`, not a running PostgREST.
The existing `server-review-fc6c3cf7/pgproof-local.mjs` replaces only server
startup. The audit proof initially stopped at its Docker-specific HBA command;
the retained adapted proof changes only HBA file access and the local port,
then passes all 19 assertions, including login password enforcement. All
disposable clusters stopped. Cached backend dependencies were reused;
this is not fresh lockfile installation or dependency-advisory certification.

Reproduction scripts intentionally assert the observed defective outcome.
A passing reproduction means the defect exists, not that the product passes.
They contain synthetic accounts/media references only; no images or real
social activity. No external safety provider or real minor was involved.

## Migration and release disposition

All four changed/new migrations are sensitive and remain owner-granted
release work. This review authored no migration and applied peer migrations
only to disposable databases. Full migration/rollback SHA-256 values are in
`evidence/server-review-ef6d8c8a/integrity.json`.

| Migration | SHA prefix | Rollback prefix | Disposition |
| --- | --- | --- | --- |
| 06 takedown requests | 8b1d278bda4f2587 | 9554242aaee61b57 | SQL shape/grants/record-freeze/index proof passes; R3 workflow correction required |
| 12 parent links | 1ebb52d72191df21 | 87884055e5b73ab8 | Lifecycle/ACL proof passes; carry into corrected 904 boundary |
| 13 parent controls | b878c3038e594dee | da9754666581f1b1 | Happy-path SQL passes; R1/R2 authority and receipt corrections required |
| 14 audit role | 4340564455e4b15c | 56cd35d279d0a166 | Disposable source proof passes; production grants/login/catalog still unverified |

Rollbacks 06/12/13 refuse while protected rows remain; migration 14 rollback
refuses outside role privileges and preserves application rows. Prerequisite
reads and live columns, constraints, indexes, RLS/grants and D-066 runtime
reads remain mandatory at the release. Earlier unchanged migration proofs
carry. The new defect fixes require refreshed hashes, bindings and delta
review before assembly; do not treat this as release authorization.

Other release gates carry: dependency 025 update and green CI, O-4 off-host
restore, origin lock/environment values, final legal/provider facts, O-15
SIWA setup, O-16 isolated deletion proof, store/demo accounts, final combined
R and both-phone install/observation. Client parity #1352 on 7f1d6b11 still
awaits a buildable incorporated client source; this server source supplies
its bindings but does not itself certify the client.

**P2 physical / O owner evidence: none. MAIN UI TOUCHED: none by review.
Skills used: none.** No phone, build, install, production read/write, deploy,
store action or social mutation. Five inherited untracked entries preserved.
All three Vercel guards remain false. No owner acceptance or batch completion.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at this
review's documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-ef6d8c8a.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-ef6d8c8a/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

# Mobile construction — Phase 7.5: age enforcement, moderation and escalation

September 23, 2026. Executor: Claude Opus 5. Branch `track-b/p7-5-content-enforcement`,
worktree `/home/iamnaym0ri/projects/rora-p7-5-content-enforcement`.

**Status: in progress.** This document is written as the work proceeds; sections
below are marked with what is actually done rather than what is planned.

## Provenance

| Anchor | SHA |
| --- | --- |
| Base — complete Phase 7 final-closure tip | `ff8d8918f882cdc2609081b462114fa89a52b1c6` |
| The base's own base (Phase 7 tip) | `55c9114b2dc11fdaa20ba7d5fa8c8840967ffc70` |
| Track A / A4R inspected | `e41c40db` |
| Main | `405e57789b63910f9aa2a7d01c3b1775dcb2947d` |
| Final complete SHA | in the closing message, after documentation and binding commits |

**The base was resolved from the graph.** The brief states that its reported base
`55c9114b` "is not the closure tip", and that is right: the closure tip is
`ff8d8918`, eleven commits later, and `55c9114b` is its parent-most ancestor of
the closure work. `git merge-base --is-ancestor 55c9114b ff8d8918` is true.

**Track A moved between the brief being written and this pass starting.** The
brief expected `track-a/a4r-deletion-and-health` at `7c1ff7be` with uncommitted
work on `account_copy_reviews`. It is at `e41c40db`, and that work is committed
at `3730cee7`: `backend-logic/scripts/sql/TRACK_A_2026-09-23_account_copy_review_record.sql`
(written, deliberately unapplied, per D-057), `scripts/recordAccountCopyReview.mjs`,
a policy example and a pgproof. Re-checking the other track at the start rather
than trusting the brief's snapshot is what caught this, and it is the same lesson
the closure pass recorded about re-checking at the end.

Eight paths overlap between this base and Track A's branch: `AGENTS.md`,
`backend-logic/package.json`, `backend-logic/roraArch/services/accountDeletionService.js`,
`backend-logic/tests/audienceApi.test.mjs`, `backend-logic/tests/healthMetricContract.test.mjs`,
`backend-logic/verseArch/audience/audienceRoutes.js`,
`backend-logic/verseArch/health/healthMetricContract.js`, `shared/legal/release.json`.

**This worktree carries the older `AGENTS.md`.** The current rules — apply every
migration you write, D-066's runtime-identity read, and operator-owned
environment variables and deploys — live on Track A's line and are not on this
base. They are followed here regardless; see §"Migrations" for how the
apply-every-migration rule and this brief's "no production migration" boundary
are both honoured rather than traded off.

**The original checkout's dirty files are untouched**: `docs/parking*.md`, the
light-theme report and CSS, the appearance media mocks, and the untracked B1
recon report. Dependencies were installed in this worktree only.

---

## 1. Context: what was read, and what the code actually says

Four independent traces were run against this worktree — age authority, the
moderation/reporting/evidence plane, the content-warning pipeline, and the
legal/disclosure machinery — and each finding below was re-checked against
source or the live catalog rather than taken from a prior report.

### 1.1 Corrections to inherited descriptions

These matter because each one would have sent this phase somewhere wrong.

**"Only the r6 privacy revision mentions OpenAI" is false.** The sentence naming
OpenAI appears in `privacy:2026-09-08.r5`, `privacy:2026-09-09.r6`,
`privacy:2026-09-12.r7` and `privacy:2026-09-13.r8` — four unselected drafts.
r7 and r8 add a *second* sentence covering the Assemble flow. What is true, and
is the actual D-4 gap, is that the **served** pair (`terms:2026-03-12`,
`privacy:2026-09-05`) mentions it nowhere. The shorthand appears in the Phase 7
closure report and in the deferred register; it understates how much drafted
text already exists and overstates how special r6 is.

**`readFilter.js` does not do what its own header says.** Its comment reads
"Called by every content retrieval path in both Main and Verse". It is not. Its
real callers are `mainContentService` (list and single), `feedService`,
`friendsCornerService`, `mainPostAccess` — all Main — plus exactly one Verse
call site, `filterSinglePost` inside `getAestheticPost`. The Verse candidate feed
enforces moderation inside the `verse_feed_candidates_v1` RPC instead, and the
Verse post pool uses a different, verseService-local `filterPostsByPrivateAccess`.
A header that claims universal coverage is how a reviewer concludes a gate exists
where it does not.

**The safety-evidence hold has a writer after all — in the database.** The
infrastructure is not missing; it is unreachable. `preserve_safety_media_v1`
exists in production, is `SECURITY DEFINER`, and is strict in exactly the ways
this phase needs (§1.3). No application code calls it, which is why a search of
`backend-logic/` for an insert finds nothing and reads as "no write side".

### 1.2 Repo/schema drift, measured

The production `public` schema has **234** base tables. A proof database built
the documented way — the 2026-09-10 recovery point, the eleven
`protectedDataMigrations` files, `2026-09-20_platform_growth_activity`, and the
six applied `TRACK_A_` migrations — comes up with **232**. The entire difference:

| Table | State |
| --- | --- |
| `safety_media_holds` | In production. No `CREATE` anywhere in the repository. |
| `essential_worker_state` | In production. No `CREATE` anywhere in the repository. |

Both were applied straight to the live database under the older AGENTS rule,
which permitted exactly that for "small and medium" changes. The cost is
concrete rather than tidy-minded: every proof written against a reproduced
schema silently skipped the safety-hold path and the essential-worker lease,
because in that database they did not exist.

`backend-logic/scripts/sql/TRACK_B_2026-09-23_safety_evidence_record.sql` records
both tables and their three functions — `preserve_safety_media_v1`,
`prune_safety_media_holds_v1`, `essential_worker_v1` — transcribed from
`pg_get_functiondef` and `information_schema` on 2026-09-23. It is idempotent and
adds nothing: **applying it to production is a no-op.** Applying it to a proof
database makes that database match production, which is the point.

### 1.3 The hold writer, quoted, because this phase must not weaken it

`preserve_safety_media_v1` already enforces the distinction the brief asks for
between an internal case and an external report:

- it refuses a caller that is not an active `root`/`admin` privileged account
  (`safety_operator_required`) — a hold is an operator's act, not a job's;
- it refuses a hold that does not cite **both** an assessment reference and an
  actual external report reference with a report time in the past
  (`reviewed_actual_report_required`);
- retention is derived, never chosen: `expires_at = reported_at + 1 year`, with
  a CHECK pinning it to that window. There is no indefinite hold to invent and
  no retention period for an executor to pick;
- it refuses an object whose removal has already begun, and touches the storage
  fence so ordinary cleanup cannot delete bytes under a live hold;
- `service_role` holds `SELECT` only. Every write goes through the definer
  function.

The database already says a case is not a report. Phase 7.5's job is to give
that rule a caller, not a second opinion.

### 1.4 Reuse and gap matrix

`REUSE` = exists and is used as-is. `EXTEND` = exists, needs a caller or a
widening. `BUILD` = genuinely absent.

| Capability | State | What is actually there |
| --- | --- | --- |
| Minimum-age-16 refusal at signup | **REUSE** | `shared/auth/birthdayPolicy.js` (`MINIMUM_AGE = 16`), re-checked in `assertSignupEligibility`, and backstopped by the DB trigger `require_registration_birthday_v1`. Password and OAuth (including Apple) share one gate. |
| Per-request age authority | **REUSE** | `requireAuth.js:83` reads `AGE_STATUS_COLUMNS` fresh on every authenticated request, uncached; `readAgeStatus` recomputes from `birth_date`. No age claim exists in the session or in any JWT. |
| Under-minimum account restriction | **REUSE** | `eligibility_review_required` + `hold_account_eligibility_v1`, with `requireAuth` allowlisting legal consent, logout, deletion and complete-birthday — the support/appeal/deletion access the brief requires is already preserved. |
| Age on any content read path | **BUILD** | Verified absent. `readFilter.js` has zero age references; no feed, list, detail or media path consults `is_minor`/`age_band`. |
| Author content warning (Verse) | **EXTEND** | `metadata.contentWarning` boolean, `readContentWarning`, `isSensitiveMetadata`, two composer controls, blur renderer. |
| Content warning on read | **EXTEND** | `enrichFeedItemsSensitivity` has **one** caller — `serveFeedFromCandidates`, i.e. `GET /verse/feed`. `getVersePosts`, `getAestheticPost`, the Reader routes and the Showcase routes (including the **public unauthenticated** wall) all bypass it. |
| Main content warning | **BUILD** | `createContentSchema` has no field and its `.transform()` drops unknowns; there is no Main update endpoint at all; `toMainContentRow` returns no such field; the composer has no state, control or payload for it. |
| Pre-publication screening | **BUILD** | Every moderation hook runs after the row is committed. Comments are fire-and-forget. Media review is queued, and the queue is drained by a scale-to-zero service over two un-awaited hops. |
| Text rules | **EXTEND** | `DEFAULT_POLICY_CONFIG` ships `textBlocklist: []` and `autoRemovePatterns: []` with classifiers **enabled** — a live classifier matching nothing. The policy schema and portal authoring flow are real. |
| Image classification | **EXTEND** | Cloud Vision in the Python worker. Fails **open** in every mode: missing key marks the job `skipped` and writes no subject-state row, so nothing downstream can tell "scanned and clean" from "never scanned". |
| Moderation status vocabulary | **EXTEND** | `moderation_subject_state.visibility_state` (`visible|soft_hidden|quarantined|removed`) and `decision_state` (`clean|flagged|pending_review|actioned`). Nothing is ever "approved" — clean content is simply never acted on. |
| Reports | **EXTEND** | Two planes. `content_reports` accepts seven subject types; `seed_asset` is absent **in the database CHECK, not only in Zod** — confirmed against the live catalog. `verse_moderation_reports` accepts twelve target types, also without `seed_asset`, and only three of them bridge to the platform queue. |
| Operator queue and roles | **REUSE** | `root > admin > mod`, one `ACTION_TIERS` map, a real queue UI with batch actions, assignment, and report resolve/escalate. |
| Safety evidence holds | **EXTEND** | Table, writer and pruner all exist in production (§1.3). No application caller, and no repo migration until this pass. |
| Durable job primitives | **REUSE** | `moderation_media_jobs` (atomic `SKIP LOCKED` claim, leases, attempt bound, reaper) and the better parameterised `self_verse_fail_job` / `self_verse_reclaim_expired_jobs` pattern with dead-lettering. |
| Idempotency for a new field | **REUSE** | The fingerprint hashes the whole canonicalised body, so a new field is carried automatically — *provided* it survives the validation schema that runs before `requestOperation`. |
| Deletion combined proof | **REUSE** | Track A's recovery point persists on this host, so the proof the closure pass could not run is runnable here. |

### 1.5 Traps recorded before they cost anything

1. `rora-b2-trial-api-1` mounts `rora-p2-auth-networking/backend-logic` — **Phase 2
   source**. Verified from the container's mounts. No HTTP result from it can
   describe this branch, and nothing here cites it.
2. `readFilter.js`'s header overstates its own coverage (§1.1).
3. A new table with a foreign key to `public.rora` that is missing from
   `DELETION_MANIFEST` makes **every** account purge raise
   `unclassified_account_reference` — the manifest is passed to
   `purge_account_database_v2` on every run and checked against live foreign
   keys. New schema here must land in the manifest in the same change.
4. `ageDerivativeRecheck` early-returns while `RORA_PROTECTED_FIELDS` is `off`
   (the current default), so stored `age_band`/`is_minor` can be stale for a
   dormant account. `readAgeStatus` recomputes from `birth_date` and is not
   affected — so enforcement must derive age, never read the stored derivative.
5. `ChildSafety.jsx` and `DeleteAccount.jsx` are **not** bound sources; editing
   them will not trip `source_mismatch`, so nothing will remind you to
   re-record. Every other legal-adjacent file here is bound.
6. The Verse create route has **no validation middleware at all**
   (`verseController.js:540`); `meta` is raw `JSON.parse` output.
   `versePostCreateSchema.js` is dead — imported by nothing.
7. `getAestheticPost` returns `metadata` nested, but `AestheticPhoneComposer`
   reads a **top-level** `post?.contentWarning`. Re-opening a post for edit
   cannot restore its saved warning from the server today.

---

## 2. Work order

Ordered by dependency. Each item names its acceptance evidence.

| # | Work | Acceptance |
| --- | --- | --- |
| W1 | Classification contract: keep author warning, enforced classification and moderation disposition separate, with a documented mapping | Contract test; no author override of an enforced classification |
| W2 | Server-authoritative viewing eligibility derived per request from the account record | Age cases incl. boundary, unknown, corrected, stale session |
| W3 | Read-path enforcement at every serialisation point in §1.4's gap row | Denied minor read returns no payload and no media URL, on each path |
| W4 | Byte-level enforcement at the media authority | Range/direct/alternate-route denial |
| W5 | Main warning end to end: schema, transform, service, projection, composer, reader | Create/read/edit through the real app |
| W6 | Publication gate with pending/approved/rejected/quarantined and a human-review fallback; fail closed on missing provider | Missing credentials hold rather than pass |
| W7 | `seed_asset` reporting and the operator case workflow | Report → queue → authorised action; ordinary-user denial |
| W8 | Child-safety escalation wired to `preserve_safety_media_v1`, plus the operator runbook | Synthetic hold, no external send; case ≠ report |
| W9 | Combined deletion proof: Track A's writer, Track B's Apple repair, the new holds | Worker proof on the current-schema database |
| W10 | Disclosures, inventory, migration order, build and artifact evidence | Draft text and reconciled answers |

---

*Sections 3 onward are written as the work lands.*

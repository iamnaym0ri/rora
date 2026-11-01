# Release 2.2.2 server delta review

**CHANGES-REQUIRED: one P2 correction, PS-FUNC-API-728 (R1).** Reviewed exact
`069bd8995123d3222a6ed0e84b91f75031d4a4d7`, `server/platform-sweep-22`, from
accepted `e298456f4e6fdee3d46066e6f6bc922e0e666d42` (#1684). This combines
part 1 `4ab7a75d` and part 2 `069bd899`; prior 2.2/2.2.1 passes carry.
Task `imac-review-server`, execution `imac-mvyg477a-ked2l`, input #1702.
All five input artifact hashes match after remote fetch.

## R1 — stage consumption is a read, so competing creates can reuse it

**PS-FUNC-API-728, P2, open; correction required before accepting this source.**
This is a correctness failure of the explicit 066 acceptance rule that a
published stage is never reused. No cross-account disclosure or scanner bypass
was established. The candidate is not the live 2.2.1 release; no production
intervention is requested by this review.

`backend-logic/shared/composerStagedMedia.js:192` reads the stage and checks
`status === 'stored'`, then returns a descriptor without claiming it.
The consumers await other work before their inserts: Main create at
`roraArch/services/mainContentService.js:180`, native room send at
`verseArch/verseService.js:11234`, and Verse post create at
`verseArch/verseService.js:14173`. Aesthetic creates have no Reader operation
receipt; even keyed surfaces can receive distinct create keys referring to the
same stage. The staging operation ID is not a database consumption constraint.

Two creates can therefore both resolve the same stored stage before either
inserts. The first insert publishes it. The second insert reaches the retained
`finalize_media_upload_reference_v1` and **continues when status is published**
(`scripts/sql/2026-09-13_protected_conversations.sql:621`), allowing a second
post to commit with that stage. The reference fence serializes deletion safety;
it does not give a stage one consuming parent. The new module's sequential
published-stage test does not exercise this interleaving.

**I/D reproduction:** `stage-consumption-probe.mjs` executes the actual candidate
JS resolver twice before either insert, then invokes the exact candidate SQL
finalizer on two post inserts. Result: **two committed post references to one
stage**, with the second commit observing published. Controls: a fresh resolver
call after publication refuses; an expired stage refuses in both resolver and
finalizer, leaving two rows. The finalizer's exact SHA256 is recorded.

This is a disposable PostgreSQL **18.4** fixture, not production or PostgREST.
Reference extraction and account availability are narrow test doubles; stage
rows, status transitions, inserts, the resolver and finalizer are real. No
provider, image, network service or owner account is used. The cluster was
stopped and its owned data directory removed.

**Requested correction:** bind each new composer stage to its consuming
operation/parent atomically with the create/send commit. Reject a second parent;
allow a legitimate replay of the same committed operation without consuming
again. Preserve rollback on a failed insert, room replacement rules, and the
separate legitimate forward/repost path. Add a competing-create regression
against the real commit boundary (including unkeyed Aesthetic), plus replay,
failed-insert and replacement controls. If SQL is needed, include the normal
disposable proof, sensitivity and data-preserving rollback in the release.
Do not weaken a shared finalizer for legacy references or apply production SQL
from this review.

## Accepted portions of this delta

- **065 / owner #286, C/I:** review feedback derives from the inserted gate
  block; no fallible post-commit read was added. The nonprivileged admission
  view omits restricted reason codes. The profile list exposes the author's
  held content only after existing profile, lifecycle, contact and content
  eligibility checks. Other viewers receive no held rows; removed posts stay
  shells. The contract requires normal author rendering for every hold, not a
  review notice. Client rendering and physical proof remain separate.
- **066 staging admission, C/I:** before and after multipart parsing, the new
  stage routes authorize the account/persona; stages are owner-private. The
  upload helper still performs original-byte inspection, L1, decoding and
  CS-1 part handling through the existing pipeline, then queues the prescreen
  of stored bytes. Prescreen enqueue failure does not authorize publication;
  the normal subject gate/admission remains required. MIME/size/count limits
  match the existing parsers. Mixed files/stagedMedia and malformed source
  identities are rejected. This acceptance excludes R1 above.
- **Room reliability, C/I/D:** full send authority and receipt lookup precede
  stage resolution; committed replay skips it. The schema retains stagedMedia
  in the keyed fingerprint. Existing DB receipt, replacement, cancellation,
  same-target/persona and unknown-outcome protections remain. The old DB proof
  has no composer-stage consumption guard; it does not close R1.
- **Look Into, C:** stage uses `stageMessageAttachmentUpload`; send creates
  admission from the stored object. Prescreen and post-send screening use the
  same owner/content identity. No Look Into product code changed. Source
  tracing is not a phone proof: the scheduled 2.2.2 install must establish
  pick-time staging, reuse on Send and reversal.
- **Contracts and scope, C:** 22 non-doc paths changed; no migration,
  dependency or worker change. No client file was copied to the server branch.
  No secret or authorization relaxation was identified in the reviewed diff.
  Existing 067 gate-metadata observation remains server-owned and unchanged.

## Verification and limits

| Proof | Result |
|---|---|
| Candidate focused Vitest | 6 files, **133/133**: composer stages39, room send8, publication gate67, profile6, send/presend contracts13 |
| New tests on baseline e298456f | **17 fail / 56 pass**; failures cover missing review fields, owner-held content and staging. Passing unchanged controls remain |
| New tests on part-1 4ab7a75d | **12 fail / 69 pass**, plus the new composer suite cannot load its absent module; not misreported as 39 individual behavioral failures |
| Exact retained mediaPrescreen proof | **10/10**, disposable local PG18.4; same script/SQL, startup adapter only |
| Exact retained verseChatOperations proof | **23/23**, disposable local PG18.4; same script/SQL, startup adapter only |
| Independent consumption probe | R1 reproduced, publication/expiry controls pass |
| All source bindings | **349 checked**, only verseNav mismatch; its expected hash equals fetched android75d567ee; activationAllowed remains false |

Local Vitest uses the existing dependency cache: Vitest4.1.11/zod4.3.6/Vite8.3.0,
versus the candidate lock's 4.1.12/4.6.7/8.3.5. Exact-lock CI is separate
evidence. No dependency installation or build was run. Candidate
`profileMainPosts.pgproof.mjs` requires the full Docker/PostgREST proof-template
stack and was not run here or by the author; the real list handler ran with
its boundary fixtures. No live or phone claim is made.

**GitHub CI, exact069bd899:** Backend Suites **41360885528**, Baseline
**41360885556**, Secret Scan **41360885548**. Whole backend, security/disposable
proofs, worker, syntax, admin, protected codec, tracked-source and history scans
are green. Legal Artifact Integrity fails on exactly `verseNav.jsx`.
Frontend fails at the freeze's single `POST_CREATED` body hash (9812/9813),
before Vite/lint; later steps are not claimed as run. The coordinator explicitly
accepted these two server-only fold exceptions. Public Schema Exposure Gate is
configured/skipped, not counted as a pass. **The combined assembly must still
pass every required job.** No guard was weakened.

## Handoff

Proposed states: 065 accepted on source/fixtures, fixed-unverified; 066 remains
partially fixed pending728; 728 open/P2. PS-3.11 and PS-3.26 stay in_progress.
Prior accepted facets carry into the next delta review. Server should return
one correction source with the atomic-consumption proof; android can continue
its authorized incorporation but this review does not authorize release.

Skills used: none (source/fixture/database review; GitHub connector for CI).
MAIN UI TOUCHED: none. No product edits, phone interaction, build, install,
production read/write, deploy, environment change, user email or legal activation.
Five inherited untracked entries preserved. Only iMac reports/evidence changed.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-069bd899.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-069bd899/

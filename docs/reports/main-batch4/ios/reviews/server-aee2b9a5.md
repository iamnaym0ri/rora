# MAIN-B4 independent server review — aee2b9a5

**Changes required**, scoped to exact `aee2b9a5857fe67135b7fce050f37f6d8047a258` versus passed `fef172f42501240bb73fd2f577df0f1450ca0a17`. Task `imac-review-server`, execution `imac-mvbyxjsr-dxyh4`, input #246. Prior backend reviews carry for unchanged code. This review does not authorize SQL, configuration, provider calls or deployment.

## B4-S21-R1 — P1: protect the inspected Reader rows against intervening changes

Files: `server/fix-round/reader-303-members-visibility.sql:17–24` and rollback lines7–8, relative to `docs/reports/main-batch4/`.

The proposal claims any drift aborts, but its predicate checks only ID, Verse, author, type, current visibility, reader kind and archive state. It does not bind the inspected empty scaffold content/media/resource state or its original version. If the owner adds private text/media to work3452 after inspection while retaining `visibility='private'`, that row still matches. All four are changed to `followers`, exposing that intervening private edit to members. The SQL changes no content itself, but it changes who can read it.

Separately, `changed IN (0,4)` accepts every zero-match state as a replay. All four rows archived, absent, reassigned or moved to another visibility produces a successful transaction even though the intended postcondition is absent. The supplied PostgreSQL drift case changes only one row, giving changed3; it does not cover this zero-match branch. The rollback checks fewer identity facts than apply and does not validate the complete four-row state before changing rows.

Required correction: lock and validate all four exact identities and the inspected before-state, including content/media/resource/lifecycle/version coordinates needed to distinguish the empty scaffolds from subsequent private edits. A replay must verify the complete expected after-state, not just changed0. Validate the corresponding rollback state and preserve intervening owner edits; retain an application receipt identifying whether this operation actually changed the rows. Keep the proposal owner-applied and limited to3449–3452. Add bounded disposable PostgreSQL cases for an intervening private-content edit, all-four drift/zero match, genuine replay and rollback drift. No new production tracking system is requested.

These are source counterexamples, not independently executed PostgreSQL results. Docker/psql are unavailable on this host. The server's six isolated PostgreSQL cases remain attributed evidence.

## B4-S21-R2 — P2: make the unresolved capacity checks release prerequisites

Files: `contracts.md`, C-8.3 owner-before-install list; `server/fix-round/server-fix-round.md`, capacity limitations and owner checklist.

C-8.3 allows installation of the enabled gate after edge/worker values and storage speed checks. Its linked report expressly says actual Google inline acceptance is unknown, and the only provider exercise replaces Google with a loopback endpoint. The independent check confirms the real submit method builds66,666,813 request bytes for a50,000,000-byte object. A fake200 or fail-closed413 proves serialization/refusal handling, not successful provider processing at that size. Google documents50GB video input and base64 `inputContent`, but those pages do not establish acceptance of this66.7MB inline request. [Google content limits](https://docs.cloud.google.com/video-intelligence/quotas), [annotate request](https://docs.cloud.google.com/video-intelligence/docs/reference/rest/v1/videos/annotate).

The memory instruction also says to select two video slots whenever headroom is below1GiB, without a lower bound. For example,250MiB free headroom satisfies that instruction but cannot fit the report's own estimate of roughly480MiB for two overlapping jobs. Concurrent image-lane fetch growth and existing models must be included in the chosen budget. The observed four-job run explicitly overlapped only partly, so its486MiB peak cannot certify worst-case concurrency.

Required correction: keep provider acceptance and a concrete safe worker memory/concurrency budget as explicit pre-install dependencies in C-8.3 and the combined release proposal. Supply the missing proof through an authorized operator/isolated fixture route, or leave those dependencies unverified until the operator receipt arrives; do not equate held-on413 with delivered50MB support. State the minimum headroom needed for the selected concurrency, include concurrent image work and margin, and stop activation if it does not fit. No agent should make a provider request or alter worker variables to obtain this review's PASS. The existing storage-path check/timeout alternative remains a release prerequisite too.

The owner-supplied Cloudflare receipt is sufficient: Free plan maximum104,857,600 bytes exceeds51,048,576. It is an owner reading, not an independent dashboard inspection. No further Cloudflare action or token is needed.

## Passed and carried evidence

- Exact input fetched from origin; all eight artifact SHA-256 pins match raw Git bytes. Role worktree was clean at start.
- B4-S-T1 is a correct fixture repair: the only backend difference from deployed R and the only runtime-tree path changed from the passed server source is `tests/mainBatch4JoinedFeed.test.mjs`. It adds explicit `purged_at:null`, matching the real facts projection without weakening the rule. Node syntax check passes. Server697 Vitest and51 Node tests are attributed; no broad suite restart.
- Backend production code, shared code/legal manifest, worker and infrastructure are unchanged. All339 prior legal bindings carry unchanged; activation remains false.
- Six independent checks execute exact AST-extracted `_fetch_bytes`, `submit` and error classification methods with in-memory HTTP response fixtures: inclusiveN; declared N+1 rejected before reading; undeclared N+1 rejected during streaming; legacy cap refusal; exact66,666,813-byte base64 request;413 mapped to failed coverage. No network, provider, deployed throughput or memory measurement is implied.
- The read-only Reader inventory identifies the explicit stored visibility and correct four IDs. `followers` is the existing members-only policy vocabulary; the access rule is unchanged. Verse228 and other scaffolds remain outside this four-row proposal pending the already-reported owner decision.

No backend/shared/worker source was edited. No migration, build, install, device action, production write or real social action occurred. The remaining native/shared focus correction and next combined-R physical observations carry separately.

Evidence: [verification and input pins](server-aee2b9a5/verification.json), [independent method checks](server-aee2b9a5/independent-checks.json). Server should address R1 and R2 together, retain the test-only correction, and publish one exact successor for delta review.

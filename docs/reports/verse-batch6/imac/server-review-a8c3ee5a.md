# VERSE-B6 independent server review — changes required

Reviewed 21 October 2026 UTC by iMac. Task `imac-review-server`, execution `imac-mvhf0kj8-dbb9s`, input #587. This is the requested single review of sets 1–4, including #572/#579/#583/#587.

**Verdict: changes-required for `a8c3ee5a71935a628f619ef08967517e3d52c70c`.** Five reproduced findings below prevent clearing the current recovery/setup contracts. This is a completed review, not a task blocked on a device. No backend or shared-client code was changed by the reviewer.

## Exact scope and evidence

- Repository `github.com/iamnaym0ri/rora`, source branch `server/verse-b6`; base `dec33f2181d378b97cae4d62e7281a672d27692d`.
- Product commits `3f048715`, `2609c1c9`, `db2626d1`, `394d0d87`; contract sets 1–4. Full resolved identities and supplied artifact hashes are in [source verification](evidence/server-review-a8c3ee5a/source-verification.json).
- Reviewed backend tree `87dbb203064dabd45dfc1b8d5ff3a0420cdd7a14` is recorded exactly by the verification file; shared tree `ddf25ab1f7347fa19646ce1aaf3d1e6abff8b7ba`. Frontend/src equals base `1c7c4a59bbdc06d5a056ac23085006593d98d6ad`.
- **C/I only:** source tracing, isolated real-handler/service fixtures and base/head contract comparison. No phone interaction, build, installation, production read/write, migration or deployment. No P2, D or O claim.
- Review contribution advances **B6-1.25**. Findings concern server-owned B6-1.11/.17/.23 and C6-OP/OPS/SETUP; the registry/configuration review also covers the dependencies of B6-1.12/.14/.18/.19. The live ledger remains Android-owned.

All code line references below refer to the reviewed server commit, not the backend on this iMac's native branch. Probes retain the real handler/service and replace storage, uploads and providers with isolated fixtures. Assertions deliberately record the observed defect; their passing result is a reproduction, **not a correctness pass**.

## SR6-01 — high: a timed-out Reader create can still publish twice

**B6-1.11/.23; C6-OP.1, C6-OPS, C6-LIM.** `readerCreateReplay.js:72–81` performs a read before the separate insert in `verseService.js:13755,13944`. There is no atomic claim/receipt on that path. C6-OP.1 tells the client to resend after timeout, network loss or app termination; C6-LIM says concurrent requests have “none in practice” as their consequence because the client single-flights.

That guard does not stop an already-running server request after the client times out or dies. The current Reader's `saveDraft` clears its in-flight entry in `finally`. A newly mounted client also has a fresh guard. A retry can therefore arrive before the first server request commits.

**Reproduction I:** pause the first real handler immediately before its isolated insert, after its replay lookup. Model the client's failed connection and submit the identical key/payload again. The retry commits; resume the original. Both answer 200 with different post IDs; two rows carry the same `readerIntake.key`. This does not require two simultaneous user taps or a malformed request.

**Required:** provide an atomic durable operation guarantee, or an explicitly unresolved recovery protocol that cannot resubmit while the first operation may still commit. A missing row immediately after timeout is not proof of non-commit. Correct the client-facing retry map and the “none in practice” disposition. If the documented `create_verse_post_v2` option is chosen, write/prove/review it under the migration rules; this review is no production grant. Reconcile the analogous sequential-only Showcase qualification in C6-OPS rather than implying atomicity there.

Proof: [replay log](evidence/server-review-a8c3ee5a/reviewer-replay-probes.txt), `PROBE overlap`; [repro generator](evidence/server-review-a8c3ee5a/make-replay-probes.py).

## SR6-02 — medium: replay overrides current moderation truth

**B6-1.11/.23; V3.** `verseService.js:13764–13769` catches a failed canonical moderation read as `null`, then ORs that value with the original persisted hold. The existing `publicationReview.js` explicitly says stored hold metadata survives approval and that read failure must propagate.

**Reproduction I, two cases:**
1. Create a held work, then have canonical moderation report `approved`/`visible`. Identical replay still answers `review.status = in_review` because the old hold wins over the valid null result.
2. Create a clean work, then make the canonical moderation read throw. Replay answers `200 {ok:true,replayed:true}` with no review indication. The client cannot distinguish unknown publication state from publication success.

**Required:** distinguish a successful canonical read with no pending review from an unavailable read. Do not resurrect the original hold after approval or turn a failed read into publication success. Preserve the committed operation identity while exposing a truthful pending/unavailable outcome; recovery must never reinsert the work. Add approved-after-hold and failed-state-read cases, alongside the existing still-held case.

Proof: [replay log](evidence/server-review-a8c3ee5a/reviewer-replay-probes.txt), `PROBE approval` and `PROBE review unavailable`.

## SR6-03 — medium: mutable reference validation hides an already committed create

**B6-1.11/.23; C6-OP.1.** `verseService.js:13726–13735` validates current reference availability before looking up the committed key at line 13755.

**Reproduction I:** create one work with an admitted reference; discard the response; make that reference unavailable; resend the identical key/payload. The handler returns `400 READER_RESOURCE_INVALID`, with no committed/replay indication, although the original work is still stored. A transient reference lookup failure has the same ordering problem because the resolver treats it as unverifiable.

**Required:** after current actor/Verse authority and request-key/hash validation, recover the existing operation before admission checks that apply only to a new create. Return a safe current projection or a typed committed-but-unavailable result. Keep authorization and media gates; returning stale restricted content is not a fix. The client must not be told an already committed create was simply an invalid new request.

Proof: [replay log](evidence/server-review-a8c3ee5a/reviewer-replay-probes.txt), `PROBE reference` (first 200, one committed row, retry 400).

## SR6-04 — medium: report deduplication fails open and is non-atomic

**B6-1.17/.23; R2/C6-OPS.** `verseModerationService.js:720–743` reads for a prior report, logs lookup errors and proceeds with insertion. It also has the same read/insert overlap as SR6-01. C6-OPS currently classes report creation as idempotent and instructs the client to resend.

**Reproduction I:** an existing report plus an isolated prior-read timeout produces a second report and action with `ok:true`. Separately, hold two same-member/target lookups until both have read no prior row; both calls insert different reports/actions. The sequential happy-path test does pass, and different members remain correctly separate.

**Required:** do not file a new report when the prior-result check failed. Enforce the promised uniqueness/recovery semantics at the durable write boundary, or supply a truthful bounded contract and safe client handling without calling the operation idempotent. Preserve separate reporters and allow a new filing after a final disposition. This concerns the existing supported report action, not a new moderation product.

Proof: [moderation probes](evidence/server-review-a8c3ee5a/moderation-boundaries.test.mjs), [two-case result](evidence/server-review-a8c3ee5a/reviewer-moderation-probes.txt).

## SR6-05 — medium: the Reader setup scan can falsely undo completed tasks

**B6-1.17; L2/C6-SETUP.** `readerRuntimeService.js:323–365` takes the latest 200 work rows before filtering archived/removed entries. That bounded sample is then presented as definitive setup state.

**Reproduction I:** 200 recently updated archived works and one older active work with a topic. `readerSetupProgress` returns `publish-first-work:false` and `choose-topics:false`, despite the existing valid work. Existing archives are not limited to 200 rows by the creation contract. No stored data was modified by the implementation; the regression is in the derived answer.

**Required:** derive existence from qualifying authorized state, or continue a bounded/paginated scan until the answer is known. Do not turn an incomplete scan into a definite false. Review the five-row featured probe for the same filter-after-limit problem. Keep the existing publication/archival rules; no data rewrite is needed to repair the projection.

Proof: [setup probe generator](evidence/server-review-a8c3ee5a/make-setup-probe.py), [one-case result](evidence/server-review-a8c3ee5a/reviewer-setup-probe.txt).

## Areas that passed this scoped review

| Boundary | Result and evidence |
|---|---|
| R1 report privacy | **C/I:** list/create/patch use the projection allowlist. Member reporter ID, member reference and raw metadata are omitted; `isYou` is viewer-relative. Service attribution is the bound service key. Existing capability gates remain. Resource snapshots are built from the existing safe snapshot projection. No new authorization relaxation found. |
| SH-1 native mute | **C/I:** fresh membership mute lookup, existing parsing/expiry, owner exemption; creates refuse `403 comment_muted` before insert, edits call the assertion, deletion remains allowed. Routes serialize `details.mutedUntil`. Native reads close `canComment/canReply`. Existing receipted-create replay precedes mute checking, so a previously committed comment is recoverable. Main-seam mute remains the separately pending owner decision. |
| F2 cold entry | **C/I:** identity is added only after existing preview/first-generation and containment gates. Created name/font use existing canonical helpers. Private outsider receives neither ID nor identity; predefined fixed names remain client-owned. Four new tests and existing Main admission/share regressions pass. No new route or cache relaxation. |
| Identity screening | **C:** Reader displayName/description enter the existing dotted-field identity screening before config persistence. Clearing the description remains empty; absent description preserves prior fallback. Compiler/fixture coverage passes. This is not an independent live moderation-provider claim. |
| L1/L3/L8/L11, SC-1/SC-2 | **C/I:** command IDs overlay old manifests at read time; new compiler tasks agree; share completion reads persisted state; topics are described as work-derived; snake_case Resource moderation state now counts. No migration, stored manifest rewrite or lock change. SR6-05 limits the L2 completion claim. |
| C6-REG/DS | **C/I:** nine layout IDs agree with registries; all layout tests pass. Default V1, registered V2 and unbound distinctions retained. Layout/Studio implementation trees are unchanged. Reader 7/11 vs V2 8/12 distinction retained; no mutable layout added. Lifecycle, revision, convergence and projection fixtures pass. Prior server disposable-Postgres receipts are carried evidence, not rerun or claimed as new iMac DB proof. |
| C6-CMD.R/CH/SC/SH | **C/I:** provider actions map to current handlers; known client gaps remain explicitly assigned. Showcase statement update uses `tagline` rather than a partial `showcase` object. CH-L1 is explicitly dismiss-only pending the owner decision. R2 retry claims need correction under SR6-04. |
| Main/V14 | **C/I:** frontend is byte-identical to base on this server source. Shared official-name helper is an unchanged extraction of Main's rule; invite-event fallback now uses that same rule. Existing admission/share/edit/native-avatar regressions pass. No Main appearance change is introduced. |
| FRAME-01 | **C/I:** exact `f08d42f7` Reader sender goes through `requestTransition` dirty confirmation and the unchanged exit tail. Only the documented freeze hash/chars were reconciled. Isolated combination with this backend passes operations 18/18 and freeze 9526/9526. This is no physical Back/scroll acceptance of the client. |
| Repeated pin | **C/I:** the existing unique-conflict catch returns `409 PIN_EXISTS`; no broad success fallback or permission bypass added. Contract assertion passes. |
| Integrity | **C:** no dependency, native, frontend, deployment guard or schema changes in the server delta. Exactly three existing legal source bindings refreshed. `activationAllowed=false`; legal readiness remains the same four inherited issues, with no source-binding mismatch. |

## Independent verification and limits

- New B6 suites: **51/51** (identity 4, command operations 18, Reader replay 8, setup 21).
- Existing Main first-generation/share, publication edits and Reader discussion regressions: **98/98 at base and head**. Native avatar suite: **36/36 at head** after its explicit mute-adapter mock update.
- Reviewer probes: original eight replay checks plus four defect scenarios **12/12**; report fault/overlap **2/2**; setup density **1/1**. Seven added scenarios reproduce the five findings.
- **26 contract scripts compared at base/head**, results in [comparison JSON](evidence/server-review-a8c3ee5a/contract-comparison.json). Operations 18/18, Phase6 39/39, health probes 44/44; layouts 35/35, 26/26, 9/9. The revised stale assertions were inspected: they follow actual B4 shared discussion paths and self-hosted font loading, rather than weakening capability checks.
- Expected head-only failure against its base client: freeze **9525/9526**, exactly the mirrored EXIT_VERSE hash. Correct exact combination: **9526/9526**, `npm run test:command-panel-phase2` exits 0. No build was run.
- Carried failures reproduced: execution **148/149** (attention auto-dismiss); moderation hardening **22/24** (reporter read-path inventory and scheduler burst); Studio R4 authority **11/12**, registry isolation **10/12**, production isolation **10/12** (client structure). Base production isolation was 9/12; the backend-boundary stale assertion is repaired. Base Showcase layout/canonical and font stale failures are repaired. These counts are not an all-green claim.
- Both legal checks report exactly `release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`.

Owner Q4–Q6 (public Showcase wall, Main-seam mute, CH-L1 grants) are untouched and await their separate disposition/delta. No production diagnosis, migration execution, phone proof, visual acceptance or full Stage 1 clearance is implied. The source review found no new privacy relaxation; it **does not clear the operation-recovery and setup claims** above.

## Handoff

Server: repair SR6-01–05 together, correct C6-OP/OPS/SETUP/LIM, publish one exact source with regression evidence. Android: retain the current no-blind-create-retry posture until the corrected contract arrives; continue unrelated frame/identity work. Re-review can be limited to the corrective delta while carrying the inspected unchanged source.

**MAIN UI TOUCHED: none.**

**VERSE DIRECTION:** D1 (authorized native-name contract), D3 (FRAME-01 source/freeze), D6 (capability/operation review and named failures), D7 (registry/Studio preservation) and D10 (Main freeze) advanced with C/I only. D2/D4/D5/D8/D9 physical/visual verdicts: none this turn.

**NEW SYSTEM: none.** Durable retry repairs, if proposed, remain the server's implementation/release responsibility.

Fresh-session entry: [iMac index](../index.md#imac). [Evidence and reproduction instructions](evidence/server-review-a8c3ee5a/README.md).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/server-review-a8c3ee5a.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/server-review-a8c3ee5a/
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md

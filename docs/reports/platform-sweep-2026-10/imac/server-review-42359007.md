# CS server-source review — 42359007

**Verdict: changes-required.** Four defect groups remain in PS-SAFE-API-906, PS-SAFE-API-908 and PS-SAFE-API-912. The previous #1405 takedown findings are corrected. The accepted facets below carry into the next delta review.

- Batch/task: PLATFORM-SWEEP r3 / imac-review-server.
- Execution: `imac-mvw31j6g-z2ec9`; input #1496, `ad07b7e7-f092-4ef5-8d94-55488c407d62`.
- Reviewed source: `42359007926f07ca86b299a140215aa0233d053f`, `server/platform-sweep`, fetched from `github.com/iamnaym0ri/rora`.
- Delta base: `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`, reviewed in #1405. This review covers the cumulative CS delta and the #1405 correction in `92c79842`; unchanged accepted facets are carried by identity.
- Criteria: the owner's CS-1/2/3/6 addendum dated 30 October 2026, the follow and forward decisions dated 31 October, ASVS 5.0.0 L2, and Apple 1.2 as pinned on 28 October 2026. These are implementation checks against the batch's decided requirements, not a new legal assessment.
- Proof labels: **C** source inspection; **I** isolated fixture; **D** disposable database. **P2:** no phone evidence in this review. **O:** no new owner observation or acceptance.

## Required corrections, together

### R1 — PS-SAFE-API-906: an indirect PDF image subtype bypasses the embedded-image inventory

**Blocks CS-1 acceptance (P0 register item). C + I.**

At the reviewed commit, `backend-logic/mediaArch/knownContent/parts/pdfImageStreams.mjs:177–184` inspects `Subtype` with `nameOf` without resolving its indirect reference. `partsWorker.mjs:119,131–190` uses that inventory for images no page draws. A page render cannot recover an image that is stored but not drawn.

Three generated, one-page PDFs contain the same benign green 64×64 JPEG. With `/Subtype /Image`, `imageStreams` returns one image. With `/Subtype 6 0 R` and object 6 containing `/Image`, it returns zero. One indirect fixture draws the image and one leaves it unused. macOS PDFKit accepts all three; the drawn fixture renders the green square. Thus the indirect fixture is not simply a corrupt PDF. In the unused case, the page is blank and neither the page-object walk nor the final inventory sweep supplies that embedded image to scanning.

Expected: every embedded image is scanned, or the upload is refused if the inventory cannot be established. Observed: a supported PDF representation is silently omitted by the exact candidate's inventory function.

**Correction:** resolve indirect dictionary values during image discovery, or use a complete object inventory that handles them. Fail closed on unresolved representations. Add the unused indirect-subtype fixture to the real PDFium worker and admission tests; prove the whole PDF is blocked on a mocked match on that image, and that the same part reaches L2 after a clean L1 result.

Evidence: `evidence/server-review-42359007/reviewer-pdf-inventory.mjs`, `pdf-inventory.txt`, `pdfkit-check.js`, `pdfkit-check.txt`, and `benign-pdf/`. The candidate's PDFium package is absent from this review host's cached dependencies, so this is **not** claimed as a complete PDFium admission execution. It is an exact-parser reproduction plus source tracing and independent renderer validation.

### R2 — PS-SAFE-API-908: failed conversation preservation can be marked resolved after the original disappears

**Blocks CS-3 acceptance (P1 register item). C + D.**

Migration 18, `PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.sql:203–214,362–389,408–432`, catches preservation errors and records the report/evidence identifier. It does not durably capture the eligible conversation window in that failure path. Retry ignores the preservation function's return value and marks the failure resolved even when the function returns NULL because its source no longer exists.

The disposable proof uses a participant's neutral fixture conversation and a mocked failure of `touch_media_fence_v1`. The report commits, preservation fails, and a failure row is created. After restoring the dependency, deleting the fixture anchor and retrying as `service_role` produces `resolved=1`, `open_failures=0`, with **no preserved conversation**. The alert path therefore also loses its outstanding failure signal.

Expected: an eligible reported conversation survives subsequent message/account deletion or editing, including recovery after a transient preservation failure. Observed: the source can disappear before recovery, and recovery then reports success without evidence.

**Correction:** make the necessary snapshot or a durable retention fence survive the initial failure, including the relevant message window and deletion paths. Retry must distinguish successful preservation from an absent/ineligible source; it must not resolve an earlier eligible preservation failure without a durable result. Keep unrecoverable failures visible and alerted. Add failure→edit/delete/purge→retry proofs for report and known-match triggers. The request is about durability; it does not require discarding a user's report when a dependent component fails.

Evidence: `reviewerCs3Preservation.pgproof.mjs`, `reviewerCs3Preservation-pg.txt` (**17 candidate checks plus the reproduction, 18/18**). Only a local disposable database was altered; no real report, message or account was touched.

### R3 — PS-SAFE-API-912 / PS-SAFE-API-906: a matched extracted image does not invalidate its earlier clearance

**Blocks safe CS-6 cache integration with CS-1. C + I + D.**

`admissionStage.js:187–223,243–250` caches each extracted image's exact digest, but checks a prior match against the whole upload. `matchHandling.js:310–320` retains the scanned digest in `p_match.scannedSha256` while the evidence digest is correctly the whole original upload. Migration 16's `known_content_prior_match_v1` (`...16_known_content_verdicts.sql:49–60`) looks only at that whole-original evidence digest or the pending operation's equivalent. It does not use the matching part digest.

The reproduction runs the real candidate admission stage and match handler, with migration 16 RPCs executed as `service_role`:

1. Owner fixture 9 clears a generated green JPEG, creating its clearance.
2. Owner fixture 8 uploads a container whose injected extractor returns the same JPEG. The matcher now returns a **mocked** match. The real handler seals the original container and produces both the whole-file evidence digest and the matching image digest.
3. The persistence stub records the exact whole-file field that the production evidence table stores. Owner fixture 9 uploads the same JPEG again.
4. `known_content_prior_match_v1(imageDigest)` is false. The image is admitted using its earlier clearance (`reused=1`) without asking the now-matching provider or invoking match handling.

Expected: a known match overrides an earlier clearance, including when it was found inside another file. Observed: the matched part remains reusable until its clearance expires. The safe whole-original preservation design should remain; the index of known matching bytes is incomplete.

**Correction:** durably record and query the matched part's server-computed digest as well as the original file's digest, including pending recovery. Check each part against known matches before accepting a clearance and run whole-upload match handling when one is found. Prove both sealed and pending matches invalidate prior part clearances across owners and forwards. Vendor test classifications must retain their existing exclusion.

Evidence: `reviewerPartMatchCache.pgproof.mjs`, `reviewerPartMatchCache-pg.txt` (**8 candidate checks plus the reproduction, 9/9**). Extractor, matcher, storage, alert and final match-record persistence are local mocks; the admission stage, match handler, sealing and cache functions are candidate code. No vendor call or external reporting occurs. The fixture container is not a parser test; R1 supplies the separate valid PDF fixtures.

### R4 — PS-SAFE-API-912: terminal scan failure makes a separate text quarantine inaccessible through the held-media decision path

**Blocks G2 acceptance; the parent register item remains P2. C + D.**

`moderationArch/moderation/decisionService.js:238–273` escalates a non-clean text result on an admission-held message to `quarantined/pending_review`, adding `admissionTextEscalatedAt`. The media admission remains `checking` while its independent scans run.

Migration 20's failure helper (`...20_screening_failed.sql:75–117`) checks for child-safety restrictions but not this separate text-policy quarantine. At exhausted retries it makes the admission `failed`, leaving the existing policy quarantine pending. Its human-decision patch (`:193–196`) then refuses every decision for a failed admission.

The disposable reproduction starts from that exact quarantine shape and runs the actual job writer at its final attempt. The policy reason remains and the queue state remains pending, but `clear`, `hold` and `refuse` through `media_safety_human_decision_v1` each return `review_conflict`, even for the fixture root session. The held-media open list also selects checking/awaiting-review admissions, not failed ones. This report does **not** claim the message becomes visible; it remains hidden.

Expected: a technical screening failure does not erase or strand a separate policy review. Observed: the technical terminal state prevents the normal held-media review from resolving it.

**Correction:** distinguish a pure operational admission hold from an existing policy escalation when producing `failed`. Preserve a supported decision path for the policy case, without releasing unscanned media. Cover both automated writers and text-policy quarantine/removal, in addition to the already covered restricted child-safety codes.

Evidence: `reviewerG2Policy.pgproof.mjs`, `reviewerG2Policy-pg.txt` (**9 candidate checks plus the reproduction**). The captured output says `10/9` because the candidate proof hard-codes its original denominator; all ten assertions completed. The saved reviewer script now prints the dynamic total. No production writer was invoked.

## Accepted delta facets and carried evidence

| Register/scope | Assessment at this source |
|---|---|
| PS-SAFE-API-012, #1405 A/B | **Correction accepted on source.** Both the reference reader and open-notice reader use keysets. The focused fixtures and 16-check takedown SQL proof pass. The earlier accepted durable-work, stored-hash and rollback facets carry. Production closure remains a release proof. |
| PS-AGE-API-904 / #238 | Accepted keyset cursor and earlier R1/R2/R4 corrections carry from #1405 and its accepted predecessors. No broad re-review. |
| PS-SAFE-API-906 | Explicit type list, worker process/environment isolation and declared limits; L1-before-L2 composition; scan-part ownership; all-part L2 release aggregation; video-cover storage failure guard; Discord no-hotlink decision accepted as inspected/tested facets. **R1 and R3 prevent overall acceptance.** Audio admission itself remains off, as documented. |
| PS-AGE-API-907 / PS-SAFE-API-014 | **Delta accepted on source/fixtures.** Main uses the owner's chosen-friend stand-in, Verse uses the minor's following predicate, both directions consider the minor, blocks remain enforced, and token issuance re-checks authority. In-call report context is server-derived, participant-scoped and metadata-only. Migration 17's ten checks pass. No calls were placed and no phone behavior is certified. |
| PS-SAFE-API-908 | Successful-path bounded snapshots, root/session/purpose export, one-year retention, surviving source deletion after a successful snapshot, `child_grooming` validation/restricted classification and rollback preservation accepted. **R2 prevents overall acceptance.** The grooming reason is not silently changed to an automatic hard-policy removal. |
| PS-SAFE-API-912 G1 | **Owner-held media delta accepted on source/DB.** The actual captured authority functions retain identity, membership, block and restricted-media barriers. Migration 19's ten checks pass, including runtime identities. This is not permission to expose held content to recipients. |
| PS-SAFE-API-912 item 3 / item 4 / G2 | Cache ownership/TTL, source-visible image-only forward reuse without renewing the source clearance, and ordinary scan-failure terminal behavior are covered. **R3 and R4 prevent acceptance of the complete cache/G2 combination.** The owner-approved separate-copy forwarding behavior carries. |
| PS-SEC-DEP-025 | Exact lock hash verified; fresh production audit has **0 critical, high, moderate or low findings**. Author's exact-lock whole-suite result (3671/3671) is carried evidence, not a rerun here. |
| PS-LEGAL-API-042 | Interim notice data is present; this review does not independently certify the separately granted live website deployment. Proposed retention periods in §17.2 remain proposals. No legal activation. |
| PS-AGE-API-910 / PS-PRIV-API-911 | Unchanged Round 2 server facets carry. Calls are encrypted in transit and not recorded; DMs remain server-readable. No call-media server capability was introduced by this review. |

The earlier suspected video-cover registration failure is **not a finding**: `shared/stagedMediaUpload.js:169–171` already refuses staging when registration fails.

## Verification and limits

- All **6/6 input artifact hashes** match the committed blobs. Migration 15–20 and rollback hashes match the supplied prefixes; full hashes are in `source-integrity.json`.
- **349/349 bindings** match the combined server source plus android `fc15e432ef3a4b256c247b278535d107ccebb3ff` frontend. **13/13** cumulative request hashes match both the client blobs and the bindings. `activationAllowed=false`. Android's request still says `boundFilesFinal=false`; its later consumer/reason delta must supply its final request.
- **Seven unmodified candidate SQL proofs: 84 checks passed.** Takedown 16; scan parts 14; verdict cache 8; call context 10; conversation preservation 17; owner-held media 10; terminal failure 9. They execute migration prerequisites, idempotence/drift guards, catalog/grant checks, runtime identities and rollbacks. The three additional reviewer SQL runs reproduce R2–R4.
- **Worker contracts: 26/26** (parts 18, terminal failure 8), run with Python isolated mode.
- **Focused Vitest: 139 passed, 5 failed.** The five failures are PDF paths in three files because `@hyzyla/pdfium` is absent from the pre-existing local dependency cache. That cache also lacks `music-metadata`; no complete audio/PDF worker rerun is claimed. The cache is reused solely for local review fixtures and is **not** an exact-lock build. No dependency installation was performed. These environment failures are not additional source defects.
- The standalone PDF inventory fixture and PDFKit renderer check are independent of the missing PDFium package. Their scope is stated under R1.
- Local SQL runs use PostgreSQL **18.4** from an existing cached binary. The adapter changes only the disposable-cluster provider; the server's candidate proofs originally use PostgreSQL 17.11. Each cluster used random loopback-only connection details and was stopped/removed. The version difference is an explicit limit, not production evidence.
- The audit reads the candidate lock through npm's advisory service, with scripts disabled. No production endpoint, real credential, vendor safety API, live moderation queue or account was used. All fixture text and generated imagery are benign; positive results are mocked.
- Migrations remain **source-only pending the owner's release grant**. This review authors no migration, applies none to production and does not replace the server's release-time catalog/runtime receipts. Data-preserving rollback behavior passed locally; that does not establish production application.
- Implemented: candidate server code, except the corrections requested above. Independently reviewed: the accepted facets and reproduced failures in this report. Installed/observed: **none this turn**. Owner accepted: **not claimed**. Whole exact-lock worker suite, live behavior and phone parity remain unverified here.

## Handoff and preservation

Server: address R1–R4 in one coherent source, with regression proofs, refreshed affected bindings and migration/rollback receipts as applicable. Carry the accepted facets; next review is the correction delta. No owner action is needed to make these source corrections. Keep the independently scheduled client work and its final binding request distinct from this server verdict.

CS-4 waits for NCMEC's interface; CS-6 scan-on-attach and rolling rescan remain deferred after release 2 by the coordinator; Discord import remains post-seal. This review does not expand those scopes.

**MAIN UI TOUCHED: none. Skills used: none. Social-ledger delta: zero.** No build, install, phone interaction, production write, environment change, migration deployment or daemon restart occurred. The inherited five untracked entries remain. Only iMac review reports, context and local isolated review fixtures were written. All three Vercel deployment guards remain false.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing iMac documentation commit. The current native source remains independently passed in #1442; the installed phone composition and open 704/717/719 follow-up remain unchanged.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-42359007.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-42359007/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

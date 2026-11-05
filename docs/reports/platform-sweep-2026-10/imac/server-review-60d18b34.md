# Server R3 correction review — 60d18b34

**Verdict: review-pass on the correction delta.** R3-A and R3-B under **PS-SAFE-API-912 / PS-SAFE-API-906** are accepted on source, isolated fixtures and disposable database evidence. Proposed state: **fixed-unverified pending release/live verification**. No new blocking defect was found in this delta.

- PLATFORM-SWEEP r3 / `imac-review-server`; execution `imac-mvw6di4b-ayeg6`.
- Input #1521, causation `c916291b-6928-4a94-8db5-0c21a65eaf5f`.
- Reviewed source: `60d18b34569083fc627427fb400fc525fd3326e5`, `server/platform-sweep`, fetched from `github.com/iamnaym0ri/rora`.
- Exact delta from `211f625cf82ed388067048712da408b7095310f4`, changes-required #1517, review docs `059d6200c244a52d583a23ded85ced889af7f593`.
- Scope: R3-A/B and the one `FeedSection.jsx` binding line. R1/R2/R4, §19 and all earlier accepted facets carry by source identity. Context-only Android #1515/#1519 work is not independently reviewed here.
- Pinned criteria: owner CS-1/CS-6 decisions of 30–31 October 2026; ASVS 5.0.0 L2; Apple 1.2 as pinned on 28 October 2026. No new legal assessment.
- Proof labels: **C** source, **I** isolated fixture, **D** disposable database. **P2:** no physical phone evidence this turn. **O:** no new owner observation or acceptance.

## Accepted correction

**R3-A — a known match could remain outside admission's lookup after an index failure. C + I + D.**

The handler now also stores a real match in the existing migration-04 fallback when recording or digest indexing is incomplete. The same operation carries the whole-upload and matched-part digests; migration 16 already reads both. The candidate SQL proof injects the original actual `57014` index failure, then uses healthy reads: the fallback makes the part a known match, voids its clearance, and repeat uploads and forwards are blocked with match handling. Recovery indexes the part and settles both copies while preserving the original evidence.

The new `matchFence.js` holds real-match digests before match handling and reads outstanding bucket/spool records before reuse. A failed prior-match lookup, unreadable pending state or saturated fence prevents cache reuse and sends the upload through the matchers. Candidate proofs cover bucket-only and spool-only records, recovery, the in-process pending-handler case, and unrelated clean bytes continuing to reuse their clearance when the pending state is readable. No normal media path or caller authority was added.

The prior reviewer reproduction, with only two marked storage-double adaptations, now stops at its REPRO step: the repeat is refused by `blockAsPriorMatch` with `knownContent=blocked` instead of returning `reused=1`. The old defect assertion's nonzero exit is expected evidence of correction, not a passing suite.

**R3-B — a completed batch indexed only its first matching part. C + I + D.**

The stage collects every matching result from the completed batch and records every real matched part's server-computed digest. A real match takes precedence over a vendor-test lead; test-only parts do not enter the fence or index. No subsequent batch is sent after a match. The real-SQL proof verifies both matched digests, repeat and forward refusals, mixed test/real handling, and continued reuse of test-only clearances. The original reviewer reproduction now stops where it expected one digest: the operation contains both.

**Feed binding — mechanical refresh accepted. C.** The sole binding change is `rora-frontend/src/main/sections/FeedSection.jsx` to `9910755799fbecc230bee2d8b7733c91967e2d033b23a7224dfe639b118769b4`. It matches the blob and requested hash at android `2e0c31c97be3176fdf5bea517100448266bab97e`. All **14/14** cumulative requested hashes and **349/349** combined bindings match. That request still says `boundFilesFinal=false`; this does not certify a later client candidate or its final build. `activationAllowed=false`; the three Vercel deployment guards remain false.

## Verification and limits

| Evidence | Result |
|---|---|
| Supplied artifact hashes | **3/3** match the committed blobs. |
| `childSafetyR3Fence.pgproof.mjs` | **8/8**; actual migrations 01/04/16, stage, handler, fence and recovery with service-role RPCs on a disposable database. |
| `childSafetyL1Evidence.pgproof.mjs` | **28/28**; helper extraction and new `fenced` step, preserved evidence, permissions, runtime reads and rollback guards. |
| `childSafetyCs6VerdictCache.pgproof.mjs` | **9/9**; cache authority, prior-match exclusion and data-preserving rollback. |
| Focused Vitest | **40 passed, 2 failed**. New fence suite **7/7** and L1 review **18/18** pass. Both failures are PDF paths in the cache/forward suites, using the same local cache without `@hyzyla/pdfium`; the prior review documented that limitation. No full local worker or exact-lock suite pass is claimed. |
| Two earlier reviewer reproductions | Both stop at the now-corrected behavior; adapters change only pending-folder `list`/`download` support in their storage doubles. |
| Source scope | No SQL migration change; no changed backend file is bound. Earlier migration/rollback hashes and accepted proofs carry. |

The **45 SQL checks** run on local loopback PostgreSQL **18.4** through the same reviewer adapter, which substitutes only disposable-cluster creation. The author uses PostgreSQL 17.11. A “fresh process” in the candidate proof is an independently constructed stage with an empty fence in the same Node process; it exercises process-local state separation, not a multi-host deployment. The pending spool proof covers a fresh stage on the same host. Visibility before any first durable write remains the stated concurrent-check limit; no stronger distributed guarantee is claimed.

All local SQL clusters were stopped/removed. Storage, provider, mail and extraction responses are isolated doubles; the new SQL proof uses the actual recording/fallback/index functions. Benign generated colour images only, mocked matches, no vendor call or external report. Fixture keys are generated locally and never printed or saved. The cached dependencies are not an exact-lock installation and still lack PDFium/music-metadata. The author's whole exact-source suite **3696/3696** and base negative-control **7/8 failures** are carried evidence, not independent reruns.

No migration was authored or applied to production. Existing migrations 16/18/20 remain source-only pending the owner's release grant; live catalog, grants/runtime verification and final release receipts remain the server's work. No build, install, phone action, production read/write, environment change or deployment occurred.

## Carry and next step

R1/R2/R4, CS-INC-FREEZE and CS-GROOMING-VERSE-LOCAL accepted at #1517 carry, together with #1500's earlier accepted 012, 904/#238, 907/014, G1, preservation/export, dependency and legal-source facets. No broad re-review. This pass closes the two requested R3 source corrections; it does not mark the whole batch, live behavior, client parity or owner acceptance complete.

Android: incorporate this exact source once in the authorized client chain; no wire contract changed. Finish remaining consumers/final binding request and publish the buildable client-source for independent contract and iPhone parity review. Server: carry this exact-commit review into the release grouping and preserve release-time verification requirements.

Non-blocking limits remain: local full PDF/audio execution; final client bindings/build and phone parity; CS-4 awaiting NCMEC; separately deferred CS-6 items 1/5; existing native/store proofs. No new owner action is required by this review.

**MAIN UI TOUCHED: none. Skills used: none. Social-ledger delta: zero.** The five inherited untracked entries are preserved. Only iMac reports/context and local isolated review fixtures were written. Native source, installed composition and phone preservation receipts carry unchanged.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing iMac documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-60d18b34.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-60d18b34/README.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

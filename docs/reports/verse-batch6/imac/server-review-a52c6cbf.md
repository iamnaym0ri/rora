# SR6 re-review — exact a52c6cbf

21 October 2026 UTC. **Verdict: changes required — one new finding, SR6-06.** The original SR6-01–05 reproductions are corrected at the source boundary, with SR6-04's concurrent-report guarantee conditional on the unapplied index. This is a scoped review of `a8c3ee5a71935a628f619ef08967517e3d52c70c` → **`a52c6cbf147ea9d5ea0eaeb9aab1c9db41107866`**, on `server/verse-b6`: product `f74dc0b6f3bca5fe49dd944cac37eab30873c7a5` plus set-7 contract/freeze data. It does not review the subsequent Q4–Q6 implementation, clear a client slice, or authorize deployment.

B6-1.25 advances; B6-1.12 consumes the history contract without closing the history defect. Findings concern B6-1.11/1.17/1.23 and contracts B6-1.03. Evidence is **C/I only**: current source, isolated handler/storage doubles, existing server PostgreSQL proof inspected. No physical P2, owner acceptance O or production deployment/migration D is claimed. Original review and baseline results: [a8c3ee5a review](server-review-a8c3ee5a.md).

## SR6-06 — permanent upload failures become an instruction to retry forever

**Severity: medium; required before this backend source clears review.** Requirements B6-1.11/1.23, V3; C6-OP.1/C6-OPS.

Exact locations at the reviewed commit: `backend-logic/verseArch/recipes/readerCreateReplay.js:81–97` and `backend-logic/verseArch/verseService.js:14030–14036`. `readerCreateErrorOutcome` recognizes three receipt errors and maps everything else to `503 READER_CREATE_STATE_UNKNOWN {retryable:true}`. The newly keyed Reader path therefore discards the established permanent upload outcomes.

Independent real-handler probes use the real `stageMediaUpload`/byte validator and isolated provider/registry replies:

| Trigger | Upload-layer answer | Actual Reader answer | Durable result |
|---|---|---|---|
| First create paused at insert; changed PNG bytes race under the same key; registry rejects the occupied slot | `409 media_upload_key_conflict` | `503 READER_CREATE_STATE_UNKNOWN`, retryable | Original resumes and commits one work; no duplicate row |
| PNG MIME/name with invalid image bytes (passes the route's MIME-only parser) | `400 invalid_media_bytes` | same retryable 503 | No row or receipt |
| Key names an expired upload stage | `410 media_upload_expired` | same retryable 503 | No row or receipt |

The response tells the client to resend the identical key/content. Invalid bytes cannot become valid through retry; an expired reservation cannot recover through the same upload key. A racing media conflict also contradicts the published different-content 409 contract. The database dedup boundary is working; this finding is about truthful recovery and an actionable user outcome.

**Required change:** preserve permanent media 4xx outcomes through the keyed Reader error boundary and document them in C6-OP.1/C6-OPS. Keep genuine read/transport/ambiguous-commit failures status-first and retryable under the same key. A competing original may still commit: do not blindly mark the whole operation uncommitted, mint a replacement key or republish on a media conflict. Reconcile any committed winner before choosing a replacement submission. Add the three cases above alongside the existing transient-failure and concurrent-create tests. No migration is needed for this finding.

Evidence: [independent probe output](evidence/server-review-a52c6cbf/independent-probes.txt), [repro generator](evidence/server-review-a52c6cbf/make-review-probes.py). The three SR6-06 assertions intentionally reproduce the defect; their passing status is **not** a fix. [Existing staged-upload tests](evidence/server-review-a52c6cbf/staged-upload-tests.txt) independently pass 4/4, including conflicting-byte protection. No real storage or account was used.

## Original findings, rechecked together

| Finding | Disposition and evidence |
|---|---|
| **SR6-01** interrupted create duplicates | **Corrected for durable work rows.** Re-ran the original reviewer pause at `verseModel.createVersePost`, let the retry overtake it, then resumed: both 200s name one work, one receipt. The real writer now uses B5 `insertOperationRow`, columns `client_operation_id/client_request_hash`, and existing `record_client_operation` receipt PK. Server's 20-case handler suite also passes identical-file race, changed-content race409, unreadable receipt503/no write, failed insert then same-key retry, canonicalized meta and owner enforcement. Media errors remain SR6-06. |
| **SR6-02** stale/unknown moderation truth | **Corrected.** Approved held work no longer resurrects stored hold; still-held retains `in_review`; canonical-read failure explicitly yields `review.status:"unknown"`; removed work gives410/committed with no post content. Original one-shot repository-read failure re-run independently. |
| **SR6-03** references block recovery | **Corrected.** Same request replays its committed work after its resource disappears; recovery precedes normalization/reference/gate admission. Unkeyed invalid references remain refused. The authentication/owner gate still precedes recovery. |
| **SR6-04** report read fails open / overlap | **Read failure corrected.** Original existing-report plus failed-lookup schedule now returns503 `report_check_unavailable`, retains one report and adds no second filing. Original forced two-empty-reads schedule without the index still produces two reports: this confirms the documented **R2-overlap** limit. The same forced schedule with the exact index predicate modeled at insert yields one report/action, same id in both answers. Server's winner/read-failure and other-reporter cases pass. **Full overlap closure requires the owner-authorized index apply and live verification**, not this source review. |
| **SR6-05** 200-row/5-row setup sample | **Corrected.** Original 200 archived rows plus an older active topic-bearing work now gives true/true. Archived exclusion is in SQL; removed candidates are filtered on each page; topic and feature reads are existence queries. Deep featured/removed windows pass. Exhausting20×50 candidates returns `done:null`; failed reference/share reads are unknown. A whole work-read failure is caught by runtime/recipe-state callers as missing setup, not false. |

Additional reviewer checks pass: expired receipts return410 without recreating; a receipt whose row disappeared returns committed-unavailable; header-only key replays; disagreeing header/alias is400 before insert. Existing replay/operation helpers, publication-read and staged-media boundaries are byte-identical to the preceding reviewed source.

## Report index: reviewed, not applied

- SQL: `backend-logic/scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql`; SHA256 `d41a871bd14dca75dec8939f125010c1566ae011784d13a2e3e9b23cf44adb59`.
- Rollback SHA256 `0d275188b8752bc42ba3f1998836a3169b0018287506055f115613be04b90d8f`.
- The seven key columns and `NULLS NOT DISTINCT` match `findOpenPrior` equality, including nullable coordinates. Predicate covers user filings in open/reviewing/escalated; other reporters and resolved/dismissed rows remain outside. No row rewrite, new table, RLS or grants change. This is moderation-related and remains an explicit item in the owner's release proposal.
- Lock: table SHARE during index build; `lock_timeout=5s`. Duplicate existing groups fail the transactional apply; do not resolve them by an unapproved data rewrite. `IF NOT EXISTS` alone does not prove an existing index is correct: verify `indisunique`, `indnullsnotdistinct`, columns and predicate after apply.
- Apply **after** the B6 API is live; remove only the index if rolling back to a pre-B6 API. Otherwise the old API would turn duplicate filings into500. Preserve all reports on rollback.
- Inspected exact server proof `tests/verseB6Sr6Boundaries.pgproof.mjs` and receipt `server/evidence/sr6-pgproof.json`: 18 cells A0–A7, B0–B8, C1 on PostgreSQL17.11, including receipt concurrency/abort, direct-vs-RPC mapping, report concurrency/abort, distinct reporters/targets, runtime-role inserts through forced RLS, duplicate apply failure, five-second lock timeout, rollback/reapply and setup predicates. Fixture function hashes and SQL/receipt hashes match. This proof is **server-run isolated I evidence**, independently inspected here.
- This iMac has no Docker/Postgres executable. The attempted disposable proof stops at `spawnSync docker ENOENT` before creating any container/network. [Prerequisite evidence](evidence/server-review-a52c6cbf/local-pg-prerequisite.txt). No independent local PG execution or live catalog read is claimed. The proof uses reconstructed tables and captured functions, not the full live trigger set. The server's live-trigger inventory remains carried C evidence.
- D-066 new-table gate is not triggered; the release still needs the specified fresh backend-runtime-identity read and exact catalog receipt. R2-overlap remains open until that authorized apply. No migration was authored or applied by this reviewer.

## Consumer contracts and freeze

**C6-OP.1/C6-OPS:** the receipt,409/410/503 distinctions, current review state and no-blind-retry-until-B6-live boundary are sound except SR6-06. The deployed `1805fe28` backend still ignores Reader keys. Do not enable automatic retry merely because the client has merged the source. **SC-OP** is honestly named: Showcase's read-before-insert remains unsafe if a retry overlaps an original. Its source-only repair remains a separate Stage1 obligation/disposition, not a pass under this Reader review.

**C6-SETUP rev7:** Reader uses server-observed completion; the server already incorporates the persisted share-reader key. A null/absent observation stays neutral, neither ticked nor recommended as the next task. This supersedes the set6 report and stale source comment that mention falling back to the click record. Note the integration limit: Android `3f124096`'s `CommandPanelSetupSection` still renders any non-true task as `To do` (`commandPanelOperationalSections.jsx:215–220`). The server already requests neutral rendering in #601; it must be checked in the upcoming client slice. A green freeze does not prove that UI behavior.

**Freeze:** independently composed exact server backend/shared plus Android `3f124096e7328945c68c3eb247a4b269b071f8b1` frontend under a disposable scratch directory. No product file edited, no build/install. `npm run test:command-panel-phase2` exits0: isolation pass, operations18/18, freeze9568/9568. Compared frozen JSON and source: only `reader:feature-work`, the `reader:view-setup` embedded route and the pure `usesObservedSetupCompletion` imported-helper classification change. Owner/capability checks stay; the earlier guarded EXIT_VERSE tail is carried. The base-client mismatch is intentional and must not be bypassed.

**C6-CH-HIST / I6-CH-06 (B6-1.12):** the supported existing timestamp continuation is now supplied: exact oldest `created_at`, limit≤100, oldest→newest response, prepend/dedupe, current authority on every read. Model/service bytes are unchanged. This closes the *missing contract* question, not the physical/history defect. Android still must implement continuation and preserve position. CH-HIST-1 explicitly retains tie-boundary omission and a fully filtered page ending pagination early; never label a loaded window complete. Two wording corrections for the next contract revision: UUIDs can serve as a deterministic tie-breaker (the **current query does not use them**); identical timestamp values are not restricted to same-transaction inserts. The suggested `(created_at,id)` keyset repair itself is sensible. No new chat system is proposed here.

Evidence labeling correction: `contracts.md` C6-OP.1 calls the PostgreSQL proof `[P2]`. Under the batch vocabulary it is **I**, not physical evidence on both phones. This review assigns it I throughout.

## Tests, integrity and carry-forward

| Verification | Result |
|---|---|
| Exact four B6 Vitest suites | **75/75** |
| Independent real-handler/service probes | **31/31**:20 upstream replay cases plus11 reviewer cases; includes3 defect reproductions and the no-index overlap limit |
| Existing staged-media unit tests | **4/4** |
| Affected Main first-generation/share, publication-gate edits, Reader discussion regression suites | **98/98**, same count as prior baseline/head |
| Combined command panel | isolation pass; operations18/18; freeze9568/9568 |
| Legal release checker | exactly4 inherited readiness issues; no binding mismatch; `activationAllowed=false` |

See [evidence README](evidence/server-review-a52c6cbf/README.md), [source verification](evidence/server-review-a52c6cbf/source-verification.json) and logs. Initial invocation mistakes (overbroad test-name filter, wrong legal-script directory, omitted inert environment) are retained separately and corrected; they are not backend regressions.

Carried unchanged from the original exact review: R1 reporter privacy allowlist, native SH-1 mute authority, F2 gated cold identity, official display-name rules and invite fallback, all nine registered layouts/locks, Studio legacy/V1/V2 contracts, layout creation, L1/L3/L8/L11/SC-1/SC-2 wiring and R2 pin conflict mapping. Changed areas were inspected/tested above; unrelated whole-suite inherited failures in the prior report were not rerun. Only one legal binding changes in this delta (`verseService.js`), to its current bytes. Server frontend/native/admin/infra trees are unchanged. Set7 is solely test expectations/docs over f74dc0b6 product bytes.

Owner decisions Q1–Q8 from the current dispatch are recorded in the index. In particular Q4=B, Q5=Main-seam mute (**owner Q5 21 Oct**) and Q6=per-member Hub grants are accepted but **not implemented in this reviewed commit**; review their later exact delta separately.

MAIN UI TOUCHED: none by this review or this server delta. The future Q5 Main change has its explicit approval; it is not blanket authority for Main redesign.

VERSE DIRECTION: D6 advanced through operation/setup truthfulness and a precise remaining blocker; D10 source equality carried. D3 history contract consumed, implementation/physical behavior still open. No new visual/phone acceptance; D1/D2/D4/D5/D7/D8/D9 remain the boards and upcoming slice checks.

NEW SYSTEM: none this turn. Existing B5 receipt and proposed uniqueness index reviewed; no new product feature authored.

Next: server repair SR6-06 and update outcomes/labels, then publish one exact corrective delta. Preserve SR6-01–05 evidence and report-index release condition. Android keeps deployed-backend retry safeguards, renders unknown setup neutral, and verifies the history contract in its recipe slice. iMac's next physical slice review must use both phones and satisfy NR-1.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/server-review-a52c6cbf.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/server-review-a52c6cbf/
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md

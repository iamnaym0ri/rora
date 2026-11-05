# Server correction review — 211f625c

**Verdict: changes-required.** R1, R2, R4, CS-INC-FREEZE and CS-GROOMING-VERSE-LOCAL are accepted on the evidence below. **R3 remains open under PS-SAFE-API-912 / PS-SAFE-API-906:** two reproduced cases still reuse a clearance after the same bytes received a known-content match.

- PLATFORM-SWEEP r3 / `imac-review-server`, execution `imac-mvw56iac-nasz5`.
- Input #1511, causation `1b0b1845-bd51-4608-87f1-5825c2aaebe6`.
- Reviewed source: `211f625cf82ed388067048712da408b7095310f4`, `server/platform-sweep`, fetched from `github.com/iamnaym0ri/rora`.
- Exact delta: `42359007926f07ca86b299a140215aa0233d053f` → reviewed source. This carries the accepted facets of #1500 and its predecessors. The review covers §18 (R1–R4) and §19 of the source's `server/phase3-round3.md` only.
- Pinned criteria: owner CS-1/CS-3/CS-6 decisions of 30–31 October 2026; ASVS 5.0.0 L2; Apple 1.2 as pinned on 28 October 2026. No new legal interpretation.
- Evidence labels: **C** source; **I** isolated fixture; **D** disposable PostgreSQL. **P2:** no physical phone proof this turn. **O:** no new owner observation or acceptance.

## Remaining correction — R3, both cases together

### R3-A: a transient index failure leaves the match outside the database's prior-match lookup

**PS-SAFE-API-912 / PS-SAFE-API-906; blocks acceptance of their cache/admission integration. C + I + D.**

`backend-logic/mediaArch/knownContent/matchHandling.js:358` chooses bucket durability when storage succeeds. It does not also write `child_safety_known_content_pending`. The match is then recorded at line 375 and the part digests are indexed separately at line 380. If indexing fails, the bucket operation is retained, but migration 16's `known_content_prior_match_v1` at lines 79–85 reads only evidence digests, indexed part digests and **database** pending operations.

Independent reproduction on the candidate:

1. Fixture owner 9 clears a benign generated green JPEG, creating its ordinary clearance.
2. Fixture owner 8 submits a container whose injected extractor supplies that JPEG. The mock matcher now returns a match. The real admission stage and match handler block the container and seal its original bytes.
3. A disposable database trigger makes only the matched-digest index INSERT raise `57014`. The evidence record succeeds; bucket persistence succeeds; the handler records `durable=bucket`, `recorded=true`, `indexed=false` and retains the operation.
4. Remove that trigger before the next upload. The database and cache RPCs are healthy. Before recovery, owner 9 submits the JPEG again.
5. The prior-match lookup returns false. Admission returns `reused=1` without invoking the now-matching provider or match handling.

The source report's §18.3 limit assumes cache calls also fail during the database outage. A single failed statement, or recovery of database availability before the recovery worker runs, does not satisfy that assumption. This reproduction uses an actual SQL index-write failure and subsequent healthy database reads. Storage, the provider, extraction and the existing match-record RPC's projection are local stubs; the stage, handler, sealing, index RPC and clearance RPCs are candidate code.

**Required:** make every known matched digest visible to admission before any older clearance can be reused, including when the original upload has only a bucket/spool recovery record or the index write fails. An atomic match record/index or an admission-visible durable fence can satisfy this; leaving it solely to later recovery cannot. Preserve status-first recovery and whole-original evidence. Cover failed index → healthy cache reads → repeat and forward, plus recovery and vendor-test exclusions.

Evidence: `evidence/server-review-211f625c/reviewerPartMatchIndexFailure.pgproof.mjs` and `reviewerPartMatchIndexFailure-sql-pg.txt` (9/9 assertions, including the reproduced defect). The earlier RPC-fault experiment is retained separately as `reviewerPartMatchIndexFailure-pg.txt`; the SQL-fault run is the deciding evidence.

### R3-B: only the first match in a completed batch is indexed

**PS-SAFE-API-912 / PS-SAFE-API-906; same blocking defect group. C + I + D.**

`admissionStage.js:243–248` waits for a concurrent batch's results. It then uses `outcomes.find(...)` at line 253 and passes only that first matching part's digest at line 263. Other parts in the same completed batch may already have returned matches.

Independent reproduction uses two different benign generated colour JPEGs. Owner 9 first clears both. Owner 8 submits a fixture container returning both as parts; both providers' mocked results are matches. The real handler successfully indexes the first part. The second part's digest is absent from the recorded operation/index. Owner 9's second image is then admitted with `reused=1`, no new matcher call, and no new match handling. There is **no injected database failure** in this case.

**Required:** retain every non-test matched digest already observed in the completed batch, preserving each result's vendor-test semantics. Do not scan additional batches after a match merely to satisfy this test. Prove that each already-matched part invalidates prior upload/forward clearances across owners, including a mixed vendor-test/real-match result if that combination is supported.

Evidence: `evidence/server-review-211f625c/reviewerPartMatchSecondPart.pgproof.mjs` and `reviewerPartMatchSecondPart-pg.txt` (9/9 assertions, including the reproduced defect).

## Accepted corrections

| Scope | Independent assessment |
|---|---|
| R1 / PS-SAFE-API-906 | **Accepted, C + I.** Indirect Subtype and decoder keys are resolved; unresolved Subtype returns a refused inventory item. All three original direct/indirect benign PDF fixtures now inventory one image and decode its exact JPEG. The author's real PDFium/whole-PDF match/L2 proof (36/36) is carried, not represented as a local worker rerun. The review host's cached dependencies still lack PDFium/music-metadata. |
| R2 / PS-SAFE-API-908 | **Accepted, C + D.** The failure path preserves a messages snapshot; recovery completes media work. Missing source cannot silently resolve an earlier eligible failure. Candidate SQL proof 19/19 includes failure→edit/delete→retry, both failed-snapshot triggers remaining unrecoverable/open/stuck, restricted export, runtime authority and preserved rollback. The adapted prior reproduction stops at its REPRO because a snapshot now exists. |
| R3 normal path / PS-SAFE-API-912 + 906 | **Partially accepted.** Matched-digest table, service-only RPCs, per-part checks before clearance/forward reuse, vendor-test exclusion, normal index/recovery path and data-preserving rollback pass. Candidate SQL 9/9 and L1 fixtures 18/18. The original single-part, successful-index reproduction now stops with `knownContent=blocked`. R3-A/B above prevent acceptance of the complete correction. |
| R4 / PS-SAFE-API-912 | **Accepted, C + D.** Only a pure operational hold can become terminal `failed`; text-policy quarantine/removal keeps a supported human-review path. Both automated writers preserve the separate policy reasons. Candidate SQL 10/10 covers both writers, hold/refuse decisions, permissions, runtime identity, drift guard and rollback. The unchanged prior reproduction stops at `held_for_review`, replacing the faulty `screening_failed` result. |
| CS-INC-FREEZE / PS-SAFE-API-906 | **Accepted, C + I.** Exact diff is one added `unusableFileError` entry; nothing regenerated. Combined candidate backend + exact android `41743f16be5e5bccb4a001eff28ce96d85b1414a` passes 9813/9813. No gate bypass or ordinary build is claimed. |
| CS-GROOMING-VERSE-LOCAL / PS-SAFE-API-908 | **Accepted, C + I.** Existing auth, rate-limit and Verse access precede canonical target resolution. `csam`/`child_grooming` route to global `submitReport`; no Verse moderation report/audit insertion is used. Supported message/post/member targets, foreign/absent/self/outsider refusals, unsupported targets, duplicate response and ordinary reasons are covered by the routing suite. Contract `.2` agrees with the server code and restricted sets. Android still owns the sheet and its copy; live routing and phone behavior are release work. |

All other facets accepted in #1500 carry by source identity: corrected 012 keysets and older 904/#238 boundaries, 907/014 call authority/report metadata, G1 owner-held media authority, prior preservation/export facets, 025 dependency result, 042 notice source, 910/911 and unchanged migration prerequisites. This is not a re-review or new closure of those findings.

## Verification and limits

- **5/5 validated input hashes** match. Full changed migration and rollback hashes are saved in `source-integrity.json` and agree with §18.6. Combined bindings match **349/349** against exact android `41743f16`; no source binding changes in this delta; `activationAllowed=false`. Three Vercel deployment guards remain false.
- **193 focused Vitest checks pass:** related report/governance/Command Panel files 175, L1 review 18. Initial incomplete extraction omitted portal/frontend/worker files; those import failures were corrected by extracting the pinned files. The five completed files passed 187 checks, then the sole remaining failed-to-load contract file passed 6/6. No test assertion failed in those completed suites.
- **38 candidate SQL checks pass:** matched-digest cache 9, conversation preservation 19, terminal failure 10. **Two additional reviewer SQL scripts pass 18 checks while reproducing R3-A/B.** Three previous fault assertions now stop as expected at the corrected behavior; they are negative-control evidence, not passing suites.
- **Three PDF inventory/decoder checks pass** on the exact original benign images. Complete PDFium/audio worker execution remains carried author evidence. No dependency installation or exact-lock build was attempted. The backend lock is unchanged from the prior review; its prior clean production audit and author's whole suite carry.
- Local SQL uses the existing **PostgreSQL 18.4** binary, via an adapter that substitutes only the disposable-cluster provider. The candidate author uses PostgreSQL 17.11. Runtime role/grant checks and rollback behavior are local proof, not production catalog receipts. Every cluster is stopped in `finally`.
- Migrations 16/18/20 remain sensitive, source-only release work under the owner's grant. This reviewer authored no migration and applied none to production. Final application, catalog verification, runtime reads and release evidence remain the server's responsibility.
- All generated media are colour squares; match results and reporting are mocked. No vendor call, real report, user content, production SQL, phone action, environment change, build, install or deploy occurred.
- Implemented: accepted candidate corrections. Independently reviewed: source/fixtures/disposable database as stated. Installed and observed: none this turn. Owner accepted: not claimed. Release/phone/store/seal completion: not claimed.

## Handoff

Server: correct **R3-A and R3-B together** in one source delta; preserve the accepted R1/R2/R4 and §19 facets. No owner action is needed for these source corrections. Android can consume the accepted contract/freeze changes in its authorized work; this verdict does not certify a complete release source.

CS-4 awaits NCMEC's interface. CS-6 scan-on-attach and rolling rescan, Discord import, final client bindings and the existing native/phone follow-ups retain their separate scheduling and limits. No scope expansion.

**MAIN UI TOUCHED: none. Skills used: none. Social-ledger delta: zero.** Five inherited untracked entries preserved. Only iMac reports/context and isolated review fixtures were written. Native source, installed phone composition and all preservation receipts carry unchanged.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing iMac documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-211f625c.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-211f625c/README.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

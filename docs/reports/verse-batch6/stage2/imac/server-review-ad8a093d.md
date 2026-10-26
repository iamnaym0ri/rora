# Server delta review: ad8a093d — review-pass

26 October 2026 UTC. Task `imac-review-server`, execution `imac-mvow8feq-s7twc`, input #856 (`7397bcf2-4ff4-4186-8b2f-f387745b42a8`).

**Reviewed source:** `ad8a093df89cf2b45cce5ee623f1af63f8e9460d`, fetched from `origin/server/verse-b6-s2`. **Delta base:** `d3a9cf4afc92ea7391dbd2df062e7f040c65a0d8`, last review #851. Only the coordinator's assigned delta was reviewed: SR-EE2-02/03, migration #4, S2-13/S2-DVIS-URL-01 and turns 13/14's creation, design upload and curator proofs. All eight supplied artifact hashes match (`inputs.json`).

**Verdict: review-pass for this source delta.** The remaining SR-EE2-02 and SR-EE2-03 server defects are repaired and independently verified in isolation. This is neither a complete Command Panel certificate nor a deployment, physical-device review or owner acceptance. No product files were authored in this review.

## SR-EE2-02: report and history are atomic

**C / I-PG, source + disposable DB.** `verseModerationService.patchReport` now calls `decide_verse_moderation_report_v1`; the old compensating write is removed. The SQL checks the expected status and Verse/report identity, updates the allowed report fields, then inserts history inside one function transaction. An error rolls back both. The unchanged route still requires review **and** resolve authority. Target effects remain a separate, accurately reported result after the report commits.

The exact server `verseB6S2ReportDecisionPgProof.mjs` assertions pass **11/11** locally. Two request connections run as `service_role`, with the existing append-only history grants. The proof verifies waiting at the history insertion, failed-edit rollback, resend after failure, replay only after commit, unchanged row version after failure, privileges, repeat migration application, and rollback to 503/no writes.

I also adapted **my own #851 probe**, moving the gate into a `BEFORE INSERT` history trigger; the obsolete JavaScript `actions.insert` wrapper is not used. Same two scenarios, new transaction boundary:

| Scenario | During the paused history insert | Final state on ad8a093d | Same probe on d3a9cf4a |
|---|---|---|---|
| Failing note edit overlaps an owner's successful note | First request waits on the advisory gate. Second waits on the report transaction. A fresh third-connection read still sees the original note and row version. | First returns 500; owner succeeds; final note and history contain the owner's text. No failed-edit history. | Owner completes early; failed request's compensation restores the original note while history retains the owner's note. **FAIL** |
| Failing resolution overlaps the same actor's resend | Second request waits; external read still sees open and the original row version. | First returns 500; resend makes the actual committed decision, **not** `replayed`; resolved row and one history record agree. | Resend answers `replayed` before the first failure rolls the report back to open, leaving no history. **FAIL** |

Independent probe **2/2 PASS** on current source and **0/2 PASS** on the base. Raw JSON and transcripts are retained. This establishes the repair against the original observed failures, not merely that the new server test passes.

**Before migration #4:** the exact proof applies its rollback and checks the real service returns `503`, `available:false`, with the same report `xmin` and no history. Governance's real HTTP harness independently passes its missing-function refusal. A successful replay of an already committed, unchanged report is still a read of that committed result; no fresh decision is written without the function.

## SR-EE2-03: failed grant reads stay unknown

**C / I, source + fixture.** Both `42P01` and `PGRST205` now throw from the exact grant read, producing the existing `503 CHANNEL_GRANT_READ_FAILED`, `reason:unavailable`. The bounded model reports unavailable/incomplete for schema failures; other failures propagate to the handler. Owner `recipeState` omits `channel_grants`, sets `channel_grants_available:false` and `channel_grants_complete:false` on every read failure. A successful empty read remains `[]`, available and complete.

The supplied governance/access suites pass, including the schema failures. My additional **10/10** checks exercise real HTTP exact reads for active/revoked/none, non-owner denials, `08006`/`42P01`/`PGRST205` failures, and the real recipe-state handler for those three failures plus a successful empty read. All assert no writes. Prior cap/completeness and authority passes carry. These are synthetic failures, not live outages.

**Client follow-up stays open:** `CP04-GRANTS-UNAVAILABLE-01` is android's next-round work: false availability must say access could not be loaded. No DESIGN GATE client source is changed by this review.

## S2-13 / S2-DVIS-URL-01 and CP-09 proofs

**C / I-PG.** `getVerseDesignVisuals` uses the existing media projection. It recognizes approved stored-media identities and projects them through the configured media path; this is not a blind hostname replacement. The expected-position URL is canonicalized with the existing inverse, and a changed-slot 409 returns a projected current URL. The authority check and media gateway are unchanged.

| Register IDs / proof link | Independently rerun result | What it establishes / limits |
|---|---|---|
| LG-ALL-design-02; S2-DVIS-URL-01 | Design upload/admission **30/30** | Real handler/file filter → staging/alias SQL → admission/job → supplied screening decision → release/outbox → Config Core revision → fresh projected GET; keyed resend, refusal, supersession and expected-URL guard. Storage is a double; multipart parser, classifier, real storage and legacy non-canonical lane are not proven. Server's pre-fix U5/U7 failures were inspected, not rerun here. |
| LG-R-recipe-01, LG-S-recipe-01 | Work creation **6/6** | Real writer and operation identity, stored work + receipt, same-key replay, changed-body conflict, unkeyed compatibility. SQL definitions match the repository's captured MD5s. Route authorization/screening and Showcase image binding remain the carried fixture proofs, not a new DB-route proof. |
| LG-R-recipe-03 / S2-R-FAV | Curator **6/6** | Real route handlers save/read curator and favourites; member, unsafe-link, long-bio, archived-work and count refusals; archived favourite projection remains distinct from stored list. |
| LG-C-mod-03/05, LG-ALL-mod-08, CP04-REPORT-REPLAY-01 | Panel D1–D10 pass through #4; full UTC panel **62/62** | Decision authorization, committed replay and original delayed decision conflicts retained. Full panel's first local run had one separately classified L3 failure below. |
| Managed-resource / byte-access protection; report target effects | Resource integrity **53/53** | Managed assets refused without a row change or purge; unsafe visibility narrowing refused; ordinary resources work; report removal/restoration still works through the new decision RPC. Existing byte gateway code is source-equal, so its prior evidence carries. |

## Migration and release boundary

Migration #4 SHA256 `feaa1fa994f119a6e8d9a94e3a9152941741d222b49d74b3fef5deaec4208991`; rollback `4ab007f467d1038e073728a0b9ad24c8cc5624d30b96b7ac9e4617bae6b566bd`.

This is an additive function with moderation/history semantics. **SECURITY INVOKER**, fixed search path, execute for `service_role` only; no existing table/RLS/grant modification or apply-time row rewrite. Runtime-role calls are proven, rather than admin-only catalog inspection. Both anon and authenticated lack execute; history DELETE remains denied. Existing migrations #1–#3 are source-equal.

**Not applied to production.** All four migrations remain release dependencies under the owner's direct-session grant. #4 precedes the API; the old API can ignore the additive function. Its rollback drops only the function and retains committed decisions/history, but the new API then refuses new decisions. An API rollback does not undo schema/storage or committed data. The ledger and release proposal state this order and operator checks. No production access, environment change or deploy occurred.

The sole changed legal binding (`verseService.js`) matches its file hash; `activationAllowed=false`. The four inherited legal issues remain carried. Main, shared-client and iOS source trees are equal across the reviewed server delta.

## Results and classification

Local tests used the existing embedded **PostgreSQL 18.4** on this iMac. Docker is absent; the server's PostgreSQL 17 result remains supplied evidence. A review-only Node loader substitutes the disposable engine launcher, **not the proof, SQL, service or assertions**. It waits for engine shutdown before process exit. The design proof uses its existing embedded Config Core harness. No dependency install or application build was needed.

| Check | Result |
|---|---|
| Governance + access-member + settings suites | **142/142** (117 + 8 + 17) |
| Additional exact-grant / recipe-state probes | **10/10**, 125 intentionally unselected tests |
| Report decision transaction | **11/11** |
| Independent history interleavings | Current **2/2**, base **0/2**, negative failures retained |
| Design / work-create / curator / resource proofs | **30/30, 6/6, 6/6, 53/53** |
| Panel writes first run (local Chicago timezone) | **61/62**; L3 fails, 721-hour window |
| Same exact panel proof with local `TZ=UTC` | **62/62**, 720-hour window |
| Input artifacts / design kit | **8/8** hashes; **123/123** manifest entries |

**SR-AD8-TEST-01 — non-blocking fixture/environment follow-up, LG-ALL-AUD-04.** The unchanged lifecycle SQL uses `v_now + interval '30 days'`, while unchanged L3 asserts exactly `30*24` hours. The first embedded cluster selected America/Chicago and crossed the November DST boundary, giving 721 hours. A separate UTC run gives 720 and passes all 62 assertions. The raw failure is not renamed PASS. This is not a changed moderation behavior or a measured production defect. Server should state/pin the proof's timezone or explicitly test calendar-day semantics in its next substantial evidence update. No lifecycle implementation change is proposed here.

Whole backend **2761/2767 (same six failures)**, node-contract unchanged result lists, authority matrix **6/6 + 7/7**, and freeze **9603/9603** are **server-supplied** evidence, not rerun locally. Previously reviewed source-equal authority, managed-media, analytics, logging, role and native behavior carries with its original limits. No freeze regeneration. All local disposable engines stopped.

## Register proposals, remaining limits and handoff

- **SR-EE2-02 → reviewed**, scoped server repair for LG-C-mod-03/05, LG-ALL-mod-08 and CP04-REPORT-REPLAY-01. **Dependency-live remains pending #4.**
- **SR-EE2-03 → reviewed**, scoped server repair for LG-C-members-12/13 and LG-C-mod-04. Whole client rows remain partial.
- **S2-DVIS-URL-01 → reviewed (server source/fixture/DB)**; physical preview confirmation remains pending.
- **LG-ALL-design-02, LG-R/S-recipe-01, LG-R-recipe-03 → reviewed server proof links**, at exactly the levels in the table. No whole UI-row closure.
- SR-EE2-01/04, SR-C8F-01 correction and CP03-FREEZE-02 remain reviewed, carried.
- CP04-GRANTS-UNAVAILABLE-01 remains reported to android. SR-AD8-TEST-01 is an evidence-portability follow-up, non-blocking for this delta.
- CP-04/05/07/09 remain in progress. No dependency-live, installed or owner-accepted promotion.

**Next:** server carries this exact-source delta pass and retains #4 in the release order; batch the test-timezone note into the next substantial update. Android takes the grants-availability field in its next round. The DESIGN GATE client-round triggers its own iPhone adaptation; this review neither consumes nor pre-certifies it. No owner action is required for this server review.

**Skills used:** Impeccable `08d5b470495d242ca0470f4aeae1956c3a074f83`, text only, kit reverified 123/123. `harden` concurrent operations changed the review gate from JavaScript insertion to the transactional SQL insert and required a third-connection visibility check. `clarify` errors/empty states required schema failures and successful emptiness to be tested separately. The independent race and grant artifacts validate those choices. No launcher, installer or hooks run.

**Evidence codes:** C = code/contract review; I = isolated fixtures; I-PG = isolated disposable database. **P2 / D / O: none this turn.**

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn** (server truth/authority review, no phone/design change). No iPhone build/install/input, no production access, no backend/shared-client/native edits. Five inherited untracked groups preserved.

Fresh-session context: `docs/batch6/agent-context/imac.md`, publication commit named by the relay handoff. Prior review: `server-review-d3a9cf4a.md` and its evidence directory.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ad8a093d.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ad8a093d-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md

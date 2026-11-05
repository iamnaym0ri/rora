# 2.2.3 server delta review — f33abfde

**Verdict: REVIEW-PASS**, bound to `f33abfdedc98b6bd307a2a4e164f3131d8ec65c2` on `server/platform-sweep-22`. Input #1797; execution `imac-mvz6yfgm-52vsh`; PLATFORM-SWEEP r3. Reviewed **only ad09d856..f33abfde**, under the coordinator's current note. Accepted #1772, #1780, #1791 and #1795 facets carry without re-review. Start check confirmed this work was not previously completed. No phone or production action.

## Corrections accepted

**PS-TEST-API-738 — verified, test only.** The scheduler proof now waits for the database's `first_failed_at` and `last_succeeded_at` transitions, with throwing bounds, instead of a fixed first sleep and the second job's start counter. It retains concurrent claim exclusion, two actual and persisted runs, minimum backoff, cleared failure, next-due ordering, restricted grants, crash-holder exclusion, expiry-only replacement and stale-token rejection. Tracked job/lease work settles before restart and database cleanup. Production scheduler code is unchanged.

I ran the exact test on disposable PostgreSQL: **2/2**. The prior independent actual-scheduler/deferred-job boundary fixture runs unchanged: **1/1**, included in the focused run. The supplied slow-second-job control is hash verified: on ad09d856 the old wait fails with null `last_succeeded_at`, while this version passes. I inspected that control and the new source; I did not repeat its deliberately failing old PostgreSQL run. Exact-head whole-suite CI now passes **273 files / 3958 tests**, including the scheduler proof. This closes the test synchronization defect, not a claimed production scheduler defect.

**PS-TEST-API-739 — verification accepted, test only.** `composerStagedMedia.test.mjs` now derives FUTURE from the running clock; explicit expired fixtures and expiry checks remain. Independently **42/42** on the real clock and **42/42** with Date at 2027-01-15 and real timers. The source's wider clock-probe report is hash verified and carried as server evidence; no claim of independently repeating that wider set.

**PS-FUNC-API-072 — fixed-unverified live; independently reviewed source/fixture.** Watch reads use the existing module-scope caption and handle helpers. Reader, removed-post, privacy/contact and age checks remain before the response. The exact handler suite proves seven permitted reads answer 200 with expected content and eight refused reads answer 404, including own held/Only-me positives, ordinary member and non-member negatives. Its public-post response includes the expected comment. This removes the ReferenceError without widening authorization.

**071-class comment reader gate — fixed-unverified live; independently reviewed source/fixture.** Both GET and POST `/verses/posts/:postId/comments` call the common post reader after existing privacy/contact/self-Verse access and before fetching comments or creating an interaction. Unauthorized parent visibility/moderation answers 404; missing authority data fails closed. Existing author and permitted-reader behavior stays, including the custom-Verse owner's central authority. Own-comment edit/delete routes are untouched. Existing authentication, rate limit, schema and text-screening middleware remain registered. No Main comment route changes.

The exact handler suite covers held, removed, human review, pending, Only-me, predefined followers, custom-Verse owner-only/alias/archive and non-member denial; allowed public/member/author/Verse-owner controls; failed moderation lookup; and denied creates with zero interaction writes. Six additional independent tests exercise blocked authors, private-account denial, failed post-row lookup, failed moderation lookup, missing parent and comments-disabled behavior. Denials precede comment lookup and writes; all **6/6** pass. These are in-memory model/RPC fixtures executing the real handlers and reader helper, not live HTTP, database catalog or physical rendering proof. The server's negative-control report shows four new handler tests failing on ad09d856 and passing here; its hash matches.

## Exact-head CI

Read through the GitHub connector, bound to this full SHA, across both server refs: **13 successful jobs, 3 failed jobs, 2 configured skips**. **No other red job.** `ci.json` records job IDs, links, times, conclusions and focused failure excerpts.

| Job | Result |
|---|---|
| Backend Vitest, job 125256070902 / run 41439065546 | PASS: 273 files, 3958/3958; scheduler 2/2, heldPostReads 42/42, composerStagedMedia 42/42, cs6SendContract 4/4 |
| Security Node Suites; Embed Worker Proofs | PASS |
| Backend Syntax Gate; Protected Data Codec; Admin Control Plane, both refs | PASS |
| History Secret Scan; Tracked Source Secret Guardrail, both refs | PASS |
| Legal Artifact Integrity, job 125256070798 | Known server-only client-fold mismatch: exactly eight reviewed Android files |
| Frontend Lint And Build, jobs 125256070733 and 125256062518 | Known `POST_CREATED` bodyHash snapshot fold, `14969fcfa376221a` → `db683bd781e7c9ad` |
| Public Schema Exposure Gate, both refs | Configured skip; not a pass |

The three failures match the carried split-source pattern accepted under the coordinator's current note and #282/#283; no new exception is created here. No guard or assertion was weakened. The **combined assembly must pass every required job**. This source-only review does not certify the future assembled tree.

## Integrity and reproducibility

- **C:** all seven supplied artifact SHA-256 values match fetched Git blobs (`input-hashes.json`).
- **C:** 356/356 bindings match raw Git bytes composed with the eight already-reviewed Android blobs at `f147a603bdddcc5e4b3a200181e975c6bc0e6abc`. Only the `verseService.js` binding changed, to `17c2a9a018651b1b00cb69cd9c9bc103608033b70aace8f32e4cf45297efdb61`; all other manifest fields are identical, `activationAllowed=false` (`bindings.json`).
- **C:** contract `cs6-send-2026-11-02.10` documents the two response effects; no new client fields. Held-post fixture unchanged; Android retains its `f3a1ada4` pin.
- **C:** local focused run **89/89**: heldPostReads 42, composerStagedMedia 42, cs6SendContract 4, previous independent scheduler boundary 1. Additional independent comment tests **6/6**; their 42 inherited source cases are deliberately deselected with `-t`, already run in the focused suite.
- **D:** exact scheduler test **2/2** on local disposable PostgreSQL. No migration/SQL delta; earlier migration 28/29 proofs, sensitivity and rollback evidence carry from #1772.
- **C:** source delta and documentation pass whitespace checks. Deployment-disabled Vercel guards remain in all three site configs. No secret, environment or production action introduced.

Commands use the existing Node 22.23.3 runtime, cached dependencies and a source extraction under `.b6-builds/server-review-f33abfde/source`; fixture environment only, no `.env` loaded. No dependency install or application build. Focused command: `node node_modules/vitest/vitest.mjs run tests/heldPostReads.test.mjs tests/composerStagedMedia.test.mjs tests/cs6SendContract.test.mjs tests/imacSchedulerBoundary.test.mjs`. Scheduler runs its exact source test separately. The independent extension is retained as `reviewer-extension.txt`; append it to the source heldPostReads harness and select `Reviewer delta boundaries`. The 2027 probe sets only Date via Vitest fake timers, leaving ordinary timers active.

Two reviewer setup failures are retained, neither a product defect: the first extracted snapshot lacked `.github/workflows/backend-suites.yml`; adding that exact source file fixed its file-existence assertion. The first private-author probe used a top-level setting instead of the repository's `privacy.accountPrivate`; correcting the synthetic setting made the intended denial pass. No product byte or assertion was changed to resolve either.

## Remaining work

No blocking defect remains in this delta. PS-SEC-API-067 and prior out-of-scope observations carry. Product 072/comment behavior, 071/734/735/736/737 and earlier 732/070/069 still require the granted combined release and its live receipts. Accepted source/fixture client parity #1788 carries for assembly; **no standalone physical retry**. The 731 direct-focus and 733 room-keyboard checks move to the 2.2.3 iPhone release install after deploy. The existing client-only ZIP is not a release artifact.

Next: Android incorporates this server head once without changing its fixture pin; server assembles the reviewed combined source with fully green required CI and a release proposal under the coordinator's schedule. Production and both phones remain separate owner-granted stages. No seal or owner-acceptance claim.

**Evidence labels:** C source/fixture/CI; D disposable PostgreSQL; P2/I no new physical evidence; O no owner acceptance. Criteria: ASVS 5.0.0 L2 authorization; PLATFORM-SWEEP r3 C6 CI gate and owner #286. **Skills used: none**; GitHub connector read-only. **MAIN UI TOUCHED: none.** Only iMac reports/evidence/context changed; five inherited untracked entries preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-f33abfde.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-f33abfde/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

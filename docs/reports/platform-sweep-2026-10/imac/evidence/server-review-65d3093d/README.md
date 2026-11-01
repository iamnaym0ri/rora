# Review evidence — exact 65d3093d

Source:65d3093d641aa268ab91f2d24ea5395cd7b51c93; base:bd51af75259bda440e1f469b8e3637b13f1587bf.
See ../../server-review-65d3093d.md for requestsA-D and accepted subsets.

- input-verification.json: supplied artifacts independently hashed.
- source-integrity.json: eight changed legal bindings, activation=false,
  three Vercel guards at source and ownHEAD, exact migration hashes.
- focused-tests.log: six candidate Vitest suites,70/70.
- node-tests.log: candidate subjectMediaReview24/24 and pushDispatch32/32.
- channel-hub-profile.log: candidate profile save32/32.
- age-signals-pgproof.log / missing-jobs-pgproof.log:9/9 and7/7 on local
  disposable PostgreSQL18.4; candidate SQL/proof scripts unchanged.
- reviewer-age-signup.log:7sequence/correlation and2signup reproductions.
- reviewer-push.log:stale-zone failure and the already-disclosed restricted
  dispatch gap. PASS in reviewer logs means unsafe behavior was reproduced.
- verification-results.json: machine-readable scope/results and evidence hashes.

Reproduce by archiving the exact commit's backend-logic, shared and portal
folders into an isolated local tree with its dependencies available. Never
copy production .env files. All signals/accounts/providers in reviewer tests
are mocks, no account30/28 operations. Use a loopback unreachable Supabase URL
and a non-secret fixture-only key. Copy reviewerAgePersistence.test.mjs,
reviewerSignupFailure.test.mjs and reviewerPushGaps.mjs into that tree's
backend-logic/tests (relative imports refer to the exact candidate). Run the
first two with Vitest and the last with node --test. Shared test boundary
helpers are taken from that candidate's tests; real services/handlers execute.
No mutation of the managed product files is needed.

For disposable DB evidence, pgproof-local.mjs accepts the absolute candidate
backend-logic path and ageSignalsTimeZone or missingMediaJobs as arguments.
Run with node --experimental-test-module-mocks. It replaces only
startDisposablePostgres with a loopback embedded PostgreSQL process, starts a
new temporary cluster per proof, and stops/removes it in finally. Candidate
SQL and test assertions are unchanged. This is no claim about production
runtime permissions or a PostgreSQL17 independent rerun.

The under16 dispatch reproduction is carried as the author's already-open
part2b work, not an extra newly introduced finding. The stale-zone fixture
calls the actual writer and dispatcher; the registration catch/skip behavior
is source-reviewed, not exercised as a full HTTP registration request.

Skills:none. MAIN UI TOUCHED:none.

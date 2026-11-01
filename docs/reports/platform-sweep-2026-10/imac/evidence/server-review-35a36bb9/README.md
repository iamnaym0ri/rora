# Review evidence — 35a36bb9

Exact server-source35a36bb9,delta7d5d944b. See ../../server-review-35a36bb9.md.
Evidence labels: C/source,I/fixture,D/disposable. No production,phone or provider
calls. Three reviewer defect tests intentionally assert the defect; a passing
reproduction is NOT a passing product acceptance test.

Run from an archive of the exact candidate backend with its existing dependencies,
copying reviewer files into tests/. Set DOTENV_CONFIG_PATH to a nonexistent file,
SUPABASE_URL=http://127.0.0.1:9 and a synthetic SUPABASE_SERVICE_ROLE_KEY value.
No real env file. Node22.23.3.

- node --test tests/reviewerPushRenewal.mjs:1/1 defect reproduction.
- node node_modules/vitest/vitest.mjs run tests/reviewerUploadStatus.test.mjs:2/2 defects.
- node --import ./tests/reviewer-keepalive.mjs --test tests/pushRegistration.test.mjs:
  49/49 after the initial unref-timeout cancellation. Copy test-keepalive.mjs to
  that reviewer name. Product and candidate tests unchanged.
- Candidate Vitest10files135checks: ageSignalService,signupBirthday,
  signupAgeHoldRecovery,signupAgeHoldLegalRecovery,storeRevocationsRoute,
  legalAuthBoundary,minorSignalsContracts,birthdayCompletion,birthdayLock,
  showcaseUploadStatus (each tests/<name>.test.mjs).
- Candidate Node5files135uniquechecks:pushDispatch,pushNotificationsV2,
  pushRegistration,pushAccountBoundaries,pushCurrentEligibility.
- node --experimental-test-module-mocks pgproof-local.mjs <candidate-backend>
  ageSignalSequences (11/11) or reviewerAgeRaces (2/2).
  Set PROOF_RECEIPT to a local output path. Adapter starts a private loopback
  PostgreSQL18.4 cluster, uses candidate pgRestSubset and service_role, then
  stops/removes it. Not Docker17 or a real PostgREST claim. Prior reviewer
  fixture changed only final protection expectations/names and receipt metadata.

Candidate source remains byte-identical: snapshot-integrity.json. Test logs use
synthetic fixture inputs only. legal-binding-check.json compares source35a36bb9
with Androidad5b1884, not newer client changes. It does not activate legal release.
verification.json separates acceptance checks from three outstanding defects.

The two candidate Node .txt files retain TAP outcomes and cancellation diagnostics;
routine fixture logger output is omitted. Full originals remain in the local
review snapshot (node-final.log and node-keepalive.log).

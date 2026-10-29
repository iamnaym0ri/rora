# Exact-source review evidence

Source bd51af75259bda440e1f469b8e3637b13f1587bf; delta from fa6070fd.
See ../../server-review-bd51af75.md for the verdict and limits.

- input-verification.json: fetched source and both supplied artifact hashes.
- legal-migration-verification.json: 12 exact changed binding hashes; unchanged
  activation fields; three deployment guards; migration06 executable SQL equal
  to the prior independently proved source (only sensitivity comments added).
- focused-tests.log: 8 candidate Vitest files, 161/161.
- media-tests.log: candidate node:test media suite, 18/18.
- profile-boundaries.test.mjs and recovery-boundaries.test.mjs: exact candidate
  fixture setup with imports redirected to the pinned snapshot, plus three
  reviewer reproductions. Run only the reviewer-prefixed cases with
  review.vitest.config.mjs. reviewer-vitest.log: 3/3, 11 inherited cases skipped.
- media-boundaries.test.mjs: exact candidate fixture setup plus two media race
  reproductions. Run with Node22 --experimental-test-module-mocks --test
  --test-name-pattern='reviewer:'. reviewer-media.log: 2/2. Byte strings and
  mocked case metadata only; no sexual imagery or external case/report.
- channel-profile-boundary.mjs: candidate channelHubProfileSave.mjs setup,
  actual save service, in-memory compare-and-set, isolated compatibility/media
  doubles, operator canary only. reviewer-channel-profile.log: one accepted
  canary write. It runs with Node22 --experimental-test-module-mocks.
- age-contract-check.json: direct storeAgeSignalSchema.safeParse of a synthetic
  shared16–17 signal, then that signal plus installId; true then false. This
  tests the strict wire schema, not live age enforcement.
- verification-results.json: counts, proposed canonical states, harness setup
  corrections and no-phone/no-production limits.

The pinned snapshot is under
.b6-builds/platform-sweep-review-bd51af75/source/backend-logic. Existing local
dependencies were reused; none installed. Loopback SUPABASE_URL and synthetic
fixture-only initialization key were used; no environment file was read.
Reviewer fixture absolute imports are specific to this checkout and may be
rebased to the same exact source snapshot elsewhere. No candidate file changed.

These six successful reviewer reproductions establish defects; they are not
six product passes. SQL proofs carry by executable identity; no production SQL
or historical suite was rerun. No new migration was authored.

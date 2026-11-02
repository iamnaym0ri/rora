# Reviewer evidence on 79172fd4

Source: 79172fd4c37003c61d6a5a75ef8f09c28481602f; baseline5872dd53.
All files are synthetic source/fixture/disposable-database/CI evidence.
No phone or production evidence is claimed. Logs have trailing blank lines
trimmed; CI excerpts also remove ANSI colour escapes.

- focused-tests.txt: original candidate service24 + handler76 fixtures.
- pgproof.txt: exact candidate15 SQL steps, PostgreSQL18.4 startup adapter.
- reviewer-publication-read.txt: real handler/gate/read filter with eligible
  viewer and storage/policy/state fixture boundaries; expected hidden parent
  fails, clean-file control passes. reviewer-publication.txt is the earlier
  gate-only reproduction. reviewer-publication-cases.txt is that initial case.
- reviewer-rollback.txt: expected no queued erasure fails on exact rollback;
  locks/claim/control steps remain. No real storage worker runs.
- artifacts-and-bindings.txt: six source artifact digests and351 virtual hashes.
- ci-summary.json and ci-excerpts.txt: GitHub exact-head jobs, no reruns.

Reproduce only in an isolated checkout of the candidate with backend dependencies:
copy tests/publicationGateEdits.test.mjs to tests/reviewerReaderPublication.test.mjs,
then apply reviewer-publication.patch to the copied file with patch. Run
vitest run tests/reviewerReaderPublication.test.mjs -t REVIEWER. Likewise copy
readerWorkFileStages.pgproof.mjs to reviewerReaderRollback.pgproof.mjs and apply
reviewer-rollback.patch. The original SQL runner uses disposable Docker PG17.
On this Mac, pgproof-local.mjs replaces only startDisposablePostgres with an
owned loopback PG18.4 cluster; call with --experimental-test-module-mocks,
absolute backend source directory, and readerWorkFileStages or reviewerReaderRollback.
The adapter stops and removes its cluster in finally; it never reads .env.

The failing reviewer assertions are findings, not test infrastructure failures.

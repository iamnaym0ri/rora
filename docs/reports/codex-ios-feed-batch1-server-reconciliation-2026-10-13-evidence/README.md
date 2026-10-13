# Evidence — final server reconciliation

- `source-receipt.json`: final B, observed Android head, exact changed blobs and final contract delta.
- `source-verification.json`: complete exported backend/shared blob verification and unchanged Saved consumer IDs.
- `server-contract-ad5159af.md`: byte-identical final server contract, blob `ce326830816998da9632972a284140fdf0fcd3b9`.
- `reader-saved-run.json`, `reader-saved-independent.txt`: independent final 14/14 execution.
- `initial-reader-saved-run.json`, `initial-reader-saved-independent.txt`: reviewer snapshot dependency failure before test collection; retained and not attributed to product code.
- `block-network.mjs`: test-process fetch/TCP guard; all data boundaries are mocked.
- `preserved-review-evidence.json`: hashes of the 21 unchanged prior report/evidence files, with the three desired failing assertions retained.
- `publication-receipt.json`: local/remote publication identity and owner-folder copy receipt; local delivery metadata, excluded from its own Git commit.

The narrow command is `node node_modules/vitest/vitest.mjs run tests/feedBatch1ReaderSaved.test.mjs --maxWorkers=1`, from `/Users/josh/Projects/rora-ios-feed1-server-ad5159-snapshot/backend-logic`, with Node 22.23.3 on PATH and `NODE_OPTIONS=--import=<this-directory>/block-network.mjs`. The recorded execution used an environment allowlist and no real credentials. Snapshot dependencies are symlinked to the existing local installation; they are not part of this archive. This snapshot is not an assembled phone source.

Previous tests remain at `../codex-ios-feed-batch1-exact-review-2026-10-13-evidence/`. Their run results are carried, not rerun in this server reconciliation. Corrected client source is still pending.

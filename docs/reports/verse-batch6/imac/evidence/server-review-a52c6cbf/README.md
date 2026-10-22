# Independent re-review evidence

Reviewed source `a52c6cbf147ea9d5ea0eaeb9aab1c9db41107866`, delta from `a8c3ee5a71935a628f619ef08967517e3d52c70c`. [Report](../../server-review-a52c6cbf.md). C/I only; no device/build/install/deployment or production writes.

Exact archive snapshots live under the managed checkout's ignored/untracked `.b6-builds/server-review-a52c6cbf` and `…-combined`. Backend dependencies are the unchanged lock from the previous review, linked rather than reinstalled. Node22.23.3. Tests use nonexistent dotenv paths, `.invalid` URLs and synthetic credentials, never an operator environment. All provider/storage mutations are process-local doubles.

## Reproduce

1. Archive exact a52c6cbf into a clean scratch directory. Make its root and `backend-logic/node_modules` resolve the locked backend dependencies. Keep the archive's tracked files untouched. No `.env` is needed.
2. `python3 make-review-probes.py REVIEW_ROOT`. This reads the exact server's handler fixture and the prior review's generators in the sibling `server-review-a8c3ee5a` evidence folder, then writes only `REVIEW_ROOT/review-probes/`.
3. From REVIEW_ROOT, with Node22 on PATH and `DOTENV_CONFIG_PATH=/nonexistent/b6-review.env`, run:
   `backend-logic/node_modules/.bin/vitest run --root . review-probes/reader-review.test.mjs review-probes/reports-review.test.mjs review-probes/setup-review.test.mjs`.

`independent-probes.txt`: 31/31. The generator keeps the20 server replay scenarios and adds11 independent checks: original model pause, original moderation-read failure, receipt expiry/deleted result, header/alias, three permanent-media-error reproductions, original report-read failure, original report-overlap without/with index model, original setup200-row case. **SR6-06 tests assert the observed defect; no-index overlap asserts the honest remaining limit. Passing those assertions does not mean fixed.** Actual `stageMediaUpload` and image-byte validation run in the media probes; only registry/provider calls are doubled. The insertion trigger in memory models the receipt/index constraint and is not PostgreSQL proof.

## Other checks

- `head-b6-tests.txt`: exact head suites `verseB6ReaderCreateReplay`, `verseB6ReaderSetupWiring`, `verseB6CommandPanelOps`, `verseB6ColdEntryIdentity`,75/75. Invoke Vitest with `--root backend-logic` and the four exact file paths from REVIEW_ROOT.
- `staged-upload-tests.txt`: `node tests/stagedMediaUpload.test.mjs` from backend-logic,4/4.
- `head-regression-tests.txt`: Vitest `mainBatch4FirstGeneration`, `mainBatch5ShareAccess`, `publicationGateEdits`, `readerDiscussionProjectionContract`,98/98. Set `DOTENV_CONFIG_PATH=/nonexistent/b6-review.env`, `SUPABASE_URL=https://b6-review.invalid`, `SUPABASE_SERVICE_ROLE_KEY=b6-review-not-real`, `GOOGLE_VISION_API_KEY=b6-review-fake`; these are isolated fixture values. Prior baseline98/98 is carried from the sibling evidence folder.
- `combined-command-panel.txt`: disposable archive composition of exact a52c6cbf backend/shared plus `3f124096e7328945c68c3eb247a4b269b071f8b1:rora-frontend`; `npm run test:command-panel-phase2` exits0, isolation pass/18operations/9568freeze. No regeneration, authored product change, web build or install.
- `legal.txt`: `node scripts/checkLegalRelease.mjs` from REVIEW_ROOT; expected exit1 with exactly4 inherited readiness flags and no binding mismatch.
- `local-pg-prerequisite.txt`: exact `node tests/verseB6Sr6Boundaries.pgproof.mjs` cannot start because Docker is absent. ENOENT precedes container/network creation. The server's immutable18-cell PostgreSQL receipt and SQL source were independently read/hashed; they were **not executed on this iMac**. No live database substituted.
- `source-verification.json`: full commit/tree identities, unchanged helper/functions, inspected artifact hashes, snapshot comparison.4101/4102 tracked product files are blob-exact; only Android `gradlew.bat` is archive-normalized CRLF (content equal after newline normalization), unused in this backend review. All backend/shared bytes exact. No product source was edited.

Only surplus terminal blank lines were trimmed from logs. Initial harness invocation errors are retained: `probes-initial-filter-error.txt` (a directory-name filter also selected an old B5 documentation fixture), `legal-initial-path-error.txt` (root script invoked from backend directory), `regression-initial-env-error.txt` (one test needs explicit inert Supabase variables). Corrected commands pass as recorded above; these are not product failures.

`SHA256SUMS.txt` covers all files in this folder except itself. No private phone state, real credential, production payload or environment file is included.

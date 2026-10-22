# Independent review evidence

Source: `a8c3ee5a71935a628f619ef08967517e3d52c70c`, base `dec33f2181d378b97cae4d62e7281a672d27692d`. Report: [server review](../../server-review-a8c3ee5a.md).

This folder contains C/I evidence only. No device, build, install, deployment or production mutation. All mutation fixtures use isolated memory tables, dummy `.invalid` URLs and a nonexistent dotenv path. `npm ci --ignore-scripts --no-audit --no-fund` installed the unchanged locked backend dependencies in the new head review checkout. Base uses those identical dependencies through a symlink. No tracked product file in either checkout was modified.

## Reproduce the independent findings

1. Fetch and create a clean checkout of the exact reviewed commit. Install its locked backend dependencies without package lifecycle scripts. Make the repository-root `node_modules` resolve those backend dependencies (a symlink is sufficient for these fixtures).
2. Run `python3 make-replay-probes.py REVIEW_CHECKOUT` and `python3 make-setup-probe.py REVIEW_CHECKOUT`. These read the exact server fixture files and materialize new tests only under `REVIEW_CHECKOUT/review-probes/`. They never edit the upstream tests or product files.
3. Copy `moderation-boundaries.test.mjs` unchanged into that same `review-probes/` directory.
4. From the review checkout, run `backend-logic/node_modules/.bin/vitest run --root . review-probes/reader-boundaries.test.mjs review-probes/moderation-boundaries.test.mjs review-probes/setup-boundary.test.mjs` with Node22 and an inert test environment.

**These probes assert the observed defects. Passing means the defect was reproduced.** The replay generator retains all eight original handler checks and adds four scenarios. Report probes add two scenarios; the setup probe adds one. They use real handlers/services with isolated storage/provider doubles; they do not claim database transaction or physical-phone proof.

- `reviewer-replay-probes.txt`: original8 + overlap, reference loss, approved hold, failed canonical moderation read; 12/12.
- `reviewer-moderation-probes.txt`: failed duplicate read and overlapping lookups; 2/2.
- `reviewer-setup-probe.txt`: valid work behind 200 archived rows; 1/1.

## Existing checks and comparison

`run-contract-comparison.py MANAGED_ROOT` reproduces the 26 bounded contract scripts and legal checks in `.b6-builds/server-review-dec33f21` and `.b6-builds/server-review-a8c3ee5a`. `contract-comparison.json` contains each exit code and test summary. Individual `base-*.txt`/`head-*.txt` files preserve output, including inherited failures; only surplus terminal blank lines are removed from logs. No migration or live database suite was invoked.

- `head-b6-tests.txt`: four new B6 Vitest suites, 51/51.
- `base-regression-tests.txt` and `head-regression-tests.txt`: `mainBatch4FirstGeneration`, `mainBatch5ShareAccess`, `publicationGateEdits`, `readerDiscussionProjectionContract`, 98/98 each.
- `head-avatar-tests.txt`: `feedBatch2NativeAvatar`, 36/36.
- `combined-command-panel.txt`: a disposable archive composition of exact server `backend-logic` + `shared` and exact Android `f08d42f75c8e4ba4ed58f2f20406c5d7324df7b5:rora-frontend`. `npm run test:command-panel-phase2` exits0, operations18/18, freeze9526/9526. This composition was not a build, install, authored client change or release candidate.
- `source-verification.json`: immutable commits/trees, four supplied artifact hashes, absence of SQL/product-territory drift, unchanged dependency lock and false legal activation flag.

The legal check intentionally exits1 with the same four inherited readiness issues. The server branch's base client intentionally yields the mirror EXIT_VERSE freeze mismatch; the exact combination resolves it. Other inherited failures are named in the report, not hidden.

`SHA256SUMS.txt` hashes this folder's files, excluding itself. Scripts refer to local review checkouts deliberately; no private owner content or credentials are in this evidence.

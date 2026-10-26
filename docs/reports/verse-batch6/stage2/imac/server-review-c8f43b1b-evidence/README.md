# c8f43b1b review evidence

Source `c8f43b1b551bdd80c6b09b3517fc4e2d2031f33b`, base `ee289ddcd7b880909931f262bf6bf01fd7dfef6e`. See [report](../server-review-c8f43b1b.md). These are isolated source/fixture/SQL checks; no device, production or live database evidence.

- `inputs.json`: five validated artifact hashes; backend dependency manifests matched the existing isolated dependency install before reuse.
- `source-boundaries.json`: protected-domain equality, unchanged legal guard, no runtime reference to the upsert helper.
- `analytics-focused.txt`: only the six supplied analytics tests ran; 97 unrelated tests skipped.
- `analytics-matrix-addition.mjs`: append to **c8f43b1b's** `backend-logic/tests/verseB6S2Governance.test.mjs`, saving as `tests/imac-analytics-matrix.test.mjs` in isolated current and base source extractions. The same harness is used on both product trees. Auth, rate limiter and database are the supplied test doubles; HTTP routes, role validation and authority are real. All data are synthetic.
- `matrix-{commit}.json` / `.txt`: final measured matrix and run logs. Run from each isolated backend with `IMAC_MATRIX_OUT` pointing to its absolute JSON output path:

  ```sh
  node node_modules/vitest/vitest.mjs run tests/imac-analytics-matrix.test.mjs -t 'IMAC analytics' --reporter=verbose
  ```

  `compare-matrices.py` verifies exact row identity, built-in equality, only intended custom changes, refusal codes and unchanged report-queue outcomes. It writes `matrix-comparison.json` (246 rows and 738 HTTP reads per source). Earlier 189-row matrices passed; expansion added the actual `inactive` membership state. No skipped test is counted as passing.
- **Retained failed attempts:** `matrix-c8f43b1b-attempt1-failed.txt` is the first expanded current-source run: unexpected 401, stopped before the case was captured. It remains **unexplained**. Instrumentation was changed to save all rows before checking unexpected statuses; the serial rerun passed without changing product source. `matrix-wrong-cwd.txt` is a separate runner error (wrong working directory, module not found before any test ran). Neither failure is renamed PASS.
- `upsert.probe.mjs` / `.json` / `.txt`: six independent checks of the changed test helper on existing PGlite 0.5.11, PostgreSQL 18.6 WASM in memory. Run with `node upsert.probe.mjs <exact source root> <existing isolated PGlite install root> <absolute result.json>`. No new dependency installation, sockets, schema migration or production configuration. This is not the server's Docker PostgreSQL 17 proof.
- `source-works-register-rows.txt`: exact 37 SW rows from Android `4c74528c`. The report maps the write entries to their actual evidence and identifies SR-C8F-01; historical test pass counts remain intact.
- `SHA256SUMS`: directory hashes excluding itself. Only trailing blank lines in runner logs are normalized.

The supplied new panel/resource PostgreSQL proofs were reviewed in source and against their retained receipts, not rerun. Full unchanged historical suites were not repeated.

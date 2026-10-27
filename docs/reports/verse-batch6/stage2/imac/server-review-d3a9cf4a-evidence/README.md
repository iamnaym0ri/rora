# Evidence: d3a9cf4a delta review

Source `d3a9cf4afc92ea7391dbd2df062e7f040c65a0d8`; base `c8f43b1b551bdd80c6b09b3517fc4e2d2031f33b`. Exact-source archive under `.b6-builds/server-review-d3a9cf4a`. Reused existing dependencies; no dependency installation or app build. Frozen-client check used backend d3a9cf4a and frontend `0973c1d855dd249f2f4f7393b2f94fee5dd71f02` in `.b6-builds/freeze-review-d3a9cf4a-0973c1d8`.

Node: `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`. Run test commands from each snapshot's `backend-logic` directory. No `.env` copied; fixtures point to invalid/synthetic service origins. Disposable SQL proofs use local embedded PostgreSQL 18.4; their engines shut down after each run.

| Artifact | Reproduction and actual result |
|---|---|
| `inputs.json`, `source-checks.json` | Five supplied SHA256 match; four changed legal bindings match; activation false; exactly one frozen JSON path; no SQL/client files in reviewed delta; kit manifest 123/123. |
| `focused-suites.txt` | `node node_modules/vitest/vitest.mjs run tests/verseB6S2Governance.test.mjs tests/verseB6ChannelHistoryAndGrants.test.mjs tests/verseB6CommandPanelOps.test.mjs --reporter=verbose`: 114+54 pass; ops failed import because the initial archive lacked frontend source. This failure remains in the log. |
| `ops.txt` | After extracting exact d3a9cf4a frontend source, run ops alone: 23/23. No product edit. |
| `original-repros.txt`, `original-measurements.json`, `original-authority.json` | Append the prior `server-review-ee289ddc-evidence/governance-boundaries-addition.mjs` and `resolve-only-addition.mjs` to the exact governance harness as `tests/imac-original-repros.test.mjs`. Run with `-t 'IMAC (delayed\|resolve-only role keeps\|resource replay)'`: 4/4, 119 skipped. Set `IMAC_PROBE_OUT` and `IMAC_AUTHORITY_OUT` to JSON output paths. Old failed receipts stay in that earlier evidence folder. |
| `delta-boundaries-addition.mjs`, `delta-boundaries.txt`, `delta-measurements.json` | Append addition to exact governance harness as `tests/imac-delta-boundaries.test.mjs`; run `node node_modules/vitest/vitest.mjs run tests/imac-delta-boundaries.test.mjs -t 'IMAC DELTA' --reporter=verbose`, with `IMAC_DELTA_OUT` set: **4/8**, four failures; 114 unrelated skipped. Real HTTP routes over synthetic tables. |
| `history-race-pg.probe.mjs`, `history-race-pg.txt/json` | Copy probe into source `backend-logic/tests/imac-history-race-pg.mjs`, run with Node and `IMAC_PG_OUT`: **0/2**. Real service/SQL, two separate PG connections, fixture history-insert failure from a PostgreSQL exception. This is not an HTTP authority proof. |
| `history-race-base-pg.txt/json` | Same SQL probe on exact c8f43b1b: **0/2**, establishing inherited defects. Only these two delta-relevant negatives run on the base. |
| `admin-config-pg.txt` | `DOTENV_CONFIG_PATH=/nonexistent/imac-disposable.env node tests/verseB6S2AdminConfigRoutePgProof.mjs`: **13/13**, embedded PG18.4. Real route handler with synthetic request, SQL adapter and canonical Config Core chain; not full HTTP middleware. |
| `outlet-pg.txt` | `DOTENV_CONFIG_PATH=/nonexistent/imac-disposable.env node tests/serviceBindingOutletPgProof.mjs`: **17/17**, embedded PG18.4. Function-level lifecycle including successful pause/resume fresh reads. |
| `freeze-0973c1d8.txt` | On the exact server/client composition, `node tests/commandPanelFreeze.contract.mjs`: **9603/9603**. No regeneration. |

One preliminary `vitest --version` command was launched at the repository root and failed `MODULE_NOT_FOUND` before tests; corrected by running from the snapshot backend. The missing frontend collection failure above is separately retained. No historical failure is renamed PASS. Whole backend and other server PG17 receipts are attributed in the report and were not rerun here.

All rows/user IDs and payloads in probe output are synthetic. No real moderation, grant withdrawal, resource mutation, phone action or production access. SHA256SUMS covers this evidence folder except itself.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-d3a9cf4a-evidence/

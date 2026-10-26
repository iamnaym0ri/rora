# Reproduction and evidence levels

Source: server `7f8e1121d28490f77ad441bb15dcae9ee9153d5c`, reviewed against `174f0b6a3b2d4ec0e696ac98736472eac7d8b261`; client `aa9a7b8aedfb82dc80b20d48319fed6275672df6`. All results here are C/I, never phone evidence.

The isolated snapshots at `/Users/josh/Projects/rora-main-b4/.b6-builds/server-review-7f8e1121/` contain exact archived source. `combined` has aa9a7b8a's frontend and shared files with the reviewed server backend. `baseline-client` substitutes `be8ec9bf4de71ce2c5e3f7ef3ccbc9c416255dc1` frontend. Both include the archived frontend package.json. No `.env` was copied. Existing dependencies were referenced, not installed. The initial root dependency link lacked Supabase; the corrected link points to the existing `server-review-a8c3ee5a/backend-logic/node_modules`.

Node: `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node` (v22.23.3). Local test environment: `NODE_ENV=test`, Supabase origin `http://127.0.0.1:9`, synthetic fixture credential. No production service or account used.

From the combined backend, invoke Node on each separately:

- `tests/commandPanelFreezeScanner.contract.mjs`: 12/12.
- `tests/commandPanelOperationsIsolation.mjs`: 17 clean.
- `tests/commandPanelOperationsContract.mjs`: 18/18.
- `tests/commandPanelFreeze.contract.mjs`: 9813/9813.
- `tests/commandPanelExecution.contract.mjs`: 146/150; exit 1 retained.
- `tests/commandPanelPhase4.contract.mjs`: official invocation aborts at storedBytes; exit 1 retained in `commandPanelPhase4.actual.log`. The initial missing-package error is separate in `commandPanelPhase4.contract.mjs.log`.
- `tests/commandPanelPhase6.contract.mjs`: 38/39; exit 1 retained.

`focused-results.json` records the initial batch, including the environment failure, and is not rewritten by the later diagnostic run.

Phase 4's diagnostic log was produced from an isolated temporary copy of the same script: wrap `fn()` / `await fn()` in try/catch, print the assertion's label and first message line, then continue; every original assertion is retained. There are **17 PASS lines and 1 FAIL line**. Its inherited footer counts only completed successes and misleadingly says 17/17: **this log is 17/18, not a passing contract**. The temporary file was removed. The official abort log remains the official verdict.

Pure freeze derivation: import `buildAll` from each snapshot's `backend-logic/tests/commandPanelFreeze/regenerate.mjs` and serialize its returned object to `.b6-builds/server-review-7f8e1121/{combined,baseline-client}-derived.json`. Do **not** invoke the regeneration entrypoint or write any frozen file. `buildAll` is the same pure function called by the freeze contract.

From repository root:

```
python3 docs/reports/verse-batch6/stage2/imac/server-review-7f8e1121-evidence/reconcile-proof.py
python3 docs/reports/verse-batch6/stage2/imac/server-review-7f8e1121-evidence/reconcile-strict-value-equality.py
```

The second command must fail: one scanner-class array contains CP-04-only additions (SR-FREEZE04-MIX-01). The first preserves that qualification while verifying exact reconciliation, all 164 classified paths, unchanged line metadata and three untouched snapshot files. Neither writes the freeze. `reconcile-proof.json` includes the full 14-versus-16 request arrays.

```
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node docs/reports/verse-batch6/stage2/imac/server-review-7f8e1121-evidence/delta-probes.mjs .b6-builds/server-review-7f8e1121/combined
```

13/13 pure probes. The execution predicate is extracted verbatim from the reviewed contract; mutations exist only in memory. No product/source snapshot file is edited.

`input-hashes.json` verifies the seven handoff artifacts. `changed-files.txt` binds the scope; read the exact source diff with `git diff 174f0b6a 7f8e1121 -- backend-logic/tests`. Design-kit manifest: `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`, 123/123 exact. No kit hooks/launchers ran.

No build/install/device, database/migration, production read, environment change or deployment occurred. Whole backend and unchanged authority suites are supplied/carried evidence, not repeated here.

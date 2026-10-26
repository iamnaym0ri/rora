# Independent evidence for server 8952c651

See `../server-review-8952c651.md` for the verdict and limits. All paths below are relative to the managed repository unless stated otherwise. No phone or production evidence is claimed.

Source snapshots under `.b6-builds/server-review-8952c651/`:

- `combined`: backend/shared at `8952c651ebfa1cb74326304c8f929cf4f1ac2646`, client at `b396a8ab60fe6fcd03a7ec69ff8b847114a2ba01`.
- `base`: backend/shared at `7f8e1121d28490f77ad441bb15dcae9ee9153d5c`, same client; current panel proof copied as `tests/imac-current-panel-proof.mjs`.
- `space checkout`: isolated copy of combined. Exact scanner left intact; the proposed two-line correction is a separate `tests/imac-proposed-portable-scanner.mjs`.
- `crlf`: isolated combined snapshot with 1,372 frontend text files converted to CRLF.

`input-hashes.json` verifies all nine supplied artifacts. `boundary-hashes.json` records the legal-only binding delta, actual model hash, unchanged frozen files, migration and rollback hashes. `changed-files.txt` is the exact delta inventory. `source-contract-imports.json` confirms the three source-contract changes contain only file-URL imports; assertions and other source are identical. `kit-verification.txt` records all 123 checked design-kit entries.

Node used: `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node` (22.23.3). From the snapshot's `backend-logic`, run that node binary with these script arguments:

```text
tests/commandPanelFreezeScanner.contract.mjs
tests/commandPanelOperationsIsolation.mjs
tests/commandPanelOperationsContract.mjs
tests/commandPanelFreeze.contract.mjs
tests/commandPanelPhase6.contract.mjs
node_modules/vitest/vitest.mjs run tests/verseB6S2Governance.test.mjs
--loader ./tests/helpers/imac-pg-loader.mjs tests/verseCustomRoleIdentityPgProof.mjs
--loader ./tests/helpers/imac-pg-loader.mjs tests/verseB6S2CommandPanelWritesPgProof.mjs
```

The last panel command in `base` instead runs `tests/imac-current-panel-proof.mjs`. Both PostgreSQL runs use `TZ=America/Chicago` and `PROOF_SESSION_TZ=America/Chicago`. Test environment sets `NODE_ENV=test`, a nonexistent `DOTENV_CONFIG_PATH`, and fixture-only Supabase URL/key pointing to loopback port 9; no production `.env` is copied. The proof's adapter handles database calls locally. Existing dependencies are linked into the new isolated snapshots; no install occurs.

The retained `imac-pg-loader.mjs` redirects only the disposable-Postgres helper import to `imac-embedded-pg.mjs`, copied into each snapshot's `tests/helpers`. This uses embedded PostgreSQL 18.4 on 127.0.0.1 with a temporary cluster and fixture credentials, rather than the server's Docker PostgreSQL 17. SQL, route/model code and assertions remain unchanged. The engine is stopped after each completed proof, including the failing base negative control.

Initial engine attempts failed on a missing local `libicudata.77.dylib` dependency. Their raw logs and `pg-test-runs.json` are retained. The corrected attempts reuse the existing working `.b6-builds/release-9a2ca7cc/backend-logic/node_modules` dependency tree by symlinking from the new snapshots; that older tree is not modified. `pg-corrected-runs.json` records exits 0, 0, 1 respectively for current identity, current panel, and base panel. Base exit 1 means the expected R7/R8 failures, not a passing suite.

Portability evidence:

```text
# Exact standalone scanner from space checkout/backend-logic (fails ENOENT):
node tests/commandPanelFreezeScanner.contract.mjs
# Scratch proposal in that same directory (21/21):
node tests/imac-proposed-portable-scanner.mjs
# Pure cross-platform probe; pass the exact source scanner as argv[2]:
node portability-probe.mjs <combined/backend-logic/tests/commandPanelFreezeScanner.contract.mjs>
```

Use the full Node path above in this host's shell. The proposed file adds the `fileURLToPath` import from `node:url` and replaces only `nodePath.dirname(new URL(import.meta.url).pathname)` with `nodePath.dirname(fileURLToPath(import.meta.url))`. No proposal is committed in backend territory. The cross-platform probe uses Node's win32 path implementation and file-URL conversion; it is not a Windows-host execution. `freeze-crlf.txt` is the exact freeze command run in the CRLF snapshot.

Raw failure logs are preserved. Success logs are independent local executions; supplied server broad-suite results remain attributed in the report and were not rerun. No baseline failure or environment failure is relabeled PASS.

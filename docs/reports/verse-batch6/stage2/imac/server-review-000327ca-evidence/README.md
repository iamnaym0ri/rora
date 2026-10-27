# Independent evidence: server 000327ca

Verdict and qualifications: `../server-review-000327ca.md`.

Sources were fetched from origin. `input-hashes.json` checks all nine #905 artifact hashes. `boundary-checks.json` records the exact legal-only binding change, false activation, no migration/frozen changes and the publication document delta. The baseline is 8952c651; final source is 000327ca7723fc848729078531b5e8db14fc0867. The source-only consumer checks use android 3c2f9194. No phone/build artifacts are made.

Archived snapshots are under the managed worktree's untracked `.b6-builds/`:

- `server review 000327ca`: exact backend/shared at 000327ca and client source at 3c2f9194.
- `server review 000327ca before`: backend/shared at 8952c651, with only the current pack/readiness/panel tests and current wire fixtures copied in for negative controls.

The spaces in these real directory names are intentional. Existing dependencies are linked from `.b6-builds/release-9a2ca7cc/backend-logic/node_modules`; no package installation occurred. No `.env` is copied. The runner uses Node 22.23.3 at `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`, nonexistent dotenv path, loopback Supabase fixture URL and explicitly synthetic credentials. Fixture regeneration is off.

From the repository root:

```text
python3 docs/reports/verse-batch6/stage2/imac/server-review-000327ca-evidence/run-review.py contracts
python3 docs/reports/verse-batch6/stage2/imac/server-review-000327ca-evidence/run-review.py pg
python3 docs/reports/verse-batch6/stage2/imac/server-review-000327ca-evidence/prepare-repeat-probe.py
```

The generator writes only `tests/imac-repeat-proof.mjs` in the current scratch snapshot. Run it with the same node/environment as the runner:

```text
node --loader ./tests/helpers/imac-pg-loader.mjs tests/imac-repeat-proof.mjs
```

Use the full Node path above. The repeat log is 88/88, which includes the original 83 checks and five new full-state/xmin assertions. No product file or original proof assertion changes.

The `imac-pg-loader.mjs` and `imac-embedded-pg.mjs` copies in each scratch snapshot's `tests/helpers/` redirect only the Docker launcher to embedded PostgreSQL **18.4**, bound to loopback. Engines use temporary clusters and stop before process exit. The design proof already uses the repository's embedded Config Core launcher without this override. Local PG18.4 results are independent of the supplied server postgres:17 receipt. The route fixtures skip authentication/rate middleware and use a REST-shaped DB adapter; they do not prove deployed auth/RLS/PostgREST or real media services.

Negative commands in the `before/backend-logic` snapshot, with the same node/environment:

```text
node tests/resourcePacksContract.mjs
node node_modules/vitest/vitest.mjs run tests/verseB6S2Cp05Readiness.test.mjs
node --loader ./tests/helpers/imac-pg-loader.mjs tests/verseB6S2CommandPanelWritesPgProof.mjs
```

Expected raw results: 54/59; 87/94; 81/83. `negative-runs.json` records each exit 1. The scanner negative runs the exact 8952 test saved as `tests/imac-old-scanner.mjs` in the space-containing current snapshot; it aborts ENOENT. W7's Windows checks use Node's win32 path implementation, not a Windows host.

All local stdout/stderr logs, including negative failures and fixture warnings, are retained. Supplied whole-backend, legal and inherited pack-suite counts are attributed in the report and not rerun. `kit-verification.json` verifies the 123 pinned text-kit entries. `SHA256SUMS` hashes this evidence directory excluding itself.

Raw PostgreSQL/Vitest logs intentionally retain emitted trailing spaces and final blank lines. The blanket git whitespace check reports those log-only lines; authored Markdown/Python/JSON pass the scoped check. No result text was rewritten.

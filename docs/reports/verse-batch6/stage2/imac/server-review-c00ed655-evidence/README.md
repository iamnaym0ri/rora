# c00ed655 review evidence

Exact source `c00ed65547704e1667e40c4a3dece763d81294a5`, base `d55c902b4a9d8b5db5827dee58c0af9032573c28`. Main report: `../server-review-c00ed655.md`. All mutations are fixture/in-memory test operations. No phone or production data is present.

- `input-hashes.json`: seven dispatch artifacts independently hashed from fetched source.
- `source-receipt.json`: source boundary, migration hashes, changed legal bindings and isolated SQL-engine dependency identity.
- `focused-vitest.txt`: exact-source resources/health 18, multi-attachment 9, serializer fixtures 12; 39 pass.
- `migration-boundaries.probe.mjs`, `migration-boundaries.txt`: exact SQL in PGlite 0.5.11 / PostgreSQL 18.6 WASM; 4/8 pass and four retained failures. The bootstrap is derived from the server's PostgreSQL harness. See probe header for differences. This is not the server's 25/25 Docker PostgreSQL 17 run.
- `independent-boundaries.probe.mjs`, `independent-boundaries.txt`: real HTTP resource route and real coverage/health builders over isolated fixtures; 1/3 pass and two retained failures. Setup derives from the exact server resource/health test. No product test/source was edited.

The `.probe.mjs` suffix deliberately avoids automatic CI test discovery. To reproduce the HTTP/health cases, copy that file to `docs/imac-review/independent-c00.test.mjs` in an isolated checkout of the exact server source. Its relative imports resolve to that checkout's backend. Give `docs/imac-review/node_modules` a local link to the checkout's backend dependencies; run from the checkout root:

```sh
env -i HOME=/Users/josh PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:/usr/bin:/bin NODE_ENV=test DOTENV_CONFIG_PATH=/nonexistent/imac-c00.env \
  /Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node \
  backend-logic/node_modules/vitest/vitest.mjs run docs/imac-review/independent-c00.test.mjs --reporter=verbose
```

For the SQL probe, install `@electric-sql/pglite@0.5.11` in a disposable tool directory with `--ignore-scripts --no-audit --no-fund --save-exact`. Pass the exact-source checkout and that tool directory as the two arguments:

```sh
node migration-boundaries.probe.mjs /path/to/exact-c00-checkout /path/to/isolated-pglite-install
```

Both independent probes intentionally exit 1 on this reviewed source. Do not rename those failures PASS. The engine never opens a database socket; it operates in memory. The PG fixture supplies real stage/binding/receipt SQL, but its admission table is only a minimal stand-in and its hold triggers are absent. Full cumulative-admission and concurrency proof belongs in the server's disposable PostgreSQL harness before W-2 enablement.

# 36899ac8 successor review evidence

Exact source `36899ac82be656929034b1633b3201b1f01f3ea4`, base `c00ed65547704e1667e40c4a3dece763d81294a5`, including `eeab17524b6c925e67b3f6a71bcb2e0d6a3caa0d`. Main report: `../server-review-36899ac8.md`.

- `input-hashes.json`: eight dispatch artifacts, all match.
- `source-receipt.json`: exact delta, source equality, four migration hashes, three legal bindings and engine package version.
- `focused-vitest.txt`: governance 60, resources/health 22, attachment 14, fixtures 12: 108/108.
- `governance-boundaries.probe.mjs`: original d55 boundary assertions adapted for missing new RPC, deterministic holder ordering and independent dangling-id reuse. The timeout race assertion remains unchanged; added same-boundary reassignment. Six pass, two product failures.
- `health-resource-boundaries.probe.mjs`: original c00 probe unchanged. Two pass; old coverage bootstrap fails.
- `independent-boundaries.txt`: combined 8/11, all three failures retained. The health bootstrap is classified, not renamed PASS.
- `health-resource-current-reader.probe.mjs` / `health-current-reader.txt`: same health and pending assertions with the real current coverage reader, 3/3.
- `w2-pglite.probe.mjs` / `w2-pglite.txt`: supplied current SQL proof assertions, executed independently in PGlite, 47/47 including real admission chain.
- `roles-sequential-pglite.probe.mjs` / `roles-sequential-pglite.txt`: supplied current sequential assertions, 12/12. Explicitly omits R4-R6 concurrency. Server's PG17 15/15 remains supplied evidence.
- `pglite-adapter.mjs`: review-only transport, separate in-memory engines for database names, no network. Omits pgcrypto extension creation only; gen_random_uuid is built in. Not a product dependency.
- `o16-review.json`: static artifact scan and the four retained READ ONLY receipt timestamps; fifth claimed session is a provenance limit. No O16 scripts were run by iMac.
- `setup-notes.txt`: two pre-test environment/path errors.

## Reproduction

Use an isolated copy of the exact server source; never load a real `.env`. Copy the probes to `docs/imac-review/` there. For Vitest, rename copies to `.test.mjs`; put a local node_modules link to the backend dependencies in that directory. From the source root run, with a cleared environment and a nonexistent dotenv file:

```sh
env -i HOME=/Users/josh PATH=/path/to/node/bin:/usr/bin:/bin NODE_ENV=test DOTENV_CONFIG_PATH=/nonexistent/imac-review.env  node backend-logic/node_modules/vitest/vitest.mjs run docs/imac-review/governance-boundaries.test.mjs docs/imac-review/health-resource-boundaries.test.mjs --reporter=verbose
```

Run `health-resource-current-reader.test.mjs` separately so the first raw failure remains explicit. The governance pair intentionally fails on this source.

For SQL, keep the `.probe.mjs` suffix. Place the adapter beside each copy. Point `IMAC_PGLITE_ROOT` to a separate install of `@electric-sql/pglite@0.5.11` (iMac reused its existing disposable tool install). Run each with a cleared environment and `node docs/imac-review/<probe>.mjs`. Their relative read base resolves to the exact backend tests/SQL. The harness's historical PG17 comments/output labels are retained, but **these runs are PostgreSQL 18.6 WASM/PGlite, not Docker PG17**. No sockets, storage streaming, multi-connection concurrency, installed-phone or production proof is implied.

No source under backend-logic, shared or frontend was edited or committed by iMac. Original assertions are unchanged in the SQL copies; only imports, path resolution, async cleanup, and the explicit role concurrency omission differ.

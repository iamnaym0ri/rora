# Reproduce the isolated delta review

Source: ce9961cdcfc1e4e55339491ed49ff795db66fdcc, base 36899ac82be656929034b1633b3201b1f01f3ea4. Extract backend-logic/shared into an isolated local folder. No .env files, production endpoints or real credentials. Use already installed dependencies whose package/lock manifests match; this turn did not install packages.

- Focused tests: `node node_modules/vitest/vitest.mjs run tests/verseB6S2ShowcaseWallImage.test.mjs tests/verseB6S2Governance.test.mjs tests/verseB6S2MainIntegration.test.mjs --reporter=verbose` (73/73).
- Held-author probe: copy the exact Showcase test as `tests/imac-held-boundaries.test.mjs`, insert `held-boundaries-addition.mjs` before the last closing `});`. Run only `-t IMAC`.
- Roles: copy exact governance test as `tests/imac-custom-roles.test.mjs` and append `custom-roles-addition-storage-fixture.mjs`. Run only `-t IMAC` (7/7). `custom-roles-addition.mjs` is the initial variant with no storage double; its failed import and initial 12/13 record are intentionally preserved. Generic pack contains a private file; that fixture failure was corrected, not relabeled.
- Logging: copy exact governance test as `tests/imac-invite-logging.test.mjs`, extend hoisted mocks `{ memory:null, failures:{} }` with `logs:[]`, append `invite-logging-real-route-addition.mjs`. Run only `-t IMAC` (1 expected negative fails: credential presence). Uses actual shared logger/serializers with in-memory destination; never print captured log lines. The earlier review-route variant and its failure are retained too.
- SQL: put `account-purge.probe.mjs` in backend `tests/` as `imac-account-purge.probe.mjs`, and `imac-pglite-adapter.mjs` beside it. Set `IMAC_PGLITE_ROOT` to the existing local PGlite0.5.11 package directory, run `node tests/imac-account-purge.probe.mjs`. D1–D4's original 10 assertions are unchanged; only imports/engine and awaited shutdown are adapted. Engine PG18.6 WASM, not Docker PG17; separate in-memory engines handle drift database. No concurrency certification.

Initial review extraction: `/Users/josh/Projects/rora-main-b4/.b6-builds/server-review-ce9961cd`. Existing SQL tooling: `/Users/josh/Projects/rora-main-b4/.b6-builds/c00-sql-probe`. Node: `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.

The shell transcript tail commands returned their own success; the retained Vitest summaries above are the test verdicts. No failed assertion is counted as passing. No actual invite credential, phone data or production row was used or retained.

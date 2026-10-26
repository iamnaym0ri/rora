# Exact-source independent review evidence

Source ad8a093df89cf2b45cce5ee623f1af63f8e9460d; base d3a9cf4afc92ea7391dbd2df062e7f040c65a0d8. See sibling report for verdict, boundaries and all test classifications.

Snapshot: /Users/josh/Projects/rora-main-b4/.b6-builds/server-review-ad8a093d (git archive; no .env). Node: /Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node. Dependencies reused from the existing release snapshot. Nothing installed.

From snapshot backend-logic:
- `node node_modules/vitest/vitest.mjs run tests/verseB6S2Governance.test.mjs tests/verseB6ChannelAccessMembers.test.mjs tests/verseB6S2CommandPanelSettings.test.mjs`.
- `node --loader ./tests/helpers/imac-pg-loader.mjs tests/verseB6S2ReportDecisionPgProof.mjs`. The same launcher runs WorkCreate, ReaderCurator, CommandPanelWrites and ResourceIntegrity PG proofs. Loader and engine module are retained here; copy into tests/helpers. Only the Docker launcher is replaced; original assertions unchanged. ReportDecision test sha is in inputs.json. Existing embedded PG18.4 is explicitly distinct from supplied PG17 evidence.
- `node tests/verseB6S2DesignVisualUploadPgProof.mjs` uses the existing Config Core embedded harness.
- Copy `history-race-pg.probe.mjs` into snapshot tests/imac-history-delta.mjs. Set `IMAC_DECISION_SQL` to the exact current migration, `IMAC_PG_OUT` to desired result JSON. Run with node in current and base snapshots. Both use the same migration; old code ignores the function. This retains the original two failures while adapting only the gate to SQL insertion.
- Append grant-http-addition.mjs to an isolated copy of exact governance suite as tests/imac-ad8-grants.test.mjs. Append grant-recipe-state-addition.mjs to a copy of exact access-members suite as tests/imac-ad8-recipe-state.test.mjs. Run vitest with `-t IMAC`; 10 pass, 125 deliberately unselected.

Every run sets `DOTENV_CONFIG_PATH=/nonexistent/imac-review.env` (standalone independent probe sets its own nonexistent path); fixture sources set synthetic service addresses/credentials. All database work is disposable. No production .env is copied/read.

`panel-writes-pg.txt` preserves initial 61/62 at America/Chicago; `panel-writes-pg-utc.txt` is a separate `TZ=UTC` run, 62/62. L3 differs because calendar interval 30 days spans DST. It is not relabelled.

`source-checks.json` records unchanged boundaries, bound legal hash and supplied-only checks. `inputs.json` checks all eight dispatch artifacts. `design-kit.txt` holds 123/123 manifest checks. Raw test transcripts include synthetic fixture rows only.

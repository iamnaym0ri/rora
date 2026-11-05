# Scoped reproduction commands

Source: `bea6b2a7ae93dd6a493eae3ced2c55c7e90e9f21`, fetched from origin.
Only the proof's necessary files were extracted below the managed worktree's
`.b6-builds/platform-sweep-review-bea6b2a7/source/`. Existing dependency cache is
reused; no package install. Exact hashes are in `source-checks.json`.

```sh
~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-bea6b2a7/pgproof-local.mjs .b6-builds/platform-sweep-review-bea6b2a7/source/backend-logic migration21OauthIdentities
~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node docs/reports/platform-sweep-2026-10/imac/evidence/server-review-bea6b2a7/reviewer-rollback-race.mjs .b6-builds/platform-sweep-review-bea6b2a7/source/backend-logic fixed
```

Both exit 0. `migration21.txt`: 16/16. `rollback-race.txt`: exact corrected file
refuses P0001 and retains the synthetic token/column. `pgproof-local.mjs` is
byte-identical to the previous review's startup-only adapter. Local PostgreSQL
18.4, not the author's PostgreSQL17 environment. Independent clusters bind only
loopback with synthetic schema/roles/rows, and are stopped/removed on completion.
No production credentials or data are read.

`ci.json` contains a minimized read-only GitHub response summary, with exact
head and workflow links. No rerun or workflow mutation was requested.

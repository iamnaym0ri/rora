# Delta review reproduction

Exact backend/shared: fb33769f644258913637b24703deca2ccea73210. Base ce9961cdcfc1e4e55339491ed49ff795db66fdcc. Client86a9781b093edfebb9a758d49e1b199518bbae94; older client0e53d65d83bde9281eab6becbf0eabe49c069255. No production config, tokens, network write or device used.

Extract backend/shared from server and rora-frontend from client into an isolated root. Reuse already installed dependencies only after checking package and lockfile equality. This turn used `.b6-builds/server-review-fb33769f`; no dependencies installed. Node `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.

- From backend: run Vitest `tests/verseB6S2Governance.test.mjs`, and Node `tests/commandPanelFreeze.contract.mjs`, `tests/commandPanelExecution.contract.mjs`, `tests/commandPanelPhase8.contract.mjs`.
- Independent roles: append `role-refusal-addition.mjs` to a copy of the exact governance suite at `tests/imac-role-refusal.test.mjs`; run `-t IMAC` (5/5).
- Original late-write races: append `original-race-addition.mjs` to copies of each backend's own governance suite; run `-t 'IMAC original'` on ce9961cd and fb33769f. Retains the exact pre-RPC fault injection, accepts only preserved concurrent state or typed refusal before any write. Base loses both values (0/2); successor refuses before the RPC (2/2). Does not simulate real PostgreSQL concurrency.
- Assertion comparisons: copy ce9961's original execution and Phase8 scripts into the current backend tests folder under `imac-original-*` names (same dirname), run them against client86a9781b. For older client, extract its frontend/package into `.b6-builds/fb33769f-old-client`, link server backend/shared, and use copies of the revised tests with only `REPO_ROOT` redirected there. Original failures are retained.
- Run `node receipt-and-outcome.probe.mjs <isolated root>`. It evaluates the exact revised receipt callback with in-memory source mutations and exercises actual client result helpers. No client file edited. Three mutation rejections are expected proof, not passing assertions relabeled from product failures.
- `freeze-review.json` records structural diff paths, exact request before/proposed equality, unchanged result-module comparisons and native/admin importer scans. `provenance.txt` records seven validated hashes and unchanged paths supporting carried SR-CE9-01.

Outputs trim trailing blank lines only. Tests returning nonzero remain failures in the report; execution's four inherited failures stay FAIL. No blanket end-to-end/installed/owner-accepted claim.

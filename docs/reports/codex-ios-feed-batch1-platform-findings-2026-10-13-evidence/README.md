# Reproducing the scoped baseline findings

These tests assert known R7 failures as negative controls. A passing reproduction means the bug is present; it is not repaired-source acceptance. Run against exact R7, using the supplied evidence harness and existing frontend dependencies.

Use Node 22 and Playwright dependencies from the frontend lockfile. The local run used `/Users/josh/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin/node`. The evidence directory needs an ignored `node_modules` link to the checkout's frontend dependencies so its standalone configs can resolve Playwright and Vite. Start from `rora-frontend` with a clean environment containing only PATH, HOME, TMPDIR and ordinary locale/user fields, then run:

```sh
node node_modules/@playwright/test/cli.js test --config ../docs/reports/codex-ios-feed-batch1-platform-findings-2026-10-13-evidence/playwright.config.mjs
```

The runner owns its local Vite server on 127.0.0.1:4197 and shuts it down. Its config uses a separate cache and empty env directory. The fixtures block unmocked application/external requests and WebSockets. No production accounts or real comments are used.

Recorded execution: the first run passed geometry/cancellation and timed out two comment tests due to an outdated selector. `initial-*` evidence is preserved. The corrected two comment tests ran with `--grep reproduces`, then the added nested-results test ran with `--grep 'nested search'`; they were not unnecessarily rerun together. Result JSON embeds the decisive observation attachments. Local traces/cache are ignored; source, logs, compact observations and test-result JSON are published.

No physical software-keyboard, trusted touch, native clipboard/share or interactive-Back proof is claimed. No authored application fix or independent repaired-source PASS is claimed.

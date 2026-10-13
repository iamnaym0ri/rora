# Focused review replay

Exact source worktree: `/Users/josh/Projects/rora-ios-feed1-c87a`, C `87a255e536564adf9e940507ee41c2d2921d4b18`. Node22.23.3 and existing Playwright1.58.2/WebKit2248 are used. `node_modules` symlinks point to the existing local dependency tree; no package/dependency update is required.

From the review worktree, use the Node binary recorded in toolchain.json, with its directory first on the local process PATH:

```sh
node /Users/josh/Projects/rora-ios-feed1-c87a/rora-frontend/node_modules/@playwright/test/cli.js test --config docs/reports/codex-ios-feed-fractional-review-2026-10-13-evidence/playwright.config.mjs
```

The config starts and stops its owned Vite on127.0.0.1:4198, using an empty environment directory and localhost-only API settings. Every browser uses mocked accounts/API; unmatched API/external requests and all WebSockets are blocked. The tests do not contact either phone. The served `output/playwright/fraction-review/r8ScrollRestore.js` is an ignored local copy of the exact accepted-C helper for before/after comparison.

Ten controller tests and targeted ESLint run against the two changed files in the candidate frontend. `supplied-regression.mjs` retains Android's exact original assertion, adapting only the import path. Its exact-R8 failing output remains in Run10.

The settled profile Back, zero-layout/live-focus/later-scroll/dismissal and session-boundary probes carry their previous assertions and waits. Only paths and local port were adapted. `fractional-webkit.cjs` retains the initial geometry-fixture condition failure; twelve WebKit samples produced integers. `fractional-webkit-readback.cjs` separately supplies the recorded Android snapshot to real WebKit setters and checks completion against the actual result. `fractional-chromium.cjs` replays Android's original real-layout assertions with only its baseline-module import path adapted. No scroll accessor is overridden.

Initial harness startup attempts stopped before tests due to a missing local dependency symlink and a CommonJS/ESM import.meta path-resolution mismatch. Adding the existing dependency symlink and using the established absolute path style corrected harness loading; no product source or assertion changed. Those startup logs are retained.

The final config includes four focused WebKit cases and one Chromium case. Final evidence was obtained in two executions: the three passing WebKit lifecycle cases in `webkit-lifecycle-results.json`, then the two browser-specific readback/layout cases in `webkit-results.json`. The latter run did not repeat the three passing lifecycle cases. Initial syntax/fixture-condition failures remain in their original logs.

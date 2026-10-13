# Corrected Feed review evidence

Read `verification.json` for result attribution and `source-receipt.json` / `source-verification.json` for exact C/B identities. `native-comment-implementation-review.md` is the separate scoped backend review and lists remaining rollout gaps.

- `three-regressions.txt/json`: original IR-FB1-01/02/03 desired assertions, all pass on exact corrected C.
- `adjacent-webkit.txt/json`: six passing adjacent checks, unadjusted Friends timing mismatch, and Inbox fixture allowlist failure.
- `modal-friends-final.txt/json`: Share X/outside/handle and corrected Inbox lifecycle pass; Friends snapshot120→return0 fails.
- `friends-bounded-repeat.txt/json`: entry-settled Friends repeated three times (two pass, one fails120→0); bounded diagnostic exposes a detached zero-size restore (one failing nonzero snapshot, two matching returns). Keep all repetitions, including passes.
- `friends-observations.json`: decoded diagnostic observations, including isConnected/layout at the application's restore assignment. Logs omit long stacks only in this compact summary; raw JSON retains them.
- `review.spec.ts`, local configs and probes: exact-source WebKit harness. Original prior tests remain available; this run used narrow grep selections, not the entire historical suite. `harness-adaptation.diff` records changes from the prior independent harness.
- `focused-client-node.txt`: 11/11 current Feed/action model checks.
- `native-api-tests.txt`: 44/44 server-authored service checks independently rerun.
- `native-rpc-proof.txt`: exact proposed SQL and rollback, 19/19 disposable PostgreSQL18.4 checks, including server shutdown. Expected SQL errors are negative assertions.
- `block-network.mjs`, `loopback-proof-only.mjs`: no real credentials; service tests block fetch/TCP, SQL proof allows only disposable loopback ports.
- `initial-harness-adjacent-webkit.*`: test-module loading failure before collection; excluded from product findings.
- `boundary-source-checks.json`: unchanged Friends save/restore region and installed R7 payload allowlist checks.

The WebKit harness uses the exact client at `/Users/josh/Projects/rora-ios-feed1-c6f92`, local port4197, blocked unmatched application requests/WebSockets and existing dependency installation. Replay selected cases with `node node_modules/@playwright/test/cli.js test --config playwright.config.mjs --grep '<case names>'` from this evidence directory with Node22.23.3 on PATH. The original desired regressions are selected by `Reader preview comments|Inbox modal hides|a like reconciliation`. The remaining Friends check is `Friends settled entry`; its failure is intermittent, so the recorded bounded repetition matters. The owner-folder archive has no dependency symlink; execute from the repository evidence directory.

Server checks ran from `/Users/josh/Projects/rora-ios-feed1-server-ad5159-snapshot/backend-logic` with an allowlisted environment. Commands: `node node_modules/vitest/vitest.mjs run tests/feedBatch1NativeOperations.test.mjs tests/feedBatch1CommentBoundary.test.mjs --maxWorkers=1` with the all-network guard; `node tests/feedBatch1NativeOperations.pgproof.mjs` with the loopback-only guard. The snapshot is an exact backend export, not a combined phone tree or a production database.

`publication-receipt.json` is local delivery metadata excluded from its own Git commit. Generated caches and temporary traces are not durable published proof; the JSON assertions/observations and raw logs are.

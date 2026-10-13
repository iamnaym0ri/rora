# Exact-source independent review harness

Target: complete C `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b` at `/Users/josh/Projects/rora-ios-feed1-c6587`.

The configs deliberately point to the exact target worktree, not this documentation branch's R7 runtime. Supply its normal dependencies and Playwright WebKit; change the absolute checkout paths when reproducing on a different host. The existing R7 dependency installation was reused here. No target source was edited.

`review.spec.ts` uses real React components and the existing authenticated fixture helper. API routes are fulfilled/held/failed locally; unmatched application endpoints and all WebSockets are blocked. No real clipboard changes, posts, shares, inbox mutations, accounts or device state are used. Vite reads an empty environment directory, and the runner inherited only PATH/HOME/TMPDIR/LANG/LC_ALL/USER/LOGNAME. The two VITE API origins are loopback; the otherwise-unused dev backend is port9. Port4197 is bound only to loopback with `strictPort`, no reuse of a preexisting server.

Run from this evidence directory:

```sh
node node_modules/@playwright/test/cli.js test --config playwright.config.mjs
```

Expected on C: the three regressions named in the report fail. Core, cross-action and clipboard runs were performed separately as the review narrowed; combined totals must use those distinct final cases, not double-count exploratory runs. `initial-*` files preserve fixture/modality mistakes described in the report; they are not client failure evidence. JSON files include inline named observations. Local Playwright traces/cache are disposable harness outputs, ignored rather than published; trace links inside runner JSON are not durable publication paths.

Focused Node command, from the exact target frontend:

```sh
node --test src/main/feed/feedBatch.test.mjs src/main/contracts/inboxActionBoundary.test.mjs src/main/contracts/inboxApi.test.mjs src/main/contracts/inboxRows.test.mjs src/platform/motionPreference.test.mjs src/platform/recovery.test.mjs
```

`source-receipt.json` records all changed blob identities, full tree identities and tracked-source cleanliness. The server-contract copy is pinned to B97a42fad and is supporting proposed-contract evidence, not an independently deployed server receipt. The product ledger is transcribed from exact C with a separate independent disposition and explicit native/installation limits.

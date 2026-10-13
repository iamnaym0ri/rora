# Focused WebKit successor review

Run from this evidence directory in the review worktree. `node_modules` points to the existing local frontend dependencies. Source checkout is detached at exact C `3e4fb601cef7b55cd6be137a24e5f5ecf870a325`; no test helper is inserted into application source.

Use Node22.23.3 and an environment containing only the normal HOME/TMPDIR/locale/user values, PATH and NO_COLOR. The Playwright config supplies loopback API URLs, a separate empty Vite env directory, blocked service workers and a test-owned port4197 server. The `prepare` helper mocks the authenticated fixture and blocks unmatched application/external requests and every WebSocket. No production environment file or account is used.

```sh
node node_modules/@playwright/test/cli.js test --config playwright.config.mjs --grep 'Friends settled|Friends bounded' --repeat-each 3
node node_modules/@playwright/test/cli.js test --config playwright.config.mjs --grep 'search scroll|comments half|Reader preview comments|nested Share X|adjacent nested-dismiss|adjacent inbox-lifecycle|Friends zero-layout|Friends pending'
```

Save each run's console output and scratch `webkit-results.json` under a unique run filename before another invocation. The committed results are `webkit-friends.txt/json` and `webkit-lifecycle.txt/json`. JSON attachments retain assertions' observations; the compact observation files decode those attachments without changing them. Do not run the entire historical test file: unaffected tests are carried evidence.

From exact C's frontend, the focused state command is:

```sh
node --test src/main/feed/friendsScrollRestore.test.mjs src/main/feed/feedBatch.test.mjs
```

The existing assertion-bearing Friends tests are copied from accepted review195c68f0 with source/evidence paths updated only. The settled test still requires the five-row viewport, restoration to its original measured120, explicit close and reload retirement. The bounded test still requires the actual click snapshot to equal the restored position, rather than treating an entering-animation click movement as the restoration target. `harness-paths-and-addition.diff` documents these path changes and the two added probe wrappers. Android's supplied harness adjustment is separately archived unchanged under `android/`.

`friends-live.cjs` is Android-authored, copied byte-for-byte and independently executed in WebKit. It holds the actual route-return list at connected zero height, reveals it, checks restoration/live focus/isolation, preserves subsequent user scroll through resize, and dismisses another pending return before reopening/reloading. `friends-session.cjs` is iMac-authored: in the same isolated actual route journey, it resets the actual session-boundary module while restoration is pending and verifies snapshot invalidation plus suppression after reveal and resize. That fixture is not proof of a real-account sign-out/sign-in or native OS lifecycle.

The copied nested-dismiss and Inbox lifecycle probes were inspected and independently replayed. The separate Share X/scrim/handle case is iMac-authored. No shared runtime or native implementation was authored here. Test processes own and stop their browser/server. Desktop WebKit touch capability and pointer/keyboard events do not substitute for physical WKWebView gestures, software keyboard, OS share or clipboard observations.

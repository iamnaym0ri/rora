# Reproduce the scoped client checks

Source under test: `ae96171b9248c3e730eb6c267ce483c2c55ed524`; parent `afe687f6a2f644bf8d8d277c134998f3ec97de11`. These are localhost/mocked checks, not phone acceptance. Keep the installed app untouched.

Evidence text is stored with LF line endings so manifest hashes match the published Git blobs. Original log content, including whitespace, is retained; the binary failure trace is unchanged.

From `rora-frontend`, with the repository dependencies available:

```powershell
node --test src/platform/fullscreenBack.test.mjs src/platform/historyBack.test.mjs src/platform/dismissLayer.test.mjs src/platform/nativeBoundaries.test.mjs
node ../docs/reports/codex-c7-journey-repair-2026-10-11-evidence/prepare-cli.mjs
node ../docs/reports/codex-c7-journey-repair-2026-10-11-evidence/prepare-matrix.mjs
Copy-Item ../docs/reports/codex-c7-journey-repair-2026-10-11-evidence/vite.config.mjs output/playwright/journey/vite.config.mjs
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 47831 --strictPort --config output/playwright/journey/vite.config.mjs
```

Keep that isolated local server running. In another shell, same directory, use a **fresh CLI session for each case** (reusing route callbacks across fixture installations stalled an exploratory run):

```powershell
npx --yes --package @playwright/cli playwright-cli -s=c7journey open about:blank
npx --yes --package @playwright/cli playwright-cli -s=c7journey --raw run-code --filename output/playwright/journey/history-no-preference.cli.js
npx --yes --package @playwright/cli playwright-cli -s=c7journey close
```

The other generated names are `history-reduce.cli.js`, `exit-no-preference.cli.js`, and `exit-reduce.cli.js`. The output's `pass` is authoritative; CLI process success alone does not mean assertions passed. The final generator includes an additional rendered-target assertion verified by `selected-target-positive.json`; the original four positive records predate that supplemental assertion but include all return/anchor/growth checks.

Run `fullscreen-browser.cli.js` after a positive journey in the same still-open session. It uses a synthetic canvas video stream, actual desktop Fullscreen API and the production helper; it removes its DOM fixture and stops its stream. The Node cases separately execute the bridge's actual registered Back callback. Neither substitutes for an Android native rerun.

For the old bridge negative control, write `git show afe687f6:rora-frontend/src/platform/NativePlatformBridge.jsx` to a local file without shell text transformation, set `C7_BRIDGE_SOURCE` to it, and run only `fullscreenBack.test.mjs`. Expected: four failures/two passes. Clear that test environment variable afterward.

For the old Look Into negative control use a disposable checkout with the exact parent's `MessagesSection.jsx` and the identical fixture. The recorded comparison changed only that module temporarily, preserved repaired bytes first, and restored them in `finally`. Expected result: correct destination thread, then Main DM list with no anchor. Do not run the old module on a phone.

The adjacent test config is retained as `adjacent.config.ts`; copy it alongside the Vite config under `output/playwright/journey/`. It starts a separate strict-port server47832 and refuses reuse. Existing tests run with:

```powershell
node node_modules/@playwright/test/cli.js test --config output/playwright/journey/adjacent.config.ts messages-profile-return-history.spec.ts --grep 'a shared Verse post|Back keeps a partially|early Jump|all 120 loaded messages'
```

Original result logs retain one synchronization failure in the shared-post test. Its trace is `shared-post-initial-trace.zip`. The source test now waits for the canonical destination and visible Close post before Back; tolerance/count/anchor expectations did not change. Final distinct coverage is six passing cases, not an entirely passing original run.

`lookinto-journey.cli.js` is the initial exploratory journey; the matrix above is the final bounded verification. `read-identity.mjs` and `identity-mapping.json` retain an **incomplete historical phone inspection**, with host-specific imports. They are not a reproduction instruction and must not be rerun under this source-only handoff. No API mapping read executed; the journal inspection failed before that point.

All final CLI probes block external network and WebSockets; a Vite HMR warning is expected. Mocks contain no real session credentials. A fixture alias deliberately differs from the Main name while retaining peer9101/thread`look-aesthetic-1`; it proves only the name-precedence mechanism, not the real account30 mapping.

Cleanup recorded for this run: named browser closed, own Vite PID27172 stopped after command-line verification, ports47831/47832 had no listeners. Other servers/worktrees and phone state preserved.

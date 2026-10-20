# Round-4 connection notice fixture

The normal website and mobile build configurations do not reference these
fixtures. Production implementation changes only `ServiceNoticeHost.jsx` and
`serviceNotice.css`; the real store and `SERVICE_COPY` are unchanged.

Browser regression suite (from `rora-frontend`):

```
node --test src/api/__tests__/serviceNoticeStore.test.mjs src/api/__tests__/serviceTerminalResponse.test.mjs
node node_modules/@playwright/test/cli.js test --config tests/service-notice.config.mjs
```

For an explicitly authorized **development phone artifact**, use the approved,
reachable production mobile profile and existing signing. After the relay GO:

```
node node_modules/vite/bin/vite.js build --config tests/fixtures/service-notice-mobile.vite.mjs --mode native-trial
```

This uses the normal mobile config with one extra build-time HTML entry:
`service-notice-controls.js`. It adds three labelled **Fixture** buttons.
Each starts an in-memory synthetic failure at `/__fixture__/service-notice`;
this path is never requested. A new fixture first settles only the previous
synthetic failure. It never resets real failures, calls any API, accesses the
durable journal or changes the network. The app's own `ServiceNoticeHost`
renders the notice. Tap its real **Close**. **Hide fixtures** settles only the
synthetic failure and removes the controls for the final neutral screen.

Do not use this configuration for R4. Build R4 with the normal commands.
After each normal web/mobile build, prove fixture absence:

```
node tests/fixtures/verify-service-notice-release.mjs dist
node tests/fixtures/verify-service-notice-release.mjs dist-mobile
```

The tests' interruption/online simulations are isolated browser evidence.
They do not certify physical keyboard gestures. Phone colour and Close
evidence comes from native taps, screenshots/pixel samples and read-only DOM
inspection, with fresh preservation checks.

# Focused replay — IR-FB1-04

Use the existing frontend dependencies/cached Chromium and exact review Git object `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a`. From repository root:

```powershell
python docs/reports/feed-batch1/friends-correction/prepare-probes.py
```

This reconstructs supplied tests/probes into ignored `rora-frontend/output/playwright/feed-friends-correction/`, with local path adaptation only, isolated environment and blocked unmatched API/external/WebSocket traffic. It performs no API/browser actions. To reproduce the recorded Friends cases from `rora-frontend`:

```powershell
$env:FEED_REVIEW_JSON = "$PWD/output/playwright/feed-friends-correction/replay.json"
node node_modules/@playwright/test/cli.js test --config output/playwright/feed-friends-correction/playwright.config.mjs --grep 'Friends settled|Friends bounded' --repeat-each 3
```

The config owns its loopback Vite server. The affected-consumer run instead uses `--grep 'search scroll|comments half|Reader preview comments|nested Share X|adjacent nested-dismiss|adjacent inbox-lifecycle'` without repetitions. These are Chromium executions even where original test titles mention WebKit. Do not run the entire supplied set as a preparation audit.

For the added actual-route zero-layout/cancellation probe, stop the test-owned server and start a local owned Vite process from `rora-frontend`:

```powershell
$env:VITE_BACKEND_URL = 'http://127.0.0.1:4197'
$env:VITE_API_BASE_URL = 'http://127.0.0.1:4197'
$env:VITE_DEV_BACKEND_URL = 'http://127.0.0.1:9'
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4197 --strictPort --config output/playwright/feed-friends-correction/vite.config.mjs --mode ios-feed-review
```

In another terminal:

```powershell
npx --yes --package @playwright/cli playwright-cli -s=feedfriends open --config output/playwright/feed-friends-correction/cli.config.json
npx --yes --package @playwright/cli playwright-cli -s=feedfriends run-code --filename output/playwright/feed-friends-correction/boot.cjs --raw
npx --yes --package @playwright/cli playwright-cli -s=feedfriends run-code --filename output/playwright/feed-friends-correction/friends-live.cjs --raw
npx --yes --package @playwright/cli playwright-cli -s=feedfriends close
```

Stop only the owned Vite process afterwards. No phone, production account, collector, deploy or live operation is involved. New runtime changes require page reload: HMR is intentionally blocked. The CLI probe's zero-height CSS is a test fixture applied while in the profile; removing it triggers normal ResizeObserver delivery. Its polling observes the saved target, never overwrites it. The supplied settled journey's original animation settling is unchanged; no new delay was added to conceal the return race.

Focused state verification is `node --test src/main/feed/friendsScrollRestore.test.mjs src/main/feed/feedBatch.test.mjs`. Required frontend validation is `npm run build`; it includes the existing prebuild/postbuild gates. ESLint is restricted to the five touched runtime/test files listed in the report. Four pre-existing Feed unused declarations remain explicit.

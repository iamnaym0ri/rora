# Focused local replay

Prerequisites: existing frontend dependencies and cached Chromium, plus exact iMac Git object `519836cc943964c0804a4860855202d79019fe12`. No production credentials are needed. Do not load the repository's ordinary Vite environment for these probes.

From repository root, `python docs/reports/feed-batch1/review-corrections/prepare-probes.py` copies the supplied case with the documented setup adaptation, harness files and CLI probes into ignored `rora-frontend/output/playwright/feed-review-corrections/`. Relative component imports require this location. The script also reconstructs the previously published boot fixture with loopback-only routing and blocked WebSockets.

From `rora-frontend`, run the supplied cases:

```powershell
$env:FEED_REVIEW_JSON = "$PWD/output/playwright/feed-review-corrections/replay.json"
node node_modules/@playwright/test/cli.js test --config output/playwright/feed-review-corrections/playwright.config.mjs
```

The config owns an isolated loopback Vite server and empty environment directory. All network fixtures are mocked. Use `--grep 'a like reconciliation|Reader preview comments|Inbox modal hides'` for only the three reported regressions. WebKit is deliberately not claimed by this Chromium harness; iMac should recheck the exact client in its own available engine.

For CLI probes, stop the test-owned server first; start an owned local Vite process with these **local process-only** values:

```powershell
$env:VITE_BACKEND_URL = 'http://127.0.0.1:4197'
$env:VITE_API_BASE_URL = 'http://127.0.0.1:4197'
$env:VITE_DEV_BACKEND_URL = 'http://127.0.0.1:9'
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4197 --strictPort --config output/playwright/feed-review-corrections/vite.config.mjs --mode ios-feed-review
```

In another terminal, open the isolated CLI session and boot before any navigation:

```powershell
npx --yes --package @playwright/cli playwright-cli -s=feedreview open --config output/playwright/feed-review-corrections/cli.config.json
npx --yes --package @playwright/cli playwright-cli -s=feedreview run-code --filename output/playwright/feed-review-corrections/boot.cjs --raw
```

Run each named `.cjs` with the same `run-code --filename` command. Probes return their assertions/observations as JSON. Run sequentially against this session: `nested-dismiss`, `inbox-lifecycle`, `saved-contract`, `concurrent-actions`; then run `boot` again before `uncertain-actions` to reset mocked state/routes. `friends-diagnostic` and `friends-settled` are separate diagnostic journeys; use a fresh boot before each. After runtime edits, reload before checking: all WebSockets, including Vite HMR, are blocked intentionally.

Use snapshots to inspect current controls; a prior probe's selectors refer to the actual app or explicitly mounted component fixture. `lifecycleFixture.jsx` mounts the real Inbox/ProfileVerseLibrary in an isolated React fixture. It never calls a real backend. Saved error cases use keyboard activation so their test error toast cannot cover the compact fixture's button.

Close only this CLI session (`playwright-cli -s=feedreview close`) and stop the owned Vite process after checking. Do not clear owner data, replace apps, or replay historical operations. The report logs contain the exact observed results and explicit initial failures/setup adjustments; they are not a device-install receipt.

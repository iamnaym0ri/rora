# Focused local replay

Run from `C:/rw/feed1`. No phone or real account is needed. Node dependencies and cached Chromium are already available. Evidence uses Chromium, not WebKit or Android WebView.

```powershell
node --test rora-frontend/src/main/feed/friendsScrollRestore.test.mjs rora-frontend/src/main/feed/feedBatch.test.mjs
node docs/reports/feed-batch1/fractional-correction/supplied-regression.mjs
python docs/reports/feed-batch1/friends-correction/prepare-probes.py
```

The existing preparer materializes the exact `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a` review probes, adapting only machine paths. It also prepares local-only Vite settings and API/WebSocket isolation. For the before/after real-DOM fixture, materialize the unchanged old helper:

```powershell
@'
from pathlib import Path
import subprocess
Path('rora-frontend/output/playwright/feed-friends-correction/r8ScrollRestore.js').write_bytes(subprocess.check_output(['git','show','3e4fb601cef7b55cd6be137a24e5f5ecf870a325:rora-frontend/src/main/feed/friendsScrollRestore.js']))
'@ | python -
```

From `rora-frontend`, start the isolated server in its own terminal; these variables belong only to that local process:

```powershell
$env:VITE_BACKEND_URL='http://127.0.0.1:4197'
$env:VITE_API_BASE_URL='http://127.0.0.1:4197'
$env:VITE_DEV_BACKEND_URL='http://127.0.0.1:9'
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4197 --strictPort --config output/playwright/feed-friends-correction/vite.config.mjs --mode ios-feed-review
```

From another terminal in `rora-frontend`:

```powershell
npx --yes --package @playwright/cli playwright-cli -s=feedfraction open --config output/playwright/feed-friends-correction/cli.config.json
npx --yes --package @playwright/cli playwright-cli -s=feedfraction run-code --filename output/playwright/feed-friends-correction/boot.cjs --raw
npx --yes --package @playwright/cli playwright-cli -s=feedfraction run-code --filename ../docs/reports/feed-batch1/fractional-correction/fractional-browser.cjs --raw
npx --yes --package @playwright/cli playwright-cli -s=feedfraction run-code --filename ../docs/reports/feed-batch1/friends-correction/friends-live.cjs --raw
$env:FEED_REVIEW_REUSE='1'
$env:FEED_REVIEW_JSON='C:/rw/feed1/docs/reports/feed-batch1/fractional-correction/supplied-friends.json'
node node_modules/@playwright/test/cli.js test --config output/playwright/feed-friends-correction/playwright.config.mjs --grep 'Friends settled|Friends bounded'
npx --yes --package @playwright/cli playwright-cli -s=feedfraction close
node node_modules/eslint/bin/eslint.js src/main/feed/friendsScrollRestore.js src/main/feed/friendsScrollRestore.test.mjs
```

Stop only the Vite process started above. From repository root, `npm --prefix rora-frontend run build` runs the required build gate. Do not run a native build or access either phone for this review. When adapting to iMac, keep source, assertions and expected values unchanged; adapt paths/browser configuration and clearly label the browser used.

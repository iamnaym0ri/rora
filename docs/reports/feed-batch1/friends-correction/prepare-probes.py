"""Prepare isolated local probes from the exact review; no browser/API actions."""
from pathlib import Path
import json
import shutil
import subprocess

here = Path(__file__).resolve().parent
root = here.parents[3]
frontend = root / 'rora-frontend'
out = frontend / 'output/playwright/feed-friends-correction'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
review_prefix = ('195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a:'
                 'docs/reports/codex-ios-feed-batch1-corrected-review-2026-10-13-evidence/')

def supplied(name):
    return subprocess.check_output(['git', 'show', review_prefix + name], cwd=root).decode()

for name in ['friends-diagnostic.cjs', 'friends-diagnostic-bounded.cjs',
             'nested-dismiss.cjs', 'concurrent-actions.cjs', 'uncertain-actions.cjs',
             'lifecycleFixture.jsx']:
    (out / name).write_bytes(supplied(name).encode())

review = supplied('review.spec.ts').replace(
    '/Users/josh/Projects/rora-ios-feed1-c6f92/rora-frontend/tests/visual/helpers',
    (frontend / 'tests/visual/helpers').as_posix(),
).replace(
    '/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/'
    'codex-ios-feed-batch1-corrected-review-2026-10-13-evidence/', out.as_posix() + '/',
)
(out / 'review.spec.ts').write_bytes(review.encode())
inbox = supplied('inbox-lifecycle.cjs')
start = inbox.index("const fixture='") + len("const fixture='")
end = inbox.index("'", start)
inbox = inbox[:start] + '/output/playwright/feed-friends-correction/lifecycleFixture.jsx' + inbox[end:]
(out / 'inbox-lifecycle.cjs').write_bytes(inbox.encode())
for name in ['friends-live.cjs', 'playwright.config.mjs', 'vite.config.mjs']:
    shutil.copyfile(here / name, out / name)

boot = (here.parent / 'evidence/boot.cjs').read_text(encoding='utf-8')
boot = boot.replace('http://127.0.0.1:5193', 'http://127.0.0.1:4197')
guard = r"""async (page) => {
await page.route('**/*', route => {
  const u = new URL(route.request().url());
  if (u.origin === 'http://127.0.0.1:4197' && !/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname)) return route.continue();
  if (u.protocol === 'data:') return route.continue();
  return route.abort('blockedbyclient');
});
await page.routeWebSocket('**/*', ws => ws.close());
"""
(out / 'boot.cjs').write_bytes(boot.replace('async (page) => {', guard, 1).encode())
executable = subprocess.check_output(
    ['node', '-p', "require('playwright').chromium.executablePath()"], cwd=frontend,
).decode().strip()
config = {'browser': {'browserName': 'chromium', 'launchOptions': {
    'channel': 'chromium', 'headless': True, 'executablePath': executable,
}, 'contextOptions': {'serviceWorkers': 'block', 'hasTouch': True}}}
(out / 'cli.config.json').write_bytes((json.dumps(config) + '\n').encode())

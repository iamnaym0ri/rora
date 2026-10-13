"""Restore local isolated probes; does not launch a browser or contact an API."""
from pathlib import Path
import json
import shutil
import subprocess

here = Path(__file__).resolve().parent
root = here.parents[3]
frontend = root / 'rora-frontend'
out = frontend / 'output/playwright/feed-review-corrections'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
for pattern in ('*.cjs', '*.jsx', '*.mjs'):
    for path in here.glob(pattern):
        shutil.copyfile(path, out / path.name)

review = subprocess.check_output([
    'git', 'show', '519836cc943964c0804a4860855202d79019fe12:'
    'docs/reports/codex-ios-feed-batch1-exact-review-2026-10-13-evidence/review.spec.ts',
], cwd=root).decode()
review = review.replace('/Users/josh/Projects/rora-ios-feed1-c6587/rora-frontend/tests/visual/helpers',
                        (frontend / 'tests/visual/helpers').as_posix())
needle = 'const before=await list.evaluate(n=>{const r=n.getBoundingClientRect();'
review = review.replace(needle,
    "// Settle entry before measuring: Chromium click automation scrolls a moving sheet.\n "
    "await list.evaluate(n=>Promise.all(n.closest('.main-friends-sheet')!.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));\n " + needle)
(out / 'review.spec.ts').write_bytes(review.encode())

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
boot = boot.replace('async (page) => {', guard, 1)
(out / 'boot.cjs').write_bytes(boot.encode())
executable = subprocess.check_output(
    ['node', '-p', "require('playwright').chromium.executablePath()"], cwd=frontend,
).decode().strip()
config = {'browser': {'browserName': 'chromium', 'launchOptions': {
    'channel': 'chromium', 'headless': True, 'executablePath': executable,
}, 'contextOptions': {'serviceWorkers': 'block', 'hasTouch': True}}}
(out / 'cli.config.json').write_bytes((json.dumps(config) + '\n').encode())

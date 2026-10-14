"""Prepare the existing isolated fixture, with no phone/API access."""
from pathlib import Path
import json
import subprocess

here = Path(__file__).resolve().parent
root = here.parents[2]
frontend = root / 'rora-frontend'
out = frontend / 'output/playwright/feed-batch2'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
boot = (here.parent / 'feed-batch1/evidence/boot.cjs').read_text(encoding='utf-8')
boot = boot.replace('http://127.0.0.1:5193', 'http://127.0.0.1:4198')
guard = r"""async (page) => {
await page.route('**/*', route => {
  const u = new URL(route.request().url());
  if (u.origin === 'http://127.0.0.1:4198' && !/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname)) return route.continue();
  if (u.protocol === 'data:') return route.continue();
  return route.abort('blockedbyclient');
});
await page.routeWebSocket('**/*', ws => ws.close());
"""
(out / 'boot.cjs').write_bytes(boot.replace('async (page) => {', guard, 1).encode())
(out / 'vite.config.mjs').write_bytes(b"import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n")
executable = subprocess.check_output(['node', '-p', "require('playwright').chromium.executablePath()"], cwd=frontend).decode().strip()
config = {'browser': {'browserName': 'chromium', 'launchOptions': {'channel': 'chromium', 'headless': True, 'executablePath': executable}, 'contextOptions': {'serviceWorkers': 'block', 'hasTouch': True}}}
(out / 'cli.config.json').write_bytes((json.dumps(config) + '\n').encode())
review = '195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a:docs/reports/codex-ios-feed-batch1-corrected-review-2026-10-13-evidence/'
for name in ['lifecycleFixture.jsx', 'inbox-lifecycle.cjs', 'nested-dismiss.cjs']:
    source = subprocess.check_output(['git', 'show', review + name], cwd=root).decode()
    if name == 'inbox-lifecycle.cjs':
        start = source.index("const fixture='") + len("const fixture='")
        end = source.index("'", start)
        source = source[:start] + '/output/playwright/feed-batch2/lifecycleFixture.jsx' + source[end:]
    if name == 'nested-dismiss.cjs':
        source = source.replace("name:/comment/", "name:/open discussion/").replace("name:'Write a comment'", "name:'Join the discussion'")
    target = out / name if name.endswith('.jsx') else here / 'probes' / name
    target.write_bytes(source.encode())

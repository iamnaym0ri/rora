"""Materialize an isolated real-component fixture; never contact production."""
from pathlib import Path
import json, subprocess

root = Path(__file__).resolve().parents[4]
frontend = root / 'rora-frontend'
out = frontend / 'output/playwright/main-batch4-comments'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
fixture = (root / 'docs/reports/feed-batch3/fixture.jsx').read_text(encoding='utf-8')
fixture = fixture.replace("if (state.failure) { status = state.failure; data = { code: 'forbidden', message: 'Access unavailable' }; }", "if (state.failure) { status = state.failure; data = { code: state.failureCode ?? (state.failure === 503 ? 'service_unavailable' : 'forbidden'), message: state.failureMessage ?? (state.failure === 503 ? 'Comments temporarily unavailable' : 'Access unavailable') }; }")
fixture = fixture.replace('const packet = { verse:', 'const packet = state.packetOverride || { verse:')
fixture = fixture.replace("editedAt: '2026-10-14T23:00:00Z'", "editedAt: new Date().toISOString()")
fixture = fixture.replace("const row = { id: `new-${state.requests.length}`", "if (state.postMode === 'hold') await new Promise(resolve => { state.releasePost = resolve; });\n    const row = { id: `new-${state.requests.length}`")
(out / 'fixture.jsx').write_text(fixture, encoding='utf-8')
(out / 'index.html').write_text('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fonts/rora-fonts.css"></head><body><div id="root"></div><script type="module" src="./fixture.jsx"></script></body></html>', encoding='utf-8')
(out / 'vite.config.mjs').write_text("import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),server:{...original(env).server,proxy:{}},envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n", encoding='utf-8')
for engine in ['chromium', 'webkit']:
    exe = subprocess.check_output(['node', '-p', f"require('playwright').{engine}.executablePath()"], cwd=frontend, text=True).strip()
    launch = {'headless': True, 'executablePath': exe}
    if engine == 'chromium': launch['channel'] = 'chromium'
    (out / f'{engine}.config.json').write_text(json.dumps({'browser': {'browserName': engine, 'launchOptions': launch, 'contextOptions': {'serviceWorkers': 'block', 'viewport': {'width': 390, 'height': 844}}}}), encoding='utf-8')
print(str(out))

from pathlib import Path
import json, subprocess
here = Path(__file__).resolve().parent
frontend = here.parents[2] / 'rora-frontend'
out = frontend / 'output/playwright/feed-batch3'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
(out / 'fixture.jsx').write_bytes((here / 'fixture.jsx').read_bytes())
(out / 'index.html').write_text('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fonts/rora-fonts.css"></head><body><div id="root"></div><script type="module" src="./fixture.jsx"></script></body></html>')
(out / 'vite.config.mjs').write_text("import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n")
exe = subprocess.check_output(['node', '-p', "require('playwright').chromium.executablePath()"], cwd=frontend, text=True).strip()
(out / 'cli.config.json').write_text(json.dumps({'browser': {'browserName': 'chromium', 'launchOptions': {'channel': 'chromium', 'headless': True, 'executablePath': exe}, 'contextOptions': {'serviceWorkers': 'block', 'viewport': {'width': 390, 'height': 844}}}}))
webkit = subprocess.check_output(['node', '-p', "require('playwright').webkit.executablePath()"], cwd=frontend, text=True).strip()
(out / 'webkit.config.json').write_text(json.dumps({'browser': {'browserName': 'webkit', 'launchOptions': {'headless': True, 'executablePath': webkit}, 'contextOptions': {'serviceWorkers': 'block', 'viewport': {'width': 390, 'height': 844}}}}))
# Carry the existing two focused C01 consumer journeys, not the baseline suite.
cancel = subprocess.check_output(['git', 'show', 'e4df51ad:docs/reports/service-error-states/comments-consumer-probe.cjs'], cwd=frontend.parent, text=True, encoding='utf-8')
cancel = cancel.replace('http://127.0.0.1:4186', 'http://127.0.0.1:4187')
# WebKit can expose the pending paragraph and still-filled textarea in the
# same frame. Match the row, not the composer, without delaying the product.
cancel = cancel.replace("await sheet.getByText(later,{exact:true}).waitFor();", "await sheet.locator('.main-comments-threads').getByText(later,{exact:true}).waitFor();")
cancel = cancel.replace("await sheet.getByText('Existing root',{exact:true}).waitFor();", "await sheet.locator('.main-comments-threads').getByText('Existing root',{exact:true}).waitFor();")
(out / 'cancel-affected.cjs').write_text(cancel, encoding='utf-8')

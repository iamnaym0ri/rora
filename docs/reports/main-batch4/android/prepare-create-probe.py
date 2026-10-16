"""Isolated Create fixture, including mocked Android native keyboard events."""
from pathlib import Path
import json, subprocess
root = Path(__file__).resolve().parents[4]
frontend = root / 'rora-frontend'
out = frontend / 'output/playwright/main-batch4-create'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
(out / 'fixture.jsx').write_text((Path(__file__).with_name('create-fixture.jsx')).read_text(encoding='utf-8'), encoding='utf-8', newline='\n')
(out / 'index.html').write_text('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fonts/rora-fonts.css"></head><body><div id="root"></div><script type="module" src="./fixture.jsx"></script></body></html>', encoding='utf-8')
(out / 'vite.config.mjs').write_text("import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),define:{'import.meta.env.VITE_MOBILE_BUNDLED':JSON.stringify('1')},envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n", encoding='utf-8')
exe = subprocess.check_output(['node','-p',"require('playwright').chromium.executablePath()"],cwd=frontend,text=True).strip()
(out / 'chromium.config.json').write_text(json.dumps({'browser':{'browserName':'chromium','launchOptions':{'headless':True,'executablePath':exe,'channel':'chromium'},'contextOptions':{'serviceWorkers':'block','viewport':{'width':414,'height':896}}}}),encoding='utf-8')
print(out)

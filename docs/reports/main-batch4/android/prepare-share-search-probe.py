"""Real Share/Search components, isolated API and synthetic media only."""
from pathlib import Path
import json, runpy, subprocess
here = Path(__file__).resolve().parent
runpy.run_path(str(here / 'prepare-comments-probe.py'))
frontend = here.parents[3] / 'rora-frontend'
out = frontend / 'output/playwright/main-batch4-share-search'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
s = (frontend / 'output/playwright/main-batch4-comments/fixture.jsx').read_text(encoding='utf-8')
s = s.replace("import React, { useState }", "import { Capacitor } from '@capacitor/core';\nimport RecentSearches from '../../../src/main/components/RecentSearches.jsx';\nimport React, { useState }")
s = s.replace('nativeSessionBoundary.reset(90001,', "if (location.search.includes('native')) { Capacitor.isNativePlatform = () => true; Capacitor.getPlatform = () => 'android'; }\nnativeSessionBoundary.reset(90001,")
s = s.replace('state.openShare = () =>', "const [history, setHistory] = useState([{mode: 'people', query: 'Fixture history'}]);\n  state.history = history; state.selected = state.selected || [];\n  state.openShare = () =>")
s = s.replace('<MainCommentsSheet open=', '<RecentSearches mobile rows={history} onSelect={row => state.selected.push(row)} onDelete={row => setHistory(current => current.filter(item => item !== row))} onClear={() => setHistory([])} />\n    <MainCommentsSheet open=')
s = s.replace("target={{ type: 'verse-post'", "target={state.shareTarget || { type: 'verse-post'")
s = s.replace("data = { friends: Array.from({ length: 7 }, (_, i) => ({ id: i + 100, username: `friend${i + 1}` })) }", "data = { friends: state.friends }")
(out / 'fixture.jsx').write_text(s, encoding='utf-8', newline='\n')
(out / 'index.html').write_text('<!doctype html><html class="main-shell-viewport-lock"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fonts/rora-fonts.css"></head><body class="main-shell-viewport-lock"><div id="root" class="main-shell-viewport-lock"></div><script type="module" src="./fixture.jsx"></script></body></html>', encoding='utf-8')
(out / 'vite.config.mjs').write_text("import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),define:{'import.meta.env.VITE_MOBILE_BUNDLED':JSON.stringify('1'),'import.meta.env.VITE_BACKEND_URL':JSON.stringify('https://b4-media.invalid')},envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n", encoding='utf-8')
exe = subprocess.check_output(['node','-p',"require('playwright').chromium.executablePath()"],cwd=frontend,text=True).strip()
(out / 'chromium.config.json').write_text(json.dumps({'browser':{'browserName':'chromium','launchOptions':{'headless':True,'executablePath':exe,'channel':'chromium'},'contextOptions':{'serviceWorkers':'block','viewport':{'width':414,'height':896},'deviceScaleFactor':2}}}),encoding='utf-8')
# Carry unchanged picker/recovery probes with fixture URL changes.
# The boundary probe is maintained separately with explicit receipt ownership timing.
for name in ['share-picker.cjs', 'share-recovery.cjs']:
    original = (here.parents[1] / 'feed-batch3' / name).read_text(encoding='utf-8')
    (here / ('unit-5-' + name)).write_text(original.replace('127.0.0.1:4187','127.0.0.1:4194').replace('output/playwright/feed-batch3','output/playwright/main-batch4-share-search'),encoding='utf-8',newline='\n')
print(out)

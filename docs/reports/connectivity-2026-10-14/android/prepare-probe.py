from pathlib import Path
import json,subprocess
here=Path(__file__).resolve().parent
root=here.parents[3]
frontend=root/'rora-frontend'
out=frontend/'output/playwright/connectivity'
out.mkdir(parents=True,exist_ok=True);(out/'empty-env').mkdir(exist_ok=True)
(out/'availabilityFixture.jsx').write_bytes((here/'availabilityFixture.jsx').read_bytes())
(out/'vite.config.mjs').write_text("import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n",encoding='utf-8')
exe=subprocess.check_output(['node','-p',"require('playwright').chromium.executablePath()"],cwd=frontend,text=True).strip()
(out/'cli.config.json').write_text(json.dumps({'browser':{'browserName':'chromium','launchOptions':{'channel':'chromium','headless':True,'executablePath':exe},'contextOptions':{'serviceWorkers':'block'}}}),encoding='utf-8')

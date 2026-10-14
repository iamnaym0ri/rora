from pathlib import Path
import json,subprocess
here=Path(__file__).resolve().parent
frontend=here.parents[2]/'rora-frontend'
out=frontend/'output/playwright/service-errors'
out.mkdir(parents=True,exist_ok=True);(out/'empty-env').mkdir(exist_ok=True)
(out/'serviceFixture.jsx').write_bytes((here/'serviceFixture.jsx').read_bytes())
(out/'vite.config.mjs').write_text("import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n")
exe=subprocess.check_output(['node','-p',"require('playwright').chromium.executablePath()"],cwd=frontend,text=True).strip()
(out/'cli.config.json').write_text(json.dumps({'browser':{'browserName':'chromium','launchOptions':{'channel':'chromium','headless':True,'executablePath':exe},'contextOptions':{'serviceWorkers':'block','viewport':{'width':384,'height':824}}}}))

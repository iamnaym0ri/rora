import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from '../../../../rora-frontend/node_modules/playwright/index.mjs';
import ts from '../../../../rora-frontend/node_modules/typescript/lib/typescript.js';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const out = path.join(root, 'rora-frontend/output/playwright/main-batch4-look');
fs.mkdirSync(path.join(out, 'empty-env'), { recursive: true });
fs.copyFileSync(path.join(here, 'unit-10-look-fixture.jsx'), path.join(out, 'fixture.jsx'));
const baseline = execFileSync('git', ['show', '17ac23a817a7279118bb66363dc8699edec0b694:rora-frontend/src/main/messages/components/LookIntoRail.jsx'], { cwd: root }).toString()
  .replaceAll('"../../../components/', '"../../../src/components/').replaceAll('"../../utils/', '"../../../src/main/utils/').replaceAll('"../lib/', '"../../../src/main/messages/lib/');
fs.writeFileSync(path.join(out, 'BaselineRail.jsx'), baseline);
fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1" /></head><body><div id="root"></div><script type="module" src="./fixture.jsx"></script></body></html>');
const config = `import original from '../../../vite.config.js';
import {fileURLToPath} from 'node:url';
export default env=>({...original(env), envDir:fileURLToPath(new URL('./empty-env',import.meta.url)), cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url)), define:{...original(env).define, 'import.meta.env.VITE_MOBILE_BUNDLED':JSON.stringify('1'), 'import.meta.env.VITE_BACKEND_URL':JSON.stringify('https://b4-media.invalid')}});
`;
const configPath = path.join(out, 'vite.config.mjs');
if (!fs.existsSync(configPath) || fs.readFileSync(configPath, 'utf8') !== config) fs.writeFileSync(configPath, config);
fs.writeFileSync(path.join(out, 'chromium.config.json'), JSON.stringify({ browser: { browserName: 'chromium', launchOptions: { headless: true, executablePath: chromium.executablePath(), channel: 'chromium' }, contextOptions: { serviceWorkers: 'block', viewport: { width: 390, height: 844 } } } }));
// Carry U9's real-app journey; adapt only the local origin and the corrected
// option role. No app source is transpiled here; this is the existing API mock.
const helper = ts.transpileModule(fs.readFileSync(path.join(root, 'rora-frontend/tests/visual/helpers.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^import .*;$/gm, '').replace(/^export /gm, '');
const regression = fs.readFileSync(path.join(here, 'messages-navigation.cjs'), 'utf8')
  .replaceAll('4195', '4196').replaceAll('b4-navigation.invalid', 'b4-media.invalid')
  .replace("getByRole('button', { name: 'Everyone'", "getByRole('option', { name: 'Everyone'")
  .replace('/* EXISTING_API_FIXTURES */', `const {mockAuthenticatedApi} = (() => {\n${helper}\nreturn {mockAuthenticatedApi};})();`);
fs.writeFileSync(path.join(out, 'navigation-regression.cjs'), regression);
process.stdout.write('Isolated Look Into fixture and exact baseline prepared. No application build.\n');

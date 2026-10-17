import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../../rora-frontend/node_modules/playwright/index.mjs';
import ts from '../../../../rora-frontend/node_modules/typescript/lib/typescript.js';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const out = path.join(root, 'rora-frontend/output/playwright/main-batch4-look-discussion');
fs.mkdirSync(path.join(out, 'empty-env'), { recursive: true });
fs.copyFileSync(path.join(here, 'unit-11-fixture.jsx'), path.join(out, 'fixture.jsx'));
fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1" /></head><body><div id="root"></div><script type="module" src="./fixture.jsx"></script></body></html>');
fs.writeFileSync(path.join(out, 'vite.config.mjs'), `import original from '../../../vite.config.js';
import {fileURLToPath} from 'node:url';
export default env=>({...original(env),envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url)),define:{...original(env).define,'import.meta.env.VITE_MOBILE_BUNDLED':JSON.stringify('1'),'import.meta.env.VITE_BACKEND_URL':JSON.stringify('https://b4-discussion.invalid')}});`);
fs.writeFileSync(path.join(out, 'chromium.config.json'), JSON.stringify({ browser: { browserName: 'chromium', launchOptions: { headless: true, executablePath: chromium.executablePath(), channel: 'chromium' }, contextOptions: { serviceWorkers: 'block', viewport: { width: 390, height: 844 } } } }));
const helper = ts.transpileModule(fs.readFileSync(path.join(root, 'rora-frontend/tests/visual/helpers.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^import .*;$/gm, '').replace(/^export /gm, '');
for (const [source, output] of [['unit-11-app.cjs', 'app.cjs'], ['messages-navigation.cjs', 'navigation.cjs']]) {
  const probe = fs.readFileSync(path.join(here, source), 'utf8').replaceAll('4195', '4197').replaceAll('b4-navigation.invalid', 'b4-discussion.invalid')
    .replace("getByRole('button', { name: 'Everyone'", "getByRole('option', { name: 'Everyone'")
    .replace('/* EXISTING_API_FIXTURES */', `const {mockAuthenticatedApi} = (() => {\n${helper}\nreturn {mockAuthenticatedApi};})();`);
  fs.writeFileSync(path.join(out, output), probe);
}
process.stdout.write('Isolated real Look Into discussion fixture prepared; no build.\n');

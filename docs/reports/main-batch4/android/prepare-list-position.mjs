import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from '../../../../rora-frontend/node_modules/typescript/lib/typescript.js';
import { chromium } from '../../../../rora-frontend/node_modules/playwright/index.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const out = path.join(root, 'rora-frontend/output/playwright/main-batch4-list-position');
fs.mkdirSync(path.join(out, 'empty-env'), { recursive: true });
const helper = ts.transpileModule(fs.readFileSync(path.join(root, 'rora-frontend/tests/visual/helpers.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^import .*;$/gm, '').replace(/^export /gm, '');
for (const [source, output] of [['unit-12-lists.cjs', 'probe.cjs'], ['messages-navigation.cjs', 'navigation.cjs'], ['unit-15-catalog.cjs', 'catalog.cjs'], ['unit-16-attachments.cjs', 'attachments.cjs']]) {
  const probe = fs.readFileSync(path.join(here, source), 'utf8').replaceAll('4195', '4198').replaceAll('b4-navigation.invalid', 'b4-list.invalid')
    .replace("getByRole('button', { name: 'Everyone'", "getByRole('option', { name: 'Everyone'")
    .replace('/* EXISTING_API_FIXTURES */', `const {mockAuthenticatedApi} = (() => {\n${helper}\nreturn {mockAuthenticatedApi};})();`);
  fs.writeFileSync(path.join(out, output), probe);
}
fs.writeFileSync(path.join(out, 'vite.config.mjs'), `import original from '../../../vite.config.js';
import {fileURLToPath} from 'node:url';
export default env=>({...original(env),server:{...original(env).server,proxy:{}},envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url)),define:{...original(env).define,'import.meta.env.VITE_BACKEND_URL':JSON.stringify('https://b4-list.invalid')}});`);
fs.writeFileSync(path.join(out, 'chromium.config.json'), JSON.stringify({ browser: { browserName: 'chromium', launchOptions: { headless: true, executablePath: chromium.executablePath(), channel: 'chromium' }, contextOptions: { serviceWorkers: 'block', viewport: { width: 390, height: 844 } } } }));
process.stdout.write('Isolated list-position helpers/config prepared; no application build.\n');

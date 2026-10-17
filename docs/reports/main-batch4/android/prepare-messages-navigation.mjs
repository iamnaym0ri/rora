// Test-fixture preparation only; no application build or environment changes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from '../../../../rora-frontend/node_modules/typescript/lib/typescript.js';
import { chromium } from '../../../../rora-frontend/node_modules/playwright/index.mjs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const out = path.join(root, 'rora-frontend/output/playwright/main-batch4-navigation');
fs.mkdirSync(path.join(out, 'empty-env'), { recursive: true });
const inputs = {
  'unit-8-comments-viewport.md': '4650358fba87498c14fba24bc8d0e2cd2250c33f5cf76be998a2c8de562b3032',
  'unit-8-integrity.json': '839e74d81edbaee1626c55900e5cf3c29cf72759c12a239f15b220210a33e4a8',
};
for (const [name, expected] of Object.entries(inputs)) {
  const bytes = execFileSync('git', ['show', `47bcb917265a0929b8c6f19334660222a9fb493b:docs/reports/main-batch4/android/${name}`], { cwd: root });
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== expected) throw Error(`Input mismatch: ${name}`);
}
const helper = fs.readFileSync(path.join(root, 'rora-frontend/tests/visual/helpers.ts'), 'utf8');
const compiled = ts.transpileModule(helper, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const fixtureCode = compiled.replace(/^import .*;$/gm, '').replace(/^export /gm, '');
const probe = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/android/messages-navigation.cjs'), 'utf8');
fs.writeFileSync(path.join(out, 'probe.cjs'), probe.replace('/* EXISTING_API_FIXTURES */', `const {mockAuthenticatedApi} = (() => {\n${fixtureCode}\nreturn {mockAuthenticatedApi};})();`));
const config = `import original from '../../../vite.config.js';
import {fileURLToPath} from 'node:url';
export default env=>({...original(env), envDir:fileURLToPath(new URL('./empty-env',import.meta.url)), cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url)), define:{...original(env).define, 'import.meta.env.VITE_BACKEND_URL':JSON.stringify('https://b4-navigation.invalid')}});
`;
const configPath = path.join(out, 'vite.config.mjs');
if (!fs.existsSync(configPath) || fs.readFileSync(configPath, 'utf8') !== config) fs.writeFileSync(configPath, config);
fs.writeFileSync(path.join(out, 'chromium.config.json'), JSON.stringify({ browser: { browserName: 'chromium', launchOptions: { headless: true, executablePath: chromium.executablePath(), channel: 'chromium' }, contextOptions: { serviceWorkers: 'block', viewport: { width: 390, height: 844 } } } }));
process.stdout.write('Exact input artifacts 2/2 match; isolated helpers/config prepared.\n');

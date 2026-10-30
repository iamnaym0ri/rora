import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args);
const read = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const write = (name, data) => writeFileSync(new URL(name, import.meta.url), `${JSON.stringify(data, null, 2)}\n`);
const base = 'd43b904f8ce7149fb5b0860b2c37629d41ebfd13', server = '454708c580a11997e367e5252ae15768ba9b5dcd';
const inputFiles = {
  'round2-signup-gates.md':'b8304203f641d95d1980f00d82453ebac33e78f924b0af181db492dc488cd211',
  'context.md':'e4ffb2d466697626f3c53ecc075b44474ac75ac64f9c35fff09a3cbd04650a82',
  'evidence/round2-signup-gates/verification.json':'565b46f4627695e0b6e72a6becd7966364cbabfebc6c6b0872feef79798ea87c',
  'evidence/round2-signup-gates/legal-binding-request.json':'750235c20d72ba33d85a2454ac8963595b84553558a053bc50df996aa26416ac',
};
for (const [file, expected] of Object.entries(inputFiles)) assert.equal(hash(git('show', `${base}:docs/reports/platform-sweep-2026-10/android/${file}`)), expected);
const contract = git('show', `${server}:docs/reports/platform-sweep-2026-10/server/contracts/app-version-contract.json`);
assert.equal(JSON.parse(contract).version, 'app-version-2026-10-29.2');
writeFileSync(new URL('source-app-version-contract.json', import.meta.url), contract);
const localRelease = read('shared/legal/release.json'), serverRelease = JSON.parse(git('show', `${server}:shared/legal/release.json`));
assert.equal(localRelease.activationAllowed, false); assert.equal(serverRelease.activationAllowed, false);
const files = Object.fromEntries(Object.entries(localRelease.sourceBindings).flatMap(([path, current]) => {
  const required = hash(readFileSync(path));
  return current === required ? [] : [[path, { current, required, serverAt454708c5: serverRelease.sourceBindings[path] || null }]];
}));
const serverMismatch = Object.entries(files).filter(([, item]) => item.required !== item.serverAt454708c5).map(([path]) => path);
assert.deepEqual(serverMismatch.sort(), ['rora-frontend/src/Auth.jsx','rora-frontend/src/axios.jsx','rora-frontend/src/main.jsx'].sort());
write('legal-binding-request.json', { base, comparedServer: server, activationAllowed: false, files, refreshAgainstLatestServer: serverMismatch,
  instruction: 'Server-owned bindings only. Apply exact required hashes from this client source; previous nine-file request is satisfied at 454708c5. Keep activationAllowed=false. No legal text changed.' });
const browserText = readFileSync(new URL('browser.txt', import.meta.url), 'utf8');
const browser = JSON.parse(browserText.match(/### Result\s+(\{[^\r\n]+\})/)[1]);
assert.equal(browser.checks, 38); assert.equal(browser.external, 0); assert.equal(browser.unexpectedNetwork, 0);
const node = readFileSync(new URL('node.txt', import.meta.url), 'utf8');
assert.match(node, /pass 15/); assert.match(node, /fail 0/);
assert(read(new URL('eslint.json', import.meta.url)).every(r => r.errorCount === 0 && r.warningCount === 0));
const paths = ['src/Auth.jsx','src/axios.jsx','src/main.jsx','src/platform/NativePlatformBridge.jsx',
  'src/platform/appVersionPolicy.js','src/platform/installedBuild.js','src/platform/AppUpdateGate.jsx','src/platform/appUpdate.css',
  'tests/appVersionPolicy.test.mjs','tests/fixtures/platform-sweep-update.jsx','tests/fixtures/platform-sweep-update.html','tests/fixtures/platform-sweep-update.browser.mjs'];
const sourceHashes = Object.fromEntries(paths.map(p => [`rora-frontend/${p}`, hash(readFileSync(`rora-frontend/${p}`))]));
const screenshots = {};
for (const name of ['android-412','large-text','missing-store','cold']) {
  const target = `update-${name}.png`;
  copyFileSync(`output/playwright/${target}`, new URL(target, import.meta.url));
  screenshots[target] = hash(readFileSync(new URL(target, import.meta.url)));
}
const guards = ['rora-frontend','rora-landing','rora-waitlist'].map(dir => ({ path: `${dir}/vercel.json`, disabled: read(`${dir}/vercel.json`).git.deploymentEnabled === false }));
assert(guards.every(g => g.disabled));
const ledger = 'docs/reports/platform-sweep-2026-10/android/social-ledger.md';
assert.equal(hash(readFileSync(ledger)), hash(git('show', `${base}:${ledger}`)));
const result = { at: new Date().toISOString(), execution: 'android-mvu81q08-cj919.a1', base, server,
  inputArtifactsVerified: Object.keys(inputFiles).length, contractSha256: hash(contract),
  ids: ['PS-COMPAT-ANDROID-409','R-022'], proposedStatus: 'fixed-unverified',
  nodeTests: { passed: 15, failed: 0 }, browser, lint: { errors: 0, warnings: 0 },
  sourceHashes, screenshots, guards, activationAllowed: false, socialLedgerUnchanged: true,
  localBindingMismatches: Object.keys(files), bindingRefreshAgainstLatestServer: serverMismatch,
  ordinaryBuild: 'not attempted; source bindings require server refresh', phone: 'untouched; installed/physical proof pending',
  verdict: 'Source and synthetic browser fixture evidence only; no native/installed/live/independent review or owner acceptance' };
write('verification.json', result);
process.stdout.write(JSON.stringify({ inputs: 4, node: 15, browser: browser.checks, localMismatches: Object.keys(files).length, serverMismatch }) + '\n');

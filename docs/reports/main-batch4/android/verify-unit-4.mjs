import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const start = 'd0ab336ccaaf5e5f629ef3eb8520dac32665e7d3';
const implementation = '66beaf5fefb873674a1ec831e7ead27daa8d730b';
const input = '2e6d1d4646036e1a7e240c33176f8623a385a93c';
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const bytes = (commit, file) => execFileSync('git', ['show', `${commit}:${file}`], { cwd: root });
const sha = value => createHash('sha256').update(value).digest('hex');
const supplied = {
  'docs/reports/main-batch4/ios/unit-2-create.md': 'f9280f69454fabf9040fcdca7a641756edd52aaa4f3419f09025ceaab98e1dd7',
  'docs/reports/main-batch4/ios/unit-2-create/evidence.json': 'eb7c385cf0904b7a98ef091e00cb3afa02d31b2fa6cd2f865d5faa3cc2d511c3',
  'docs/reports/main-batch4/index.md': '8bc108f304955f267fab7e14256216fc26f6f7647a63a4540dd3a58647b11ba6',
};
for (const [file, expected] of Object.entries(supplied)) if (sha(bytes(input, file)) !== expected) throw Error(`Input mismatch: ${file}`);
const release = assertLegalArtifactIntegrity({ verifySources: true });
if (release.activationAllowed !== false) throw Error('Activation changed');
const changed = git('diff', '--name-only', start, implementation).split('\n').filter(Boolean);
if (changed.some(file => !file.startsWith('rora-frontend/src/') && !file.startsWith('docs/reports/main-batch4/android/') && file !== 'shared/legal/release.json')) throw Error('Scope mismatch');
const beforeLegal = JSON.parse(bytes(start, 'shared/legal/release.json'));
const afterLegal = JSON.parse(bytes(implementation, 'shared/legal/release.json'));
const bindingsChanged = Object.keys(afterLegal.sourceBindings).filter(file => beforeLegal.sourceBindings[file] !== afterLegal.sourceBindings[file]);
if (bindingsChanged.length !== 2 || bindingsChanged.some(file => !['rora-frontend/src/pages/VerseGenerateFlow.jsx', 'rora-frontend/src/main/sections/VersesSection.jsx'].includes(file))) throw Error('Unexpected binding changes');
beforeLegal.sourceBindings = afterLegal.sourceBindings;
if (JSON.stringify(beforeLegal) !== JSON.stringify(afterLegal)) throw Error('Nonbinding legal change');
const files = changed.filter(file => file.startsWith('rora-frontend/src/'));
for (const file of files) if (sha(bytes(implementation, file)) !== sha(fs.readFileSync(path.join(root, file)))) throw Error(`Runtime changed after implementation: ${file}`);
const webkit = ['unit-4-final.webkit.json', 'unit-4-comments-regression.webkit.json'];
for (const name of webkit) {
  const evidence = JSON.parse(fs.readFileSync(path.join(here, name), 'utf8'));
  if (evidence.results.length !== 3 || evidence.results.some(result => !result.pass)) throw Error(`Failed browser evidence: ${name}`);
}
const chromium = {};
for (const name of ['unit-4-geometry.chromium.txt', 'unit-4-interactions.chromium.txt', 'unit-4-native-keyboard.chromium.txt']) {
  const text = fs.readFileSync(path.join(here, name), 'utf8');
  if (text.includes('### Error')) throw Error(`Failed CLI evidence: ${name}`);
  chromium[name] = JSON.parse(text.match(/### Result\s*\n([^\r\n]+)/)?.[1] || 'null');
  if (!chromium[name]) throw Error(`Missing CLI evidence: ${name}`);
}
const receipt = {
  start, implementation, input, inputMessage: 'c8dda817-8ae5-4acf-a79c-c9b3fb00d424', suppliedArtifactsMatched: supplied,
  inheritedNativeReportHash: sha(bytes(input, 'docs/reports/main-batch4/ios/unit-1-native.md')),
  evidenceReviewCaution: { message: 'cfefcb0a-e2c8-4ea7-ac28-49230b516d37', sequence: 75, finding: 'B4-IOS-R1: state-dependent header paint loss remains open; DOM bounds do not prove painted header visibility' },
  sourceHashes: Object.fromEntries(files.map(file => [file, sha(bytes(implementation, file))])),
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`), backendTree: git('rev-parse', `${implementation}:backend-logic`),
  backendAndNativeUnchanged: !git('diff', '--name-only', start, implementation, '--', 'backend-logic', 'rora-frontend/ios', 'rora-frontend/android'),
  legalBindingsMatched: Object.keys(release.sourceBindings).length, bindingsChanged, activationAllowed: release.activationAllowed,
  focusedLint: '4 changed JS/JSX files passed', focusedTests: 'verseGenerateLogic.contract.mjs: 44 passed',
  chromium, webkit, screenshot: { kind: 'Chromium browser fixture, not phone evidence', file: 'unit-4-create-browser.png', sha256: sha(fs.readFileSync(path.join(here, 'unit-4-create-browser.png'))) },
  physicalKeyboardCertified: false, initialCaretCertified: false, builtOrInstalled: false, phoneAccess: false,
};
fs.writeFileSync(path.join(here, 'unit-4-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ implementation, suppliedArtifacts: 3, legalBindings: receipt.legalBindingsMatched, sources: files.length, backendAndNativeUnchanged: receipt.backendAndNativeUnchanged }) + '\n');

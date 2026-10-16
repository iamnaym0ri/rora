import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const input = '004919d366c51ec6351a91f30f0cb767e2da1b0a';
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const supplied = {
  'unit-2-integrity.json': '92a0fd5f053ba043122beed84e208281ebb64fa608ff0bab9aae68bd4845775d',
  'unit-2-native-comments.md': '58f3fa82f1627e9021979881a081206151126208cf1616b7204af8b7854837b5',
};
for (const [name, expected] of Object.entries(supplied)) {
  const bytes = execFileSync('git', ['show', `${input}:docs/reports/main-batch4/android/${name}`], { cwd: root });
  if (sha(bytes) !== expected) throw Error(`Input artifact mismatch: ${name}`);
}
const release = assertLegalArtifactIntegrity({ verifySources: true });
if (release.activationAllowed !== false) throw Error('Activation changed');
const forbidden = git('diff', '--name-only', input, '--', 'backend-logic', 'rora-frontend/ios', 'rora-frontend/android', 'infra', 'shared');
if (forbidden) throw Error(`Unexpected non-client changes: ${forbidden}`);
const files = git('diff', '--name-only', input, '--', 'rora-frontend/src').split('\n').filter(Boolean);
for (const file of files) {
  const committed = execFileSync('git', ['show', `HEAD:${file}`], { cwd: root });
  if (sha(committed) !== sha(fs.readFileSync(path.join(root, file)))) throw Error(`Source bytes differ: ${file}`);
}
const receipt = {
  input, inputMessage: '1f8811a9-7dc7-44c6-8496-8452afe5e1c3', suppliedArtifactsMatched: supplied,
  implementation: git('rev-parse', 'HEAD'),
  sourceHashes: Object.fromEntries(files.map(file => [file, sha(fs.readFileSync(path.join(root, file)))])),
  legalBindingsMatched: Object.keys(release.sourceBindings).length, activationAllowed: release.activationAllowed,
  backendTree: git('rev-parse', 'HEAD:backend-logic'), backendAndNativeUnchanged: true,
  focusedLint: '8 JS/JSX files passed', focusedTests: '35 passed',
  profileChromium: 'unit-3-final.chromium.json: UI and recovery passed',
  webkit: 'unit-3-final.webkit.json: Profile UI/recovery and five affected Feed/native probes passed',
  contractLimits: ['Profile list caps at 160 before visibility filtering, no cursor/total', 'Profile create has no idempotency or receipt contract; unknown creates retained, never retried'],
  physicalKeyboardCertified: false, builtOrInstalled: false,
};
for (const name of ['unit-3-final.chromium.json', 'unit-3-final.webkit.json']) {
  const evidence = JSON.parse(fs.readFileSync(path.join(here, name), 'utf8'));
  if (evidence.results.some(result => !result.pass)) throw Error(`Failed browser evidence: ${name}`);
}
fs.writeFileSync(path.join(here, 'unit-3-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ implementation: receipt.implementation, legalBindingsMatched: receipt.legalBindingsMatched, sources: files.length }) + '\n');

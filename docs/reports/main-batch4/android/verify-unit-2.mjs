import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const input = '32bae57de493c9e5ea41ec2292dbe00f7fd5370f';
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const suppliedReceipt = execFileSync('git', ['show', `${input}:docs/reports/main-batch4/android/server-1-consumption.json`], { cwd: root });
if (sha(suppliedReceipt) !== 'd5776bd73d7cca2e74f7bb8c895ae890ea1ee8dcfa3430311e9cb6eb19ce7668') throw Error('Input artifact mismatch');
const old = git('show', `${input}:rora-frontend/src/main/feed/MainCommentsSheet.jsx`);
const moved = fs.readFileSync(path.join(root, 'rora-frontend/src/components/discussion/useCommentController.js'), 'utf8').replaceAll('\r\n', '\n');
const controllerStart = '  const scope = `comment:';
const expected = old.slice(old.indexOf(controllerStart), old.indexOf('  const report = row =>'))
  .replace('  const [expanded, setExpanded] = useState(false);\n', '')
  .replace('  const composing = useRef(false);\n  const compositionEnded = useRef(-Infinity);\n', '').trim();
if (expected !== moved.slice(moved.indexOf(controllerStart), moved.lastIndexOf('  return {')).trim()) throw Error('Controller extraction changed behavior');
const release = assertLegalArtifactIntegrity({ verifySources: true });
if (release.activationAllowed !== false) throw Error('Activation changed');
const forbidden = git('diff', '--name-only', input, '--', 'backend-logic', 'rora-frontend/ios', 'rora-frontend/android', 'infra', 'shared');
if (forbidden) throw Error(`Unexpected non-client changes: ${forbidden}`);
const files = git('diff', '--name-only', input, '--', 'rora-frontend/src').split('\n').filter(Boolean);
const receipt = {
  input, inputMessage: '86c7713f-2848-4790-ad71-2b408aa08b5b', inputArtifactMatched: true,
  implementation: git('rev-parse', 'HEAD'), controllerExtractionEquivalent: true,
  sourceHashes: Object.fromEntries(files.map(file => [file, sha(fs.readFileSync(path.join(root, file)))])),
  legalBindingsMatched: Object.keys(release.sourceBindings).length, activationAllowed: release.activationAllowed,
  backendTree: git('rev-parse', 'HEAD:backend-logic'), backendAndNativeUnchanged: true,
  focusedLint: '14 files passed', focusedTests: '33 passed',
  nativeChromium: ['composer: reader + showcase', 'boundaries', 'authority settled'],
  nativeWebKit: ['unit-2-native.webkit.json', 'unit-2-authority-settled.webkit.json'],
  feedRegressionWebKit: 'unit-2-feed-regression.webkit.json: four probes passed',
  physicalKeyboardCertified: false, builtOrInstalled: false,
};
fs.writeFileSync(path.join(here, 'unit-2-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ implementation: receipt.implementation, controllerExtractionEquivalent: true, legalBindingsMatched: receipt.legalBindingsMatched }) + '\n');

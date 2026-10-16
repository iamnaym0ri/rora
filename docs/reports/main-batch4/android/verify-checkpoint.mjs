import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const base = '8de78a8b100e91055ed02401c9864bdb53af21c2';
const expected = { root: '617da20b62e52fe179324703d13dc4a852dd1aad', frontend: '21ff1fa264ff690d8ca5dbef0718e01e0a9a778f', backend: '42a5b36b0708e8428afd36fa468943a7db7401fe' };
for (const [key, suffix] of [['root', '^{tree}'], ['frontend', ':rora-frontend'], ['backend', ':backend-logic']]) {
  if (git('rev-parse', `${base}${suffix}`) !== expected[key]) throw Error(`Baseline ${key} mismatch`);
}
git('merge-base', '--is-ancestor', '5d8e78da4ccc2918678b1d188a42be6913d9bd04', base);
git('merge-base', '--is-ancestor', base, 'HEAD');
const forbidden = git('diff', '--name-only', base, '--', 'backend-logic', 'rora-frontend/ios', 'rora-frontend/android', 'infra');
if (forbidden) throw Error(`Unexpected platform/backend changes: ${forbidden}`);
const release = assertLegalArtifactIntegrity({ verifySources: true });
if (release.activationAllowed !== false) throw Error('Legal activation changed');
const files = git('diff', '--name-only', base, '--', 'rora-frontend/src').split('\n').filter(Boolean);
const receipt = {
  base, trees: expected, branch: git('branch', '--show-current'),
  codeFiles: Object.fromEntries(files.map(file => [file, createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')])),
  legalBindingsMatched: Object.keys(release.sourceBindings).length, activationAllowed: release.activationAllowed,
  backendAndNativeUnchanged: true, buildOrInstallPerformed: false,
};
fs.writeFileSync(path.join(here, 'unit-1-integrity.json'), `${JSON.stringify(receipt, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(receipt)}\n`);

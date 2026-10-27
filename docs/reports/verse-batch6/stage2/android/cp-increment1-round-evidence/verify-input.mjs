import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source = 'fb33769f644258913637b24703deca2ccea73210';
const files = {
  'docs/reports/verse-batch6/stage2/server/cp-r2-turn7.md': '4d18a23d98278d80265eba1b9d9defc50b4a2d0ed33726db415194e49a3eec58',
  'backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json': '0849e92addeb5bcf8bb7f17a97c7a1439ea061895b68c1fb0a1ed11459e7ce37',
  'docs/reports/verse-batch6/contracts.md': '7f526c9136636c1a6ea8b7b93f74c8d67a58821c53acf7c885ff573486b6630c',
  'docs/reports/verse-batch6/stage2/evidence/s2-r2-turn7-tests.txt': '83236128a3a79cd822048b9105e3aac364bd16885d016d43ec9d6781dea73714',
  'shared/contracts/verseCommandPanel/v1/fixtures/roles.removal-unavailable.json': '88de8dcf0fb0213f3837727f01d7a650760ed3d2fddb071209bfc3b622468ce7',
  'docs/reports/verse-batch6/stage2/release-proposal-stage2.md': 'e867570fc82836c417a441a19e1f325ef17f7a0c7d2b9d8eef4a24d5f0e50f6a',
  'docs/batch6/agent-context/server.md': '2abc3aa1b755c68bfefaffd9b81c63bc54050b363836550b78271dd1a3fb5152',
};
for (const [path, hash] of Object.entries(files)) assert.equal(createHash('sha256').update(execFileSync('git', ['show', `${source}:${path}`])).digest('hex'), hash, path);
const manifest = JSON.parse(readFileSync('rora-frontend/tests/fixtures/verse-cp-s2-8/provenance.json'));
for (const f of manifest.files) assert.equal(createHash('sha256').update(readFileSync(`rora-frontend/tests/fixtures/verse-cp-s2-8/${f.path.split('/').at(-1)}`)).digest('hex'), f.sha256);
const legal = JSON.parse(readFileSync('shared/legal/release.json'));
assert.equal(legal.activationAllowed, false);
const changed = execFileSync('git', ['diff', '--name-only', '549871a78', '--', 'rora-frontend/src'], { encoding: 'utf8' }).trim().split('\n');
const bindings = changed.filter(p => legal.sourceBindings[p]);
const mismatches = bindings.filter(p => createHash('sha256').update(readFileSync(p)).digest('hex') !== legal.sourceBindings[p]);
assert.deepEqual(mismatches, []);
writeFileSync(new URL('./input-verification.json', import.meta.url), JSON.stringify({ source, proof: 'C/source', hashesVerified: Object.keys(files).length, fixturesVerified: manifest.files.length, deployed: false, files, changedLegalBindings: bindings, activationAllowed: false }, null, 2) + '\n');
process.stdout.write('PASS 7 server artifacts, 4 fixture bytes, changed legal-binding scope; activationAllowed=false\n');

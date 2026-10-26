import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source = 'e0854ff535a69717833ab50153142b5e11b187fe';
const inputs = {
  'docs/reports/verse-batch6/stage2/server/cp-r2-turn26.md': '064c430653ed67b4a0606725738877f74b1e24cb4610d192638caa29b43e6eb3',
  'docs/reports/verse-batch6/contracts.md': 'f91d7fb87c26eef04f508900b74de0f89cee91d58af901a350d140661de1eb2a',
  'docs/reports/verse-batch6/stage2/server/cp05-contract-map.md': 'c379480e1919fdcba70278c49e54a2c086d59be36572ebae04aeb9e38b6aab27',
  'docs/reports/verse-batch6/stage2/evidence/s2-r2-turn26-tests.txt': '49382374624f589be302de69f7ec46326b788d1ef1529fba8749b3d359f6a97f',
  'docs/reports/verse-batch6/stage2/release-proposal-stage2.md': 'e3f83477ddc5cbf6f7a8af8bb260e3f90069ecd664bb08c9367d4870bcee0e99',
  'backend-logic/scripts/sql/B6S2_2026-10-26_verse_resource_operation_identity.sql': 'b8214b3a74c2f8e24ecb88922e9745330a7a35aad16e8f8dfdd8703174c28287',
  'docs/batch6/agent-context/server.md': 'a8f6f0ac347f99d685d76f36e4cfb24804b839a7fdf3e527b0b4b7053f7b0e31',
};
for (const [path, sha] of Object.entries(inputs)) assert.equal(createHash('sha256').update(execFileSync('git', ['show', `${source}:${path}`])).digest('hex'), sha, path);
const trees = {};
for (const path of ['backend-logic', 'shared/contracts']) {
  const read = ref => execFileSync('git', ['rev-parse', `${ref}:${path}`], { encoding: 'utf8' }).trim();
  assert.equal(read('HEAD'), read(source)); trees[path] = read(source);
}
writeFileSync(new URL('inputs.json', import.meta.url), JSON.stringify({ source, inputs, trees, matched: true }, null, 2) + '\n');
process.stdout.write('Seven exact input artifact hashes and both source trees match.\n');

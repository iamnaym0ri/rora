import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const base = new URL('.', import.meta.url);
const path = 'C:/rw/verse-s2-out/s2-cp-inc1-s2-11.apk';
const data = readFileSync(path), entries = readZip(data);
const config = JSON.parse(entryBytes(data, entries.find(e => e.name === 'assets/capacitor.config.json')));
const js = entries.filter(e => e.name.startsWith('assets/public/') && e.name.endsWith('.js')).map(e => entryBytes(data, e).toString('utf8')).join('\n');
assert.equal(config.server.hostname, 'localhost');
for (const marker of ['__CP02_FIXTURE__', '/__cp02/', 'b6-reader-fixture.local']) assert.equal(js.includes(marker), false, marker);
const artifact = JSON.parse(readFileSync(new URL('ordinary-artifact.json', base), 'utf8').replace(/^\uFEFF/, ''));
assert.deepEqual(artifact.issues, []); assert.deepEqual(artifact.forbidden, []);
assert.equal(artifact.webAssets.matchedSource, 'dist-mobile');
assert.deepEqual(artifact.webAssets.missing, []); assert.deepEqual(artifact.webAssets.changed, []);
const signature = readFileSync(new URL('signature.txt', base), 'utf8');
assert.ok(signature.includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const receipt = {
  proof: 'C / built artifact only, NOT installed',
  source: '2d8c2e7c0e664a54f870c98af3f6320429ddde7d',
  serverSource: 'd3a9cf4afc92ea7391dbd2df062e7f040c65a0d8',
  sharedClientTree: execFileSync('git', ['rev-parse', '2d8c2e7c:rora-frontend/src'], { encoding: 'utf8' }).trim(),
  path, sha256: createHash('sha256').update(data).digest('hex'), bytes: data.length,
  packagedAssets: artifact.webAssets.packaged, allAssetsMatch: true, fixtureAbsent: true,
  signatureMatchesInstalledBaseline: true, activationAllowed: false,
  installed: false, reason: 'Fresh owner safe stopping point required; live bug-report sheet/recent activity.',
};
writeFileSync(new URL('build-receipt.json', base), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify(receipt, null, 2) + '\n');

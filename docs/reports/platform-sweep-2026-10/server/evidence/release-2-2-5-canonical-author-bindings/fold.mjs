// Mechanical fold of #2062; derives values using the unchanged scanner.
import './virtual-peer.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { buildAll } from '../../../../../../backend-logic/tests/commandPanelFreeze/regenerate.mjs';

const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const input = JSON.parse(fs.readFileSync(new URL('./inputs.json', import.meta.url)));
const show = path => execFileSync('git', ['show', `${input.base}:${path}`], { cwd: root, encoding: 'utf8' });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const freezePath = input.freezeRequest.path;
const beforeFreeze = show(freezePath);
const expectedFreeze = JSON.parse(beforeFreeze);
const select = row => row.intents.join('|') === 'OPEN_POST_MODAL';
const generated = buildAll()['intent-surface.json'].arms.filter(select);
assert.equal(generated.length, 1);
assert.deepEqual(generated[0], input.peerIntent);
assert.equal(expectedFreeze.arms.filter(select).length, 1);
const row = expectedFreeze.arms.find(select);
for (const [field, { from, to }] of Object.entries(input.freezeRequest.changes)) {
  assert.equal(row[field], from);
  assert.equal(generated[0][field], to);
  row[field] = to;
}
// Keep every other property, including line metadata, exactly as frozen.
const expectedFreezeBytes = JSON.stringify(expectedFreeze, null, 2) + '\n';
const beforeRelease = show('shared/legal/release.json');
const expectedRelease = JSON.parse(beforeRelease);
for (const { path, before, after } of input.changes) {
  assert.equal(expectedRelease.sourceBindings[path], before);
  expectedRelease.sourceBindings[path] = after;
}
assert.equal(expectedRelease.activationAllowed, false);
assert.equal(Object.keys(expectedRelease.sourceBindings).length, 357);
const expectedReleaseBytes = JSON.stringify(expectedRelease, null, 2) + '\n';
const files = [
  [freezePath, beforeFreeze, expectedFreezeBytes],
  ['shared/legal/release.json', beforeRelease, expectedReleaseBytes],
];
if (process.argv.includes('--apply')) {
  // All input/derivation assertions pass before either file is changed.
  for (const [path, before] of files) assert.equal(fs.readFileSync(resolve(root, path), 'utf8'), before);
  for (const [path, , after] of files) fs.writeFileSync(resolve(root, path), after);
}
for (const [path, , after] of files) assert.equal(fs.readFileSync(resolve(root, path), 'utf8'), after);
const result = {
  base: input.base, peer: input.peer,
  derivedIntent: generated[0],
  changes: input.freezeRequest.changes,
  bindingChanges: input.changes,
  unchangedBindings: 356,
  otherFrozenFieldsAndReleaseMetadataUnchanged: true,
  activationAllowed: false,
  files: files.map(([path, before, after]) => ({ path, beforeSha256: sha(before), afterSha256: sha(after) })),
  scannerSha256: sha(fs.readFileSync(resolve(root, 'backend-logic/tests/commandPanelFreeze/intentSurface.mjs'))),
  generatorSha256: sha(fs.readFileSync(resolve(root, 'backend-logic/tests/commandPanelFreeze/regenerate.mjs'))),
  clientWrites: false,
};
fs.writeFileSync(new URL('./fold-proof.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result) + '\n');

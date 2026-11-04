// Deliberate W26 regeneration via the existing generator, restricted to two fields.
// Reads exact Android Git blobs virtually; never writes client files or guard code.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const input = JSON.parse(fs.readFileSync(new URL('./inputs.json', import.meta.url)));
const prefix = resolve(root, 'rora-frontend/src') + '/';
const show = path => execFileSync('git', ['show', `${input.peer}:${path}`], { cwd: root });
const names = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', input.peer, '--', 'rora-frontend/src'], { cwd: root, encoding: 'utf8' }).trim().split('\n'));
const cache = new Map();
const read = fs.readFileSync, stat = fs.statSync;
const pathOf = p => p instanceof URL ? fileURLToPath(p) : typeof p === 'string' ? resolve(p) : '';
function blob(p) {
  const full = pathOf(p);
  if (!full.startsWith(prefix)) return null;
  const relative = full.slice(root.length);
  if (!names.has(relative)) throw Object.assign(new Error(`Missing peer source: ${relative}`), { code: 'ENOENT' });
  if (!cache.has(relative)) cache.set(relative, show(relative));
  return cache.get(relative);
}
fs.readFileSync = (p, options) => {
  const bytes = blob(p);
  if (!bytes) return read(p, options);
  const encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? bytes.toString(encoding) : Buffer.from(bytes);
};
fs.statSync = (p, options) => blob(p) ? { isFile: () => true } : stat(p, options);
syncBuiltinESMExports();
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') || specifier.startsWith('file:')) {
      const url = new URL(specifier, context.parentURL);
      if (url.protocol === 'file:' && fileURLToPath(url).startsWith(prefix) && names.has(fileURLToPath(url).slice(root.length))) {
        return { url: url.href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:')) {
      const bytes = blob(new URL(url));
      if (bytes) return { format: 'module', source: bytes.toString('utf8'), shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
let generated;
try {
  const { buildAll } = await import('../../../../../../backend-logic/tests/commandPanelFreeze/regenerate.mjs');
  generated = buildAll();
} finally {
  hook.deregister(); fs.readFileSync = read; fs.statSync = stat; syncBuiltinESMExports();
}

const before = '3f10b2590b1914b6', after = '7d353fa49e5130b6';
const specs = [
  { name: 'command-inventory.json', list: 'commands', field: 'handlerBodyHash',
    select: row => row.recipeKey === 'channel_hub' && row.id === 'owner:create-room' },
  { name: 'intent-surface.json', list: 'arms', field: 'bodyHash',
    select: row => row.intents?.join('|') === 'OPEN_CHATROOM_CREATE_SHEET|OPEN_ROOM_CREATE_SHEET' },
];
const changes = [];
for (const spec of specs) {
  const path = resolve(root, 'backend-logic/tests/commandPanelFreeze/frozen', spec.name);
  const original = fs.readFileSync(path, 'utf8');
  const frozen = JSON.parse(original);
  const actualRows = generated[spec.name][spec.list].filter(spec.select);
  const frozenRows = frozen[spec.list].filter(spec.select);
  assert.equal(actualRows.length, 1); assert.equal(frozenRows.length, 1);
  assert.equal(actualRows[0][spec.field], after);
  assert.equal(frozenRows[0][spec.field], before);
  const originalRow = JSON.stringify(frozenRows[0], null, 2);
  const replacement = `${JSON.stringify(spec.field)}: ${JSON.stringify(after)}`;
  const target = `${JSON.stringify(spec.field)}: ${JSON.stringify(before)}`;
  assert.equal(originalRow.split(target).length, 2);
  frozenRows[0][spec.field] = actualRows[0][spec.field];
  const rendered = JSON.stringify(frozen, null, 2) + '\n';
  // The canonical original format must round-trip, and only one approved value changes.
  const reverse = structuredClone(frozen);
  reverse[spec.list].find(spec.select)[spec.field] = before;
  assert.equal(JSON.stringify(reverse, null, 2) + '\n', original);
  assert.equal(rendered, original.replace(target, replacement));
  changes.push({ path: path.slice(root.length), field: spec.field, before, after,
    beforeSha256: createHash('sha256').update(original).digest('hex'),
    afterSha256: createHash('sha256').update(rendered).digest('hex'), rendered });
}
// Both derivations and scope assertions pass before either file is written.
if (process.argv.includes('--apply')) {
  for (const change of changes) fs.writeFileSync(resolve(root, change.path), change.rendered);
}
const receipt = { base: input.base, peer: input.peer,
  generator: 'backend-logic/tests/commandPanelFreeze/regenerate.mjs#buildAll',
  generatorSha256: createHash('sha256').update(read(resolve(root, 'backend-logic/tests/commandPanelFreeze/regenerate.mjs'))).digest('hex'),
  exactPeerBlobsRead: cache.size, applied: process.argv.includes('--apply'),
  changes: changes.map(({ rendered, ...change }) => change),
  otherBaselineFieldsPreserved: true, clientWrites: false };
fs.writeFileSync(new URL('./regeneration.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify(receipt) + '\n');

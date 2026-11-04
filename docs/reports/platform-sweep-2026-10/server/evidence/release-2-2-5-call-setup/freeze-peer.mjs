// Derive from exact Android blobs using a read-only test-process fs overlay.
// No client files copied into this worktree; scanner and guards are unchanged.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const commit = '972bd13f1c54c308501faa3f762f97fc3a0b9766';
const base = 'f834e60ff9686ba7cafd2e47c236b38155425d4b';
const show = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { cwd: root });
const peer = JSON.parse(show(commit, 'docs/reports/platform-sweep-2026-10/android/content-policy-freeze-request.json'));
const inventoryPath = 'backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json';
const beforeBytes = show(base, inventoryPath);
assert.equal(createHash('sha256').update(beforeBytes).digest('hex'), peer.baseSha256);
const before = JSON.parse(beforeBytes), after = JSON.parse(fs.readFileSync(resolve(root, inventoryPath)));
const addition = { method: 'GET', url: '/verses/:x/content-policy' };
before.sheets.commandPanel.http.direct.push(addition);
before.sheets.commandPanel.http.direct.sort((a,b) => `${a.method} ${a.url}`.localeCompare(`${b.method} ${b.url}`));
assert.deepEqual(after, before);
const names = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', commit, '--', 'rora-frontend/src'], { cwd: root, encoding: 'utf8' }).trim().split('\n'));
const prefix = resolve(root, 'rora-frontend/src') + '/';
const originalRead = fs.readFileSync, originalStat = fs.statSync;
const pathOf = p => p instanceof URL ? fileURLToPath(p) : typeof p === 'string' ? resolve(p) : '';
const relative = p => pathOf(p).startsWith(prefix) ? pathOf(p).slice(root.length) : null;
const cache = new Map();
const missing = () => Object.assign(new Error('fixture path absent'), { code: 'ENOENT' });
fs.readFileSync = (path, options) => {
  const rel = relative(path);
  if (!rel) return originalRead(path, options);
  if (!names.has(rel)) throw missing();
  if (!cache.has(rel)) cache.set(rel, show(commit, rel));
  const value = cache.get(rel), encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? value.toString(encoding) : Buffer.from(value);
};
fs.statSync = (path, options) => {
  const rel = relative(path);
  if (!rel) return originalStat(path, options);
  if (!names.has(rel)) throw missing();
  return { isFile: () => true };
};
syncBuiltinESMExports();
try {
  const { buildDestinationBehaviour } = await import('../../../../../../backend-logic/tests/commandPanelFreeze/destinations.mjs');
  const actual = buildDestinationBehaviour().sheets.commandPanel.http.direct;
  assert.deepEqual(actual, after.sheets.commandPanel.http.direct);
  const old = JSON.parse(beforeBytes).sheets.commandPanel.http.direct;
  assert.deepEqual(actual.filter(v => !old.some(x => x.method === v.method && x.url === v.url)), [addition]);
  process.stdout.write(`PASS exact Android ${commit} derived Command Panel direct HTTP inventory\nPASS sole difference GET /verses/:x/content-policy; all other frozen bytes preserved semantically\nPASS ${cache.size} client blobs read virtually; no client file writes\n`);
} finally {
  fs.readFileSync = originalRead; fs.statSync = originalStat; syncBuiltinESMExports();
}

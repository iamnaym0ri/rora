// Read-only fixture overlay of pinned Git blobs. No client files or guards are written.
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
  const bytes = process.argv.includes('--negative') && pathOf(p) === resolve(root, input.freezeRequest.path)
    ? execFileSync('git', ['show', `${input.base}:${input.freezeRequest.path}`], { cwd: root })
    : blob(p);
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

export const peer = input.peer;

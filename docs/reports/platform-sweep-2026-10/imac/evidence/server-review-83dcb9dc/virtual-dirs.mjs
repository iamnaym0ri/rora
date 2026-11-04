// Reviewer harness: expose exact peer directory entries to the unmodified scanner.
// Contents/modules remain the source peer-proof.mjs virtual Git blobs.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { execFileSync } from 'node:child_process';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = process.cwd();
const prefix = resolve(root, 'rora-frontend/src');
const peer = 'ac2383af290fbfb7759c2a7248b657ed0276defc';
const paths = execFileSync('git', ['ls-tree','-r','--name-only',peer,'--','rora-frontend/src'], {encoding:'utf8'}).trim().split('\n');
const original = fs.readdirSync;
fs.readdirSync = (path, options) => {
  const full = resolve(path instanceof URL ? fileURLToPath(path) : path);
  if (full !== prefix && !full.startsWith(prefix + '/')) return original(path, options);
  const local = relative(root, full) + '/';
  const entries = new Map();
  for (const name of paths) {
    if (!name.startsWith(local)) continue;
    const rest = name.slice(local.length), part = rest.split('/')[0];
    entries.set(part, rest.includes('/'));
  }
  if (!entries.size) throw Object.assign(new Error('Unknown peer directory'),{code:'ENOENT'});
  return [...entries].sort(([a],[b])=>a.localeCompare(b)).map(([name,dir])=> options?.withFileTypes
    ? {name, parentPath:full, path:full, isDirectory:()=>dir, isFile:()=>!dir, isSymbolicLink:()=>false}
    : name);
};
syncBuiltinESMExports();

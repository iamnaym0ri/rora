// Test-process guard: do not open repository environment files.
import fs from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const roots = new Set([resolve(root), resolve(root, 'backend-logic')]);
const read = fs.readFileSync;
fs.readFileSync = function (p, options) {
  const path = p instanceof URL ? fileURLToPath(p) : typeof p === 'string' ? resolve(p) : '';
  if (roots.has(dirname(path)) && /^\.env(?:\.|$)/.test(basename(path))) {
    const encoding = typeof options === 'string' ? options : options?.encoding;
    return encoding ? '' : Buffer.alloc(0);
  }
  return read.call(this, p, options);
};
syncBuiltinESMExports();

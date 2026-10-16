// Run only the three existing pure/source contracts against immutable iOS
// blobs. No checkout, device, HTTP request, database client or build is used.
// The process-local loader/read overlay prevents the newer server runtime
// from being mistaken for the reviewed R12 source.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import assert from 'node:assert/strict';

const SOURCE = 'b52f373197f1717c21525c644f62a67ce4f393b8';
const BASELINE = '8de78a8b100e91055ed02401c9864bdb53af21c2';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../../..');
const originalRead = fs.readFileSync.bind(fs);
const originalAsyncRead = fsp.readFile.bind(fsp);
const hashes = new Map(), cache = new Map();
const digest = b => crypto.createHash('sha256').update(b).digest('hex');
function relative(value) {
  const full = value instanceof URL ? fileURLToPath(value) : typeof value === 'string' ? path.resolve(value) : '';
  const p = path.relative(root, full);
  return /^(backend-logic|rora-frontend|shared)\//.test(p) && !p.includes('/node_modules/') ? p : null;
}
function pinned(p) {
  if (!cache.has(p)) {
    const b = execFileSync('git', ['show', SOURCE + ':' + p], { cwd: root, maxBuffer: 8 * 1024 * 1024 });
    const baseline = execFileSync('git', ['show', BASELINE + ':' + p], { cwd: root, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(digest(b), digest(baseline), p);
    cache.set(p, b); hashes.set(p, digest(b));
  }
  return cache.get(p);
}
function encode(b, options) {
  const encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? b.toString(encoding) : Buffer.from(b);
}
fs.readFileSync = (file, options) => {
  const p = relative(file); return p ? encode(pinned(p), options) : originalRead(file, options);
};
fsp.readFile = async (file, options) => {
  const p = relative(file); return p ? encode(pinned(p), options) : originalAsyncRead(file, options);
};
syncBuiltinESMExports();
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith('file:')) {
      const p = relative(new URL(url));
      if (p) return { source: pinned(p).toString(), format: context.format || 'module', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
globalThis.fetch = () => { throw new Error('Network is outside this offline review'); };
const contracts = ['readerCanonicalRuntimeContract.mjs', 'showcaseDiscussionContract.mjs', 'lookIntoCommunicationContract.mjs'];
for (const contract of contracts) await import(pathToFileURL(path.join(root, 'backend-logic/tests', contract)).href);
hook.deregister();
fs.readFileSync = originalRead; fsp.readFile = originalAsyncRead; syncBuiltinESMExports();
fs.writeFileSync(path.join(here, 'contract-source-hashes.json'), JSON.stringify({
  source: SOURCE, baseline: BASELINE, node: process.version, passed: true, contracts,
  method: 'Process-local module/FS read overlay pinned to immutable Git objects; source-contract tests only.',
  sourceHashes: Object.fromEntries([...hashes].sort(([a], [b]) => a.localeCompare(b))),
}, null, 2) + '\n');
process.stdout.write(`Exact-source contract inputs: ${hashes.size} hashed Git blobs; no device or production calls.\n`);

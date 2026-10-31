// Isolated dependency checks. No network, production inputs, or product edits.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../../../../../', import.meta.url);
const require = createRequire(new URL('rora-frontend/package.json', root));
globalThis.XMLHttpRequest = class { constructor() { throw new Error('Network forbidden in this fixture'); } };
const axios = require('axios/dist/browser/axios.cjs');
const results = [];
assert.equal(axios.VERSION, '1.18.0');
assert.equal(axios.getAdapter(axios.defaults.adapter).adapterName, 'xhr');
results.push({ case: 'browser build prefers available XHR', pass: true });
assert.throws(() => axios.getAdapter('http'), /not available in the build/);
results.push({ case: 'Node HTTP adapter unavailable in browser build', pass: true });
const captured = [];
const adapter = async config => {
  captured.push(config.method);
  return { data: null, status: 200, statusText: 'fixture', headers: {}, config };
};
const original = Object.getOwnPropertyDescriptor(Object.prototype, 'method');
try {
  // This deliberately supplies a prerequisite NOT established in Rora.
  Object.defineProperty(Object.prototype, 'method', { configurable: true, writable: true, value: 'patch' });
  await axios.request({ url: '/fixture-only', adapter });
  assert.equal(captured.at(-1), 'patch');
  results.push({ case: 'default-instance inherited method gadget reproduced with mocked adapter', pass: true });
  await axios.get('/fixture-only', { adapter });
  assert.equal(captured.at(-1), 'get');
  results.push({ case: 'explicit GET alias unaffected by method gadget', pass: true });
} finally {
  if (original) Object.defineProperty(Object.prototype, 'method', original);
  else delete Object.prototype.method;
  delete globalThis.XMLHttpRequest;
}
const lock = JSON.parse(readFileSync(new URL('rora-frontend/package-lock.json', root)));
const result = {
  at: new Date().toISOString(), proof: 'isolated fixture; not an exploit in Rora',
  axios: lock.packages['node_modules/axios'].version,
  followRedirects: lock.packages['node_modules/follow-redirects'].version,
  networkRequests: 0, results,
};
writeFileSync(new URL('dependency-boundary.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result) + '\n');

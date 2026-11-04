import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { associationResources } from '../../scripts/mobile/associations.mjs';

const read = path => readFileSync(new URL(path, import.meta.url));
const json = path => JSON.parse(read(path));
const apple = json('../../public/.well-known/apple-app-site-association');
const android = json('../../public/.well-known/assetlinks.json');
const config = json('../../vercel.json');

test('W06 website payloads match the reviewed association-2026-11-04.1 bytes', () => {
  for (const [file, hash] of [
    ['apple-app-site-association', 'ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2'],
    ['assetlinks.json', 'd73a6d9c4aba05b7230d55bbe6074c370c228e36fd0dcbe6dcb92ab5f95e6171'],
  ]) assert.equal(createHash('sha256').update(read('../../public/.well-known/' + file)).digest('hex'), hash, file);
});

test('W06 generator preserves the reviewed app paths and ordered browser escape', () => {
  const resources = associationResources('9W8CN9V8NR', android[0].target.sha256_cert_fingerprints,
    'app.rorasocial.com', 'production', { appId: 'com.rorasocial.app', allowProduction: true, webHost: 'rorasocial.com' });
  assert.deepEqual(resources.apple, apple);
  const components = resources.apple.applinks.details[0].components;
  const excluded = components.findIndex(row => row.exclude && row['?']?.rora_web === '1');
  assert.ok(excluded >= 0 && excluded < components.findIndex(row => row['/'] === '/s/*' && !row.exclude));
  assert.deepEqual(components.filter(row => !row.exclude).map(row => row['/']),
    ['/app', '/s/*', '/verse/*', '/join/*', '/profile/*', '/main/*', '/showcase/*', '/p/*']);
});

test('W06 website routing retains JSON headers, no redirect, SPA exclusions and deploy guard', () => {
  assert.equal(config.git.deploymentEnabled, false);
  assert.deepEqual(config.redirects || [], []);
  const spa = new RegExp('^' + config.rewrites.find(row => row.destination === '/index.html').source + '$');
  for (const path of ['/.well-known/assetlinks.json', '/.well-known/apple-app-site-association']) {
    assert.equal(spa.test(path), false);
    assert.ok(config.headers.find(row => row.source === path)?.headers.some(row => row.key === 'Content-Type' && row.value === 'application/json'));
    assert.ok(config.headers.find(row => row.source === path)?.headers.some(row => row.key === 'X-Content-Type-Options' && row.value === 'nosniff'));
  }
  assert.equal(spa.test('/main/feed'), true);
});

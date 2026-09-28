import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trialConfig } from './config.mjs';
test('connected builds need explicit isolated HTTPS origins; preparation stays inert', () => {
  assert.throws(() => trialConfig({}));
  assert.equal(trialConfig({}, { allowPlaceholders: true }).configured, false);
  const env = { VITE_BACKEND_URL: 'https://api.rora-trial.test:8443', VITE_MOBILE_SITE_ORIGIN: 'https://rora-trial.test:8443' };
  assert.equal(trialConfig(env).configured, true);
  for (const bad of ['https://api.rorasocial.com', 'http://trial.test', 'https://user:pass@trial.test', 'https://trial.test/api', 'https://localhost', 'https://127.0.0.1', 'https://api.mobile-trial.invalid']) assert.throws(() => trialConfig({ ...env, VITE_BACKEND_URL: bad }));
});
import { associationResources } from './associations.mjs';
test('association resources bind exact identities and reject placeholders/production host', () => {
  const certificate=Array(32).fill('AB').join(':');
  const resources=associationResources('TESTTEAM12',certificate,'trial.example.test');
  assert.equal(resources.apple.applinks.details[0].appIDs[0],'TESTTEAM12.com.rorasocial.trial');
  assert.equal(resources.android[0].target.sha256_cert_fingerprints[0],certificate);
  assert.throws(()=>associationResources('0000000000',certificate,'trial.example.test'));
  assert.throws(()=>associationResources('TESTTEAM12',certificate,'rorasocial.com'));
});

test('release links cover the app host and existing website links without claiming marketing paths', () => {
  const resources = associationResources('TESTTEAM12', Array(32).fill('AB').join(':'),
    'app.rorasocial.com', 'production', { appId: 'com.rorasocial.app', allowProduction: true, webHost: 'rorasocial.com' });
  assert.match(resources.entitlements, /applinks:app\.rorasocial\.com/);
  assert.match(resources.entitlements, /applinks:rorasocial\.com/);
  assert.equal(resources.android[0].target.package_name, 'com.rorasocial.app');
  const paths = resources.apple.applinks.details[0].components.map(c => c['/']);
  assert.ok(paths.includes('/p/*'));
  assert.ok(!paths.includes('/*'));
  const manifest = readFileSync(new URL('../../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.match(manifest, /android:host="\$\{webLinkHost\}"/);
  assert.match(manifest, /android:host="\$\{trialLinkHost\}"/);
});

test('association requests bypass the SPA fallback, including when the file is absent', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const spa = new RegExp('^' + config.rewrites.find(r => r.destination === '/index.html').source + '$');
  for (const path of ['/.well-known/assetlinks.json', '/.well-known/apple-app-site-association', '/apple-app-site-association']) {
    assert.equal(spa.test(path), false, path);
  }
  assert.ok(spa.test('/main/feed'));
  assert.ok(spa.test('/'));
});

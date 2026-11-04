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
import { associationResources, androidAssetLinks } from './associations.mjs';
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
  assert.match(resources.entitlements, /<key>com\.apple\.developer\.usernotifications\.communication<\/key><true\/>/);
  assert.match(resources.entitlements, /<key>keychain-access-groups<\/key><array><string>\$\(AppIdentifierPrefix\)\$\(RORA_APP_ID\)<\/string><string>\$\(AppIdentifierPrefix\)\$\(RORA_APP_ID\)\.notifications<\/string><\/array>/);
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

test('W06 Android www alias uses verified website product paths and keeps single-task delivery', () => {
  const manifest = readFileSync(new URL('../../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  const filters = [...manifest.matchAll(/<intent-filter\b[^>]*>[\s\S]*?<\/intent-filter>/g)].map(match => match[0]);
  const www = filters.filter(filter => filter.includes('android:host="www.rorasocial.com"'));
  assert.equal(www.length, 1);
  assert.match(www[0], /android:autoVerify="true"/);
  assert.match(www[0], /android:host="\$\{webLinkHost\}"/);
  assert.deepEqual([...www[0].matchAll(/android:scheme="([^"]+)"/g)].map(match => match[1]), ['https', 'https']);
  assert.deepEqual([...www[0].matchAll(/android:path="([^"]+)"/g)].map(match => match[1]), ['/app']);
  assert.deepEqual([...www[0].matchAll(/android:pathPrefix="([^"]+)"/g)].map(match => match[1]),
    ['/s/', '/p/', '/verse/', '/join/', '/profile/', '/main/', '/showcase/']);
  assert.match(www[0], /android.intent.action.VIEW/);
  assert.match(www[0], /android.intent.category.BROWSABLE/);
  assert.match(www[0], /android.intent.category.DEFAULT/);
  assert.match(manifest, /android:launchMode="singleTask"/);
  assert.doesNotMatch(manifest, /android:host="\*/);
});

test('Android-only association equals the full generator\'s Android entry and still validates fingerprints', () => {
  const fp = '4B:7C:F5:6F:16:6D:D5:DD:68:50:21:73:FD:F0:5C:06:C3:B9:A9:8C:6B:5F:EB:42:00:D3:1F:10:D7:C8:4C:A6';
  const full = associationResources('ABCDE12345', fp, 'app.rorasocial.com', 'production',
    { appId: 'com.rorasocial.app', allowProduction: true, webHost: 'rorasocial.com' });
  assert.deepEqual(androidAssetLinks(fp.toLowerCase(), 'com.rorasocial.app'), full.android);
  assert.throws(() => androidAssetLinks('not-a-fingerprint', 'com.rorasocial.app'), /SHA-256/);
  assert.throws(() => androidAssetLinks('', 'com.rorasocial.app'), /At least one/);
  assert.throws(() => androidAssetLinks(fp, 'Not A Package'), /reverse-DNS/);
});

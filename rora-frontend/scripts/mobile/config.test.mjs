import test from 'node:test';
import assert from 'node:assert/strict';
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

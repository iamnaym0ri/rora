import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveProfile, describeProfile, signingIntent } from './releaseProfile.mjs';

/**
 * The rules that decide what a native artifact says it is.
 *
 * Every one of these is a way to ship something plausible and wrong: a release
 * still pointing at the trial API, a build number nobody raised, an app id
 * that is still the trial's, an artifact described as signed because a
 * variable was set. A default would make each of them silent.
 *
 * Run: node --test scripts/mobile/releaseProfile.test.mjs
 */

const RELEASE = Object.freeze({
  RORA_RELEASE_CHANNEL: 'release',
  RORA_APP_ID: 'com.example.rora',
  RORA_APP_NAME: 'Rora',
  RORA_APP_VERSION: '1.0.0',
  RORA_APP_BUILD: '7',
  RORA_LINK_HOST: 'example.com',
  VITE_BACKEND_URL: 'https://api.example.com',
  VITE_MOBILE_SITE_ORIGIN: 'https://example.com',
});

const release = (overrides = {}) => resolveProfile({ ...RELEASE, ...overrides });

test('a complete release profile resolves, and prints nothing secret', () => {
  const profile = release();
  assert.equal(profile.channel, 'release');
  assert.equal(profile.appId, 'com.example.rora');
  assert.equal(profile.build, 7);
  assert.equal(profile.provisionalIdentity, false);

  const printed = JSON.stringify(describeProfile(profile));
  for (const secret of ['KEYSTORE', 'PASSWORD', 'ALIAS']) {
    assert.ok(!printed.includes(secret), `describeProfile must not carry ${secret}`);
  }
  assert.ok(printed.includes('"signing":"absent"'));
});

test('a release refuses every value it would otherwise have to invent', () => {
  const missing = {
    RORA_APP_ID: /RORA_APP_ID/,
    RORA_APP_NAME: /RORA_APP_NAME/,
    RORA_APP_VERSION: /RORA_APP_VERSION/,
    RORA_APP_BUILD: /RORA_APP_BUILD/,
    RORA_LINK_HOST: /RORA_LINK_HOST/,
    VITE_BACKEND_URL: /VITE_BACKEND_URL/,
    VITE_MOBILE_SITE_ORIGIN: /VITE_MOBILE_SITE_ORIGIN/,
  };
  for (const [key, expected] of Object.entries(missing)) {
    const env = { ...RELEASE };
    delete env[key];
    assert.throws(() => resolveProfile(env), expected, `${key} must be required, not defaulted`);
  }
});

test('the trial identity cannot be released by accident', () => {
  assert.throws(() => release({ RORA_APP_ID: 'com.rorasocial.trial' }), /still names the trial identity/);
  assert.throws(() => release({ RORA_LINK_HOST: 'mobile-trial.invalid' }), /RORA_LINK_HOST/);
  assert.throws(() => release({ VITE_BACKEND_URL: 'https://api.mobile-trial.invalid' }), /placeholder host/);
  assert.throws(() => release({ VITE_MOBILE_SITE_ORIGIN: 'https://rora-trial.test' }), /placeholder host/);
});

test('an app id must be a reverse-DNS identifier a store will accept', () => {
  for (const bad of ['Rora', 'com', 'com.Rora.app', 'com..app', '1com.rora.app', 'com.rora app']) {
    assert.throws(() => release({ RORA_APP_ID: bad }), /reverse-DNS/, `${bad} must be refused`);
  }
  assert.equal(release({ RORA_APP_ID: 'com.rora_social.app2' }).appId, 'com.rora_social.app2');
});

test('a build number is an integer that goes up, and a version is readable', () => {
  for (const bad of ['0', '-1', '1.5', 'two', '', '9999999999']) {
    assert.throws(() => release({ RORA_APP_BUILD: bad }), /RORA_APP_BUILD/, `${bad} must be refused`);
  }
  for (const bad of ['1', 'v1.0', '1.0.0.0', 'latest', '']) {
    assert.throws(() => release({ RORA_APP_VERSION: bad }), /RORA_APP_VERSION/, `${bad} must be refused`);
  }
});

test('an origin must be somewhere a phone can actually reach over TLS', () => {
  for (const bad of ['http://example.com', 'https://example.com/app', 'https://u:p@example.com',
    'https://localhost', 'https://127.0.0.1', 'https://192.168.1.4', 'not-a-url']) {
    assert.throws(() => release({ VITE_BACKEND_URL: bad }), /VITE_BACKEND_URL/, `${bad} must be refused`);
  }
});

test('signing is all four inputs or none, and required means required', () => {
  const keys = {
    RORA_ANDROID_KEYSTORE: '/keys/upload.jks',
    RORA_ANDROID_KEYSTORE_PASSWORD: 'x',
    RORA_ANDROID_KEY_ALIAS: 'upload',
    RORA_ANDROID_KEY_PASSWORD: 'y',
  };
  assert.equal(signingIntent({}).configured, false);
  assert.equal(signingIntent(keys).configured, true);

  // Half-configured is the dangerous state: Gradle would otherwise skip the
  // config and produce an unsigned artifact that the operator believes is signed.
  const half = { ...keys };
  delete half.RORA_ANDROID_KEY_PASSWORD;
  assert.throws(() => signingIntent(half), /half-configured/);

  assert.throws(() => signingIntent({ RORA_REQUIRE_SIGNING: '1' }), /refusing to produce an artifact that only looks signed/);
  assert.equal(signingIntent({ ...keys, RORA_REQUIRE_SIGNING: '1' }).required, true);
});

test('the trial channel keeps its own rules, including refusing production', () => {
  const trial = resolveProfile({ RORA_MOBILE_ALLOW_PLACEHOLDERS: '1' }, { allowPlaceholders: true });
  assert.equal(trial.channel, 'trial');
  assert.equal(trial.appId, 'com.rorasocial.trial');
  assert.equal(trial.provisionalIdentity, true);
  assert.equal(trial.configured, false, 'a placeholder trial is not a configured build');

  assert.throws(
    () => resolveProfile({ VITE_BACKEND_URL: 'https://api.rorasocial.com', VITE_MOBILE_SITE_ORIGIN: 'https://rorasocial.com' }),
    /production is outside this trial/,
    'Phase 6 refused to point a trial at production and that must not have loosened',
  );
});

test('an unknown channel is refused rather than treated as a trial', () => {
  assert.throws(() => resolveProfile({ RORA_RELEASE_CHANNEL: 'beta' }), /must be 'trial' or 'release'/);
});

// Release 2.2.16 (owner brief 12 Nov 2026), client side: pure parts and source contracts.
//   node --test src/platform/release2216.test.mjs
// The app's OAuth timing and process death are exercised with the platform mocked in mobileOAuthOutcomes.mocktest.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNativeLinkOwner } from './nativeLinkOwner.js';
import { withoutErrorQuery } from '../pages/auth/authErrorQuery.js';

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const token = 'a'.repeat(43);

test('1: Android\'s browser-closed signal no longer cancels at once; a received return is announced before it queues', () => {
  const bridge = src('./NativePlatformBridge.jsx');
  assert.match(bridge, /Browser\.addListener\('browserFinished', \(\) => \{ mobileOAuthBrowserClosed\(\); \}\)/);
  assert.doesNotMatch(bridge, /Browser\.addListener\('browserFinished', \(\) => \{ void cancelMobileOAuth\(\); \}\)/);
  assert.match(bridge, /createNativeLinkOwner\(\{ siteOrigin: trialSiteOrigin\(\), linkOrigins: appLinkOrigins\(\), onOAuthReturn: noteMobileOAuthReturn \}\)/);
  const seen = [];
  const owner = createNativeLinkOwner({ siteOrigin: 'https://rorasocial.com', onOAuthReturn: (value) => seen.push(value) });
  const url = `roratrial://oauth/return?attempt=${token}&state=${token}&code=${token}`;
  owner.receive(url);
  owner.receive('https://rorasocial.com/main/feed');
  assert.deepEqual(seen, [url]);
  assert.equal(owner.take().kind, 'oauth');
});

test('1: an account boundary ends an app sign-in only for ANOTHER account (Auth.jsx)', () => {
  const auth = src('../Auth.jsx');
  assert.match(auth, /if \(isNativeTrial\(\)\) mobileOAuthAccountChanged\(nativeAccount\);/);
  // Signing out still ends it outright.
  assert.match(auth, /nativeSessionBoundary\.reset\(null, \{ reason: "logout" \}\);\n\s*if \(isNativeTrial\(\)\) await cancelMobileOAuth\(\);/);
});

test('1: release builds do not log the roratrial:// return (Capacitor logs only in debuggable builds; the native shells log fixed words)', () => {
  const config = readFileSync(new URL('../../capacitor.config.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(config, /loggingBehavior/); // default "debug": Android FLAG_DEBUGGABLE / iOS DEBUG only
  const gradle = readFileSync(new URL('../../android/app/build.gradle', import.meta.url), 'utf8');
  assert.doesNotMatch(gradle, /debuggable\s+true/);
  for (const file of ['./mobileOAuth.js', './linkDelivery.js', './nativeLinkOwner.js', './urlPolicy.js']) assert.doesNotMatch(src(file), /console\.(log|info|warn|debug|error)\(/, file);
  const java = readFileSync(new URL('../../android/app/src/main/java/com/rorasocial/trial/MainActivity.java', import.meta.url), 'utf8');
  for (const line of java.split('\n').filter((l) => /Logger\.|Log\.[dviwe]\(/.test(l))) assert.match(line, /Logger\.debug\("RoraLaunch", "[^"]+"\);/, line);
});

test('4: a closed banner removes its ?error= (and only what qualifies it); nothing else in the address changes', () => {
  assert.equal(withoutErrorQuery('?error=oauth_cancelled&provider=google&next=%2Fs%2Fabc'), '?next=%2Fs%2Fabc');
  assert.equal(withoutErrorQuery('?error=oauth_state_mismatch'), '');
  assert.equal(withoutErrorQuery('?next=%2Fapp'), null);
  assert.equal(withoutErrorQuery(''), null);
});

test('4: Login, Register and profile setup give their error banners a close control', () => {
  const login = src('../pages/Login.jsx');
  assert.match(login, /<AuthAlert variant=\{oauthNotice\.variant\} onDismiss=\{dismissOauthNotice\}>/);
  // Release 2.2.19h (owner: errors are 5-second toasts): only a ban or suspension notice stays a closable banner.
  assert.match(login, /\{errors\.form && formRestriction \? \(\n\s*<AuthAlert variant="is-error" role="alert" onDismiss=/);
  assert.match(login, /<ErrorToast message=\{formRestriction \? "" : errors\.form\} id="login-error" \/>/);
  assert.match(login, /const dismissOauthNotice = \(\) => \{\n\s*setOauthNotice\(null\);\n\s*clearPendingOAuthIntent\(\);/);
  const register = src('../pages/Register.jsx');
  assert.match(register, /<AuthAlert variant=\{oauthNotice\.variant\} onDismiss=\{dismissOauthNotice\}>/);
  // Release 2.2.19h: the sign-up step errors are 5-second toasts now, not closable banners.
  for (const [key, step] of [['stepOneErrors', 1], ['stepTwoErrors', 2], ['stepThreeErrors', 3]]) {
    assert.match(register, new RegExp(`<ErrorToast message=\\{[^\\n]*${key}\\.form[^\\n]*\\} id="signup-step${step}-error" />`), key);
    assert.doesNotMatch(register, new RegExp(`<AuthAlert as="p" variant="is-error" onDismiss=\\{\\(\\) => set${key[0].toUpperCase()}${key.slice(1)}`), key);
  }
  assert.doesNotMatch(register, /<p className="auth-entry-alert is-error">/);
  const complete = src('../pages/RegisterComplete.jsx');
  assert.match(complete, /<AuthAlert as="p" variant="is-error" onDismiss=\{\(\) => setErrors/);
  const alert = src('../pages/auth/AuthAlert.jsx');
  assert.match(alert, /aria-label="Dismiss"/);
  assert.match(alert, /<X size=\{14\} aria-hidden="true" \/>/);
});

test('2: profile setup asks whether it still needs a birthday, and sends one only when it does', () => {
  const complete = src('../pages/RegisterComplete.jsx');
  assert.match(complete, /axios\.post\("\/rora\/main\/auth\/oauth\/pending-signup", \{ signupToken: token \}/);
  assert.match(complete, /\.\.\.\(birthdayNeeded === false \? \{\} : \{ birthDate \}\),/);
  // Release 2.2.17 (owner item 2): there is no separate birthday step to skip; the answer only shows or hides the
  // birthday on the profile step.
  assert.match(complete, /setBirthdayNeeded\(data\?\.birthdayNeeded !== false\);/);
  assert.match(complete, /if \(code === "eligibility_review_required"\) \{ setBirthdayError\(message\); setEligibilityBlocked\(true\); return; \}/);
  // The provider's birthday never reaches the page: only the yes/no is read.
  assert.doesNotMatch(complete, /data\??\.birth(Date|day)\b(?!Needed)/);
});

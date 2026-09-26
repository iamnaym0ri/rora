import test from 'node:test';
import assert from 'node:assert/strict';
import { completedExistingLogin, redeemableBrowserSession } from '../handoffAccountState.js';
const now = Date.now();
const session = () => ({ user: { id: 7 }, cookie: { expires: new Date(now + 120000).toISOString() },
  oauthLast: { provider: 'google', intent: 'login', bucket: 'existing_identity_login', matchedBy: 'oauth_identity', userId: 7, at: now } });
test('only a fresh, matching completed provider login crosses the handoff boundary', () => {
  assert.equal(completedExistingLogin(session(), { provider: 'google', startedAt: now }), true);
  for (const patch of [{ bucket: 'pending_signup_created' }, { intent: 'connect' }, { bucket: 'two_factor_required' },
    { matchedBy: 'email' }, { userId: 8 }, { provider: 'discord' }, { at: now - 1 }]) {
    const s = session(); Object.assign(s.oauthLast, patch);
    assert.equal(completedExistingLogin(s, { provider: 'google', startedAt: now }), false);
  }
  for (const patch of [{ pendingTwoFactor: {} }, { user: null }, { oauthLast: null }])
    assert.equal(completedExistingLogin({ ...session(), ...patch }), false);
});
test('redeem rechecks source identity, completion and finite unexpired browser lifetime', () => {
  assert.equal(redeemableBrowserSession(session(), 7, now), true);
  assert.equal(redeemableBrowserSession(session(), 8, now), false);
  assert.equal(redeemableBrowserSession({ ...session(), pendingTwoFactor: {} }, 7, now), false);
  for (const expires of [undefined, null, 'invalid', new Date(now).toISOString(), new Date(now - 1).toISOString()])
    assert.equal(redeemableBrowserSession({ ...session(), cookie: { expires } }, 7, now), false);
});

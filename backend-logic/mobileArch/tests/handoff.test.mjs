import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import Redis from 'ioredis';
import { createHandoffStore, digest } from '../handoffStore.js';
import { mobileTrialConfig } from '../trialConfig.js';
const token = () => randomBytes(32).toString('base64url');
// Exercise real Redis Lua/CAS; the test URL must explicitly select isolated Redis.
const enabled = Boolean(process.env.RORA_TRIAL_TEST_REDIS_URL);
test('handoff binds both sessions, challenge, state and provider; expires and consumes atomically', { skip: !enabled }, async t => {
  const redis = new Redis(process.env.RORA_TRIAL_TEST_REDIS_URL, { maxRetriesPerRequest: 1, retryStrategy: () => null });
  redis.on('error', () => {});
  t.after(() => redis.disconnect());
  let time = Date.now();
  const store = createHandoffStore(redis, { now: () => time });
  async function attempt() {
    const verifier = token(), state = token(), sessionId = token();
    const id = await store.create({ challenge: digest(verifier), state, sessionId, provider: 'google' });
    return { id, proof: { verifier, state, sessionId } };
  }
  const a = await attempt();
  await assert.rejects(store.begin(a.id, 'discord', 'browser'));
  const context = await store.begin(a.id, 'google', 'browser');
  await assert.rejects(store.begin(a.id, 'google', 'browser'));
  await assert.rejects(store.complete({ ...context, browserSession: digest('other') }, { outcome: 'existing_login', userId: 42, encryptedSessionId: 'sealed' }));
  const result = await store.complete(context, { outcome: 'existing_login', userId: 42, encryptedSessionId: 'sealed' });
  await assert.rejects(store.complete(context, { outcome: 'existing_login', userId: 99, encryptedSessionId: 'other' }));
  const proof = { ...a.proof, code: result.code };
  for (const field of ['verifier', 'state', 'sessionId', 'code']) await assert.rejects(store.redeem(a.id, { ...proof, [field]: token() }));
  const race = await Promise.allSettled(Array.from({ length: 10 }, () => store.redeem(a.id, proof)));
  assert.equal(race.filter(r => r.status === 'fulfilled').length, 1);
  assert.deepEqual(race.find(r => r.status === 'fulfilled').value, { outcome: 'existing_login', userId: 42, encryptedSessionId: 'sealed' });
  await assert.rejects(store.redeem(a.id, proof));
  const cancelled = await attempt();
  await assert.rejects(store.cancel(cancelled.id, { ...cancelled.proof, sessionId: 'other' }));
  await store.cancel(cancelled.id, cancelled.proof);
  await assert.rejects(store.begin(cancelled.id, 'google', 'browser'));
  const expired = await attempt();
  time += 300001;
  await assert.rejects(store.begin(expired.id, 'google', 'browser'), { code: 'mobile_attempt_expired' });
  time = Date.now();
  const codeExpiry = await attempt();
  const c = await store.begin(codeExpiry.id, 'google', 'browser');
  const r = await store.complete(c, { outcome: 'existing_login', userId: 42, encryptedSessionId: 'sealed' });
  time += 120001;
  await assert.rejects(store.redeem(codeExpiry.id, { ...codeExpiry.proof, code: r.code }), { code: 'mobile_attempt_expired' });
  // Delete only this test's random keys, never FLUSHDB on a supplied Redis.
  await redis.del(...[expired.id, codeExpiry.id].map(id => `rora:mobile-trial:attempt:${digest(id)}`));
});
test('trial remains disabled by default and refuses production/callback changes', () => {
  assert.equal(mobileTrialConfig({}), null);
  const env = { RORA_MOBILE_TRIAL_ENABLED: '1', RORA_DEPLOYMENT_TIER: 'staging', RORA_MOBILE_TRIAL_API_ORIGIN: 'https://api.trial.test', RORA_MOBILE_TRIAL_CALLBACK: 'roratrial://oauth/return', REDIS_URL: 'redis://trial' };
  assert.equal(mobileTrialConfig(env).apiOrigin, env.RORA_MOBILE_TRIAL_API_ORIGIN);
  for (const mutation of [{ RORA_DEPLOYMENT_TIER: 'production' }, { RORA_MOBILE_TRIAL_API_ORIGIN: 'https://api.rorasocial.com' }, { RORA_MOBILE_TRIAL_CALLBACK: 'https://attacker.test' }, { REDIS_URL: '' }]) assert.throws(() => mobileTrialConfig({ ...env, ...mutation }));
});

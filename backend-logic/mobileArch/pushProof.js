import { randomBytes } from 'node:crypto';
import { encryptField } from '../shared/protectedData.js';
import { validateSessionUser } from '../roraArch/contracts/sessionGuard.js';
import { digest, HandoffError } from './handoffStore.js';

// One explicitly designated account and one transient installation. No send API.
export async function registerPushProof(req, redis) {
  const designated = Number(process.env.RORA_TRIAL_PUSH_USER_ID);
  const auth = await validateSessionUser(req, null, { useCache: false, allowOnLookupFailure: false });
  if (!Number.isSafeInteger(designated) || designated <= 0 || !auth.ok || Number(auth.user.id) !== designated) throw new HandoffError('push_trial_not_enabled', 403);
  const { platform, token } = req.body || {};
  if (!['ios', 'android'].includes(platform) || typeof token !== 'string' || token.length < 32 || token.length > 4096 || /[\s\x00-\x1f]/.test(token)
    || (platform === 'ios' && !/^[a-f\d]+$/i.test(token))) throw new HandoffError('invalid_registration');
  const id = randomBytes(16).toString('hex');
  const record = { id, platform, userId: designated, sessionHash: digest(req.sessionID), expiresAt: Date.now() + 600_000,
    sealedToken: encryptField({ purpose: 'mobile-push', context: id, plaintext: token }) };
  await redis.set(`rora:mobile-trial:push:${designated}`, JSON.stringify(record), 'EX', 600);
  return { id, expiresIn: 600 };
}
export async function removePushProof(req, redis) {
  const userId = Number(req.session?.user?.id);
  if (!userId) return;
  const key = `rora:mobile-trial:push:${userId}`;
  const raw = await redis.get(key);
  if (raw && JSON.parse(raw).sessionHash === digest(req.sessionID)) {
    await redis.eval("if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0", 1, key, raw);
  }
}

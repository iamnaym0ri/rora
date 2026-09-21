import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const ATTEMPT_TTL = 300;
export const CODE_TTL = 120;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const digest = value => createHash('sha256').update(String(value)).digest('base64url');
const token = () => randomBytes(32).toString('base64url');
export const validToken = value => typeof value === 'string' && TOKEN.test(value);
function equal(a, b) {
  return validToken(a) && validToken(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
export class HandoffError extends Error {
  constructor(code = 'mobile_attempt_invalid', status = 400) { super(code); this.code = code; this.status = status; }
}
// Compare-and-transition prevents two callbacks/redeems from consuming one attempt.
const SWAP = `if redis.call('GET',KEYS[1]) ~= ARGV[1] then return 0 end
if ARGV[2] == '' then redis.call('DEL',KEYS[1]) else redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) end
return 1`;

export function createHandoffStore(redis, { now = Date.now, randomToken = token } = {}) {
  const key = id => `rora:mobile-trial:attempt:${digest(id)}`;
  async function read(id) {
    if (!validToken(id)) throw new HandoffError();
    const raw = await redis.get(key(id));
    if (!raw) throw new HandoffError('mobile_attempt_expired');
    const record = JSON.parse(raw);
    if (record.expiresAt <= now()) throw new HandoffError('mobile_attempt_expired');
    return { raw, record };
  }
  async function swap(id, raw, next, ttl) {
    if (Number(await redis.eval(SWAP, 1, key(id), raw, next ? JSON.stringify(next) : '', String(ttl))) !== 1) {
      throw new HandoffError('mobile_attempt_consumed');
    }
  }
  function checkApp(record, { sessionId, verifier, state }) {
    if (!validToken(verifier) || !equal(record.challenge, digest(verifier))
      || !equal(record.state, state) || !equal(record.appSession, digest(sessionId))) throw new HandoffError();
  }
  return {
    async create({ challenge, state, provider, sessionId }) {
      if (!validToken(challenge) || !validToken(state) || !['google', 'discord'].includes(provider) || !sessionId) throw new HandoffError();
      const id = randomToken();
      const record = { challenge, state, provider, appSession: digest(sessionId), phase: 'created', expiresAt: now() + ATTEMPT_TTL * 1000 };
      if (await redis.set(key(id), JSON.stringify(record), 'EX', ATTEMPT_TTL, 'NX') !== 'OK') throw new HandoffError();
      return id;
    },
    async begin(id, provider, browserSessionId) {
      const { raw, record } = await read(id);
      if (record.phase !== 'created' || record.provider !== provider || !browserSessionId) throw new HandoffError();
      const next = { ...record, phase: 'browser', browserSession: digest(browserSessionId) };
      await swap(id, raw, next, Math.max(1, Math.ceil((record.expiresAt - now()) / 1000)));
      return { id, state: record.state, provider, browserSession: next.browserSession };
    },
    async complete(context, { userId, encryptedSessionId }) {
      const { raw, record } = await read(context.id);
      if (record.phase !== 'browser' || record.provider !== context.provider || !equal(record.browserSession, context.browserSession)
        || !Number.isSafeInteger(userId) || userId <= 0 || !encryptedSessionId) throw new HandoffError();
      const code = randomToken();
      const expiresAt = Math.min(record.expiresAt, now() + CODE_TTL * 1000);
      await swap(context.id, raw, { ...record, phase: 'complete', codeHash: digest(code), userId, encryptedSessionId, expiresAt }, Math.max(1, Math.ceil((expiresAt - now()) / 1000)));
      return { code, state: record.state };
    },
    async redeem(id, proof) {
      const { raw, record } = await read(id);
      checkApp(record, proof);
      if (record.phase !== 'complete' || !validToken(proof.code) || !equal(record.codeHash, digest(proof.code))) throw new HandoffError();
      await swap(id, raw, null, 1);
      return { userId: record.userId, encryptedSessionId: record.encryptedSessionId };
    },
    async cancel(id, proof) {
      const { raw, record } = await read(id);
      checkApp(record, proof);
      await swap(id, raw, null, 1);
    },
  };
}

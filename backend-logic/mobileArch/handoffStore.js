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
/**
 * What the browser leg is allowed to have achieved.
 *
 * Each outcome carries its own proof and its own redemption behaviour, and an
 * attempt can only finish as the outcome its intent asked for. `existing_login`
 * is the Phase 1 flow, unchanged: it alone yields a session.
 * `signup_continuation` yields no session at all — only a pending-signup token
 * whose own gates still have to pass in the app. `link_proof` yields neither:
 * only a verified provider identity, to be attached by the already-signed-in
 * app session to the account recorded when the attempt was created.
 */
export const OUTCOMES = Object.freeze({ EXISTING_LOGIN: 'existing_login', SIGNUP: 'signup_continuation', LINK: 'link_proof' });
export const INTENTS = Object.freeze({ LOGIN: 'login', SIGNUP: 'signup', LINK: 'link' });
const INTENT_OUTCOME = Object.freeze({
  [INTENTS.LOGIN]: OUTCOMES.EXISTING_LOGIN,
  [INTENTS.SIGNUP]: OUTCOMES.SIGNUP,
  [INTENTS.LINK]: OUTCOMES.LINK,
});
/** sha256 hex, the shape signupEligibilityService derives from a session id. */
const ELIGIBILITY_KEY = /^[a-f0-9]{64}$/;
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
    async create({ challenge, state, provider, sessionId, intent = INTENTS.LOGIN, eligibilityKey = null, linkUserId = null }) {
      if (!validToken(challenge) || !validToken(state) || !['google', 'discord'].includes(provider) || !sessionId) throw new HandoffError();
      if (!INTENT_OUTCOME[intent]) throw new HandoffError();
      // A signup attempt carries the app session's screened-birthday decision,
      // because the browser leg has a session of its own and would otherwise
      // arrive at the provider with no eligibility at all. Recorded here so the
      // browser leg cannot nominate a different one later.
      if (intent === INTENTS.SIGNUP && !ELIGIBILITY_KEY.test(String(eligibilityKey || ''))) throw new HandoffError();
      // A link is the one intent that REQUIRES an authenticated app session.
      // The account is recorded here, at the moment the signed-in app asked,
      // so a browser leg cannot nominate a different one and an account switch
      // before redemption invalidates the attempt.
      if (intent === INTENTS.LINK && !(Number.isSafeInteger(linkUserId) && linkUserId > 0)) throw new HandoffError();
      const id = randomToken();
      const record = {
        challenge, state, provider, intent, phase: 'created',
        appSession: digest(sessionId),
        ...(intent === INTENTS.SIGNUP ? { eligibilityKey } : {}),
        ...(intent === INTENTS.LINK ? { linkUserId } : {}),
        expiresAt: now() + ATTEMPT_TTL * 1000,
      };
      if (await redis.set(key(id), JSON.stringify(record), 'EX', ATTEMPT_TTL, 'NX') !== 'OK') throw new HandoffError();
      return id;
    },
    async begin(id, provider, browserSessionId) {
      const { raw, record } = await read(id);
      if (record.phase !== 'created' || record.provider !== provider || !browserSessionId) throw new HandoffError();
      const next = { ...record, phase: 'browser', browserSession: digest(browserSessionId) };
      await swap(id, raw, next, Math.max(1, Math.ceil((record.expiresAt - now()) / 1000)));
      return {
        id, provider, state: record.state, browserSession: next.browserSession,
        intent: record.intent || INTENTS.LOGIN,
        eligibilityKey: record.eligibilityKey || null,
        linkUserId: record.linkUserId || null,
      };
    },
    async complete(context, payload) {
      const { raw, record } = await read(context.id);
      const intent = record.intent || INTENTS.LOGIN;
      if (record.phase !== 'browser' || record.provider !== context.provider
        || !equal(record.browserSession, context.browserSession)) throw new HandoffError();
      // The attempt can only finish as the outcome its intent asked for. A
      // browser leg that somehow produced a login cannot complete a signup
      // attempt, and vice versa.
      const outcome = payload?.outcome;
      if (!outcome || outcome !== INTENT_OUTCOME[intent]) throw new HandoffError();

      let settled;
      if (outcome === OUTCOMES.EXISTING_LOGIN) {
        const { userId, encryptedSessionId } = payload;
        if (!Number.isSafeInteger(userId) || userId <= 0 || !encryptedSessionId) throw new HandoffError();
        settled = { userId, encryptedSessionId };
      } else if (outcome === OUTCOMES.SIGNUP) {
        // No user id and no session: a pending signup is not an account yet.
        const { encryptedSignupToken } = payload;
        if (!encryptedSignupToken) throw new HandoffError();
        settled = { encryptedSignupToken };
      } else {
        // A proven provider identity and nothing else. No session was created
        // in the browser, and the account this attaches to is the one recorded
        // at create time, not anything the browser leg produced.
        const { encryptedLinkProof } = payload;
        if (!encryptedLinkProof) throw new HandoffError();
        settled = { encryptedLinkProof };
      }

      const code = randomToken();
      const expiresAt = Math.min(record.expiresAt, now() + CODE_TTL * 1000);
      await swap(context.id, raw, { ...record, phase: 'complete', outcome, codeHash: digest(code), ...settled, expiresAt }, Math.max(1, Math.ceil((expiresAt - now()) / 1000)));
      return { code, state: record.state };
    },
    async redeem(id, proof) {
      const { raw, record } = await read(id);
      checkApp(record, proof);
      if (record.phase !== 'complete' || !validToken(proof.code) || !equal(record.codeHash, digest(proof.code))) throw new HandoffError();
      await swap(id, raw, null, 1);
      const outcome = record.outcome || OUTCOMES.EXISTING_LOGIN;
      if (outcome === OUTCOMES.EXISTING_LOGIN) {
        return { outcome, userId: record.userId, encryptedSessionId: record.encryptedSessionId };
      }
      if (outcome === OUTCOMES.LINK) {
        return { outcome, provider: record.provider, encryptedLinkProof: record.encryptedLinkProof, linkUserId: record.linkUserId || null };
      }
      return { outcome, provider: record.provider, encryptedSignupToken: record.encryptedSignupToken, eligibilityKey: record.eligibilityKey || null };
    },
    async cancel(id, proof) {
      const { raw, record } = await read(id);
      checkApp(record, proof);
      await swap(id, raw, null, 1);
    },
  };
}

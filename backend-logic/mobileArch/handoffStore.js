import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isHandoffProvider } from './handoffProviders.js';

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
  // `check` names WHICH guard refused (release 2.2.15): logged by the router as a fixed word, never sent to the client,
  // so a refusal can be diagnosed from the logs without an id, token or URL.
  constructor(code = 'mobile_attempt_invalid', status = 400, check = '') { super(code); this.code = code; this.status = status; this.check = check; }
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
export const OUTCOMES = Object.freeze({
  EXISTING_LOGIN: 'existing_login',
  TWO_FACTOR: 'two_factor_continuation',
  SIGNUP: 'signup_continuation',
  LINK: 'link_proof',
  // Release 2.2.15: the provider's verified email matched an existing account that does not use this provider yet.
  // Like the two-factor continuation it moves a CHALLENGE (the staged link proposal), never a session: the person
  // still has to confirm the account's password (and its second factor, when on) before anything is linked.
  LINK_CONFIRMATION: 'link_confirmation',
});
// 2.2.19n S3: ADD_ACCOUNT ("Create or log into existing account" in the account sheet) finishes as a login does: an
// existing identity signs in, a new one continues to profile setup (the same outcomes as LOGIN since 2.2.16).
export const INTENTS = Object.freeze({ LOGIN: 'login', SIGNUP: 'signup', LINK: 'link', ADD_ACCOUNT: 'add_account' });
/**
 * Which outcomes each intent may finish as.
 *
 * A login has three: a session, a second-factor challenge, or (release 2.2.15)
 * an email-match link proposal that still needs the account's password. None
 * but the first is done; the other two only move a challenge to the app.
 *
 * A signup (release 2.2.15) may also finish as any of those three, because the
 * web does exactly that: "Sign up with Google" for a Google account that is
 * already linked signs the person in, and one whose email belongs to an account
 * proposes the link. Only a pending signup is new-account work; the other three
 * are the ordinary sign-in outcomes with their ordinary gates.
 *
 * A link has exactly one, so a link attempt can never settle as a sign-in.
 */
const SIGN_IN_OUTCOMES = Object.freeze([OUTCOMES.EXISTING_LOGIN, OUTCOMES.TWO_FACTOR, OUTCOMES.LINK_CONFIRMATION]);
// Release 2.2.16 (owner rule, provider sign-up): a LOGIN round trip whose provider account no Rora account uses now
// ends as the signup continuation too ("Continue with Google" for someone with no account means signing up with it):
// the app goes straight to profile setup, with no Register landing and no second round trip.
const INTENT_OUTCOMES = Object.freeze({
  [INTENTS.LOGIN]: Object.freeze([OUTCOMES.SIGNUP, ...SIGN_IN_OUTCOMES]),
  [INTENTS.SIGNUP]: Object.freeze([OUTCOMES.SIGNUP, ...SIGN_IN_OUTCOMES]),
  [INTENTS.LINK]: Object.freeze([OUTCOMES.LINK]),
  [INTENTS.ADD_ACCOUNT]: Object.freeze([OUTCOMES.SIGNUP, ...SIGN_IN_OUTCOMES]),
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
  // The attempt belongs to the app session that created it. Recorded in the attempt itself (Redis), never in the
  // session blob: every signed-in request rewrites the whole session, so a request that read the session before
  // /attempt saved a marker into it wrote it back without one (release 2.2.15, root cause C).
  function checkSession(record, sessionId) {
    if (!sessionId || !equal(record.appSession, digest(sessionId))) throw new HandoffError('mobile_attempt_invalid', 400, 'app_session');
  }
  function checkApp(record, { sessionId, verifier, state }) {
    checkSession(record, sessionId);
    if (!validToken(verifier) || !equal(record.challenge, digest(verifier))) throw new HandoffError('mobile_attempt_invalid', 400, 'verifier');
    if (!equal(record.state, state)) throw new HandoffError('mobile_attempt_invalid', 400, 'state');
  }
  return {
    async create({ challenge, state, provider, sessionId, intent = INTENTS.LOGIN, eligibilityKey = null, linkUserId = null, version = 1, profileImport = false }) {
      if (!validToken(challenge) || !validToken(state) || !isHandoffProvider(provider) || !sessionId) throw new HandoffError();
      if (!INTENT_OUTCOMES[intent]) throw new HandoffError();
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
        // Release 2.2.18 (owner item 7): Settings' Discord "Import profile" in the app (the web route's
        // profile_import=1). Recorded only for a Discord link, and only as the literal true.
        ...(intent === INTENTS.LINK && provider === 'discord' && profileImport === true ? { profileImport: true } : {}),
        // Release 2.2.15: an app that declares handoff version 2 understands the stop reasons and the link
        // confirmation outcome. Older apps (2.2.14 and before) get exactly what they got before.
        ...(Number(version) === 2 ? { appVersion: 2 } : {}),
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
        appVersion: record.appVersion || 1,
        profileImport: record.profileImport === true,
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
      if (!outcome || !(INTENT_OUTCOMES[intent] || []).includes(outcome)) throw new HandoffError();

      let settled;
      if (outcome === OUTCOMES.EXISTING_LOGIN) {
        const { userId, encryptedSessionId } = payload;
        if (!Number.isSafeInteger(userId) || userId <= 0 || !encryptedSessionId) throw new HandoffError();
        settled = { userId, encryptedSessionId };
      } else if (outcome === OUTCOMES.TWO_FACTOR || outcome === OUTCOMES.LINK_CONFIRMATION) {
        // A challenge, not a session. The sealed reference points at the
        // browser session that holds the pending challenge (a second factor,
        // or a staged link proposal); redemption moves it to the app and
        // destroys the browser's copy.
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
    /**
     * What the app session that created this attempt asked for, WITHOUT consuming it. Release 2.2.15: the router
     * reads the intent here (from the attempt, server-written at create) instead of from a session marker, so it can
     * apply the right session expectation before redemption. Answers only to the session that created the attempt.
     */
    async peek(id, { sessionId } = {}) {
      const { record } = await read(id);
      checkSession(record, sessionId);
      return { intent: record.intent || INTENTS.LOGIN, provider: record.provider };
    },
    async redeem(id, proof) {
      const { raw, record } = await read(id);
      checkApp(record, proof);
      if (record.phase !== 'complete') throw new HandoffError('mobile_attempt_invalid', 400, 'not_complete');
      if (!validToken(proof.code) || !equal(record.codeHash, digest(proof.code))) throw new HandoffError('mobile_attempt_invalid', 400, 'code');
      await swap(id, raw, null, 1);
      const outcome = record.outcome || OUTCOMES.EXISTING_LOGIN;
      if (outcome === OUTCOMES.EXISTING_LOGIN || outcome === OUTCOMES.TWO_FACTOR || outcome === OUTCOMES.LINK_CONFIRMATION) {
        return { outcome, userId: record.userId, encryptedSessionId: record.encryptedSessionId };
      }
      if (outcome === OUTCOMES.LINK) {
        return { outcome, provider: record.provider, encryptedLinkProof: record.encryptedLinkProof, linkUserId: record.linkUserId || null,
          profileImport: record.profileImport === true };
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

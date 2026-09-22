import { completedExistingLogin, completedPendingSignup, redeemableBrowserSession } from './handoffAccountState.js';
import { Router } from 'express';
import requireAuth from '../middlewares/requireAuth.js';
import Redis from 'ioredis';
import { encryptField, decryptField } from '../shared/protectedData.js';
import { logger } from '../shared/logger.js';
import { rateLimitKeyed } from '../shared/rateLimit.js';
import { validateSessionUser } from '../roraArch/contracts/sessionGuard.js';
import { stampSessionDevice } from '../roraArch/contracts/sessionDevice.js';
import { createHandoffStore, digest, HandoffError, validToken, CODE_TTL, INTENTS, OUTCOMES } from './handoffStore.js';
import { mobileTrialConfig } from './trialConfig.js';
import { registerPushProof, removePushProof } from './pushProof.js';
import { eligibilityKey as signupEligibilityKey } from '../roraArch/services/signupEligibilityService.js';
import { readDecision as readEligibilityDecision, recordDecision as recordEligibilityDecision, bindPending as bindEligibilityPending } from '../roraArch/models/signupEligibilityModel.js';

let connection;
let store;
function dependencies() {
  const config = mobileTrialConfig();
  if (!config) throw new HandoffError('not_found', 404);
  if (!store) {
    connection = new Redis(process.env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 3000, enableOfflineQueue: false });
    connection.on('error', () => logger.warn({ context: 'mobileTrial.redis' }, 'Mobile trial state unavailable'));
    store = createHandoffStore(connection);
  }
  return { config, store };
}
async function ready() {
  const deps = dependencies();
  if (connection.status === 'wait') await connection.connect();
  if (connection.status !== 'ready') throw new HandoffError('mobile_trial_unavailable', 503);
  return deps;
}
const sessionCall = (session, method) => new Promise((resolve, reject) => session[method](err => err ? reject(err) : resolve()));
const storeCall = (sessionStore, method, id) => new Promise((resolve, reject) => sessionStore[method](id, (err, value) => err ? reject(err) : resolve(value)));
function failure(res, error) {
  // Never log provider URLs, handoff codes, session ids, or Redis connection strings.
  const known = error instanceof HandoffError;
  if (!known) logger.warn({ context: 'mobileTrial' }, 'Mobile trial operation failed');
  return res.status(known ? error.status : 503).json({ code: known ? error.code : 'mobile_trial_unavailable' });
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * The pending-signup token out of the redirect the callback was about to send.
 *
 * Read from the outgoing target rather than from the session, because that URL
 * is the authority on what the ordinary signup branch actually produced. The
 * target must be the configured complete-profile destination: a redirect to
 * anywhere else is some other outcome and must not be mistaken for a signup.
 */
function pendingSignupToken(target, config) {
  try {
    const url = new URL(target, config.apiOrigin);
    const expected = new URL(process.env.OAUTH_REDIRECT_COMPLETE_URL || '/register/complete', config.apiOrigin);
    if (url.pathname !== expected.pathname) return null;
    const token = url.searchParams.get('token') || '';
    return UUID.test(token) ? token : null;
  } catch { return null; }
}
function callbackUrl(config, context, values) {
  const url = new URL(config.callback);
  url.searchParams.set('attempt', context.id);
  url.searchParams.set('state', context.state);
  for (const [key, value] of Object.entries(values)) url.searchParams.set(key, value);
  return url.href;
}

export const mobileTrialRouter = Router();
// Mounted after the normal cookie/session/CSRF/emergency middleware. No exemption.
mobileTrialRouter.use(async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  res.set('Referrer-Policy', 'no-referrer');
  try {
    if (!mobileTrialConfig()) return res.sendStatus(404);
    const { allowed } = await rateLimitKeyed({ key: `mobile-trial:${req.ip}`, windowSec: 300, limit: 20 });
    if (!allowed) return res.status(429).json({ code: 'rate_limited' });
    next();
  } catch (error) { failure(res, error); }
});
mobileTrialRouter.post('/attempt', async (req, res) => {
  try {
    const { config, store } = await ready();
    if (req.session?.user) throw new HandoffError('mobile_logout_required', 409);
    const intent = req.body?.intent;
    if (intent !== INTENTS.LOGIN && intent !== INTENTS.SIGNUP) throw new HandoffError('mobile_intent_unsupported');
    // Materialize the anonymous app cookie so redemption is bound to THIS jar.
    req.session.mobileTrialStartedAt = Date.now();
    await sessionCall(req.session, 'save');

    // A signup needs the birthday screened FIRST, in the app's own session,
    // through the ordinary eligibility route. The browser leg runs in a
    // different session with no decision of its own, so the app's decision is
    // what travels; an app that has not been screened cannot start one.
    let eligibilityKey = null;
    if (intent === INTENTS.SIGNUP) {
      eligibilityKey = signupEligibilityKey(req);
      const decision = await readEligibilityDecision(eligibilityKey);
      if (decision?.state === 'rejected') throw new HandoffError('eligibility_review_required', 403);
      if (decision?.state !== 'eligible') throw new HandoffError('eligibility_required');
    }

    const id = await store.create({ ...req.body, intent, eligibilityKey, sessionId: req.sessionID });
    req.session.mobileTrialAttempt = id;
    await sessionCall(req.session, 'save');
    const url = new URL(`/rora/main/auth/${req.body.provider}/start`, config.apiOrigin);
    url.searchParams.set('intent', intent);
    url.searchParams.set('mobile_attempt', id);
    res.json({ attempt: id, browserUrl: url.href, expiresIn: 300 });
  } catch (error) { failure(res, error); }
});
mobileTrialRouter.post('/redeem', async (req, res) => {
  try {
    const { store } = await ready();
    const { attempt, verifier, state, code } = req.body || {};
    if (req.session?.user || attempt !== req.session?.mobileTrialAttempt) throw new HandoffError();
    const result = await store.redeem(attempt, { verifier, state, code, sessionId: req.sessionID });

    if (result.outcome === OUTCOMES.SIGNUP) {
      // Deliberately NOT a session. The app receives a pending-signup token and
      // nothing more; the account does not exist until complete-profile runs,
      // in the app's own session, against its own eligibility decision.
      const signupToken = decryptField({ purpose: 'mobile-handoff', context: attempt, ciphertext: result.encryptedSignupToken });
      // Re-evaluate eligibility on THIS session at the moment of consumption
      // rather than trusting the copy the browser leg carried.
      const key = signupEligibilityKey(req);
      const decision = await readEligibilityDecision(key);
      if (decision?.state === 'rejected') throw new HandoffError('eligibility_review_required', 403);
      if (decision?.state !== 'eligible') throw new HandoffError('eligibility_required');
      if (!await bindEligibilityPending(key, signupToken)) throw new HandoffError('eligibility_required');
      delete req.session.mobileTrialAttempt;
      await sessionCall(req.session, 'save');
      return res.json({ outcome: OUTCOMES.SIGNUP, signupToken, provider: result.provider });
    }

    const sourceId = decryptField({ purpose: 'mobile-handoff', context: attempt, ciphertext: result.encryptedSessionId });
    const source = await storeCall(req.sessionStore, 'get', sourceId);
    if (!redeemableBrowserSession(source, result.userId)) throw new HandoffError('mobile_session_expired');
    const sourceReq = { session: source };
    const auth = await validateSessionUser(sourceReq, null, { useCache: false, allowOnLookupFailure: false });
    if (!auth.ok || auth.indeterminate) throw new HandoffError('mobile_session_expired');
    // Temporary browser login is retired; only the independently rotated app
    // session survives. Do not clone its OAuth/2FA/device/validation state.
    await storeCall(req.sessionStore, 'destroy', sourceId);
    await sessionCall(req.session, 'regenerate');
    req.session.user = { ...auth.user };
    req.session.lastActivity = Date.now();
    stampSessionDevice(req);
    await sessionCall(req.session, 'save');
    res.json({ userId: result.userId });
  } catch (error) { failure(res, error); }
});
mobileTrialRouter.post('/cancel', async (req, res) => {
  try {
    const { store } = await ready();
    const { attempt, verifier, state } = req.body || {};
    if (attempt !== req.session?.mobileTrialAttempt) throw new HandoffError();
    await store.cancel(attempt, { verifier, state, sessionId: req.sessionID });
    delete req.session.mobileTrialAttempt;
    await sessionCall(req.session, 'save');
    res.sendStatus(204);
  } catch (error) { failure(res, error); }
});

export function prepareMobileTrialOAuth(provider) {
  return async (req, res, next) => {
    if (!req.query?.mobile_attempt) return next();
    try {
      const { store } = await ready();
      const requested = req.query.intent;
      if (!validToken(req.query.mobile_attempt)
        || (requested !== INTENTS.LOGIN && requested !== INTENTS.SIGNUP)) throw new HandoffError();
      const context = await store.begin(req.query.mobile_attempt, provider, req.sessionID);
      // The recorded intent decides, not the query string: a link that asked
      // for a signup cannot reopen an attempt that was created as a login.
      if (context.intent !== requested) throw new HandoffError();

      if (context.intent === INTENTS.SIGNUP) {
        // Carry the app's screened decision onto THIS session's key, so the
        // ordinary signup branch finds an eligibility where it expects one.
        // `record_signup_eligibility_v1` keeps a live rejection sticky, so this
        // can only ever create or refresh an eligible decision — it can never
        // launder a rejected session into an eligible one.
        const source = await readEligibilityDecision(context.eligibilityKey);
        if (source?.state !== 'eligible' || !source.birth_hash) throw new HandoffError('eligibility_required');
        const copied = await recordEligibilityDecision(signupEligibilityKey(req), source.birth_hash, false);
        if (copied?.state !== 'eligible') throw new HandoffError('eligibility_review_required', 403);
      }

      req.session.mobileTrialOAuth = { ...context, startedAt: Date.now() };
      await sessionCall(req.session, 'save');
      next();
    } catch (error) { failure(res, error); }
  };
}

export function captureMobileTrialCallback(req, res, next) {
  const context = req.session?.mobileTrialOAuth;
  if (!context) return next();
  delete req.session.mobileTrialOAuth;
  const original = res.redirect.bind(res);
  let used = false;
  res.redirect = async (...args) => {
    if (used) return res;
    used = true;
    res.set('Cache-Control', 'private, no-store');
    res.set('Referrer-Policy', 'no-referrer');
    try {
      const { config, store } = await ready();
      const target = args.filter(value => typeof value === 'string').pop() || '';
      const step = { error: 'mobile_browser_step_required' };

      if ((context.intent || INTENTS.LOGIN) === INTENTS.SIGNUP) {
        // No account and no session: the callback stopped at complete-profile.
        // The pending token is read out of the redirect the callback was about
        // to issue, so the ordinary signup branch needs no knowledge of this.
        if (!completedPendingSignup(req.session, context)) return original(callbackUrl(config, context, step));
        const pendingToken = pendingSignupToken(target, config);
        if (!pendingToken) return original(callbackUrl(config, context, step));
        // The browser session is finished the moment the token is captured: it
        // holds an eligibility copy and nothing else, and nothing will return
        // to it. Ending it here keeps the app's session the only live one.
        const encryptedSignupToken = encryptField({ purpose: 'mobile-handoff', context: context.id, plaintext: pendingToken });
        const result = await store.complete(context, { outcome: OUTCOMES.SIGNUP, encryptedSignupToken });
        req.session.cookie.maxAge = CODE_TTL * 1000;
        await sessionCall(req.session, 'save');
        return original(callbackUrl(config, context, result));
      }

      // Successful existing-account login rotates the session. Pending signup,
      // linking, 2FA and provider errors cannot hand off an older browser login.
      if (!completedExistingLogin(req.session, context) || digest(req.sessionID) === context.browserSession) {
        return original(callbackUrl(config, context, step));
      }
      // A cancelled/abandoned handoff must not leave a 30-day browser session.
      req.session.cookie.maxAge = CODE_TTL * 1000;
      await sessionCall(req.session, 'save');
      const encryptedSessionId = encryptField({ purpose: 'mobile-handoff', context: context.id, plaintext: req.sessionID });
      const result = await store.complete(context, { outcome: OUTCOMES.EXISTING_LOGIN, userId: Number(req.session.user.id), encryptedSessionId });
      return original(callbackUrl(config, context, result));
    } catch (error) { return failure(res, error); }
  };
  next();
}

mobileTrialRouter.post('/push-proof/register', requireAuth, async (req, res) => {
  try { await ready(); res.json(await registerPushProof(req, connection)); }
  catch (error) { failure(res, error); }
});
mobileTrialRouter.post('/push-proof/remove', async (req, res) => {
  try { await ready(); await removePushProof(req, connection); res.sendStatus(204); }
  catch (error) { failure(res, error); }
});

import { completedExistingLogin, redeemableBrowserSession } from './handoffAccountState.js';
import { Router } from 'express';
import requireAuth from '../middlewares/requireAuth.js';
import Redis from 'ioredis';
import { encryptField, decryptField } from '../shared/protectedData.js';
import { logger } from '../shared/logger.js';
import { rateLimitKeyed } from '../shared/rateLimit.js';
import { validateSessionUser } from '../roraArch/contracts/sessionGuard.js';
import { stampSessionDevice } from '../roraArch/contracts/sessionDevice.js';
import { createHandoffStore, digest, HandoffError, validToken, CODE_TTL } from './handoffStore.js';
import { mobileTrialConfig } from './trialConfig.js';
import { registerPushProof, removePushProof } from './pushProof.js';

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
    if (req.body?.intent !== 'login') throw new HandoffError('mobile_trial_existing_login_only');
    // Materialize the anonymous app cookie so redemption is bound to THIS jar.
    req.session.mobileTrialStartedAt = Date.now();
    await sessionCall(req.session, 'save');
    const id = await store.create({ ...req.body, sessionId: req.sessionID });
    req.session.mobileTrialAttempt = id;
    await sessionCall(req.session, 'save');
    const url = new URL(`/rora/main/auth/${req.body.provider}/start`, config.apiOrigin);
    url.searchParams.set('intent', 'login');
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
      if (!validToken(req.query.mobile_attempt) || req.query.intent !== 'login') throw new HandoffError();
      req.session.mobileTrialOAuth = { ...await store.begin(req.query.mobile_attempt, provider, req.sessionID), startedAt: Date.now() };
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
  res.redirect = async () => {
    if (used) return res;
    used = true;
    res.set('Cache-Control', 'private, no-store');
    res.set('Referrer-Policy', 'no-referrer');
    try {
      const { config, store } = await ready();
      // Successful existing-account login rotates the session. Pending signup,
      // linking, 2FA and provider errors cannot hand off an older browser login.
      if (!completedExistingLogin(req.session, context) || digest(req.sessionID) === context.browserSession) {
        return original(callbackUrl(config, context, { error: 'mobile_browser_step_required' }));
      }
      // A cancelled/abandoned handoff must not leave a 30-day browser session.
      req.session.cookie.maxAge = CODE_TTL * 1000;
      await sessionCall(req.session, 'save');
      const encryptedSessionId = encryptField({ purpose: 'mobile-handoff', context: context.id, plaintext: req.sessionID });
      const result = await store.complete(context, { userId: Number(req.session.user.id), encryptedSessionId });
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

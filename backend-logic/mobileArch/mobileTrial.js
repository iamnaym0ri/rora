import { completedExistingLogin, completedPendingSignup, completedLinkProof, completedTwoFactorChallenge, completedLinkConfirmation, redeemableBrowserSession } from './handoffAccountState.js';
import { stepReason } from './handoffReasons.js';
import { Router } from 'express';
import requireAuth from '../middlewares/requireAuth.js';
import Redis from 'ioredis';
import { encryptField, decryptField } from '../shared/protectedData.js';
import { logger } from '../shared/logger.js';
import { rateLimitKeyed } from '../shared/rateLimit.js';
import { validateSessionUser } from '../roraArch/contracts/sessionGuard.js';
import { stampSessionDevice } from '../roraArch/contracts/sessionDevice.js';
import { linkSignedInAccount, prepareSessionDevice } from '../roraArch/services/accountDevices.js';
import { createHandoffStore, digest, HandoffError, validToken, ATTEMPT_TTL, CODE_TTL, INTENTS, OUTCOMES } from './handoffStore.js';
import { mobileHandoffConfig } from './trialConfig.js';
import { registerPushProof, removePushProof } from './pushProof.js';
import { eligibilityKey as signupEligibilityKey } from '../roraArch/services/signupEligibilityService.js';
import { linkProviderIdentity, LINK_OUTCOMES } from '../roraArch/services/authOnboardingService.js';
import { readDecision as readEligibilityDecision, recordDecision as recordEligibilityDecision, bindPending as bindEligibilityPending, readPendingSignupOwner, movePendingSignupOwner } from '../roraArch/models/signupEligibilityModel.js';

let connection;
let store;
// API release 2.2.13b: every consumer reads mobileHandoffConfig(), the development trial (unchanged) or the explicit
// production mode (trialConfig.js, with its security rationale). Neither enabled → 404, exactly as before.
function dependencies() {
  const config = mobileHandoffConfig();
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
// Release 2.2.15 (owner brief, C): the log line names the CLASS of failure, so the next one can be diagnosed.
// Only fixed words reach it: an error class name, a code shaped like a code, and the handoff guard that refused.
// Never provider URLs, handoff codes, attempt ids, session ids, user ids, or Redis connection strings.
const LOG_WORD = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const logWord = value => (LOG_WORD.test(String(value || '')) ? String(value) : undefined);
function failure(res, error) {
  const known = error instanceof HandoffError;
  if (known) logger.info({ context: 'mobileTrial', code: logWord(error.code), check: logWord(error.check), status: error.status }, 'Mobile handoff refused');
  else logger.warn({ context: 'mobileTrial', errorClass: logWord(error?.name) || 'Error', errorCode: logWord(error?.code) }, 'Mobile trial operation failed');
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
    if (!mobileHandoffConfig()) return res.sendStatus(404);
    const { allowed } = await rateLimitKeyed({ key: `mobile-trial:${req.ip}`, windowSec: 300, limit: 20 });
    if (!allowed) return res.status(429).json({ code: 'rate_limited' });
    next();
  } catch (error) { failure(res, error); }
});
mobileTrialRouter.post('/attempt', async (req, res) => {
  try {
    const { config, store } = await ready();
    const intent = req.body?.intent;
    if (!Object.values(INTENTS).includes(intent)) throw new HandoffError('mobile_intent_unsupported');
    // A link only means something for an account that is signed in. Signing in
    // and signing up used to require that nobody was; since 2.2.19k S3 they are
    // also how another account is ADDED to this device without logging out
    // ("Add account"): the redemption rotates this app session to the new
    // account exactly as a sign-in from signed out does.
    if (intent === INTENTS.LINK) {
      if (!req.session?.user?.id) throw new HandoffError('mobile_login_required', 401);
      if (req.session.pendingTwoFactor) throw new HandoffError('mobile_login_required', 401);
    }
    // Materialize the anonymous app cookie so redemption is bound to THIS jar.
    req.session.mobileTrialStartedAt = Date.now();
    await sessionCall(req.session, 'save');

    // A signup needs the birthday screened FIRST, in the app's own session,
    // through the ordinary eligibility route. The browser leg runs in a
    // different session with no decision of its own, so the app's decision is
    // what travels; an app that has not been screened cannot start one.
    // Recorded now, from the session, so the account cannot be chosen later.
    const linkUserId = intent === INTENTS.LINK ? Number(req.session.user.id) : null;

    // Release 2.2.16 (owner brief, provider sign-up): the age check moved to profile setup for the provider path, so
    // an app no longer has to screen the birthday before a signup round trip. A live under-age rejection of this app
    // session still refuses here, and an app that DID screen (2.2.15 and before) carries its decision as before.
    let eligibilityKey = null;
    if (intent === INTENTS.SIGNUP) {
      eligibilityKey = signupEligibilityKey(req);
      const decision = await readEligibilityDecision(eligibilityKey);
      if (decision?.state === 'rejected') throw new HandoffError('eligibility_review_required', 403);
    }

    // The attempt record (Redis) is the only binding: it names this app session (a digest of its id) and the
    // intent asked for, server-written here. Release 2.2.15 removed the session-blob copy (mobileTrialAttempt /
    // mobileTrialIntent): every signed-in request rewrites the whole session, so an app request that overlapped
    // this one wrote the session back without it and the redemption was refused (root cause C, a lost update).
    const id = await store.create({ ...req.body, intent, eligibilityKey, linkUserId, sessionId: req.sessionID });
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
    // What THIS app session asked for, read from the attempt without consuming it (release 2.2.15). An attempt
    // created by another session answers as invalid, exactly as the session marker did.
    const { intent: asked } = await store.peek(attempt, { sessionId: req.sessionID });
    // A link redeems INTO a signed-in session. The other two redeem into this
    // app session whether or not it is signed in (2.2.19k S3, "Add account"):
    // a sign-in rotates it, a pending challenge or proposal rides on it.
    // Checked before the attempt is consumed.
    if (asked === INTENTS.LINK) {
      if (!req.session?.user?.id || req.session.pendingTwoFactor) throw new HandoffError('mobile_login_required', 401);
    }
    const result = await store.redeem(attempt, { verifier, state, code, sessionId: req.sessionID });

    if (result.outcome === OUTCOMES.LINK) {
      // The account is the one recorded when the signed-in app asked, and it
      // must still be the one signed in now. Switching accounts mid-flow
      // invalidates the attempt rather than linking to whoever is here.
      const account = Number(req.session.user.id);
      if (!Number.isSafeInteger(account) || account !== Number(result.linkUserId)) {
        throw new HandoffError('mobile_account_changed', 409);
      }
      const proof = JSON.parse(decryptField({ purpose: 'mobile-handoff', context: attempt, ciphertext: result.encryptedLinkProof }));
      if (proof.provider !== result.provider || !proof.providerUserId) throw new HandoffError();

      const linked = await linkProviderIdentity({
        userId: account,
        provider: proof.provider,
        providerUserId: proof.providerUserId,
        email: proof.email || null,
        // Release 2.2.18 (owner item 7): the app's Discord "Import profile" writes the connector row here, by the app's
        // own signed-in session, exactly as the web Connect with profile_import=1 does; a plain link keeps a minimal
        // owner-only row. Any other provider: exactly as before.
        ...(proof.provider === 'discord' && proof.connectorSnapshot && typeof proof.connectorSnapshot === 'object'
          ? { connectorSnapshot: proof.connectorSnapshot, profileImport: result.profileImport === true }
          : {}),
        trace: 'mobile-link',
      });
      const ok = linked.outcome === LINK_OUTCOMES.SUCCESS || linked.outcome === LINK_OUTCOMES.ALREADY_MINE;
      // Every outcome is reported with the same vocabulary the web flow uses,
      // so one set of sentences covers both surfaces.
      return res.status(ok ? 200 : 409).json({
        outcome: OUTCOMES.LINK,
        result: linked.outcome,
        provider: proof.provider,
        already: linked.outcome === LINK_OUTCOMES.ALREADY_MINE,
      });
    }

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
      // Release 2.2.16 (owner brief, provider sign-up): a pending signup created before any age decision names the
      // session that may finish it (migration 52). It moves to THIS app session, and profile setup makes the age
      // decision here, in the app, as it does on the web. A signup bound to a screened decision (an app that
      // screened first, 2.2.15 and before) keeps that binding exactly as before.
      const pending = await readPendingSignupOwner(signupToken);
      if (pending?.flow === 'oauth' && pending.owner_key) {
        if (!await movePendingSignupOwner(signupToken, key)) throw new HandoffError('mobile_session_expired');
        return res.json({ outcome: OUTCOMES.SIGNUP, signupToken, provider: result.provider });
      }
      if (decision?.state !== 'eligible') throw new HandoffError('eligibility_required');
      if (!await bindEligibilityPending(key, signupToken)) throw new HandoffError('eligibility_required');
      return res.json({ outcome: OUTCOMES.SIGNUP, signupToken, provider: result.provider });
    }

    if (result.outcome === OUTCOMES.TWO_FACTOR) {
      // Move the CHALLENGE, never a session. The app still has to present the
      // emailed code to the ordinary verify route, which is what actually
      // establishes a session and re-runs every account gate.
      const challengeSourceId = decryptField({ purpose: 'mobile-handoff', context: attempt, ciphertext: result.encryptedSessionId });
      const challengeSource = await storeCall(req.sessionStore, 'get', challengeSourceId);
      if (!completedTwoFactorChallenge(challengeSource, {})) throw new HandoffError('mobile_session_expired');
      if (Number(challengeSource.pendingTwoFactor.userId) !== Number(result.userId)) throw new HandoffError();

      await storeCall(req.sessionStore, 'destroy', challengeSourceId);
      // A fresh app session carries the challenge, so a stale anonymous cookie
      // cannot be reused alongside it. A signed-in app session (adding an
      // account, 2.2.19k S3) carries it as the password sign-in does: the
      // account stays signed in until the code establishes the new session.
      if (!req.session?.user) await sessionCall(req.session, 'regenerate');
      req.session.pendingTwoFactor = { ...challengeSource.pendingTwoFactor };
      await sessionCall(req.session, 'save');
      return res.json({ outcome: OUTCOMES.TWO_FACTOR, userId: result.userId });
    }

    if (result.outcome === OUTCOMES.LINK_CONFIRMATION) {
      // Release 2.2.15 (owner brief, 4): the provider's verified email matched an account that does not use this
      // provider. The web stages a link PROPOSAL in the browser session and asks for the account's password; the
      // app never sees that session, so the proposal moves here exactly as the second-factor challenge does: the
      // same attempt binding, PKCE, single-use code, and no session. The person still confirms the account's
      // password (and its second factor, when on) through the ordinary login route before anything is linked.
      const sourceId = decryptField({ purpose: 'mobile-handoff', context: attempt, ciphertext: result.encryptedSessionId });
      const source = await storeCall(req.sessionStore, 'get', sourceId);
      if (!completedLinkConfirmation(source, {})) throw new HandoffError('mobile_session_expired');
      if (Number(source.pendingOAuthLink.userId) !== Number(result.userId)) throw new HandoffError();
      await storeCall(req.sessionStore, 'destroy', sourceId);
      // A fresh app session carries the proposal, so a stale anonymous cookie cannot be reused alongside it (a
      // signed-in app session adding an account carries it as it is, 2.2.19k S3).
      if (!req.session?.user) await sessionCall(req.session, 'regenerate');
      req.session.pendingOAuthLink = { ...source.pendingOAuthLink };
      await sessionCall(req.session, 'save');
      return res.json({ outcome: OUTCOMES.LINK_CONFIRMATION, provider: source.pendingOAuthLink.provider });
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
    await prepareSessionDevice(req);
    await sessionCall(req.session, 'save');
    // 2.2.19k S3: the account is linked to THIS app's device (the browser leg
    // never links), after the browser leg's gates and this session check.
    await linkSignedInAccount(req, { userId: auth.user.id, via: 'handoff' });
    // 2.2.19n S3: deviceLink says whether this device's account list took the account ("full" at 5).
    res.json({ userId: result.userId, ...(req.accountDeviceLink ? { deviceLink: req.accountDeviceLink } : {}) });
  } catch (error) { failure(res, error); }
});
mobileTrialRouter.post('/cancel', async (req, res) => {
  try {
    const { store } = await ready();
    const { attempt, verifier, state } = req.body || {};
    // Bound by the attempt record to this app session, its verifier and its state (release 2.2.15: no session marker).
    await store.cancel(attempt, { verifier, state, sessionId: req.sessionID });
    res.sendStatus(204);
  } catch (error) { failure(res, error); }
});

export function prepareMobileTrialOAuth(provider) {
  return async (req, res, next) => {
    if (!req.query?.mobile_attempt) {
      // 2.2.19z.10 (#2852): a WEB start in a browser that still holds an abandoned app attempt (the person closed the
      // app's browser tab before the provider answered) must not inherit it: the next callback in this browser would
      // otherwise be captured for the app, and the website sign-in would come back as an app return.
      if (req.session?.mobileTrialOAuth) {
        delete req.session.mobileTrialOAuth;
        try { await sessionCall(req.session, 'save'); } catch { /* the ordinary start saves the session again */ }
      }
      return next();
    }
    try {
      const { store } = await ready();
      const requested = req.query.intent;
      if (!validToken(req.query.mobile_attempt)
        || !Object.values(INTENTS).includes(requested)) throw new HandoffError();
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
        // Release 2.2.16: an app that did not screen first (2.2.16) carries nothing; the provider signup is then
        // made before any decision and the age check happens at profile setup. A rejection still refuses.
        const source = await readEligibilityDecision(context.eligibilityKey);
        if (source?.state === 'rejected') throw new HandoffError('eligibility_review_required', 403);
        if (source?.state === 'eligible' && source.birth_hash) {
          const copied = await recordEligibilityDecision(signupEligibilityKey(req), source.birth_hash, false);
          if (copied?.state !== 'eligible') throw new HandoffError('eligibility_review_required', 403);
        }
      }

      if (context.intent === INTENTS.LINK) {
        // Downstream this is an ordinary provider round trip: the same scopes
        // and the same strategy. `stashOAuthIntent` reads the query, and it
        // must not see `link` - `connect` is refused from the query by design,
        // and an unknown intent would leave no snapshot at all. The link is
        // decided from the ATTEMPT record, never from here.
        req.query.intent = INTENTS.LOGIN;
      }

      req.session.mobileTrialOAuth = { ...context, startedAt: Date.now() };
      await sessionCall(req.session, 'save');
      next();
    } catch (error) { failure(res, error); }
  };
}

const CALLBACK_PROVIDER = /\/auth\/([a-z]+)\/callback\/?$/;
export function captureMobileTrialCallback(req, res, next) {
  const context = req.session?.mobileTrialOAuth;
  if (!context) return next();
  delete req.session.mobileTrialOAuth;
  // 2.2.19z.10 (#2852): only THIS provider's callback, within the attempt's lifetime, belongs to the app. A context
  // for another provider, or one older than its attempt can live (it can never complete), is an abandoned app
  // attempt: the callback is the ordinary web callback it looks like.
  const routeProvider = CALLBACK_PROVIDER.exec(String(req.path || ''))?.[1] || '';
  const startedAt = Number(context.startedAt);
  if (context.provider !== routeProvider || !Number.isFinite(startedAt) || Date.now() - startedAt > ATTEMPT_TTL * 1000) {
    logger.info({ context: 'mobileTrial', check: 'stale_attempt' }, 'Mobile handoff context ignored on a web callback');
    return next();
  }
  // Request-scoped, so handleOAuthCallback can fork a link WITHOUT the intent
  // ever being readable from the query string or surviving the request.
  req.mobileTrialContext = context;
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
      const intent = context.intent || INTENTS.LOGIN;
      // Release 2.2.15: only an app that declared handoff version 2 at /attempt is sent the new return shapes (a
      // `reason`, the link confirmation). An older app rejects an unknown return field, so it keeps exactly the
      // returns it had; the server-side fixes it can use (C, and a signup that ends as a sign-in) still apply.
      const current = Number(context.appVersion) === 2;
      // Release 2.2.15 (owner brief, 3): the app learns WHY the browser leg stopped, as a word from a fixed list
      // (handoffReasons.js), read from the redirect the ordinary callback was about to issue. The app then shows the
      // web's own sentence, or opens the web's own next step (Create account for a provider no account uses).
      const step = () => {
        const reason = current ? stepReason(target, config.apiOrigin) : '';
        return { error: 'mobile_browser_step_required', ...(reason ? { reason } : {}) };
      };
      const finish = async (payload) => {
        // A cancelled/abandoned handoff must not leave a long-lived browser session behind: capped and saved BEFORE
        // the attempt completes, so a refused completion cannot leave a 30-day browser login either.
        req.session.cookie.maxAge = CODE_TTL * 1000;
        await sessionCall(req.session, 'save');
        const result = await store.complete(context, payload);
        return original(callbackUrl(config, context, result));
      };

      if (intent === INTENTS.LINK) {
        // The identity rides the request from the callback fork. Nothing is
        // read back out of the browser session except the marker.
        const proof = req.mobileLinkProof;
        if (!completedLinkProof(req.session, context) || !proof?.providerUserId
          || proof.provider !== context.provider) return original(callbackUrl(config, context, step()));
        const encryptedLinkProof = encryptField({
          purpose: 'mobile-handoff',
          context: context.id,
          plaintext: JSON.stringify({
            provider: proof.provider, providerUserId: proof.providerUserId, email: proof.email || null,
            // 2.2.18 item 7: a Discord link's connector snapshot (connections only when the attempt asked for the import).
            ...(proof.provider === 'discord' && proof.connectorSnapshot ? { connectorSnapshot: proof.connectorSnapshot } : {}),
          }),
        });
        return finish({ outcome: OUTCOMES.LINK, encryptedLinkProof });
      }

      // Release 2.2.16: a login round trip ends here too when the provider account is new (owner rule).
      // 2.2.19n S3: add_account finishes as a login does, a new identity included.
      if ((intent === INTENTS.SIGNUP || intent === INTENTS.LOGIN || intent === INTENTS.ADD_ACCOUNT) && completedPendingSignup(req.session, context)) {
        // No account and no session: the callback stopped at complete-profile.
        // The pending token is read out of the redirect the callback was about
        // to issue, so the ordinary signup branch needs no knowledge of this.
        const pendingToken = pendingSignupToken(target, config);
        if (!pendingToken) return original(callbackUrl(config, context, step()));
        // The browser session is finished the moment the token is captured: it
        // holds an eligibility copy and nothing else, and nothing will return
        // to it. Ending it here keeps the app's session the only live one.
        const encryptedSignupToken = encryptField({ purpose: 'mobile-handoff', context: context.id, plaintext: pendingToken });
        return finish({ outcome: OUTCOMES.SIGNUP, encryptedSignupToken });
      }

      // From here the outcomes are the ordinary SIGN-IN outcomes, reached by a login round trip or (release 2.2.15,
      // owner brief 5) by a signup round trip whose provider account is already linked, exactly as on the web.

      // The provider matched an account but a second factor is outstanding.
      // Checked BEFORE the success path, because a challenge and a session are
      // mutually exclusive and only one of them can be true.
      if (completedTwoFactorChallenge(req.session, context)) {
        const encryptedSessionId = encryptField({ purpose: 'mobile-handoff', context: context.id, plaintext: req.sessionID });
        // The browser session is holding a challenge, not a login. Cap it the
        // same way, so an abandoned handoff cannot leave one lying around.
        return finish({ outcome: OUTCOMES.TWO_FACTOR, userId: Number(req.session.pendingTwoFactor.userId), encryptedSessionId });
      }

      // Release 2.2.15 (owner brief, 4): the verified email matched an account that does not use this provider; the
      // ordinary callback staged a link proposal in THIS browser session. Hand the app a sealed reference to it.
      if (current && completedLinkConfirmation(req.session, context)) {
        const encryptedSessionId = encryptField({ purpose: 'mobile-handoff', context: context.id, plaintext: req.sessionID });
        return finish({ outcome: OUTCOMES.LINK_CONFIRMATION, userId: Number(req.session.pendingOAuthLink.userId), encryptedSessionId });
      }

      // Successful existing-account login rotates the session. Pending signup,
      // linking and provider errors cannot hand off an older browser login.
      if (!completedExistingLogin(req.session, context) || digest(req.sessionID) === context.browserSession) {
        return original(callbackUrl(config, context, step()));
      }
      const encryptedSessionId = encryptField({ purpose: 'mobile-handoff', context: context.id, plaintext: req.sessionID });
      return finish({ outcome: OUTCOMES.EXISTING_LOGIN, userId: Number(req.session.user.id), encryptedSessionId });
    } catch (error) { return failure(res, error); }
  };
  next();
}

// The notification proof is a development-trial tool (the app gates it on VITE_MOBILE_PUSH_PROOF). It stays closed in
// the production mode: 404, as when the handoff is off.
function trialOnly(req, res, next) {
  try { return mobileHandoffConfig()?.mode === 'trial' ? next() : res.sendStatus(404); }
  catch (error) { return failure(res, error); }
}
mobileTrialRouter.post('/push-proof/register', trialOnly, requireAuth, async (req, res) => {
  try { await ready(); res.json(await registerPushProof(req, connection)); }
  catch (error) { failure(res, error); }
});
mobileTrialRouter.post('/push-proof/remove', trialOnly, async (req, res) => {
  try { await ready(); await removePushProof(req, connection); res.sendStatus(204); }
  catch (error) { failure(res, error); }
});

import { isHandoffProvider } from './handoffProviders.js';

// The completion predicates: one per intent, each the name of ONE outcome the
// ordinary provider callback can leave behind. The provider allowlist is the
// shared one in handoffProviders.js, so the store and these predicates can
// never accept different providers.
//
// Release 2.2.15: the sign-in outcomes (a session, a second factor, an email
// link proposal) are recorded by the ordinary callback with the intent the round
// trip STARTED with, and a signup round trip reaches them exactly as on the web
// ("Sign up with Google" for a linked Google account signs the person in). Both
// sign-in intents are therefore accepted; what each predicate proves is unchanged.
// #2843 (25 Nov): 2.2.19n S3's add_account ("Create or log into existing account") is a sign-in intent too. The
// callback records the intent the round trip STARTED with, so without it every app Add account return (a sign-in,
// a new identity, a second factor or an email match) ended as mobile_browser_step_required: "sign-in failed".
const SIGN_IN_INTENTS = Object.freeze(['login', 'signup', 'add_account']);
const signInIntent = value => SIGN_IN_INTENTS.includes(value);
export function completedExistingLogin(session, { provider, startedAt = 0 } = {}) {
  const marker = session?.oauthLast;
  return Boolean(session?.user?.id && !session.pendingTwoFactor
    && marker?.bucket === 'existing_identity_login' && signInIntent(marker.intent)
    && marker.matchedBy === 'oauth_identity'
    && Number(marker.userId) === Number(session.user.id)
    && isHandoffProvider(marker.provider)
    && (!provider || marker.provider === provider)
    && Number.isFinite(marker.at) && marker.at >= startedAt);
}

/**
 * The provider round trip created a PENDING SIGNUP and nothing else.
 *
 * A separate predicate rather than a loosened `completedExistingLogin`: the two
 * proofs have nothing in common. A login proves an account exists and that the
 * browser session rotated into it. This proves the opposite — that no account
 * was matched, no session user was set, and the callback stopped at the
 * complete-profile step. Requiring `!session.user` is the load-bearing part:
 * if a session user exists, whatever happened was not a pending signup, and
 * this must not hand the app anything.
 *
 * The token itself is never inspected here. It is read from the redirect the
 * callback was about to issue, and it is useless without the eligibility
 * decision and the account gates that still follow it.
 */
export function completedPendingSignup(session, { provider, startedAt = 0 } = {}) {
  const marker = session?.oauthLast;
  // Release 2.2.16: a login round trip creates the pending signup too (owner rule, provider sign-up).
  return Boolean(!session?.user?.id && !session?.pendingTwoFactor
    && marker?.bucket === 'pending_signup_created' && signInIntent(marker.intent)
    && isHandoffProvider(marker.provider)
    && (!provider || marker.provider === provider)
    && Number.isFinite(marker.at) && marker.at >= startedAt);
}

/**
 * The provider matched a real account, and a second factor is outstanding.
 *
 * This is a login that is not finished, and the distinction is the whole point:
 * the provider leg genuinely succeeded, so refusing it outright — which is what
 * happened before — left the challenge stranded in a system browser the app
 * cannot reach, and an account with 2FA enabled could never sign in on a phone.
 *
 * It is emphatically NOT a success marker. There is no session user, and
 * `pendingTwoFactor` must be present and unexpired on its own terms. Redemption
 * moves that challenge to the app and still requires the emailed code, so
 * nothing here grants access.
 */
export function completedTwoFactorChallenge(session, { provider, startedAt = 0 } = {}, now = Date.now()) {
  const marker = session?.oauthLast;
  const pending = session?.pendingTwoFactor;
  const expiresAt = Date.parse(pending?.expiresAt);
  return Boolean(!session?.user?.id
    && pending && Number.isInteger(Number(pending.userId)) && Number(pending.userId) > 0
    && Number.isFinite(expiresAt) && expiresAt > now
    && marker?.bucket === 'existing_identity_two_factor' && signInIntent(marker.intent)
    && marker.matchedBy === 'oauth_identity'
    && Number(marker.userId) === Number(pending.userId)
    && isHandoffProvider(marker.provider)
    && (!provider || marker.provider === provider)
    && Number.isFinite(marker.at) && marker.at >= startedAt);
}

/**
 * The provider's VERIFIED email matched an existing account that does not use
 * this provider, and the ordinary callback staged a link proposal (release 2.2.15).
 *
 * Like the second-factor challenge, this is a sign-in that is NOT finished and
 * NOT a success marker: there is no session user, nothing is linked, and the
 * proposal only becomes a link after the account's own password (and second
 * factor, when on) is confirmed in the app, through the ordinary login route.
 * The proposal itself is checked on its own terms (unexpired, unconfirmed, for
 * this provider, for the account the marker names).
 */
export function completedLinkConfirmation(session, { provider, startedAt = 0 } = {}, now = Date.now()) {
  const marker = session?.oauthLast;
  const pending = session?.pendingOAuthLink;
  return Boolean(!session?.user?.id && !session?.pendingTwoFactor
    && pending && pending.passwordConfirmed === false && pending.emailVerified === true
    && Number.isSafeInteger(Number(pending.userId)) && Number(pending.userId) > 0
    && typeof pending.token === 'string' && pending.token.length === 64
    && Number.isFinite(pending.expiresAt) && pending.expiresAt > now
    && marker?.bucket === 'email_match_confirmation' && signInIntent(marker.intent)
    && marker.matchedBy === 'email' && Number(marker.userId) === Number(pending.userId)
    && isHandoffProvider(marker.provider) && pending.provider === marker.provider
    && (!provider || marker.provider === provider)
    && Number.isFinite(marker.at) && marker.at >= startedAt);
}

/**
 * The provider round trip proved an identity and did NOTHING else.
 *
 * The browser leg of a link is anonymous on purpose: the app is the
 * authenticated party, and creating a second live session in the system
 * browser to perform a link would be a worse trade than the problem it solves.
 * So the same `!session.user` condition that marks a pending signup marks this
 * too — if a session user exists, some other branch ran and this must hand the
 * app nothing.
 *
 * The identity itself is never read from here. It rides the request from the
 * callback to the capture wrapper, and the account it attaches to comes from
 * the attempt record, not from anything the browser produced.
 */
export function completedLinkProof(session, { provider, startedAt = 0 } = {}) {
  const marker = session?.oauthLast;
  return Boolean(!session?.user?.id && !session?.pendingTwoFactor
    && marker?.bucket === 'mobile_link_proof' && marker.intent === 'link'
    && isHandoffProvider(marker.provider)
    && (!provider || marker.provider === provider)
    && Number.isFinite(marker.at) && marker.at >= startedAt);
}

export function redeemableBrowserSession(session, userId, now = Date.now()) {
  const expires = Date.parse(session?.cookie?.expires);
  return completedExistingLogin(session) && Number(session.user.id) === Number(userId)
    && Number.isFinite(expires) && expires > now;
}

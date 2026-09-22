// This trial accepts only the existing-account OAuth login completed by the
// ordinary provider callback. All other account flows remain Phase 2 work.
export function completedExistingLogin(session, { provider, startedAt = 0 } = {}) {
  const marker = session?.oauthLast;
  return Boolean(session?.user?.id && !session.pendingTwoFactor
    && marker?.bucket === 'existing_identity_login' && marker.intent === 'login'
    && marker.matchedBy === 'oauth_identity'
    && Number(marker.userId) === Number(session.user.id)
    && ['google', 'discord'].includes(marker.provider)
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
  return Boolean(!session?.user?.id && !session?.pendingTwoFactor
    && marker?.bucket === 'pending_signup_created' && marker.intent === 'signup'
    && ['google', 'discord'].includes(marker.provider)
    && (!provider || marker.provider === provider)
    && Number.isFinite(marker.at) && marker.at >= startedAt);
}

export function redeemableBrowserSession(session, userId, now = Date.now()) {
  const expires = Date.parse(session?.cookie?.expires);
  return completedExistingLogin(session) && Number(session.user.id) === Number(userId)
    && Number.isFinite(expires) && expires > now;
}

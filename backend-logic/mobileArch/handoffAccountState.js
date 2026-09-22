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
    && ['google', 'discord'].includes(marker.provider)
    && (!provider || marker.provider === provider)
    && Number.isFinite(marker.at) && marker.at >= startedAt);
}

export function redeemableBrowserSession(session, userId, now = Date.now()) {
  const expires = Date.parse(session?.cookie?.expires);
  return completedExistingLogin(session) && Number(session.user.id) === Number(userId)
    && Number.isFinite(expires) && expires > now;
}

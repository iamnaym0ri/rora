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

export function redeemableBrowserSession(session, userId, now = Date.now()) {
  const expires = Date.parse(session?.cookie?.expires);
  return completedExistingLogin(session) && Number(session.user.id) === Number(userId)
    && Number.isFinite(expires) && expires > now;
}

/**
 * Idle session expiry.
 *
 * ─── What this used to do, and why it was wrong ────────────────────────────
 *
 * The window was ONE HOUR, and `lastActivity` was refreshed only on non-GET
 * requests. Reading — which is most of what anyone does here — did not count
 * as activity, so a person browsing for an hour without posting anything was
 * signed out mid-session with a 440.
 *
 * That was already poor. With two-factor authentication it becomes unusable:
 * every hour of reading would end in a fresh emailed code. A second factor is
 * meant to protect sign-in, not to punish staying signed in.
 *
 * ─── What it does now ──────────────────────────────────────────────────────
 *
 * Thirty days of inactivity, refreshed on EVERY request. That is the ordinary
 * shape for a consumer social product: you stay signed in until you stop coming
 * back, and the session cookie (`server.js`) carries the same window so the two
 * cannot disagree.
 *
 * The trade is deliberate. A longer window means a stolen session cookie stays
 * useful for longer — which is exactly why the account-security surface exists:
 * a person can now SEE every signed-in device and end any of them, and changing
 * a password revokes every other session. Short idle timeouts are a poor
 * substitute for the ability to look and revoke, and they cost every honest
 * user something real.
 */

/** Thirty days. Kept in step with `sessionConfig.cookie.maxAge` in server.js. */
export const SESSION_IDLE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export default function sessionTimeout(req, res, next) {
  if (!req.session?.user) {
    return next();
  }

  const now = Date.now();
  const lastActivity = Number(req.session.lastActivity) || 0;

  if (lastActivity && now - lastActivity > SESSION_IDLE_MAX_AGE_MS) {
    return req.session.destroy(() => (
      res.status(440).json({ message: "Session has expired, please log back in." })
    ));
  }

  // Every request counts, GET included. Reading IS activity — treating it as
  // idleness is what made the old one-hour window bite.
  req.session.lastActivity = now;
  return next();
}

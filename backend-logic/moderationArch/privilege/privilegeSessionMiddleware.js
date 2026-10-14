/**
 * Privilege Session Middleware
 *
 * Per-request session validation for all privileged routes.
 * Extracts the session token from a cookie, validates it,
 * and attaches the resolved privileged account to req.privilegedActor.
 *
 * On any failure: destroys the cookie and returns 401.
 */

import * as authService from "./privilegeAuthService.js";
import { logger } from "../../shared/logger.js";

const COOKIE_NAME = "priv_session";

/**
 * Middleware: validate privileged session on every request.
 * Attaches req.privilegedActor = { id, username, tier, status }
 * and req.privilegedSession = { id, ... } on success.
 */
export default async function privilegeSessionMiddleware(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const result = await authService.validateSession(token);

    if (!result) {
      // Destroy the invalid cookie
      res.clearCookie(COOKIE_NAME, cookieOptions());
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Attach to request for downstream use
    req.privilegedActor = result.account;
    req.privilegedSession = result.session;
    next();
  } catch (err) {
    logger.error({ err, context: 'privilegeSessionMiddleware' }, 'Privilege session validation error');
    res.clearCookie(COOKIE_NAME, cookieOptions());
    return res.status(401).json({ error: "Unauthorized" });
  }
}

/**
 * Cookie options for the privilege session cookie.
 * Scoped to portal path, HttpOnly, Secure, SameSite=Strict.
 */
export function cookieOptions() {
  const portalToken = process.env.PRIV_PORTAL_TOKEN || "";
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: `/p/${portalToken}`,
    maxAge: 8 * 60 * 60 * 1000, // 8 hours max
  };
}

/**
 * Get the cookie name (exported for login/logout routes).
 */
export function getCookieName() {
  return COOKIE_NAME;
}

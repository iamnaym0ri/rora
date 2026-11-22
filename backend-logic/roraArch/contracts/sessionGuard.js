import { createHash } from "node:crypto";
import { readAgeStatus } from "./ageRepresentation.js";
import * as identityModel from "../models/identityModel.js";
import { logger } from "../../shared/logger.js";
import { resolveProfilePicture } from "./profileDefaults.js";

const DEFAULT_CACHE_MS = 15 * 1000;
const SESSION_COOKIE_NAME = "connect.sid";

// The "validated a moment ago" stamp lives in this process, not in the session (Redis session speed-ups, owner,
// 22 Nov 2026). Kept in the session, it changed the session every 15 s, and express-session saves a changed session
// whole: a Postgres session write every 15 s per active session (about two of every three session writes), and the
// lost-update class release 2.2.15 removed for `lastActivity`. Same window, same answers; a restart, or another
// instance, simply validates once more. Keyed by a hash of the session id, never the id itself.
const validatedSessions = new Map();
const VALIDATED_SWEEP_SIZE = 5_000;

function validationKey(req) {
  const sid = req?.sessionID;
  return sid ? createHash("sha256").update(`rora.validated:${sid}`).digest("base64url") : null;
}

function rememberValidated(req, userId, at) {
  const key = validationKey(req);
  if (!key) return;
  if (validatedSessions.size >= VALIDATED_SWEEP_SIZE) {
    for (const [k, v] of validatedSessions) if (at - v.at > DEFAULT_CACHE_MS * 4) validatedSessions.delete(k);
    if (validatedSessions.size >= VALIDATED_SWEEP_SIZE) validatedSessions.clear();
  }
  validatedSessions.set(key, { userId, at });
}

function clearValidationCache(req) {
  const key = validationKey(req);
  if (key) validatedSessions.delete(key);
  if (!req?.session) return;
  // Sessions written before the stamp moved still carry it; it is no longer read.
  delete req.session._validatedUserId;
  delete req.session._validatedUserAt;
  delete req.session._validatedUserExists;
}

export async function clearSessionUser(req, res) {
  if (!req?.session) {
    if (req) delete req.user;
    if (res && typeof res.clearCookie === "function") {
      res.clearCookie(SESSION_COOKIE_NAME);
    }
    return;
  }

  clearValidationCache(req);
  delete req.user;

  await new Promise((resolve) => {
    if (typeof req.session.destroy !== "function") {
      delete req.session.user;
      if (res && typeof res.clearCookie === "function") {
        res.clearCookie(SESSION_COOKIE_NAME);
      }
      resolve();
      return;
    }

    req.session.destroy(() => {
      if (res && typeof res.clearCookie === "function") {
        res.clearCookie(SESSION_COOKIE_NAME);
      }
      resolve();
    });
  });
}

// REFINEMENT List 03 part 2: the session copy of the account is refreshed from the live rows whenever the account is
// re-read (every GET /me; at most once per cache window elsewhere). `/me`, and every reply or notification built from
// req.session.user (a like's picture, a new post's author, a friend request), then carries the CURRENT picture, banner,
// background and names: a held picture published later, or a change made on another device, no longer waits for a new
// sign-in. Identity display only; nothing here decides access. A profile read that fails keeps the session's copy.
async function readLiveProfile(userId) {
  try {
    return await identityModel.liveIdentityProfile(userId);
  } catch (error) {
    logger.warn?.({ code: error?.code, context: "validateSessionUser.liveProfile" }, "Live profile unavailable; the session keeps its copy");
    return null;
  }
}

export function refreshSessionIdentity(sessionUser, userRow, profileRow) {
  const live = { username: userRow?.username, name: userRow?.name ?? null };
  if (profileRow) {
    live.pfp = resolveProfilePicture(profileRow.profile_picture);
    live.banner = profileRow.banner_picture || null;
    live.backgroundImage = profileRow.background_image || null;
  }
  for (const [key, value] of Object.entries(live)) {
    if (value !== undefined && sessionUser[key] !== value) sessionUser[key] = value;   // unchanged values leave the session unmodified
  }
  return sessionUser;
}

export async function validateSessionUser(req, res = null, options = {}) {
  const {
    useCache = true,
    cacheMs = DEFAULT_CACHE_MS,
    allowOnLookupFailure = true,
  } = options;

  const sessionUser = req?.session?.user || null;
  const userId = Number(sessionUser?.id || 0);

  if (!sessionUser || !Number.isInteger(userId) || userId <= 0) {
    return {
      ok: false,
      reason: "missing_session",
    };
  }

  const now = Date.now();
  const stamp = validatedSessions.get(validationKey(req));
  const cachedUserId = Number(stamp?.userId || 0);
  const cachedAt = Number(stamp?.at || 0);

  if (
    useCache
    && stamp
    && cachedUserId === userId
    && now - cachedAt <= cacheMs
  ) {
    req.user = sessionUser;
    return {
      ok: true,
      user: sessionUser,
      source: "cache",
    };
  }

  try {
    const [userRow, profileRow] = await Promise.all([identityModel.findUserById(userId), readLiveProfile(userId)]);
    if (!userRow) {
      await clearSessionUser(req, res);
      return {
        ok: false,
        reason: "missing_account",
      };
    }

    // Refresh this from the account row, including sessions created before
    // birthday collection existed. Never copy the actual date into a session.
    sessionUser.birthdayRequired = !readAgeStatus(userRow).valid || userRow.eligibility_review_required === true;
    sessionUser.eligibilityReviewRequired = userRow.eligibility_review_required === true;
    refreshSessionIdentity(sessionUser, userRow, profileRow);
    rememberValidated(req, userId, now);
    req.user = sessionUser;

    return {
      ok: true,
      user: sessionUser,
      userRow,
      source: "db",
    };
  } catch (error) {
    logger.error(
      { err: error, userId, context: "validateSessionUser" },
      "Failed to validate session user against rora account"
    );

    if (allowOnLookupFailure) {
      req.user = sessionUser;
      return {
        ok: true,
        user: sessionUser,
        source: "fallback",
        indeterminate: true,
      };
    }

    return {
      ok: false,
      reason: "lookup_failed",
      error,
    };
  }
}

import { readAgeStatus } from "./ageRepresentation.js";
import * as identityModel from "../models/identityModel.js";
import { logger } from "../../shared/logger.js";
import { resolveProfilePicture } from "./profileDefaults.js";

const DEFAULT_CACHE_MS = 15 * 1000;
const SESSION_COOKIE_NAME = "connect.sid";

function clearValidationCache(req) {
  if (!req?.session) return;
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
  const cachedUserId = Number(req.session._validatedUserId || 0);
  const cachedAt = Number(req.session._validatedUserAt || 0);
  const cachedExists = req.session._validatedUserExists === true;

  if (
    useCache
    && cachedExists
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
    req.session._validatedUserId = userId;
    req.session._validatedUserAt = now;
    req.session._validatedUserExists = true;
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

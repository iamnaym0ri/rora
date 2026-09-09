import { validateBirthDate } from "./birthdayPolicy.js";
import * as identityModel from "../models/identityModel.js";
import { logger } from "../../shared/logger.js";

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
    const userRow = await identityModel.findUserById(userId);
    if (!userRow) {
      await clearSessionUser(req, res);
      return {
        ok: false,
        reason: "missing_account",
      };
    }

    // Refresh this from the account row, including sessions created before
    // birthday collection existed. Never copy the actual date into a session.
    sessionUser.birthdayRequired = !validateBirthDate(userRow.birth_date).valid || userRow.eligibility_review_required === true;
    sessionUser.eligibilityReviewRequired = userRow.eligibility_review_required === true;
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

import * as settingsModel from "../models/settingsModel.js";
import { buildDefaults } from "../contracts/mainSettingsSchema.js";
import {
  buildLegalAcceptancePatch,
  buildLegalStatusFromSettings,
} from "../contracts/legalPolicy.js";
import { validateSessionUser } from "../contracts/sessionGuard.js";
import { logger } from "../../shared/logger.js";

function clone(value) {
  if (!value || typeof value !== "object") return {};
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      out[key] &&
      typeof out[key] === "object" &&
      !Array.isArray(out[key])
    ) {
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function buildUserDefaultsContext(user = null, userId = null) {
  if (user && typeof user === "object") {
    return {
      id: Number(user.id || userId || 0) || null,
      username: user.username || null,
      email: user.email || null,
      name: user.name || null,
    };
  }
  return {
    id: Number(userId || 0) || null,
    username: null,
    email: null,
    name: null,
  };
}

async function loadResolvedSettings(userId, user = null) {
  const defaults = buildDefaults(buildUserDefaultsContext(user, userId));
  const row = await settingsModel.getSettingsRow(userId);
  const stored = clone(row?.settings || {});
  const merged = deepMerge(defaults, stored);
  return {
    defaults,
    row,
    merged,
  };
}

export async function persistLegalAcceptanceForUser(userId, user = null) {
  if (!userId) {
    throw new Error("persistLegalAcceptanceForUser requires userId");
  }

  const { merged } = await loadResolvedSettings(userId, user);
  const nextSettings = deepMerge(merged, buildLegalAcceptancePatch());
  const saved = await settingsModel.upsertSettingsRow(userId, nextSettings);
  return saved?.settings || nextSettings;
}

export async function getConsentStatus(req, res) {
  const auth = await validateSessionUser(req, res, { useCache: false, allowOnLookupFailure: false });
  if (!auth.ok) {
    if (auth.reason === "lookup_failed") {
      return res.status(503).json({
        message: "Unable to verify your account right now. Please try again.",
        code: "session_validation_failed",
      });
    }

    const code = auth.reason === "missing_account" ? "session_user_missing" : "unauthorized";
    const message = auth.reason === "missing_account"
      ? "Your account no longer exists. Please sign in again."
      : "Unauthorized";
    return res.status(401).json({ message, code });
  }

  const userId = Number(auth.user?.id || 0);

  try {
    const { merged } = await loadResolvedSettings(userId, req.user || req.session?.user || null);
    return res.status(200).json(buildLegalStatusFromSettings(merged));
  } catch (error) {
    logger.error({ err: error, context: "getConsentStatus" }, "Failed to fetch legal consent status");
    return res.status(500).json({ message: "Failed to fetch legal consent status." });
  }
}

export async function acceptLegalDocuments(req, res) {
  const auth = await validateSessionUser(req, res, { useCache: false, allowOnLookupFailure: false });
  if (!auth.ok) {
    if (auth.reason === "lookup_failed") {
      return res.status(503).json({
        message: "Unable to verify your account right now. Please try again.",
        code: "session_validation_failed",
      });
    }

    const code = auth.reason === "missing_account" ? "session_user_missing" : "unauthorized";
    const message = auth.reason === "missing_account"
      ? "Your account no longer exists. Please sign in again."
      : "Unauthorized";
    return res.status(401).json({ message, code });
  }

  const userId = Number(auth.user?.id || 0);

  try {
    const nextSettings = await persistLegalAcceptanceForUser(userId, req.user || req.session?.user || null);
    return res.status(200).json({
      message: "Legal documents accepted.",
      ...buildLegalStatusFromSettings(nextSettings),
    });
  } catch (error) {
    logger.error({ err: error, context: "acceptLegalDocuments" }, "Failed to save legal consent");
    return res.status(500).json({ message: "Failed to save legal consent." });
  }
}

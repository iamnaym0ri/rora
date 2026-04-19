/**
 * System Settings Contract
 *
 * Thin DB-first key/value store for runtime-operator-controlled platform
 * toggles. Values are stored as JSONB and read back as native JS values.
 *
 * Reads are cached in-process for a short TTL to avoid hammering the DB on
 * hot signup / auth paths. Writes (setSetting) invalidate the cache for the
 * affected key on the local process. Cross-process propagation is bounded
 * by CACHE_TTL_MS — for Rora's current operator cadence (manual toggle in
 * admin portal) a few seconds of drift is acceptable.
 *
 * Env fallbacks remain the responsibility of callers: settings consumers
 * read from here first and fall back to env when the DB has no override.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const CACHE_TTL_MS = 10 * 1000;

const cache = new Map(); // key -> { value, expiresAt }

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function cacheSet(key, value) {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export function invalidateSystemSettingCache(key) {
  if (key === undefined) {
    cache.clear();
    return;
  }
  cache.delete(key);
}

/**
 * Read a system setting. Returns `defaultValue` when no DB row exists for the
 * given key or when the lookup fails. Never throws — settings reads live on
 * the auth hot path and must degrade safely to the caller's fallback.
 */
export async function getSetting(key, defaultValue = null) {
  const cached = cacheGet(key);
  if (cached !== undefined) {
    return cached === null ? defaultValue : cached;
  }

  try {
    const { data, error } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();

    if (error) {
      logger.warn({ err: error, key, context: "systemSettings.getSetting" }, "Failed to read system setting — using default");
      return defaultValue;
    }

    if (!data) {
      cacheSet(key, null);
      return defaultValue;
    }

    cacheSet(key, data.value);
    return data.value;
  } catch (err) {
    logger.warn({ err, key, context: "systemSettings.getSetting" }, "Unexpected failure reading system setting");
    return defaultValue;
  }
}

/**
 * Write a system setting. Upserts by key. Callers should pass an updatedBy
 * account id when available so the audit trail stays linked.
 */
export async function setSetting(key, value, { updatedBy = null } = {}) {
  const { data, error } = await supabase
    .from("system_settings")
    .upsert(
      {
        key,
        value,
        updated_by: updatedBy,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    )
    .select()
    .maybeSingle();

  if (error) {
    logger.error({ err: error, key, context: "systemSettings.setSetting" }, "Failed to write system setting");
    throw error;
  }

  invalidateSystemSettingCache(key);
  return data;
}

// ─── Signup mode specific helpers ────────────────────────────────────

export const SIGNUP_MODE_KEY = "signup_mode";

function normalizeSignupMode(raw) {
  const lowered = String(raw || "").trim().toLowerCase();
  if (lowered === "waitlist_only") return "waitlist_only";
  if (lowered === "public") return "public";
  return null;
}

/**
 * Resolve the active signup mode: DB setting first, then env fallback, then
 * the safe default ("public"). Always returns one of the two valid enum
 * strings.
 */
export async function resolveSignupMode() {
  const dbValue = await getSetting(SIGNUP_MODE_KEY, null);
  const dbMode = normalizeSignupMode(dbValue);
  if (dbMode) return dbMode;

  const envMode = normalizeSignupMode(process.env.RORA_SIGNUP_MODE);
  if (envMode) return envMode;

  return "public";
}

export async function setSignupMode(mode, { updatedBy = null } = {}) {
  const normalized = normalizeSignupMode(mode);
  if (!normalized) {
    const err = new Error("Invalid signup mode");
    err.status = 400;
    err.code = "invalid_signup_mode";
    throw err;
  }
  return setSetting(SIGNUP_MODE_KEY, normalized, { updatedBy });
}

/**
 * Returns the currently active DB override (or null if only the env fallback
 * or the compile-time default applies). Useful for surfacing state in the
 * admin portal so operators can tell whether the env will take effect.
 */
export async function getSignupModeOverride() {
  const raw = await getSetting(SIGNUP_MODE_KEY, null);
  return normalizeSignupMode(raw);
}

// ─── Waitlist URL helpers ───────────────────────────────────────────

export const WAITLIST_URL_KEY = "waitlist_url";
const WAITLIST_URL_DEFAULT = "https://join.rorasocial.com";

function normalizeWaitlistUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export async function resolveWaitlistUrl() {
  const dbValue = await getSetting(WAITLIST_URL_KEY, null);
  const dbUrl = normalizeWaitlistUrl(dbValue);
  if (dbUrl) return dbUrl;

  const envUrl = normalizeWaitlistUrl(process.env.RORA_WAITLIST_URL);
  if (envUrl) return envUrl;

  return WAITLIST_URL_DEFAULT;
}

export async function getWaitlistUrlOverride() {
  const raw = await getSetting(WAITLIST_URL_KEY, null);
  return normalizeWaitlistUrl(raw);
}

export async function setWaitlistUrl(url, { updatedBy = null } = {}) {
  const normalized = normalizeWaitlistUrl(url);
  if (!normalized) {
    const err = new Error("Invalid waitlist URL");
    err.status = 400;
    err.code = "invalid_waitlist_url";
    throw err;
  }
  return setSetting(WAITLIST_URL_KEY, normalized, { updatedBy });
}

// ─── Backer claim mode helpers ──────────────────────────────────────

export const BACKER_CLAIM_MODE_KEY = "backer_claim_mode";
const BACKER_CLAIM_MODES = new Set(["codes_only", "hybrid", "shared_key"]);

function normalizeBackerClaimMode(raw) {
  const lowered = String(raw || "").trim().toLowerCase();
  return BACKER_CLAIM_MODES.has(lowered) ? lowered : null;
}

export async function resolveBackerClaimMode() {
  const dbValue = await getSetting(BACKER_CLAIM_MODE_KEY, null);
  const dbMode = normalizeBackerClaimMode(dbValue);
  if (dbMode) return dbMode;

  const envMode = normalizeBackerClaimMode(process.env.BACKER_CLAIM_MODE);
  if (envMode) return envMode;

  return "codes_only";
}

export async function getBackerClaimModeOverride() {
  const raw = await getSetting(BACKER_CLAIM_MODE_KEY, null);
  return normalizeBackerClaimMode(raw);
}

export async function setBackerClaimMode(mode, { updatedBy = null } = {}) {
  const normalized = normalizeBackerClaimMode(mode);
  if (!normalized) {
    const err = new Error("Invalid backer claim mode");
    err.status = 400;
    err.code = "invalid_backer_claim_mode";
    throw err;
  }
  return setSetting(BACKER_CLAIM_MODE_KEY, normalized, { updatedBy });
}

// ─── Email sender mode helpers ──────────────────────────────────────

export const EMAIL_SENDER_MODE_KEY = "email_sender_mode";
const EMAIL_SENDER_MODES = new Set(["log", "resend"]);

function normalizeEmailSenderMode(raw) {
  const lowered = String(raw || "").trim().toLowerCase();
  return EMAIL_SENDER_MODES.has(lowered) ? lowered : null;
}

export async function resolveEmailSenderMode() {
  const dbValue = await getSetting(EMAIL_SENDER_MODE_KEY, null);
  const dbMode = normalizeEmailSenderMode(dbValue);
  if (dbMode) return dbMode;

  const envMode = normalizeEmailSenderMode(process.env.EMAIL_SENDER_MODE);
  if (envMode) return envMode;

  return "log";
}

export async function getEmailSenderModeOverride() {
  const raw = await getSetting(EMAIL_SENDER_MODE_KEY, null);
  return normalizeEmailSenderMode(raw);
}

export async function setEmailSenderMode(mode, { updatedBy = null } = {}) {
  const normalized = normalizeEmailSenderMode(mode);
  if (!normalized) {
    const err = new Error("Invalid email sender mode");
    err.status = 400;
    err.code = "invalid_email_sender_mode";
    throw err;
  }
  return setSetting(EMAIL_SENDER_MODE_KEY, normalized, { updatedBy });
}

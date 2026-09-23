// Apple readiness — configured AND able to keep its promise.
//
// `appleConfigured()` answers whether the strategy can sign someone in. That is
// not the same as being ready to OFFER Apple: an Apple account whose refresh
// token has nowhere to live cannot be revoked at deletion, and App Review
// expects that revocation. The storage is the additive column added by
// `scripts/sql/TRACK_B_2026-09-22_apple_revocation_token.sql`, which is applied
// only with shared-table sign-off. Until it exists, Apple stays unavailable
// everywhere it could be offered — the sign-in and sign-up buttons, the
// Settings connect row and the start routes — even if the console
// registration is complete. Missing storage is never treated as completed
// revocation.
//
// The check is one cheap read that is cached: once the column is seen it is
// remembered for the life of the process (columns do not disappear), and an
// absent column is re-checked after a short interval so applying the migration
// takes effect without a restart. The probe reads no row data.

import { appleConfigured } from "./appleConfig.js";
import { logger } from "../../shared/logger.js";

const RECHECK_MS = 60_000;
let state = { ready: null, checkedAt: 0 };

/** Does the column that holds the sealed Apple refresh token exist? */
export async function appleStorageReady({ db = null, now = Date.now() } = {}) {
  if (state.ready === true) return true;
  if (state.ready === false && now - state.checkedAt < RECHECK_MS) return false;

  try {
    // The database client is imported lazily so this contract can be loaded
    // (and tested) without a configured database.
    const client = db || (await import("../../shared/db.js")).supabase;
    const { error } = await client
      .from("oauth_identities")
      .select("provider_refresh_token_enc")
      .limit(0);
    if (error) {
      const code = String(error.code || "").toUpperCase();
      const message = String(error.message || "").toLowerCase();
      if (code === "42703" || code === "PGRST204" || message.includes("provider_refresh_token_enc")) {
        state = { ready: false, checkedAt: now };
        return false;
      }
      throw error;
    }
    state = { ready: true, checkedAt: now };
    return true;
  } catch (err) {
    // Unknown failure: not ready, and say why once. Never "ready" by accident.
    logger.warn({ err, context: "oauth.apple" }, "Apple storage readiness could not be confirmed");
    state = { ready: false, checkedAt: now };
    return false;
  }
}

/**
 * The one answer to "may Apple be offered right now".
 *
 * `configured` is the registration; `storage` is the migration; `ready` is
 * both. None of these values names a secret.
 */
export async function appleAvailability(options = {}) {
  const configured = appleConfigured();
  const storage = configured ? await appleStorageReady(options) : false;
  return Object.freeze({
    configured,
    storage,
    ready: configured && storage,
    // Which prerequisite is missing, for a log line an operator can act on.
    missing: !configured ? "configuration" : !storage ? "storage_migration" : null,
  });
}

/**
 * Express middleware for the Apple start routes: an Apple round trip must not
 * begin when the token it returns has nowhere to live. Answers the same
 * `oauth_provider_unavailable` redirect an unregistered strategy does, so the
 * sign-in screen shows the existing copy.
 */
export function requireAppleReady(resolveBase, { appendQueryParams }) {
  return async (_req, res, next) => {
    const availability = await appleAvailability();
    if (availability.ready) return next();
    logger.error(
      { provider: "apple", missing: availability.missing, context: "oauth.requireAppleReady" },
      "Apple start blocked: the provider is not ready",
    );
    return res.redirect(appendQueryParams(resolveBase(), { error: "oauth_provider_unavailable", provider: "apple" }));
  };
}

/** Test seam. */
export function resetAppleReadinessCache() {
  state = { ready: null, checkedAt: 0 };
}

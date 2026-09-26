import { readFileSync } from "node:fs";

import { createAppleClientSecretProvider } from "./appleClientSecret.js";
import { logger } from "../../shared/logger.js";

/**
 * One answer to "is Apple configured, and what do we sign with".
 *
 * Both the sign-in strategy and the deletion-time revocation need this, and two
 * copies of "is Apple configured" is exactly the kind of drift that ends with
 * one half of a provider live and the other half silently inert.
 *
 * The client secret provider is a lazy singleton: it imports the EC key once
 * and caches the minted JWT until just before expiry, so a purge sweep does not
 * re-sign per account. Nothing here is ever logged.
 */

let cachedKey = null;

/** The .p8 contents, inline or from disk. Read once. */
export function applePrivateKey() {
  if (cachedKey !== null) return cachedKey;
  const inline = String(process.env.APPLE_PRIVATE_KEY || "").trim();
  if (inline) {
    cachedKey = inline;
    return cachedKey;
  }
  const path = String(process.env.APPLE_PRIVATE_KEY_PATH || "").trim();
  if (!path) {
    cachedKey = "";
    return cachedKey;
  }
  try {
    // A .p8 on disk is how a VPS deploy usually holds it. A failure must not be
    // silent: the symptom otherwise is "Apple is unavailable" with no reason.
    cachedKey = readFileSync(path, "utf8");
  } catch (err) {
    logger.error({ err, context: "oauth.apple" }, "APPLE_PRIVATE_KEY_PATH could not be read");
    cachedKey = "";
  }
  return cachedKey;
}

/** Every value Apple needs. Missing any one of them means the provider is off. */
export function appleConfigured() {
  return Boolean(
    process.env.APPLE_CLIENT_ID
    && process.env.APPLE_TEAM_ID
    && process.env.APPLE_KEY_ID
    && applePrivateKey()
    && process.env.APPLE_CALLBACK_URL,
  );
}

/** The exact values that are missing, for a startup log that can be acted on. */
export function appleMissingConfig() {
  const missing = [];
  if (!process.env.APPLE_CLIENT_ID) missing.push("APPLE_CLIENT_ID");
  if (!process.env.APPLE_TEAM_ID) missing.push("APPLE_TEAM_ID");
  if (!process.env.APPLE_KEY_ID) missing.push("APPLE_KEY_ID");
  if (!applePrivateKey()) missing.push("APPLE_PRIVATE_KEY (or APPLE_PRIVATE_KEY_PATH)");
  if (!process.env.APPLE_CALLBACK_URL) missing.push("APPLE_CALLBACK_URL");
  return missing;
}

let provider = null;

/**
 * The shared client-secret provider, or null when Apple is not configured.
 *
 * Construction validates the key, so a malformed one throws here rather than on
 * the first person's sign-in. Callers treat null as "nothing to do".
 */
export function appleClientSecretProvider() {
  if (!appleConfigured()) return null;
  if (provider) return provider;
  provider = createAppleClientSecretProvider({
    teamId: process.env.APPLE_TEAM_ID,
    clientId: process.env.APPLE_CLIENT_ID,
    keyId: process.env.APPLE_KEY_ID,
    privateKey: applePrivateKey(),
    ttlSec: Number(process.env.APPLE_CLIENT_SECRET_TTL_SECONDS) || undefined,
  });
  return provider;
}

/** Test seam: forget the cached key and provider. */
export function resetAppleConfigCache() {
  cachedKey = null;
  provider = null;
}

/**
 * Realtime Token Service
 *
 * Mints short-lived Supabase-compatible JWTs from the existing cookie-session.
 * These tokens are ONLY for Supabase Realtime subscriptions (RLS-enforced SELECT).
 * Primary auth remains cookie-session — this is a bridge, not a migration.
 *
 * Env: SUPABASE_JWT_SECRET (from Supabase dashboard → Settings → API → JWT Secret)
 * Token TTL: 10 minutes
 * Claims: role=authenticated, aud=authenticated, sub=deterministic-uuid, app_user_id=integer
 */

import jwt from "jsonwebtoken";
import crypto from "crypto";
import { logger } from "../../shared/logger.js";

// ─── Config ──────────────────────────────────────────────────────────

const JWT_SECRET = process.env.SUPABASE_JWT_SECRET || "";
const TOKEN_TTL_SECONDS = 10 * 60; // 10 minutes

// Deterministic namespace UUID for uuidv5 derivation (RFC 4122 DNS namespace)
const NAMESPACE_UUID = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

// ─── UUIDv5 helper (deterministic from user ID) ─────────────────────

function uuidv5(name, namespace) {
  // Parse namespace UUID to bytes
  const nsBytes = Buffer.from(namespace.replace(/-/g, ""), "hex");

  // SHA-1 hash of namespace + name
  const hash = crypto
    .createHash("sha1")
    .update(nsBytes)
    .update(name)
    .digest();

  // Set version (5) and variant (RFC 4122)
  hash[6] = (hash[6] & 0x0f) | 0x50; // version 5
  hash[8] = (hash[8] & 0x3f) | 0x80; // variant RFC 4122

  const hex = hash.toString("hex").slice(0, 32);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

// ─── GET /rora/main/realtime/token ──────────────────────────────────

export async function getRealtimeToken(req, res) {
  try {
    const userId = req.session?.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (!JWT_SECRET) {
      logger.error("SUPABASE_JWT_SECRET environment variable is missing");
      return res.status(503).json({
        error: "Realtime token service is not configured correctly",
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const exp = now + TOKEN_TTL_SECONDS;

    // Deterministic UUID sub from user ID (stable across sessions)
    const sub = uuidv5(`rora-user-${userId}`, NAMESPACE_UUID);

    const payload = {
      // Standard Supabase JWT claims
      aud: "authenticated",
      role: "authenticated",
      iss: "supabase",
      sub,
      iat: now,
      exp,

      // App-specific claim for RLS policies
      app_user_id: Number(userId),
    };

    const token = jwt.sign(payload, JWT_SECRET, { algorithm: "HS256" });

    return res.json({
      token,
      expiresAt: new Date(exp * 1000).toISOString(),
      ttlSeconds: TOKEN_TTL_SECONDS,
    });
  } catch (err) {
    logger.error({ err, context: "getRealtimeToken" }, "Failed to generate realtime token");
    return res.status(500).json({ error: "Failed to generate realtime token" });
  }
}

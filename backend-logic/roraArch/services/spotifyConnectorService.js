/**
 * Spotify Connector Service — Card 2 Profile Display Bar
 *
 * OAuth flow + token management for Spotify integration.
 * Tokens are encrypted at rest using AES-256-GCM.
 *
 * Env vars required:
 * - SPOTIFY_CLIENT_ID
 * - SPOTIFY_CLIENT_SECRET
 * - SPOTIFY_REDIRECT_URI
 * - CONNECTOR_TOKEN_ENC_KEY (32-byte hex string for AES-256-GCM)
 */

import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

// ─── Config ──────────────────────────────────────────────────────────

const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || "";
const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || "";
const SPOTIFY_REDIRECT_URI = process.env.SPOTIFY_REDIRECT_URI || "";
const ENC_KEY_HEX = process.env.CONNECTOR_TOKEN_ENC_KEY || "";

const SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_SCOPES = "user-read-currently-playing user-read-recently-played";

// ─── Token Encryption (AES-256-GCM) ─────────────────────────────────

function getEncryptionKey() {
  if (!ENC_KEY_HEX || ENC_KEY_HEX.length < 64) {
    throw new Error("CONNECTOR_TOKEN_ENC_KEY must be a 32-byte hex string (64 chars)");
  }
  return Buffer.from(ENC_KEY_HEX, "hex");
}

/**
 * Encrypt a plaintext string.
 * @param {string} plaintext
 * @returns {string} base64-encoded ciphertext (iv:tag:ciphertext)
 */
export function encryptToken(plaintext) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  let encrypted = cipher.update(plaintext, "utf8", "base64");
  encrypted += cipher.final("base64");
  const tag = cipher.getAuthTag();

  // Store as iv:tag:ciphertext (all base64)
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted}`;
}

/**
 * Decrypt a ciphertext string.
 * @param {string} encryptedStr - base64 iv:tag:ciphertext format
 * @returns {string} plaintext
 */
export function decryptToken(encryptedStr) {
  const key = getEncryptionKey();
  const [ivB64, tagB64, cipherB64] = encryptedStr.split(":");

  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(cipherB64, "base64", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

// ─── OAuth Flow ──────────────────────────────────────────────────────

/**
 * Check if Spotify OAuth is configured.
 */
export function isSpotifyConfigured() {
  return !!(SPOTIFY_CLIENT_ID && SPOTIFY_CLIENT_SECRET && SPOTIFY_REDIRECT_URI && ENC_KEY_HEX);
}

/**
 * Every failure this file can return.
 *
 * The frontend renders copy from the `code` (see
 * rora-frontend/src/main/utils/oauthErrorCopy.js) — it never prints `error`,
 * which stays only as a readable fallback for direct API callers. Nothing here
 * echoes Spotify's own error vocabulary back to a person.
 */
const CONNECTOR_FAILURES = {
  connector_not_configured: "Connecting Spotify isn't available right now.",
  connector_requires_login: "Sign in to Rora before connecting Spotify.",
  connector_cancelled: "The Spotify connection was cancelled. Nothing changed.",
  connector_provider_refused: "Spotify wouldn't approve the connection.",
  connector_state_mismatch: "That Spotify link expired. Start again from Rora.",
  connector_incomplete_return: "Spotify sent us back without finishing. Try again.",
  connector_token_exchange_failed: "Spotify approved the connection but the final step failed.",
  connector_save_failed: "We couldn't save your Spotify connection.",
  connector_disconnect_failed: "We couldn't disconnect Spotify. It is still connected.",
  connector_failed: "The Spotify connection didn't complete.",
};

function connectorFailure(code) {
  return { code, provider: "spotify", error: CONNECTOR_FAILURES[code] || CONNECTOR_FAILURES.connector_failed };
}

/**
 * GET /rora/main/connectors/spotify/start
 * Generates the Spotify authorization URL and redirects.
 */
export async function startSpotifyOAuth(req, res) {
  if (!isSpotifyConfigured()) {
    return res.status(503).json(connectorFailure("connector_not_configured"));
  }

  const userId = req.session?.user?.id;
  if (!userId) return res.status(401).json(connectorFailure("connector_requires_login"));

  // Generate CSRF state nonce and store in session
  const state = crypto.randomBytes(16).toString("hex");
  req.session.spotifyOAuthState = state;

  const params = new URLSearchParams({
    response_type: "code",
    client_id: SPOTIFY_CLIENT_ID,
    scope: SPOTIFY_SCOPES,
    redirect_uri: SPOTIFY_REDIRECT_URI,
    state,
    show_dialog: "true",
  });

  return res.json({
    authUrl: `${SPOTIFY_AUTH_URL}?${params.toString()}`,
    state,
  });
}

/**
 * GET /rora/main/connectors/spotify/callback
 * Exchanges authorization code for tokens and stores them encrypted.
 */
export async function handleSpotifyCallback(req, res) {
  if (!isSpotifyConfigured()) {
    return res.status(503).json(connectorFailure("connector_not_configured"));
  }

  const userId = req.session?.user?.id;
  if (!userId) return res.status(401).json(connectorFailure("connector_requires_login"));

  const { code, state, error: oauthError } = req.query;

  if (oauthError) {
    // Spotify's own vocabulary ("access_denied") is for the log, never for the
    // person: cancelling is the common case and it is not an error to them.
    const providerCode = String(oauthError || "").trim().toLowerCase();
    logger.info({ context: "handleSpotifyCallback.providerError", providerCode }, "Spotify returned an error");
    const cancelled = providerCode === "access_denied" || providerCode === "user_cancelled_login";
    return res.status(400).json(connectorFailure(cancelled ? "connector_cancelled" : "connector_provider_refused"));
  }

  // Validate CSRF state
  if (!state || state !== req.session.spotifyOAuthState) {
    return res.status(403).json(connectorFailure("connector_state_mismatch"));
  }
  delete req.session.spotifyOAuthState;

  if (!code) {
    return res.status(400).json(connectorFailure("connector_incomplete_return"));
  }

  try {
    // Exchange code for tokens
    const tokenResponse = await fetch(SPOTIFY_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: SPOTIFY_REDIRECT_URI,
      }),
    });

    if (!tokenResponse.ok) {
      const errBody = await tokenResponse.text();
      logger.error({ errBody, context: "handleSpotifyCallback.tokenExchange" }, "Spotify token exchange failed");
      return res.status(502).json(connectorFailure("connector_token_exchange_failed"));
    }

    const tokens = await tokenResponse.json();

    // Encrypt tokens before storage
    const accessTokenEnc = encryptToken(tokens.access_token);
    const refreshTokenEnc = tokens.refresh_token ? encryptToken(tokens.refresh_token) : null;
    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    // Fetch Spotify user profile for display
    const profileResponse = await fetch("https://api.spotify.com/v1/me", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const spotifyProfile = profileResponse.ok ? await profileResponse.json() : {};

    // Upsert connector record
    const { error: dbError } = await supabase
      .from("user_connectors")
      .upsert(
        {
          user_id: userId,
          connector_type: "spotify",
          connector_key: "spotify",
          display_name: "Spotify",
          external_username: spotifyProfile.display_name || spotifyProfile.id || null,
          linked_at: new Date().toISOString(),
          status: "linked",
          access_token_enc: accessTokenEnc,
          refresh_token_enc: refreshTokenEnc,
          scopes: SPOTIFY_SCOPES,
          token_expires_at: expiresAt,
          metadata: {
            spotifyUserId: spotifyProfile.id || null,
            spotifyDisplayName: spotifyProfile.display_name || null,
            product: spotifyProfile.product || null,
          },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,connector_type,connector_key" }
      );

    if (dbError) {
      logger.error({ err: dbError, context: "handleSpotifyCallback.dbUpsert" }, "Failed to save Spotify connection");
      return res.status(500).json(connectorFailure("connector_save_failed"));
    }

    return res.json({
      message: "Spotify connected successfully",
      externalUsername: spotifyProfile.display_name || spotifyProfile.id || null,
    });
  } catch (err) {
    logger.error({ err, context: "handleSpotifyCallback" }, "Spotify callback failed");
    return res.status(500).json(connectorFailure("connector_failed"));
  }
}

/**
 * Disconnect Spotify (revoke status, clear tokens).
 */
export async function disconnectSpotify(req, res) {
  const userId = req.session?.user?.id;
  if (!userId) return res.status(401).json(connectorFailure("connector_requires_login"));

  const { error } = await supabase
    .from("user_connectors")
    .update({
      status: "revoked",
      access_token_enc: null,
      refresh_token_enc: null,
      token_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("connector_type", "spotify")
    .eq("connector_key", "spotify");

  if (error) {
    logger.error({ err: error, context: "disconnectSpotify" }, "Failed to disconnect Spotify");
    return res.status(500).json(connectorFailure("connector_disconnect_failed"));
  }

  return res.json({ message: "Spotify disconnected" });
}

// ─── Token Refresh (used by poller) ──────────────────────────────────

/**
 * Refresh a Spotify access token using the stored refresh token.
 * Updates the DB row with new encrypted tokens.
 *
 * @param {object} connectorRow - Row from user_connectors with encrypted tokens
 * @returns {Promise<string|null>} New access token (plaintext) or null on failure
 */
export async function refreshAccessToken(connectorRow) {
  if (!connectorRow.refresh_token_enc) return null;

  try {
    const refreshToken = decryptToken(connectorRow.refresh_token_enc);

    const response = await fetch(SPOTIFY_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    });

    if (!response.ok) return null;

    const tokens = await response.json();
    const newAccessEnc = encryptToken(tokens.access_token);
    const newRefreshEnc = tokens.refresh_token ? encryptToken(tokens.refresh_token) : connectorRow.refresh_token_enc;
    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    await supabase
      .from("user_connectors")
      .update({
        access_token_enc: newAccessEnc,
        refresh_token_enc: newRefreshEnc,
        token_expires_at: expiresAt,
        last_sync_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", connectorRow.id);

    return tokens.access_token;
  } catch (err) {
    logger.error({ err, context: "refreshAccessToken" }, "Spotify access token refresh failed");
    return null;
  }
}

/**
 * Get a valid access token for a connector row (refresh if expired).
 * @param {object} connectorRow
 * @returns {Promise<string|null>}
 */
export async function getValidAccessToken(connectorRow) {
  if (!connectorRow.access_token_enc) return null;

  // Check if token is expired
  if (connectorRow.token_expires_at && new Date(connectorRow.token_expires_at) > new Date()) {
    try {
      return decryptToken(connectorRow.access_token_enc);
    } catch {
      // Decryption failed, try refresh
    }
  }

  // Token expired or decryption failed — refresh
  return refreshAccessToken(connectorRow);
}

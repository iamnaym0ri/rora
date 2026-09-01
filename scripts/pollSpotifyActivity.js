/**
 * Spotify Activity Poller — Cron-friendly script
 *
 * Polls Spotify "currently playing" for all active Spotify connectors.
 * Writes connector_activity rows when playback state changes.
 *
 * Usage: node scripts/pollSpotifyActivity.js
 * Designed to run as a Railway cron service (e.g., every 60s).
 *
 * Env vars required:
 * - SUPABASE_URL
 * - SUPABASE_SERVICE_ROLE_KEY
 * - SPOTIFY_CLIENT_ID
 * - SPOTIFY_CLIENT_SECRET
 * - CONNECTOR_TOKEN_ENC_KEY
 */

import dotenv from "dotenv";
dotenv.config();

import { createClient } from "@supabase/supabase-js";

// ─── Supabase client (service_role) ──────────────────────────────────

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

// ─── Encryption helpers (canonical source: spotifyConnectorService) ──

import { encryptToken, decryptToken } from "../backend-logic/roraArch/services/spotifyConnectorService.js";

// ─── Realtime doorbell bridge ────────────────────────────────────────
//
// BEST-EFFORT, ALWAYS. A failed doorbell must never invalidate, roll back or
// duplicate connector state: the `connector_activity` row is already committed
// and the browser observes it through the authoritative HTTP endpoint and its
// existing 30s poll whether or not this call succeeds.
//
// Deliberately absent: any retry. A cron that runs every 60 seconds retrying a
// notification for an already-durable fact would turn a transient backend blip
// into a request storm, and the next poll cycle re-rings the doorbell anyway.

const RORA_INTERNAL_URL = String(process.env.RORA_INTERNAL_URL || process.env.INTERNAL_API_URL || "").replace(/\/+$/, "");
const RORA_CONNECTOR_BRIDGE_TOKEN = String(process.env.RORA_CONNECTOR_BRIDGE_TOKEN || "").trim();
const BRIDGE_TIMEOUT_MS = 3000;

let bridgeUnconfiguredLogged = false;

async function notifyConnectorActivityChanged(userId) {
  if (!RORA_INTERNAL_URL || !RORA_CONNECTOR_BRIDGE_TOKEN) {
    // Unconfigured is a valid deployment state, not an error: without it the
    // product is exactly as correct as it was before, just less immediate.
    if (!bridgeUnconfiguredLogged) {
      bridgeUnconfiguredLogged = true;
      console.log("[poller] realtime bridge not configured; connector activity will surface through polling only");
    }
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BRIDGE_TIMEOUT_MS);
  try {
    const response = await fetch(`${RORA_INTERNAL_URL}/internal/connectors/activity-changed`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RORA_CONNECTOR_BRIDGE_TOKEN}`,
      },
      // The whole vocabulary: who, and which connector. No topic, no event
      // name, no track, no payload.
      body: JSON.stringify({ userId, connectorType: "spotify" }),
      signal: controller.signal,
    });
    if (!response.ok) {
      console.warn(`[poller] realtime doorbell refused for user ${userId}: HTTP ${response.status}`);
    }
  } catch (err) {
    console.warn(`[poller] realtime doorbell failed for user ${userId}: ${err?.message || err}`);
  } finally {
    clearTimeout(timer);
  }
}

// ─── Spotify API helpers ─────────────────────────────────────────────

const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || "";
const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || "";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_NOW_PLAYING_URL = "https://api.spotify.com/v1/me/player/currently-playing";

async function refreshAccessToken(connectorRow) {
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
    console.error(`[poller] refresh failed for user ${connectorRow.user_id}:`, err.message);
    return null;
  }
}

async function getValidAccessToken(row) {
  if (!row.access_token_enc) return null;

  if (row.token_expires_at && new Date(row.token_expires_at) > new Date()) {
    try {
      return decryptToken(row.access_token_enc);
    } catch {
      // Try refresh
    }
  }

  return refreshAccessToken(row);
}

async function fetchNowPlaying(accessToken) {
  const response = await fetch(SPOTIFY_NOW_PLAYING_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (response.status === 204) return null; // Nothing playing
  if (!response.ok) return null;

  const data = await response.json();
  if (!data.item) return null;

  return {
    isPlaying: data.is_playing,
    trackId: data.item.id,
    trackName: data.item.name,
    artistName: (data.item.artists || []).map((a) => a.name).join(", "),
    albumName: data.item.album?.name || null,
    albumArt: data.item.album?.images?.[0]?.url || null,
    progressMs: data.progress_ms,
    durationMs: data.item.duration_ms,
  };
}

// ─── Main polling loop ───────────────────────────────────────────────

async function pollAllConnectors() {
  console.log("[poller] Starting Spotify activity poll...");

  // Get all active Spotify connectors
  const { data: connectors, error } = await supabase
    .from("user_connectors")
    .select("*")
    .eq("connector_type", "spotify")
    .eq("connector_key", "spotify")
    .eq("status", "linked");

  if (error) {
    console.error("[poller] Failed to fetch connectors:", error.message);
    return;
  }

  if (!connectors || connectors.length === 0) {
    console.log("[poller] No active Spotify connectors found.");
    return;
  }

  console.log(`[poller] Processing ${connectors.length} Spotify connector(s)...`);

  for (const row of connectors) {
    try {
      const accessToken = await getValidAccessToken(row);
      if (!accessToken) {
        console.warn(`[poller] No valid token for user ${row.user_id}, skipping.`);
        continue;
      }

      const nowPlaying = await fetchNowPlaying(accessToken);

      if (!nowPlaying) {
        // Optionally end previous activity
        await endPreviousActivity(row.user_id);
        continue;
      }

      // Dedupe: check if we already logged this track
      const isDuplicate = await isRecentDuplicate(row.user_id, nowPlaying.trackId, nowPlaying.isPlaying);
      if (isDuplicate) continue;

      // End previous activity
      await endPreviousActivity(row.user_id);

      // Write new activity row
      const { error: insertErr } = await supabase
        .from("connector_activity")
        .insert({
          user_id: row.user_id,
          connector_type: "spotify",
          connector_key: "spotify",
          activity_type: nowPlaying.isPlaying ? "now_playing" : "paused",
          summary: `${nowPlaying.trackName} by ${nowPlaying.artistName}`,
          detail: {
            trackId: nowPlaying.trackId,
            trackName: nowPlaying.trackName,
            artistName: nowPlaying.artistName,
            albumName: nowPlaying.albumName,
            albumArt: nowPlaying.albumArt,
            isPlaying: nowPlaying.isPlaying,
            progressMs: nowPlaying.progressMs,
            durationMs: nowPlaying.durationMs,
          },
          occurred_at: new Date().toISOString(),
        });

      if (insertErr) {
        console.error(`[poller] Insert error for user ${row.user_id}:`, insertErr.message);
      } else {
        console.log(`[poller] User ${row.user_id}: ${nowPlaying.isPlaying ? "Playing" : "Paused"} "${nowPlaying.trackName}"`);
        // Realtime doorbell, AFTER the durable write and only on success.
        //
        // This process runs outside the backend, so it cannot call the emitter
        // directly; it asks the backend to ring one specific doorbell instead.
        // It carries no track data — the browser rereads the connector activity
        // endpoint, which is the authority and applies the privacy filter.
        await notifyConnectorActivityChanged(row.user_id);
      }

      // Update last_sync_at
      await supabase
        .from("user_connectors")
        .update({ last_sync_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", row.id);
    } catch (err) {
      console.error(`[poller] Error processing user ${row.user_id}:`, err.message);
    }
  }

  console.log("[poller] Poll complete.");
}

async function isRecentDuplicate(userId, trackId, isPlaying) {
  const { data } = await supabase
    .from("connector_activity")
    .select("detail")
    .eq("user_id", userId)
    .eq("connector_type", "spotify")
    .order("occurred_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return false;
  return data.detail?.trackId === trackId && data.detail?.isPlaying === isPlaying;
}

async function endPreviousActivity(userId) {
  const { data } = await supabase
    .from("connector_activity")
    .select("id, detail")
    .eq("user_id", userId)
    .eq("connector_type", "spotify")
    .is("detail->>endedAt", null)
    .eq("activity_type", "now_playing")
    .order("occurred_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (data) {
    await supabase
      .from("connector_activity")
      .update({
        detail: { ...data.detail, endedAt: new Date().toISOString() },
      })
      .eq("id", data.id);
  }
}

// ─── Run ─────────────────────────────────────────────────────────────

pollAllConnectors()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[poller] Fatal error:", err);
    process.exit(1);
  });

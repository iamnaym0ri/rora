/**
 * Connector Activity Foundation
 *
 * Defines contracts for external service connectors (Spotify, gaming, social).
 * This is foundation-only: data contracts, storage prep, and placeholder strategy.
 * Full integrations are deferred.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { classifyMediaValue, projectMediaUrl } from "../../mediaArch/mediaProjection.js";
import { MEDIA_CLASS } from "../../mediaArch/mediaContract.js";

// --- Connector Types ---

export const CONNECTOR_TYPES = {
  SPOTIFY: "spotify",
  GAMING: "gaming",
  SOCIAL: "social",
  CUSTOM: "custom",
};

/**
 * Known connector definitions with display metadata.
 * The UI pass will use this to render connector widgets and settings.
 */
export const CONNECTOR_CATALOG = {
  spotify: {
    type: CONNECTOR_TYPES.SPOTIFY,
    key: "spotify",
    displayName: "Spotify",
    icon: "Music",
    description: "Share what you're listening to",
    activityTypes: ["now_playing", "recently_played", "top_tracks"],
    status: "planned", // "planned" | "available" | "deprecated"
  },
  steam: {
    type: CONNECTOR_TYPES.GAMING,
    key: "steam",
    displayName: "Steam",
    icon: "Gamepad2",
    description: "Show your gaming activity",
    activityTypes: ["now_playing", "recently_played", "achievements"],
    status: "planned",
  },
  discord: {
    type: CONNECTOR_TYPES.SOCIAL,
    key: "discord",
    displayName: "Discord",
    icon: "MessageSquare",
    // Deliberately not "presence". Discord does not expose presence over
    // OAuth — that needs a bot holding a Gateway connection with the
    // GUILD_PRESENCES intent in a guild the person shares. What a linked
    // Discord DOES give us is identity plus their publicly-visible verified
    // connections, which is what the card shows.
    description: "Show your Discord identity and verified accounts",
    activityTypes: ["identity", "connections"],
    status: "available",
  },
};

// --- Connector Linkage Operations ---

/**
 * Link a connector account.
 */
export async function linkConnector(userId, { connectorType, connectorKey, displayName, externalUsername, metadata }) {
  const { data, error } = await supabase
    .from("user_connectors")
    .upsert(
      {
        user_id: userId,
        connector_type: connectorType,
        connector_key: connectorKey,
        display_name: displayName || CONNECTOR_CATALOG[connectorKey]?.displayName || connectorKey,
        external_username: externalUsername || null,
        linked_at: new Date().toISOString(),
        status: "linked",
        metadata: metadata || {},
      },
      { onConflict: "user_id,connector_type,connector_key" }
    );

  if (error) {
    logger.error({ err: error, context: "linkConnector" }, "Failed to link connector");
    throw error;
  }
  return data;
}

/**
 * Unlink (revoke) a connector.
 */
export async function unlinkConnector(userId, connectorType, connectorKey) {
  const { error } = await supabase
    .from("user_connectors")
    .update({ status: "revoked" })
    .eq("user_id", userId)
    .eq("connector_type", connectorType)
    .eq("connector_key", connectorKey);

  if (error) {
    logger.error({ err: error, context: "unlinkConnector" }, "Failed to unlink connector");
    throw error;
  }
}

/**
 * Get all linked connectors for a user.
 */
/**
 * Columns that are safe to send to a client.
 *
 * NOT `*`. The table carries `access_token_enc`, `refresh_token_enc`, `scopes`
 * and `token_expires_at`, and this function feeds GET /connectors, which
 * answers straight into the browser. Encrypted or not, credentials have no
 * business leaving the server, and the connector card is about to become
 * visible to other people.
 */
const CONNECTOR_CLIENT_COLUMNS =
  "id, user_id, connector_type, connector_key, display_name, external_username, linked_at, last_sync_at, status, metadata";

export async function getUserConnectors(userId) {
  const { data, error } = await supabase
    .from("user_connectors")
    .select(CONNECTOR_CLIENT_COLUMNS)
    .eq("user_id", userId)
    .eq("status", "linked")
    .order("linked_at", { ascending: false });

  if (error) {
    logger.error({ err: error, context: "getUserConnectors" }, "Failed to load user connectors");
    return [];
  }
  return data || [];
}

// --- Connector Activity Operations ---

/**
 * Record a connector activity event.
 * Called by connector sync workers / webhooks.
 */
export async function recordActivity(userId, { connectorType, connectorKey, activityType, summary, detail }) {
  const { error } = await supabase
    .from("connector_activity")
    .insert({
      user_id: userId,
      connector_type: connectorType,
      connector_key: connectorKey,
      activity_type: activityType,
      summary: summary || null,
      detail: detail || {},
      occurred_at: new Date().toISOString(),
    });

  if (error) logger.error({ err: error, context: "recordActivity" }, "Failed to record connector activity");
}

/**
 * Get recent connector activity for a user (for profile widget).
 * @param {number} userId
 * @param {number} limit
 */
export async function getRecentActivity(userId, limit = 10) {
  const { data, error } = await supabase
    .from("connector_activity")
    .select("*")
    .eq("user_id", userId)
    .order("occurred_at", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error({ err: error, context: "getRecentActivity" }, "Failed to load recent connector activity");
    return [];
  }
  return data || [];
}

/**
 * Build activity summary slots for profile display.
 * Groups recent activity by connector for widget rendering.
 */
export function buildActivitySlots(activities) {
  const slots = {};
  for (const act of activities) {
    const key = `${act.connector_type}:${act.connector_key}`;
    if (!slots[key]) {
      slots[key] = {
        connectorType: act.connector_type,
        connectorKey: act.connector_key,
        latest: null,
        count: 0,
      };
    }
    slots[key].count++;
    if (!slots[key].latest || new Date(act.occurred_at) > new Date(slots[key].latest.occurredAt)) {
      slots[key].latest = {
        activityType: act.activity_type,
        summary: act.summary,
        occurredAt: act.occurred_at,
      };
    }
  }
  return Object.values(slots);
}

// --- Discord connector (identity + unlocked connections) -------------

/**
 * Record a linked Discord account as a profile connector.
 *
 * Called from the account-linking callback once the OAuth identity is stored.
 * This row is what the profile connector card renders; it is deliberately
 * SEPARATE from the `oauth_identities` row, because they mean different things:
 * the identity row is "you can sign in with Discord", this row is "your profile
 * shows Discord". Removing one must never silently remove the other, or a
 * person tidying up their profile loses a sign-in method.
 */
export async function linkDiscordConnector(userId, snapshot) {
  if (!snapshot || !snapshot.externalId) return null;

  // Same data-loss guard as the sign-in re-sync: this is an upsert, so it
  // REPLACES metadata wholesale. If Discord's connections endpoint did not
  // answer (a timeout, a 5xx), re-pressing Connect would otherwise overwrite a
  // good list with an empty one. When we did not look, keep what is there.
  const current = await supabase.from("user_connectors").select("metadata").eq("user_id",userId).eq("connector_type",CONNECTOR_TYPES.SOCIAL).eq("connector_key","discord").maybeSingle();
  if (current.error) throw current.error;
  const importAudience = current.data?.metadata?.importAudience || "self";
  let connections = Array.isArray(snapshot.connections) ? snapshot.connections : [];
  if (snapshot.connectionsFetched === false) {
    const { data: existing } = await supabase
      .from("user_connectors")
      .select("metadata")
      .eq("user_id", userId)
      .eq("connector_type", CONNECTOR_TYPES.SOCIAL)
      .eq("connector_key", "discord")
      .maybeSingle();
    const previous = existing?.metadata?.connections;
    if (Array.isArray(previous) && previous.length > 0) connections = previous;
  }

  return linkConnector(userId, {
    connectorType: CONNECTOR_TYPES.SOCIAL,
    connectorKey: "discord",
    displayName: "Discord",
    externalUsername: snapshot.username || snapshot.displayName || null,
    metadata: {
      importAudience,
      importedAt: new Date().toISOString(),
      identity: discordIdentity(snapshot, current.data?.metadata?.identity),
      connections,
      syncedAt: new Date().toISOString(),
    },
  });
}

/**
 * Release 2.2.18 (owner item 7): a Discord account linked WITHOUT the profile import still shows on the owner's own
 * connector. A minimal row (the identity Discord gave on the link round trip, no connections), written only when the
 * account has no Discord connector row at all (in any status: one the owner removed stays removed), with audience
 * "self", so nobody else sees anything new until the owner changes it. Returns true when it wrote the row.
 */
export async function ensureDiscordLinkConnector(userId, snapshot) {
  if (!snapshot || !snapshot.externalId) return false;
  const existing = await supabase.from("user_connectors").select("id").eq("user_id", userId)
    .eq("connector_type", CONNECTOR_TYPES.SOCIAL).eq("connector_key", "discord").maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return false;
  const now = new Date().toISOString();
  const { error } = await supabase.from("user_connectors").insert({
    user_id: userId,
    connector_type: CONNECTOR_TYPES.SOCIAL,
    connector_key: "discord",
    display_name: "Discord",
    external_username: snapshot.username || snapshot.displayName || null,
    linked_at: now,
    status: "linked",
    metadata: { importAudience: "self", linkedOnly: true, identity: discordIdentity(snapshot), connections: [], syncedAt: now },
  });
  if (error) {
    if (String(error.code) === "23505") return false;
    throw error;
  }
  return true;
}

function discordSnowflakeDate(snowflake) {
  try {
    const id = BigInt(String(snowflake || "").trim());
    return id > 0n ? new Date(Number((id >> 22n) + 1420070400000n)).toISOString() : null;
  } catch { return null; }
}

/**
 * Release 2.2.18 (owner item 7): the owner's OWN connector rows, plus a card for a Discord account linked before
 * 2.2.18 without the import (it has no row; production had 7 such links and no Discord connector row at all). Not
 * stored: built from the sign-in identity (the Discord id gives "Member since"; no name was ever kept), audience
 * "self", marked `linkedOnly`. Nothing is added when any Discord connector row exists (one the owner removed stays
 * removed) or when the account has no Discord identity. 2.2.18a (owner): the owner's reads call this, and so do
 * other people's reads, which are already gated by the person's Linked accounts setting.
 */
export async function withPlainDiscordLink(userId, rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.some((row) => String(row?.connector_key || "").toLowerCase() === "discord")) return list;
  try {
    const anyRow = await supabase.from("user_connectors").select("id").eq("user_id", userId).eq("connector_key", "discord").limit(1);
    if (anyRow.error || (anyRow.data || []).length) return list;
    const identity = await supabase.from("oauth_identities").select("provider_user_id, created_at").eq("user_id", userId).eq("provider", "discord").maybeSingle();
    if (identity.error || !identity.data?.provider_user_id) return list;
    return [...list, {
      id: null,
      user_id: userId,
      connector_type: CONNECTOR_TYPES.SOCIAL,
      connector_key: "discord",
      display_name: "Discord",
      external_username: null,
      linked_at: identity.data.created_at || null,
      last_sync_at: null,
      status: "linked",
      metadata: {
        importAudience: "self",
        linkedOnly: true,
        identity: { externalId: String(identity.data.provider_user_id), username: null, displayName: null, avatarHash: null,
          accountCreatedAt: discordSnowflakeDate(identity.data.provider_user_id) },
        connections: [],
      },
    }];
  } catch (error) {
    logger.warn({ err: error, context: "withPlainDiscordLink" }, "Plain Discord link card unavailable");
    return list;
  }
}

// CS-1 (PS-SAFE-API-906): the identity a Discord connector stores. Discord's avatar is kept as its hash only,
// never as a cdn.discordapp.com URL, so Rora never shows an external image it hasn't scanned. An imported
// image (`avatarMedia`, written only by the media-safety release of an admitted import) is kept while it is
// the same Discord account's same avatar, and dropped otherwise.
const DISCORD_AVATAR_HASH = /^(?:a_)?[0-9a-f]{32}$/;
export function discordIdentity(snapshot, previous = null) {
  const avatarHash = DISCORD_AVATAR_HASH.test(String(snapshot?.avatarHash || "")) ? String(snapshot.avatarHash) : null;
  const prior = previous && typeof previous === "object" ? previous : {};
  const keep = avatarHash && prior.externalId === snapshot?.externalId && prior.avatarHash === avatarHash
    && prior.avatarMedia && typeof prior.avatarMedia === "object";
  return {
    externalId: snapshot?.externalId,
    username: snapshot?.username || null,
    displayName: snapshot?.displayName || null,
    avatarHash,
    ...(keep ? { avatarMedia: prior.avatarMedia } : {}),
    accountCreatedAt: snapshot?.accountCreatedAt || null,
  };
}

// The only avatar the card may show: an image imported into Rora (a Rora media reference or the API's own
// /media/owned/<id> path) whose recorded hash is the identity's current one. Never an external URL.
function importedAvatarUrl(identity) {
  const media = identity?.avatarMedia;
  const url = typeof media?.url === "string" ? media.url.trim() : "";
  if (!url || !identity.avatarHash || media.avatarHash !== identity.avatarHash) return null;
  if (/^\/media\/owned\/[0-9a-f-]{36}$/.test(url)) return url;
  const kind = classifyMediaValue(url).class;
  // 2.2.18a: the import stores the canonical storage reference (as every slot does); the card carries its gateway URL.
  return kind === MEDIA_CLASS.RORA_MEDIA_REFERENCE || kind === MEDIA_CLASS.RORA_STORAGE ? projectMediaUrl(url) : null;
}

/**
 * Shape one stored connector row into what the profile card renders.
 *
 * Kept on the server so the self view and the viewer view cannot drift — they
 * are the same object, just filtered differently by the caller.
 */
export function buildConnectorCardView(row) {
  if (!row || typeof row !== "object") return null;
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const identity = meta.identity && typeof meta.identity === "object" ? meta.identity : {};
  const connections = Array.isArray(meta.connections) ? meta.connections : [];

  return {
    connectorKey: String(row.connector_key || "").toLowerCase(),
    connectorType: String(row.connector_type || "").toLowerCase(),
    displayName: row.display_name || null,
    // The card's hero row: avatar, a name, a handle, and a "since" line.
    identity: {
      displayName: identity.displayName || row.external_username || null,
      username: identity.username || row.external_username || null,
      avatar: importedAvatarUrl(identity),
      accountCreatedAt: identity.accountCreatedAt || null,
    },
    connections: connections
      .filter((c) => c && typeof c === "object" && c.type)
      .map((c) => ({
        type: String(c.type).toLowerCase(),
        name: c.name || null,
        tileKey: c.tileKey || null,
      })),
    linkedAt: row.linked_at || null,
    syncedAt: meta.syncedAt || null,
  };
}

/**
 * Tile keys a person's linked connectors have unlocked.
 *
 * This is what turns Discord from one more tile into the thing that fills the
 * others: a verified Steam connection reported by Discord lights up the Steam
 * tile without Rora ever integrating Steam.
 */
export function collectUnlockedTileKeys(cardViews) {
  const keys = new Set();
  for (const view of cardViews || []) {
    for (const conn of view?.connections || []) {
      if (conn.tileKey) keys.add(conn.tileKey);
    }
  }
  return [...keys];
}

/**
 * Refresh a connector from a fresh sign-in, WITHOUT creating one.
 *
 * Two rules make this safe, and both matter:
 *
 * 1. It never inserts. Signing in with Discord is not the same as asking for
 *    Discord on your profile — "Connect" is the consent moment, and someone who
 *    merely signed up with Discord never chose to display it. If there is no
 *    row, this does nothing.
 *
 * 2. It only replaces connections when the caller actually looked them up. The
 *    login flow requests `identify email` and never sees connections, so a
 *    blind overwrite would replace a real list with an empty one and quietly
 *    destroy something the person deliberately linked. Identity fields (avatar,
 *    display name, username) DO come back on every sign-in, and are the ones
 *    that visibly go stale, so those always refresh.
 *
 * @returns {"updated"|"skipped_no_row"|"skipped_no_snapshot"|"failed"}
 */
export async function refreshDiscordConnectorOnSignIn(userId, snapshot) {
  if (!snapshot || !snapshot.externalId) return "skipped_no_snapshot";

  const { data: existing, error: readError } = await supabase
    .from("user_connectors")
    .select("id, metadata, status")
    .eq("user_id", userId)
    .eq("connector_type", CONNECTOR_TYPES.SOCIAL)
    .eq("connector_key", "discord")
    .maybeSingle();

  if (readError) {
    logger.error({ err: readError, userId, context: "refreshDiscordConnectorOnSignIn" }, "Could not read connector");
    return "failed";
  }
  // No row, or one the person has removed from their profile. Re-adding it
  // because they signed in would undo a deliberate choice.
  if (!existing || existing.status !== "linked") return "skipped_no_row";

  const previous = existing.metadata && typeof existing.metadata === "object" ? existing.metadata : {};
  const keepConnections = Array.isArray(previous.connections) ? previous.connections : [];

  const { error: writeError } = await supabase
    .from("user_connectors")
    .update({
      external_username: snapshot.username || snapshot.displayName || null,
      last_sync_at: new Date().toISOString(),
      metadata: {
        ...previous,
        identity: discordIdentity(snapshot, previous.identity),
        connections: snapshot.connectionsFetched
          ? (Array.isArray(snapshot.connections) ? snapshot.connections : [])
          : keepConnections,
        syncedAt: new Date().toISOString(),
      },
    })
    .eq("id", existing.id);

  if (writeError) {
    logger.error({ err: writeError, userId, context: "refreshDiscordConnectorOnSignIn" }, "Could not refresh connector");
    return "failed";
  }
  return "updated";
}

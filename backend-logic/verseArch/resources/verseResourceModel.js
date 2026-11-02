import { filterLifecycleContent } from "../../roraArch/models/lifecycleVisibility.js";
// VERSE RESOURCES — R1 Model (backend, DB layer)
// Owner: the single reader/writer for verse_resources and
// verse_resource_links. Every read/write is scoped by verse_id and fails
// closed; there is NO cross-verse read/write path. Degrades gracefully when
// the tables are absent (PGRST205 / 42P01 → empty reads / honest "absent"),
// mirroring hearthGAModel. Every function takes an injectable `db = supabase`
// so the contract tests can run against a fake chainable client (mirroring
// verseModerationService).

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { privateResourceStorageStatus } from "../../shared/resourceStorage.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export const VERSE_RESOURCE_TABLES_ABSENT = "VERSE_RESOURCE_TABLES_ABSENT";
// VERSE-B6S2 CP05-RECOVERY-01: migration #5 (client_operation_id) not applied.
export const RESOURCE_OPERATION_UNAVAILABLE = "RESOURCE_OPERATION_UNAVAILABLE";

const RESOURCE_COLS =
  "id, verse_id, recipe_instance_id, resource_type, title, description, url, " +
  "storage_bucket, storage_object_key, storage_public_url, storage_access_mode, mime_type, size_bytes, " +
  "original_filename, checksum, created_by_user_id, created_by_subaccount_id, " +
  "visibility, status, moderation_status, metadata, created_at, updated_at, archived_at, deleted_at";

const LINK_COLS =
  "id, verse_id, resource_id, scope_type, scope_id, access_restriction, label, note, " +
  "sort_index, pinned, created_by_user_id, created_by_subaccount_id, created_at, updated_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function positiveInteger(value) {
  const raw = typeof value === "string" ? value.trim() : value;
  if (typeof raw === "string" && !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_resource") && (msg.includes("does not exist") || msg.includes("schema cache"));
}

// ─── Instance-native identity reads ─────────────────────────────────────────

export async function getVerseRow(verseId, db = supabase) {
  const vid = num(verseId);
  if (vid == null) return null;
  const { data, error } = await db
    .from("verses")
    // VERSE-B6S2: `governance` holds the custom-role definitions loadContext
    // hands the permission evaluator; without it no custom role resolved here.
    .select("verse_id, slug, template_key, is_predefined, owner_user_id, visibility, status, compiled_payload, governance")
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getActiveMembership({ verseId, userId }, db = supabase) {
  const vid = num(verseId);
  const uid = num(userId);
  if (vid == null || uid == null) return null;
  // VERSE-B6S2: `metadata` carries the custom role id; without it a custom role
  // granting `verse.resources.manage` was never honoured here (Phase 6's intent).
  // The row stays inside the service (loadContext) and is never shaped out.
  const { data, error } = await db
    .from("verse_memberships")
    .select("id, verse_id, user_id, role, subaccount_id, status, metadata")
    .eq("verse_id", vid)
    .eq("user_id", uid)
    .eq("status", "active")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function tableAvailable(table, db) {
  const { error } = await db.from(table).select("id", { count: "exact", head: true }).limit(1);
  if (error) {
    if (isMissingTableError(error)) return false;
    logger.warn({ err: error, table }, "verse resource table availability check failed");
    return false;
  }
  return true;
}

export async function getTableAvailability(db = supabase) {
  const [resources, links] = await Promise.all([
    tableAvailable("verse_resources", db),
    tableAvailable("verse_resource_links", db),
  ]);
  return { resources, links, available: resources && links };
}

// R5 platform-awareness summary. Read-only, verse-scoped, and honest when the
// resource tables are absent. This intentionally reports storage capability
// facts next to counts so owner/control surfaces do not imply private files.
export async function getResourceStatusSummary({ verseId }, db = supabase) {
  const vid = num(verseId);
  const privateStorage = privateResourceStorageStatus();
  const empty = {
    available: false,
    reason: "valid verse id required",
    totalResources: null,
    activeResources: null,
    archivedResources: null,
    removedResources: null,
    channelLinkedResources: null,
    privateFileResources: null,
    publicFileResources: null,
    tables: { resources: false, links: false },
    apiAvailable: false,
    // R6: signed/private storage is implemented. storageMode now describes the
    // capability ("signed_private"), not a public-only limitation. Public/
    // legacy files remain supported in parallel.
    storageMode: "signed_private",
    publicSafeStorage: true,
    privateFilesAvailable: privateStorage.implemented,
    privateStorageProvisioned: privateStorage.provisioned,
    privateStorageBucket: privateStorage.privateBucket,
    signedUrlTtlSeconds: privateStorage.signedUrlTtlSeconds,
    // Channel Hub shipped first; Open Hours + Hearth runtime adapters (HC-R2)
    // now reuse the same Resource Core. firstRuntimeAdapter stays factual.
    firstRuntimeAdapter: "channel_hub",
    runtimeAdapters: ["channel_hub", "open_hours", "hearth"],
    moderationEnabled: true,
  };
  if (vid == null) return empty;

  try {
    const [
      resourcesRead,
      linksRead,
    ] = await Promise.all([
      db
        .from("verse_resources")
        .select("id, status, moderation_status, resource_type, storage_access_mode")
        .eq("verse_id", vid),
      db
        .from("verse_resource_links")
        .select("id, resource_id, scope_type")
        .eq("verse_id", vid)
        .eq("scope_type", "channel"),
    ]);

    if (resourcesRead.error || linksRead.error) {
      const err = resourcesRead.error || linksRead.error;
      if (isMissingTableError(err)) {
        return {
          ...empty,
          reason: "verse resource tables are not applied yet",
          tables: {
            resources: !resourcesRead.error,
            links: !linksRead.error,
          },
        };
      }
      throw err;
    }

    const resources = Array.isArray(resourcesRead.data) ? resourcesRead.data : [];
    const channelLinks = Array.isArray(linksRead.data) ? linksRead.data : [];
    const channelResourceIds = new Set(
      channelLinks.map((row) => row?.resource_id).filter((id) => id != null).map(String)
    );

    const removedResources = resources.filter((row) =>
      String(row?.moderation_status || "clean").toLowerCase() === "removed"
    ).length;
    const archivedResources = resources.filter((row) =>
      String(row?.status || "").toLowerCase() === "archived"
    ).length;
    const activeResources = resources.filter((row) =>
      String(row?.status || "active").toLowerCase() === "active"
      && String(row?.moderation_status || "clean").toLowerCase() === "clean"
    ).length;

    const FILE_BACKED = new Set(["file", "image", "pdf"]);
    const fileRows = resources.filter((row) => FILE_BACKED.has(String(row?.resource_type || "").toLowerCase()));
    const privateFileResources = fileRows.filter((row) =>
      String(row?.storage_access_mode || "public").toLowerCase() === "private"
    ).length;
    const publicFileResources = fileRows.length - privateFileResources;

    return {
      available: true,
      reason: null,
      totalResources: resources.length,
      activeResources,
      archivedResources,
      removedResources,
      channelLinkedResources: channelResourceIds.size,
      privateFileResources,
      publicFileResources,
      tables: { resources: true, links: true },
      apiAvailable: true,
      storageMode: "signed_private",
      publicSafeStorage: true,
      privateFilesAvailable: privateStorage.implemented,
      privateStorageProvisioned: privateStorage.provisioned,
      privateStorageBucket: privateStorage.privateBucket,
      signedUrlTtlSeconds: privateStorage.signedUrlTtlSeconds,
      firstRuntimeAdapter: "channel_hub",
      runtimeAdapters: ["channel_hub", "open_hours", "hearth"],
      moderationEnabled: true,
    };
  } catch (err) {
    logger.warn({ err, verseId: vid }, "verse resource status summary failed");
    return {
      ...empty,
      reason: `resource status unavailable: ${err?.message || "unknown"}`,
    };
  }
}

// ─── Operation identity (VERSE-B6S2 CP05-RECOVERY-01, migration #5) ─────────

function isMissingColumnError(err) {
  const code = String(err?.code || "").trim();
  return code === "42703" || code === "PGRST204" || /column .*does not exist/i.test(String(err?.message || ""));
}

/** The caller's own create committed under this Idempotency-Key, any status. */
export async function getResourceByOperation({ verseId, userId, operationId }, db = supabase) {
  const vid = num(verseId);
  const uid = num(userId);
  if (vid == null || uid == null || !operationId) return null;
  const { data, error } = await db
    .from("verse_resources")
    .select(`${RESOURCE_COLS}, client_request_hash, client_requested_placement`)
    .eq("verse_id", vid)
    .eq("created_by_user_id", uid)
    .eq("client_operation_id", String(operationId))
    .maybeSingle();
  if (error) {
    // A missing column is checked first: its message also names the table.
    if (isMissingColumnError(error)) throw Object.assign(new Error("resource operation identity unavailable"), { code: RESOURCE_OPERATION_UNAVAILABLE });
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

// ─── Resource writes ────────────────────────────────────────────────────────

export async function createResource(row, db = supabase) {
  const { data, error } = await db.from("verse_resources").insert([row]).select(RESOURCE_COLS).single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ verseId: row?.verse_id }, "verse_resources table missing — resource not persisted");
      return { ok: false, code: VERSE_RESOURCE_TABLES_ABSENT };
    }
    return { ok: false, code: error.code || "RESOURCE_INSERT_FAILED", error };
  }
  return { ok: true, resource: data };
}

export async function updateResourceRow({ resourceId, verseId, patch }, db = supabase) {
  const vid = num(verseId);
  if (!resourceId || vid == null) return null;
  const { data, error } = await db
    .from("verse_resources")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", String(resourceId))
    .eq("verse_id", vid)
    .select(RESOURCE_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function archiveResource({ resourceId, verseId }, db = supabase) {
  return updateResourceRow(
    { resourceId, verseId, patch: { status: "archived", archived_at: new Date().toISOString() } },
    db
  );
}

export async function deleteResource({ resourceId, verseId }, db = supabase) {
  return updateResourceRow(
    { resourceId, verseId, patch: { status: "deleted", deleted_at: new Date().toISOString() } },
    db
  );
}

/**
 * Atomically claim an unbound Channel Hub profile upload for cleanup.
 *
 * The JSON containment predicate is load-bearing: a concurrent canonical
 * profile save changes `bindingStatus` to `bound`, causing this update to
 * affect no row instead of deleting bytes that have just become authoritative.
 */
export async function deleteStagedProfileResource(
  { resourceId, verseId, userId, subaccountId, metadata, authority = "channel_hub.profile" },
  db = supabase,
) {
  const vid = num(verseId);
  const uid = num(userId);
  const sid = num(subaccountId);
  if (!resourceId || vid == null || uid == null || sid == null) return null;
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("verse_resources")
    .update({
      status: "deleted",
      deleted_at: now,
      metadata: { ...(metadata || {}), cleanupStatus: "pending" },
      updated_at: now,
    })
    .eq("id", String(resourceId))
    .eq("verse_id", vid)
    .eq("status", "active")
    .eq("created_by_user_id", uid)
    .eq("created_by_subaccount_id", sid)
    .contains("metadata", { authority: String(authority), bindingStatus: "staged" })
    .select(RESOURCE_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

// ─── R222-READER-RESOURCE-STAGE: Reader work-file stage reads ──────────────

/**
 * Rows of this Verse by id, any status or moderation state (the caller decides
 * what each may be used for). Ids that are not UUIDs are never sent to the
 * uuid column; a failed read throws (fail closed, never "none").
 */
export async function getResourcesByIds({ verseId, resourceIds }, db = supabase) {
  const vid = num(verseId);
  const ids = [...new Set((Array.isArray(resourceIds) ? resourceIds : []).map((id) => String(id || "").trim().toLowerCase())
    .filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)))];
  if (vid == null || !ids.length) return [];
  const { data, error } = await db.from("verse_resources").select(RESOURCE_COLS).eq("verse_id", vid).in("id", ids);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

/** This actor's still-staged Reader work files in one Verse, oldest first (the stale-stage sweep). */
export async function listOwnReaderWorkFileStages({ verseId, userId, subaccountId, limit = 10 }, db = supabase) {
  const vid = num(verseId);
  const uid = num(userId);
  const sid = num(subaccountId);
  if (vid == null || uid == null || sid == null) return [];
  const { data, error } = await db.from("verse_resources").select(RESOURCE_COLS)
    .eq("verse_id", vid).eq("created_by_user_id", uid).eq("created_by_subaccount_id", sid).eq("status", "active")
    .contains("metadata", { authority: "reader.work_file", bindingStatus: "staged" })
    .order("created_at", { ascending: true }).limit(Math.min(50, Math.max(1, Number(limit) || 10)));
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

// ─── Resource reads (verse-scoped, fail closed) ─────────────────────────────

export async function getResourceById({ resourceId, verseId }, db = supabase) {
  const vid = num(verseId);
  if (!resourceId || vid == null) return null;
  const { data, error } = await db
    .from("verse_resources")
    .select(RESOURCE_COLS)
    .eq("id", String(resourceId))
    .eq("verse_id", vid) // cross-verse fence: id alone is never enough
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data ? (await filterLifecycleContent([data], "resource", row => row.id, db))[0] || null : null;
}

export async function listResourcesForVerse(
  {
    verseId,
    statuses = ["active"],
    allowedVisibilities = null,
    resourceType = null,
    q = null,
    includeRemoved = false,
    // Media safety: callers that must see an owner's pending upload (profile
    // image validation) widen this to ['clean','pending']; default lists stay
    // clean-only.
    moderationStatuses = null,
    resourceIds = null,
    // CP-03: leave out rows whose metadata.authority is one of these. NOT
    // (metadata @> {"authority": X}) is null-safe because metadata is NOT NULL
    // (default '{}'); `metadata->>authority NOT IN (…)` would also drop every
    // row without an authority.
    excludeMetadataAuthorities = null,
    // VERSE-B6S2 (res-04): only rows this user uploaded.
    createdByUserId = null,
    limit = 50,
    beforeCreatedAt = null,
    beforeId = null,
  },
  db = supabase
) {
  const vid = num(verseId);
  if (vid == null) return [];
  // An empty allowedVisibilities list means "viewer may see nothing".
  if (Array.isArray(allowedVisibilities) && allowedVisibilities.length === 0) return [];
  if (Array.isArray(resourceIds) && resourceIds.length === 0) return [];

  let query = db.from("verse_resources").select(RESOURCE_COLS).eq("verse_id", vid);

  if (Array.isArray(statuses) && statuses.length) query = query.in("status", statuses);
  if (Array.isArray(allowedVisibilities)) query = query.in("visibility", allowedVisibilities);
  if (Array.isArray(moderationStatuses) && moderationStatuses.length) query = query.in("moderation_status", moderationStatuses);
  else if (!includeRemoved) query = query.eq("moderation_status", "clean");
  if (resourceType) query = query.eq("resource_type", String(resourceType));
  if (Array.isArray(resourceIds)) query = query.in("id", resourceIds.map(String));
  if (createdByUserId != null) query = query.eq("created_by_user_id", Number(createdByUserId));
  for (const authority of Array.isArray(excludeMetadataAuthorities) ? excludeMetadataAuthorities : []) {
    query = query.not("metadata", "cs", JSON.stringify({ authority: String(authority) }));
  }
  if (q && String(q).trim()) {
    const term = String(q).trim().replace(/[%,()]/g, " ");
    query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  }

  if (beforeCreatedAt && beforeId) {
    query = query.or(`created_at.lt.${beforeCreatedAt},and(created_at.eq.${beforeCreatedAt},id.lt.${beforeId})`);
  }

  query = query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(Math.min(Number(limit) || 50, 101));

  const { data, error } = await query;
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return filterLifecycleContent(data || [], "resource", row => row.id, db);
}

// ─── Links ──────────────────────────────────────────────────────────────────

export async function getActiveChannelScopeTarget({ verseId, channelId }, db = supabase) {
  const vid = positiveInteger(verseId);
  const cid = positiveInteger(channelId);
  if (vid == null || cid == null) return null;
  const { data: channel, error: channelError } = await db
    .from("verse_chat_channels")
    .select("id, room_id, verse_id, status")
    .eq("id", cid)
    .eq("verse_id", vid)
    .eq("status", "active")
    .maybeSingle();
  if (channelError) throw channelError;
  if (!channel) return null;

  const { data: room, error: roomError } = await db
    .from("verse_chat_rooms")
    .select("id, verse_id, status")
    .eq("id", channel.room_id)
    .eq("verse_id", vid)
    .eq("status", "active")
    .maybeSingle();
  if (roomError) throw roomError;
  if (!room || Number(channel.room_id) !== Number(room.id)) return null;
  return { channel, room };
}

export async function getResourceLinkForPlacement(
  { verseId, resourceId, scopeType, scopeId = null },
  db = supabase
) {
  const vid = num(verseId);
  if (vid == null || !resourceId || !scopeType) return null;
  let query = db
    .from("verse_resource_links")
    .select(LINK_COLS)
    .eq("verse_id", vid)
    .eq("resource_id", String(resourceId))
    .eq("scope_type", String(scopeType));
  query = String(scopeType) === "verse"
    ? query.is("scope_id", null)
    : query.eq("scope_id", String(scopeId));
  const { data, error } = await query.limit(1).maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function createResourceLink(row, db = supabase) {
  // Re-resolve ownership at the final model boundary. The service performs the
  // same checks earlier for typed user-facing errors; repeating them here means
  // a direct model caller cannot manufacture the old unbound insert. The SQL
  // authority trigger is the atomic last line against check/insert races.
  const resource = await getResourceById({
    resourceId: row?.resource_id,
    verseId: row?.verse_id,
  }, db);
  if (!resource) return { ok: false, code: "RESOURCE_SCOPE_NOT_BOUND" };

  if (String(row?.scope_type) === "channel") {
    const target = await getActiveChannelScopeTarget({
      verseId: row?.verse_id,
      channelId: row?.scope_id,
    }, db);
    if (!target) return { ok: false, code: "CHANNEL_SCOPE_NOT_BOUND" };
  }
  const { data, error } = await db.from("verse_resource_links").insert([row]).select(LINK_COLS).single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn({ verseId: row?.verse_id }, "verse_resource_links table missing — link not persisted");
      return { ok: false, code: VERSE_RESOURCE_TABLES_ABSENT };
    }
    if (String(error.code || "") === "23505") {
      const existing = await getResourceLinkForPlacement({
        verseId: row?.verse_id,
        resourceId: row?.resource_id,
        scopeType: row?.scope_type,
        scopeId: row?.scope_id,
      }, db);
      if (existing) return { ok: true, link: existing, idempotent: true };
    }
    return { ok: false, code: error.code || "LINK_INSERT_FAILED", error };
  }
  return { ok: true, link: data };
}

export async function getResourceLinkById({ linkId, verseId }, db = supabase) {
  const vid = num(verseId);
  if (!linkId || vid == null) return null;
  const { data, error } = await db
    .from("verse_resource_links")
    .select(LINK_COLS)
    .eq("id", String(linkId))
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function deleteResourceLink({ linkId, verseId }, db = supabase) {
  const vid = num(verseId);
  if (!linkId || vid == null) return { ok: false, removed: 0 };
  const { data, error } = await db
    .from("verse_resource_links")
    .delete()
    .eq("id", String(linkId))
    .eq("verse_id", vid)
    .select("id");
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: VERSE_RESOURCE_TABLES_ABSENT, removed: 0 };
    throw error;
  }
  return { ok: true, removed: Array.isArray(data) ? data.length : 0 };
}

export async function deleteResourceLinks({ resourceId, verseId }, db = supabase) {
  const vid = num(verseId);
  if (!resourceId || vid == null) return { ok: false, removed: 0 };
  const { data, error } = await db
    .from("verse_resource_links")
    .delete()
    .eq("resource_id", String(resourceId))
    .eq("verse_id", vid)
    .select("id");
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: VERSE_RESOURCE_TABLES_ABSENT, removed: 0 };
    throw error;
  }
  return { ok: true, removed: Array.isArray(data) ? data.length : 0 };
}

export async function listResourceLinks({ resourceId, verseId }, db = supabase) {
  const vid = num(verseId);
  if (!resourceId || vid == null) return [];
  const { data, error } = await db
    .from("verse_resource_links")
    .select(LINK_COLS)
    .eq("verse_id", vid)
    .eq("resource_id", String(resourceId))
    .order("created_at", { ascending: false });
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

// HC-R2 — Open Hours cadence ownership gate (adapter scope validation). A
// verse-scoped read of verse_cadences so an `open_hours_cadence` link can NEVER
// be created or listed for a cadence that does not belong to this verse. Returns
// the row or null; null ALSO when the cadence tables are absent (PGRST/42P01) so
// the adapter fails closed (treats it as "cadence not found") instead of 500ing.
export async function getCadenceForVerse({ cadenceId, verseId }, db = supabase) {
  const vid = num(verseId);
  if (!cadenceId || vid == null) return null;
  const { data, error } = await db
    .from("verse_cadences")
    .select("id, verse_id, status")
    .eq("id", String(cadenceId))
    .eq("verse_id", vid) // cross-verse fence: id alone is never enough
    .maybeSingle();
  if (error) {
    const code = String(error.code || "").trim();
    if (MISSING_TABLE_CODES.has(code)) return null;
    const msg = String(error.message || "").toLowerCase();
    if (msg.includes("verse_cadence") && (msg.includes("does not exist") || msg.includes("schema cache"))) return null;
    throw error;
  }
  return data || null;
}

export async function listLinksForScope({ verseId, scopeType, scopeId = null }, db = supabase) {
  const vid = num(verseId);
  if (vid == null) return [];
  let query = db.from("verse_resource_links").select(LINK_COLS).eq("verse_id", vid).eq("scope_type", String(scopeType));
  // `verse` is the only scope with a null scope_id; every other scope (channel /
  // open_hours / open_hours_cadence / hearth) partitions links by scope_id.
  if (String(scopeType) === "verse") query = query.is("scope_id", null);
  else query = query.eq("scope_id", String(scopeId));
  query = query.order("sort_index", { ascending: true }).order("created_at", { ascending: false });
  const { data, error } = await query;
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

// Scope cleanup. Hard-deletes matching link rows; NEVER touches resource rows.
// Idempotent — a clean scope returns { removed: 0 }. (R0 §8 / brief §9.)
export async function removeResourceLinksForScope({ verseId, scopeType, scopeId = null }, db = supabase) {
  const vid = num(verseId);
  if (vid == null) return { ok: false, removed: 0 };
  let query = db.from("verse_resource_links").delete().eq("verse_id", vid).eq("scope_type", String(scopeType));
  // Mirror listLinksForScope: verse → null scope_id; all other scopes → scope_id.
  if (String(scopeType) === "verse") query = query.is("scope_id", null);
  else query = query.eq("scope_id", String(scopeId));
  const { data, error } = await query.select("id");
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: VERSE_RESOURCE_TABLES_ABSENT, removed: 0 };
    throw error;
  }
  return { ok: true, removed: Array.isArray(data) ? data.length : 0 };
}

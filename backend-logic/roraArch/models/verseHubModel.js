import { withoutCachedDmReadPositions } from "../../verseArch/contracts/dmThreadCachePrivacy.js";
// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: mixed (predefined-leaning data hub)
// Policy: Predefined-keyed data hub with the documented soft-fallback between `verse_sub_accounts` and `sub_accounts`. Treats `versetype` as the only identity carrier today.
// Future-phase repair: Phase 2 (identity) — make the data hub instance-aware so it can express self-verse membership shape directly.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { supabase } from "../../shared/db.js";
import { foundingAtFor } from "../../verseArch/founding/foundingProjection.js";
import * as socialModel from "./socialModel.js";
import { logger } from "../../shared/logger.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";
import { verseOwnDescription } from "../contracts/verseOwnDescription.js";

function relationMissing(error) {
  const msg = String(error?.message || "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("relation") ||
    msg.includes("schema cache") ||
    msg.includes("could not find")
  );
}

function recoverableSchemaError(error) {
  const msg = String(error?.message || "").toLowerCase();
  const code = String(error?.code || "").toUpperCase();
  return (
    relationMissing(error) ||
    code === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("not authorized")
  );
}

function compactError(error) {
  return {
    message: error?.message || null,
    code: error?.code || null,
    details: error?.details || null,
    hint: error?.hint || null,
  };
}

function warnRecoverable(scope, primaryError, fallbackError = null) {
  logger.warn(
    {
      scope,
      primary: compactError(primaryError),
      fallback: fallbackError ? compactError(fallbackError) : null,
    },
    "verseHubModel using empty fallback"
  );
}

function asIsoCutoff(days) {
  const safe = Number(days || 0);
  if (!Number.isFinite(safe) || safe <= 0) return null;
  return new Date(Date.now() - safe * 86400 * 1000).toISOString();
}

async function allUserRows(query, orderColumn) {
  const rows = [];
  const pageSize = 250;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await query().order(orderColumn, { ascending: true }).range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < pageSize) return rows;
  }
}

async function loadJoinedRowsFromVerseSubAccounts(userId) {
  const data = await allUserRows(() => supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, profiledata, created_at, acc_settings, deactivated_at")
    .eq("user_id", userId)
    .is("deactivated_at", null), "id");
  return (data || []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    versetype: row.versetype,
    profiledata: row.profiledata || {},
    created_at: row.created_at || null,
    acc_settings: withoutCachedDmReadPositions(row).acc_settings || {},
  }));
}

async function loadJoinedRowsFromSubAccounts(userId) {
  const data = await allUserRows(() => supabase
    .from("sub_accounts")
    .select("id, user_id, versetype, profile_data, created_at, acc_settings")
    .eq("user_id", userId)
    .is("deactivated_at", null), "id");
  return (data || []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    versetype: row.versetype,
    profiledata: row.profile_data || {},
    created_at: row.created_at || null,
    acc_settings: withoutCachedDmReadPositions(row).acc_settings || {},
  }));
}

async function loadAllJoinedRowsFromVerseSubAccounts(limit = 5000) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, created_at")
    .limit(limit);
  if (error) throw error;
  return data || [];
}

async function loadAllJoinedRowsFromSubAccounts(limit = 5000) {
  const { data, error } = await supabase
    .from("sub_accounts")
    .select("id, user_id, versetype, created_at")
    .limit(limit);
  if (error) throw error;
  return data || [];
}

async function withSubaccountTableFallback(scope, primaryTask, fallbackTask) {
  try {
    return await primaryTask();
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    try {
      return await fallbackTask();
    } catch (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable(scope, primaryError, fallbackError);
      return null;
    }
  }
}

export async function getJoinedVerseSubaccounts(userId) {
  try {
    return await loadJoinedRowsFromVerseSubAccounts(userId);
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    try {
      return await loadJoinedRowsFromSubAccounts(userId);
    } catch (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getJoinedVerseSubaccounts", primaryError, fallbackError);
      return [];
    }
  }
}

// PHASE 10B-A2 Task 6 — instance-aware joined-list payload.
// Returns one row per (user, verse_id) membership joined to the
// matching subaccount, so frontend default/pin/favourite controls can
// thread `verseId` to the backend setters. When the memberships table
// is unavailable the function falls back to the legacy versetype-only
// row shape with `verseId: null`.
/**
 * 2.2.19n S8: (verse row) → { showcase, hero_type, hero_value } for a user-made Verse, {} otherwise; the same
 * projection as verseService.ownedVisuals (/verses/mine). Resolved lazily (the Verse model is large).
 */
export async function joinedVerseVisuals() {
  const [{ mergeShowcaseVisuals }, { projectMediaDeep }] = await Promise.all([
    import("../../verseArch/verseModel.js"),
    import("../../mediaArch/mediaProjection.js"),
  ]);
  return (verse) => {
    if (!verse || verse.is_predefined === true) return {};
    const surface = effectiveBuilderSurface(verse);
    const heroFeatureUi = verse?.compiled_payload?.routes?.feed?.features?.[0]?.props?.ui || {};
    const showcase = mergeShowcaseVisuals(surface?.showcase, heroFeatureUi);
    if (!showcase) return {};
    return {
      showcase: projectMediaDeep(showcase),
      hero_type: surface?.hero?.type || heroFeatureUi.heroType || null,
      hero_value: projectMediaDeep(surface?.hero?.value || heroFeatureUi.heroValue || null),
    };
  };
}

export async function getJoinedMemberships(userId) {
  try {
    const data = await allUserRows(() => supabase
      .from("verse_memberships")
      .select(`
        verse_id,
        user_id,
        status,
        joined_at,
        subaccount_id,
        subaccount:verse_sub_accounts (
          id,
          versetype,
          deactivated_at,
          purged_at
        ),
        verse:verses (
          slug,
          template_key,
          owner_user_id,
          is_predefined,
          status,
          founding_at,
          builder_config,
          compiled_payload
        )
      `)
      .eq("user_id", userId)
      .eq("status", "active"), "verse_id");

    const servable = (data || [])
      .filter((row) => {
        const sub = row.subaccount;
        if (!sub || row.verse?.status !== "active") return false;
        if (sub.deactivated_at || sub.purged_at) return false;
        return true;
      });
    // Track A / A2a (R3) — outreach drafts are listed in no Verse hub,
    // including the operator's own: their drafts panel is where they live.
    const listed = await outreachDraftGuard.filterRows(servable, {
      idKey: "verse_id",
      slugKey: (row) => row.verse?.slug,
      ownerKey: (row) => row.verse?.owner_user_id,
    });
    // 2.2.19n S8 (N4; owner: "why the joined section in verse hub doesnt show the hero images"): the Verse's own
    // pictures, as /verses/mine's joined rows carry them (verseService.ownedVisuals), for every user-made Verse.
    const visualsOf = await joinedVerseVisuals();
    return listed
      .map((row) => {
        const manifest = row.verse?.compiled_payload?.manifest || null;
        return {
          ...visualsOf(row.verse),
          verseId:        Number(row.verse_id) || null,
          subaccountId:   Number(row.subaccount_id) || null,
          versetype:      String(row.subaccount?.versetype || row.verse?.template_key || "").trim().toLowerCase() || null,
          slug:           row.verse?.slug || null,
          // The `verses` table has no `name` column — the display name lives in
          // `compiled_payload.name` (same source as create/resolve invite). The
          // prior `verses.name` select raised 42703 ("column does not exist"),
          // which `relationMissing()` treated as recoverable, silently dropping
          // every joined self-verse to the legacy versetype-only fallback
          // (verseId=null, isPredefined=true) and collapsing quick-switch routes
          // to `/verse/<template_key>` (e.g. /verse/aesthetic_club).
          name:           row.verse?.compiled_payload?.name || null,
          ownerUserId:    Number(row.verse?.owner_user_id) || null,
          isPredefined:   row.verse?.is_predefined === true,
          // Track A / A2c — display only; null unless RORA_FOUNDING_ENABLED.
          foundingAt:     foundingAtFor(row.verse),
          defaultSurface: manifest?.runtime?.defaultSurface || null,
          archetype:      manifest?.runtime?.archetype || null,
          // PHASE 3 — surface recipe identity (e.g. channel_hub) from the
          // already-loaded manifest so the joined list can distinguish a
          // recipe-backed self-verse without an extra query.
          recipeKey:      (manifest?.recipe?.key
            ? String(manifest.recipe.key).trim().toLowerCase()
            : null),
          // MAIN-B5 C5-3.01: the Verse's own description from its
          // authoritative surface (canonical Verses edit compiled_payload).
          description:    verseOwnDescription(effectiveBuilderSurface(row.verse || {})) || null,
          joinedAt:       row.joined_at || null,
        };
      });
  } catch (err) {
    if (!recoverableSchemaError(err)) throw err;
    warnRecoverable("getJoinedMemberships", err);
    // Fall back to the legacy subaccount-only listing without verseId.
    const rows = await getJoinedVerseSubaccounts(userId).catch(() => []);
    return (rows || []).map((row) => ({
      verseId:        null,
      subaccountId:   row.id || null,
      versetype:      String(row.versetype || "").trim().toLowerCase() || null,
      slug:           null,
      name:           null,
      ownerUserId:    null,
      isPredefined:   true,
      defaultSurface: null,
      archetype:      null,
      description:    null,
      joinedAt:       null, // legacy table has no membership join timestamp
    }));
  }
}

// PHASE-10B Task 7 — instance-aware mirror.
// When a numeric `verseId` is supplied, the flag is scoped through the
// (user_id, verse_id) verse_memberships row so two self-verses sharing a
// template do not collide on `is_default`/`is_pinned`. The legacy
// versetype-only path is preserved for predefined-style callers.
function coerceVerseIdInternal(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

async function resolveSubaccountIdForVerse(userId, verseId) {
  const id = coerceVerseIdInternal(verseId);
  if (!id) return null;
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("subaccount_id")
    .eq("verse_id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (recoverableSchemaError(error)) return null;
    throw error;
  }
  const subId = Number(data?.subaccount_id);
  return Number.isFinite(subId) && subId > 0 ? subId : null;
}

export async function mirrorDefaultVerseFlag(userId, verseType, verseId = null) {
  const cleanVerseType = String(verseType || "").trim().toLowerCase();
  if (!userId || !cleanVerseType) return;

  const subaccountId = await resolveSubaccountIdForVerse(userId, verseId);

  const mirrored = await withSubaccountTableFallback(
    "mirrorDefaultVerseFlag",
    async () => {
      const { error: clearError } = await supabase
        .from("verse_sub_accounts")
        .update({ is_default: false })
        .eq("user_id", userId)
        .eq("is_default", true);
      if (clearError) throw clearError;

      let setQuery = supabase
        .from("verse_sub_accounts")
        .update({ is_default: true })
        .eq("user_id", userId)
        .is("deactivated_at", null);
      setQuery = subaccountId
        ? setQuery.eq("id", subaccountId)
        : setQuery.eq("versetype", cleanVerseType);
      const { error: setError } = await setQuery;
      if (setError) throw setError;
    },
    async () => {
      const { error: clearError } = await supabase
        .from("sub_accounts")
        .update({ is_default: false })
        .eq("user_id", userId)
        .eq("is_default", true);
      if (clearError) throw clearError;

      let setQuery = supabase
        .from("sub_accounts")
        .update({ is_default: true })
        .eq("user_id", userId)
        .is("deactivated_at", null);
      setQuery = subaccountId
        ? setQuery.eq("id", subaccountId)
        : setQuery.eq("versetype", cleanVerseType);
      const { error: setError } = await setQuery;
      if (setError) throw setError;
    }
  );
  if (mirrored === null) {
    throw new Error("Unable to mirror default verse flag");
  }
}

/**
 * Release 2.2.18 (owner item 10): no default Verse. Clears every `is_default` flag of this account (the joined list's
 * `isDefault`), on the subaccount table the mirror above writes.
 */
export async function clearDefaultVerseFlags(userId) {
  if (!userId) return;
  const cleared = await withSubaccountTableFallback(
    "clearDefaultVerseFlags",
    async () => {
      const { error } = await supabase.from("verse_sub_accounts").update({ is_default: false })
        .eq("user_id", userId).eq("is_default", true);
      if (error) throw error;
    },
    async () => {
      const { error } = await supabase.from("sub_accounts").update({ is_default: false })
        .eq("user_id", userId).eq("is_default", true);
      if (error) throw error;
    }
  );
  if (cleared === null) throw new Error("Unable to clear default verse flags");
}

export async function mirrorPinnedVerseFlag(userId, verseType, pinned, verseId = null) {
  const cleanVerseType = String(verseType || "").trim().toLowerCase();
  if (!userId || !cleanVerseType) return;

  const subaccountId = await resolveSubaccountIdForVerse(userId, verseId);

  const mirrored = await withSubaccountTableFallback(
    "mirrorPinnedVerseFlag",
    async () => {
      let q = supabase
        .from("verse_sub_accounts")
        .update({ is_pinned: !!pinned })
        .eq("user_id", userId)
        .is("deactivated_at", null);
      q = subaccountId ? q.eq("id", subaccountId) : q.eq("versetype", cleanVerseType);
      const { error } = await q;
      if (error) throw error;
    },
    async () => {
      let q = supabase
        .from("sub_accounts")
        .update({ is_pinned: !!pinned })
        .eq("user_id", userId)
        .is("deactivated_at", null);
      q = subaccountId ? q.eq("id", subaccountId) : q.eq("versetype", cleanVerseType);
      const { error } = await q;
      if (error) throw error;
    }
  );
  if (mirrored === null) {
    throw new Error("Unable to mirror pinned verse flag");
  }
}

export async function getAllJoinedVerseRows(limit = 5000) {
  try {
    return await loadAllJoinedRowsFromVerseSubAccounts(limit);
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    try {
      return await loadAllJoinedRowsFromSubAccounts(limit);
    } catch (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getAllJoinedVerseRows", primaryError, fallbackError);
      return [];
    }
  }
}

export async function getFriendIds(userId) {
  try {
    const rows = await socialModel.myFriends(userId);
    return Array.from(
      new Set(
        (rows || [])
          .map((row) => Number(row.friend_id))
          .filter((id) => Number.isFinite(id))
      )
    );
  } catch (error) {
    logger.warn({ error: compactError(error), userId }, "verseHubModel getFriendIds fallback to empty list");
    return [];
  }
}

export async function getFriendVerseParticipation(friendIds = []) {
  const ids = Array.from(new Set((friendIds || []).filter((x) => Number.isFinite(Number(x)))));
  if (!ids.length) return {};

  let rows;
  try {
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("user_id, versetype")
      .in("user_id", ids);
    if (error) throw error;
    rows = data || [];
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    const { data, error: fallbackError } = await supabase
      .from("sub_accounts")
      .select("user_id, versetype")
      .in("user_id", ids);
    if (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getFriendVerseParticipation", primaryError, fallbackError);
      return {};
    }
    rows = data || [];
  }

  const byVerse = {};
  const verseUsers = new Map();

  for (const row of rows) {
    const vt = String(row.versetype || "").trim();
    if (!vt) continue;
    if (!verseUsers.has(vt)) verseUsers.set(vt, new Set());
    verseUsers.get(vt).add(Number(row.user_id));
  }

  for (const [verseType, set] of verseUsers.entries()) {
    byVerse[verseType] = set.size;
  }

  return byVerse;
}

export async function getGlobalVerseParticipation(limit = 10000) {
  const rows = await getAllJoinedVerseRows(limit);
  const byVerse = {};
  const seen = new Map();

  for (const row of rows) {
    const vt = String(row.versetype || "").trim();
    const userId = Number(row.user_id);
    if (!vt || !Number.isFinite(userId)) continue;

    if (!seen.has(vt)) seen.set(vt, new Set());
    seen.get(vt).add(userId);
  }

  for (const [vt, set] of seen.entries()) {
    byVerse[vt] = set.size;
  }

  return byVerse;
}

export async function getUserVerseEngagement(subAccIds = [], windowDays = 45) {
  const ids = Array.from(
    new Set((subAccIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x)))
  );
  if (!ids.length) return {};

  const cutoff = asIsoCutoff(windowDays);
  let query = supabase
    .from("verse_feed_events")
    .select("subaccount_id, verse_type, event_type, weight, created_at")
    .in("subaccount_id", ids)
    .limit(6000);

  if (cutoff) query = query.gte("created_at", cutoff);

  const { data, error } = await query;
  if (error) {
    if (relationMissing(error)) return {};
    throw error;
  }

  const byVerse = {};
  for (const row of data || []) {
    const vt = String(row.verse_type || "").trim();
    if (!vt) continue;
    if (!byVerse[vt]) {
      byVerse[vt] = {
        eventCount: 0,
        weightedEvents: 0,
        lastEventAt: null,
      };
    }
    byVerse[vt].eventCount += 1;
    byVerse[vt].weightedEvents += Number(row.weight || 1);
    const stamp = row.created_at ? new Date(row.created_at).toISOString() : null;
    if (stamp && (!byVerse[vt].lastEventAt || stamp > byVerse[vt].lastEventAt)) {
      byVerse[vt].lastEventAt = stamp;
    }
  }

  return byVerse;
}

export async function getRecentFriendVerseActivity(friendIds = [], windowDays = 14) {
  const ids = Array.from(
    new Set((friendIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x)))
  );
  if (!ids.length) return [];

  let friendSubAccRows;
  try {
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("id, user_id, versetype")
      .in("user_id", ids);
    if (error) throw error;
    friendSubAccRows = data || [];
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    const { data, error: fallbackError } = await supabase
      .from("sub_accounts")
      .select("id, user_id, versetype")
      .in("user_id", ids);
    if (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getRecentFriendVerseActivity.lookupSubaccounts", primaryError, fallbackError);
      return [];
    }
    friendSubAccRows = data || [];
  }

  const subAccIds = friendSubAccRows
    .map((row) => Number(row.id))
    .filter((id) => Number.isFinite(id));

  if (!subAccIds.length) return [];

  const cutoff = asIsoCutoff(windowDays);
  let query = supabase
    .from("verse_activity_events")
    .select("id, verse_type, actor_sub_acc_id, activity_type, created_at, object_type")
    .in("actor_sub_acc_id", subAccIds)
    .order("created_at", { ascending: false })
    .limit(200);

  if (cutoff) query = query.gte("created_at", cutoff);

  const { data, error } = await query;
  if (error) {
    if (relationMissing(error)) return [];
    throw error;
  }

  const bySubAccId = new Map(
    friendSubAccRows
      .map((row) => [Number(row.id), row])
      .filter(([id]) => Number.isFinite(id))
  );

  return (data || []).map((event) => {
    const owner = bySubAccId.get(Number(event.actor_sub_acc_id)) || null;
    return {
      id: event.id,
      verseType: event.verse_type,
      activityType: event.activity_type,
      objectType: event.object_type,
      createdAt: event.created_at,
      friendUserId: owner?.user_id || null,
      friendSubAccId: owner?.id || null,
    };
  });
}

/**
 * Find a subaccount by userId + verseType, including deactivated ones.
 */
export async function findSubaccount(userId, verseType) {
  const vt = String(verseType || "").trim().toLowerCase();
  if (!vt) return null;

  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, profiledata, created_at, acc_settings, deactivated_at, purge_after, purged_at")
    .eq("user_id", userId)
    .ilike("versetype", vt)
    .maybeSingle();

  if (error) {
    if (recoverableSchemaError(error)) return null;
    throw error;
  }
  return withoutCachedDmReadPositions(data) || null;
}

export async function findSubaccountByVerseId(userId, verseId) {
  const id = Number(verseId);
  if (!Number.isFinite(id) || id <= 0) return null;

  const { data, error } = await supabase
    .from("verse_memberships")
    .select(`
      id,
      verse_id,
      user_id,
      role,
      status,
      subaccount_id,
      joined_at,
      subaccount:verse_sub_accounts (
        id,
        user_id,
        versetype,
        profiledata,
        created_at,
        acc_settings,
        deactivated_at,
        purge_after,
        purged_at
      )
    `)
    .eq("verse_id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (recoverableSchemaError(error)) return null;
    throw error;
  }

  return withoutCachedDmReadPositions(data?.subaccount) || null;
}

/**
 * Deactivate a subaccount (leave verse).
 */
export async function deactivateSubaccount(subaccountId, reason = null) {
  const now = new Date();
  const purgeAfter = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days

  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({
      deactivated_at: now.toISOString(),
      purge_after: purgeAfter.toISOString(),
      leave_reason: reason || null,
    })
    .eq("id", subaccountId)
    .is("deactivated_at", null)
    .select("id, versetype, deactivated_at, purge_after")
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function deactivateSelfVerseIdentity(userId, verseId, reason = null) {
  const { data, error } = await supabase.rpc("deactivate_self_verse_identity_v1", {
    p_user_id: Number(userId),
    p_verse_id: Number(verseId),
    p_reason: reason || null,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] || null : data || null;
}

/**
 * Reactivate a deactivated subaccount (rejoin within window).
 */
export async function reactivateSubaccount(subaccountId) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({
      deactivated_at: null,
      purge_after: null,
      purged_at: null,
      leave_reason: null,
    })
    .eq("id", subaccountId)
    .not("deactivated_at", "is", null)
    .is("purged_at", null)
    .select("id, versetype, user_id, profiledata, created_at, acc_settings")
    .maybeSingle();

  if (error) throw error;
  return withoutCachedDmReadPositions(data);
}

/**
 * Find subaccounts ready for purge (deactivated + purge_after passed + not yet purged).
 */
export async function findPurgeable(limit = 100) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, deactivated_at, purge_after")
    .not("deactivated_at", "is", null)
    .is("purged_at", null)
    .lt("purge_after", now)
    .limit(limit);

  if (error) throw error;
  return data || [];
}

/**
 * Mark a subaccount as purged and scrub profile data.
 */
export async function markPurged(subaccountId) {
  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({
      purged_at: new Date().toISOString(),
      profiledata: {},
      acc_settings: {},
    })
    .eq("id", subaccountId);

  if (error) throw error;
}

/**
 * Delete dependent data for a subaccount during purge.
 * Returns counts of deleted rows per table.
 */
export async function purgeSubaccountDependents(subaccountId) {
  const counts = {};

  const { data: subaccountRow, error: subaccountLookupError } = await supabase
    .from("verse_sub_accounts")
    .select("user_id, versetype")
    .eq("id", subaccountId)
    .maybeSingle();
  if (subaccountLookupError) throw subaccountLookupError;
  const userId = subaccountRow?.user_id ?? null;
  const verseType = subaccountRow?.versetype ?? null;

  // Delete verse_user_settings
  const { error: e1, count: c1 } = await supabase
    .from("verse_user_settings")
    .delete({ count: "exact" })
    .eq("user_id", userId)
    .eq("verse_type", verseType);
  if (e1 && !relationMissing(e1)) {
    logger.warn({ err: e1, subaccountId, table: "verse_user_settings" }, "Subaccount purge dependent delete failed");
  }
  counts.verse_user_settings = c1 || 0;

  // Delete dm_members memberships
  const { error: e2, count: c2 } = await supabase
    .from("dm_members")
    .delete({ count: "exact" })
    .eq("sub_account_id", subaccountId);
  if (e2 && !relationMissing(e2)) {
    logger.warn({ err: e2, subaccountId, table: "dm_members" }, "Subaccount purge dependent delete failed");
  }
  counts.dm_members = c2 || 0;

  // Delete verse_search_history
  const { error: e3, count: c3 } = await supabase
    .from("verse_search_history")
    .delete({ count: "exact" })
    .eq("subaccount_id", subaccountId);
  if (e3 && !relationMissing(e3)) {
    logger.warn({ err: e3, subaccountId, table: "verse_search_history" }, "Subaccount purge dependent delete failed");
  }
  counts.verse_search_history = c3 || 0;

  // Delete verse_chat_memberships
  const { error: e4, count: c4 } = await supabase
    .from("verse_chat_memberships")
    .delete({ count: "exact" })
    .eq("subaccount_id", subaccountId);
  if (e4 && !relationMissing(e4)) {
    logger.warn({ err: e4, subaccountId, table: "verse_chat_memberships" }, "Subaccount purge dependent delete failed");
  }
  counts.verse_chat_memberships = c4 || 0;

  // Delete verse_chat_presence
  const { error: e5, count: c5 } = await supabase
    .from("verse_chat_presence")
    .delete({ count: "exact" })
    .eq("subaccount_id", subaccountId);
  if (e5 && !relationMissing(e5)) {
    logger.warn({ err: e5, subaccountId, table: "verse_chat_presence" }, "Subaccount purge dependent delete failed");
  }
  counts.verse_chat_presence = c5 || 0;

  return counts;
}

export async function getUsersByIds(userIds = []) {
  const ids = Array.from(
    new Set((userIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x)))
  );
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("rora")
    .select("id, username, name")
    .in("id", ids);
  if (error) throw error;

  const { data: profiles, error: profileError } = await supabase
    .from("user_profiles")
    .select("user_id, profile_picture")
    .in("user_id", ids);
  if (profileError) throw profileError;

  const picByUser = new Map(
    (profiles || []).map((row) => [Number(row.user_id), row.profile_picture || null])
  );

  return (data || []).map((user) => ({
    ...user,
    pfp: picByUser.get(Number(user.id)) || null,
  }));
}

export async function getOwnedActiveVerseIds(userId) {
  const rows = await allUserRows(() => supabase.from("verses").select("verse_id")
    .eq("owner_user_id", userId).eq("status", "active"), "verse_id");
  return rows.map(row => Number(row.verse_id));
}

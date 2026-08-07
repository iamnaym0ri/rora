/**
 * Subaccount Cockpit Foundation
 *
 * Contracts and logic for the Overview redesign "constellation" view.
 * Manages subaccount snapshot cards, slot/display semantics,
 * default/current/pinned/deactivated state, activity metadata,
 * and per-subaccount actions.
 */

import { supabase } from "../../shared/db.js";
import { getPanelsForVerse } from "./statePanelRegistry.js";
import { getVerseMetadata } from "./verseMetadataRegistry.js";
import { deriveBackerBadgeDisplayState, normalizeBackerBadgeEntitlement } from "./backerBadge.js";
import { logger } from "../../shared/logger.js";

// --- Subaccount States ---

export const SUBACCOUNT_STATE = {
  ACTIVE: "active",
  PINNED: "pinned",
  DEFAULT: "default",
  DEACTIVATED: "deactivated",
};

// --- Slot Semantics ---
// Overview shows N visible slots + overflow

export const COCKPIT_CONFIG = {
  MAX_VISIBLE_SLOTS: 5,       // Main visible subaccount cards
  OVERFLOW_BEHAVIOR: "drawer", // How overflow subaccounts are accessed
};

function safeManifestRuntime(row) {
  const manifest = row?.verse?.compiled_payload?.manifest;
  return manifest && typeof manifest === "object" && !Array.isArray(manifest)
    ? (manifest.runtime || {})
    : {};
}

// "joshua-verse" / "joshua_verse" -> "Joshua Verse"
function humanizeSlug(slug) {
  const text = String(slug || "").trim();
  if (!text) return "";
  return text
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// The owner-chosen verse name lives in the compiled manifest, not a `name`
// column. Prefer compiled_payload.name, then a humanized slug.
function resolveVerseInstanceName(verse) {
  const compiledName = String(verse?.compiled_payload?.name || "").trim();
  if (compiledName) return compiledName;
  return humanizeSlug(verse?.slug);
}

async function loadMembershipContextBySubaccount(userId, subaccountIds = [], subaccountVerseIds = new Map()) {
  const ids = [...new Set(
    (Array.isArray(subaccountIds) ? subaccountIds : [])
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0)
  )];
  if (ids.length === 0) return new Map();

  try {
    const { data, error } = await supabase
      .from("verse_memberships")
      .select(`
        verse_id,
        subaccount_id,
        status,
        verse:verses (
          slug,
          template_key,
          is_predefined,
          compiled_payload
        )
      `)
      .eq("user_id", userId)
      .in("subaccount_id", ids)
      .neq("status", "inactive");

    if (error) throw error;

    const map = new Map();
    for (const row of data || []) {
      const subaccountId = Number(row?.subaccount_id);
      if (!Number.isFinite(subaccountId) || subaccountId <= 0) continue;
      // A subaccount can hold memberships to sibling verses. Prefer the
      // membership tied to the subaccount's OWN verse so its card shows its own
      // name; otherwise keep the first seen.
      const ownVerseId = Number(subaccountVerseIds.get(subaccountId)) || null;
      const rowVerseId = Number(row?.verse_id) || null;
      if (map.has(subaccountId) && !(ownVerseId && rowVerseId === ownVerseId)) continue;
      const runtime = safeManifestRuntime(row);
      map.set(subaccountId, {
        verseId: Number(row?.verse_id) || null,
        slug: row?.verse?.slug || null,
        // `verses` has no `name` column — the owner-chosen name lives in the
        // compiled manifest (`compiled_payload.name`). Selecting a `name`
        // column here previously errored the whole join, so EVERY self-verse
        // lost its instance name and fell back to the generic template label
        // (e.g. six distinct verses all reading "Aesthetic…"). Resolve the real
        // name from the manifest, falling back to a humanized slug.
        name: resolveVerseInstanceName(row?.verse) || null,
        templateKey: row?.verse?.template_key || null,
        isPredefined: row?.verse?.is_predefined === true,
        defaultSurface: runtime?.defaultSurface || null,
        archetype: runtime?.archetype || null,
      });
    }
    return map;
  } catch (err) {
    logger.warn({ err, userId, context: "loadMembershipContextBySubaccount" }, "Failed to load cockpit membership context");
    return new Map();
  }
}

/**
 * @typedef {Object} SubaccountSnapshot
 * @property {number} id                    - Subaccount ID
 * @property {number} userId                - Owner user ID
 * @property {string} verseKey              - Verse type key
 * @property {string} verseName             - Verse display name
 * @property {string} [fontClass]           - Verse font class
 * @property {string} [accentColor]         - Verse accent
 * @property {string} [iconUrl]             - Verse icon
 * @property {Object} profileData           - Subaccount profile (display name, pfp, etc.)
 * @property {string} state                 - One of SUBACCOUNT_STATE
 * @property {boolean} isDefault            - Is the default verse
 * @property {boolean} isPinned             - Is pinned to visible slots
 * @property {number|null} displaySlot      - Slot position (null if overflow)
 * @property {string|null} lastActiveAt     - Last activity timestamp
 * @property {string|null} deactivatedAt    - Deactivation timestamp (null if active)
 * @property {Object} activityMeta          - Last event summary
 * @property {Array} panels                 - Available state panels from registry
 * @property {Object|null} deactivationMeta - Optional deactivation metadata
 */

/**
 * Build cockpit data for a user's subaccounts.
 * Returns sorted snapshots ready for the Overview UI.
 *
 * @param {number} userId
 * @returns {Promise<{visible: SubaccountSnapshot[], overflow: SubaccountSnapshot[], deactivated: SubaccountSnapshot[]}>}
 */
// Resolve which versetypes correspond to predefined verses by consulting
// the `verses` table. Returns a Set of lowercased versetype keys (which
// match `template_key` / `versetype` for predefined rows). Cockpit needs
// this so it can dedupe predefined-verse snapshots even when the duplicate
// row is the legacy (verse_id=NULL) flavour that has no membership context.
async function loadPredefinedVersetypeSet() {
  try {
    const { data, error } = await supabase
      .from("verses")
      .select("template_key")
      .eq("is_predefined", true);
    if (error) throw error;
    const out = new Set();
    for (const row of data || []) {
      const cleaned = String(row?.template_key || "").trim().toLowerCase();
      if (cleaned) out.add(cleaned);
    }
    // Aesthetics is always predefined; include it explicitly so the
    // cockpit dedup never depends on the verses table being populated.
    out.add("aesthetics");
    return out;
  } catch (err) {
    logger.warn({ err, context: "loadPredefinedVersetypeSet" }, "Failed to resolve predefined versetypes; cockpit dedup will fall back to per-snapshot isPredefined flag");
    return new Set(["aesthetics"]);
  }
}

export async function buildCockpitData(userId) {
  const entitlement = await getBackerBadgeEntitlement(userId);

  // Fetch subaccounts
  const { data: subaccounts, error } = await supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("user_id", userId);

  if (error) {
    logger.error({ err: error, context: "buildCockpitData" }, "Failed to fetch cockpit subaccounts");
    return { visible: [], overflow: [], deactivated: [] };
  }

  const subaccountVerseIds = new Map(
    (subaccounts || []).map((sa) => [Number(sa.id), Number(sa.verse_id) || null])
  );
  const [membershipContext, predefinedVersetypes] = await Promise.all([
    loadMembershipContextBySubaccount(userId, (subaccounts || []).map((sa) => sa.id), subaccountVerseIds),
    loadPredefinedVersetypeSet(),
  ]);

  // Build snapshots with verse metadata
  const snapshots = [];
  for (const sa of subaccounts || []) {
    const meta = await getVerseMetadata(sa.versetype);
    const panels = getPanelsForVerse(sa.versetype);
    const instance = membershipContext.get(Number(sa.id)) || {};

    const state = sa.deactivated_at
      ? SUBACCOUNT_STATE.DEACTIVATED
      : sa.is_default
      ? SUBACCOUNT_STATE.DEFAULT
      : sa.is_pinned
      ? SUBACCOUNT_STATE.PINNED
      : SUBACCOUNT_STATE.ACTIVE;
    const deactivationMeta =
      sa?.acc_settings &&
      typeof sa.acc_settings === "object" &&
      !Array.isArray(sa.acc_settings)
        ? sa.acc_settings.deactivation || null
        : null;
    const socialCounts = extractSocialCounts(sa?.acc_settings);
    const badgeState = deriveBackerBadgeDisplayState({
      entitlement,
      showBackerBadge: sa?.show_backer_badge !== false,
    });

    const versetypeKey = String(sa.versetype || "").trim().toLowerCase();
    snapshots.push({
      id: sa.id,
      userId: sa.user_id,
      verseKey: sa.versetype,
      verseId: instance.verseId || null,
      slug: instance.slug || null,
      templateKey: instance.templateKey || null,
      // Legacy rows (verse_id NULL, no membership row) have no membership
      // context, so `instance.isPredefined` is undefined. Fall back to the
      // resolved-versetype set so the flag still reflects reality.
      isPredefined: instance.isPredefined === true
        || (!!versetypeKey && predefinedVersetypes.has(versetypeKey)),
      defaultSurface: instance.defaultSurface || null,
      archetype: instance.archetype || null,
      verseName: meta?.displayName || sa.versetype,
      instanceName: instance.name || null,
      fontClass: meta?.fontClass || null,
      accentColor: meta?.accentColor || null,
      iconUrl: meta?.iconUrl || null,
      profileData: sa.profiledata || {},
      state,
      isDefault: !!sa.is_default,
      isPinned: !!sa.is_pinned,
      displaySlot: sa.display_slot ?? null,
      lastActiveAt: sa.last_active_at || sa.created_at || null,
      deactivatedAt: sa.deactivated_at || null,
      activityMeta: buildActivityMeta(sa),
      panels,
      deactivationMeta,
      socialCounts,
      isBacker: badgeState.isBacker,
      backerBadgeTier: badgeState.backerBadgeTier,
      showBackerBadge: badgeState.showBackerBadge,
      shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
    });
  }

  // Sort: default first, then pinned, then by last active
  snapshots.sort((a, b) => {
    if (a.state === SUBACCOUNT_STATE.DEACTIVATED && b.state !== SUBACCOUNT_STATE.DEACTIVATED) return 1;
    if (b.state === SUBACCOUNT_STATE.DEACTIVATED && a.state !== SUBACCOUNT_STATE.DEACTIVATED) return -1;
    const aSlot = Number.isFinite(Number(a.displaySlot)) ? Number(a.displaySlot) : null;
    const bSlot = Number.isFinite(Number(b.displaySlot)) ? Number(b.displaySlot) : null;
    if (aSlot !== null || bSlot !== null) {
      if (aSlot === null) return 1;
      if (bSlot === null) return -1;
      if (aSlot !== bSlot) return aSlot - bSlot;
    }
    if (a.isDefault && !b.isDefault) return -1;
    if (b.isDefault && !a.isDefault) return 1;
    if (a.isPinned && !b.isPinned) return -1;
    if (b.isPinned && !a.isPinned) return 1;
    const aTime = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const bTime = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return bTime - aTime;
  });

  // Defense in depth: collapse duplicates for predefined verses. The
  // application-level fix in subAccCreation prevents *new* duplicates
  // and the dedupePredefinedSubaccounts script cleans up existing ones,
  // but if either gets bypassed the cockpit should still render each
  // predefined verse exactly once. Self-verses are NOT collapsed here —
  // a user may legitimately own multiple instances of the same template.
  //
  // Detection uses two signals so we catch both flavours of duplicate:
  //   - snapshot.isPredefined === true (Phase-2 row with membership row)
  //   - versetype matches a predefined verse (legacy row with verse_id=NULL,
  //     which has no membership row so the flag never gets set)
  const deduped = [];
  const seenPredefinedKeys = new Set();
  for (const snapshot of snapshots) {
    // Canonicalize the versetype so legacy aliases collapse with their modern
    // key (mirrors the frontend's "aesthetic" -> "aesthetics" normalization).
    // Without this, a stray versetype="aesthetic" row escapes the predefined
    // set (which only holds "aesthetics") and renders a SECOND "Aesthetics
    // Verse" card next to the real one.
    const rawVersetypeKey = String(snapshot?.verseKey || "").trim().toLowerCase();
    const versetypeKey = rawVersetypeKey === "aesthetic" ? "aesthetics" : rawVersetypeKey;
    const isPredefinedSnapshot = snapshot?.isPredefined === true
      || (versetypeKey && predefinedVersetypes.has(versetypeKey));
    if (isPredefinedSnapshot && versetypeKey) {
      if (seenPredefinedKeys.has(versetypeKey)) {
        logger.warn(
          { userId, verseKey: versetypeKey, duplicateId: snapshot.id, context: "buildCockpitData" },
          "Dropping duplicate predefined-verse subaccount snapshot at cockpit read; run dedupePredefinedSubaccounts.js to backfill"
        );
        continue;
      }
      seenPredefinedKeys.add(versetypeKey);
    }
    deduped.push(snapshot);
  }

  // Split into visible, overflow, deactivated
  const active = deduped.filter((s) => s.state !== SUBACCOUNT_STATE.DEACTIVATED);
  const deactivated = deduped.filter((s) => s.state === SUBACCOUNT_STATE.DEACTIVATED);
  const visible = active.slice(0, COCKPIT_CONFIG.MAX_VISIBLE_SLOTS);
  const overflow = active.slice(COCKPIT_CONFIG.MAX_VISIBLE_SLOTS);

  return { visible, overflow, deactivated };
}

// --- Subaccount Actions ---

/**
 * Set a subaccount as the default verse.
 */
export async function setDefault(userId, subaccountId) {
  // Clear existing default
  await supabase
    .from("verse_sub_accounts")
    .update({ is_default: false })
    .eq("user_id", userId)
    .eq("is_default", true);

  // Set new default
  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({ is_default: true })
    .eq("id", subaccountId)
    .eq("user_id", userId);

  if (error) throw error;
}

/**
 * Pin/unpin a subaccount.
 */
export async function togglePin(userId, subaccountId) {
  const { data, error: fetchErr } = await supabase
    .from("verse_sub_accounts")
    .select("is_pinned")
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr || !data) throw fetchErr || new Error("Subaccount not found");

  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({ is_pinned: !data.is_pinned })
    .eq("id", subaccountId)
    .eq("user_id", userId);

  if (error) throw error;
  return !data.is_pinned;
}

/**
 * Deactivate a subaccount (soft delete).
 * Preserves all data but marks as deactivated.
 */
export async function deactivateSubaccount(userId, subaccountId, options = {}) {
  const nowIso = new Date().toISOString();
  const reason = String(options?.reason || "").trim();
  const duration = String(options?.duration || "").trim();

  const { data: existing, error: fetchErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, verse_id, acc_settings")
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;

  const currentSettings =
    existing?.acc_settings && typeof existing.acc_settings === "object" && !Array.isArray(existing.acc_settings)
      ? existing.acc_settings
      : {};

  const nextSettings = {
    ...currentSettings,
    deactivation: {
      reason: reason || null,
      duration: duration || null,
      deactivatedAt: nowIso,
    },
  };

  if (existing?.verse_id != null) {
    const { data: verse, error: verseError } = await supabase.from("verses")
      .select("owner_user_id, is_predefined")
      .eq("verse_id", existing.verse_id)
      .maybeSingle();
    if (verseError) throw verseError;
    if (verse && verse.is_predefined !== true) {
      if (Number(verse.owner_user_id) === Number(userId)) {
        const error = new Error("Verse owners cannot deactivate their own Verse identity.");
        error.code = "VERSE_OWNER_CANNOT_LEAVE";
        throw error;
      }
      const { error: lifecycleError } = await supabase.rpc("deactivate_self_verse_identity_v1", {
        p_user_id: Number(userId),
        p_verse_id: Number(existing.verse_id),
        p_reason: reason || null,
      });
      if (lifecycleError) throw lifecycleError;
      const { error: settingsError } = await supabase.from("verse_sub_accounts")
        .update({ is_default: false, is_pinned: false, acc_settings: nextSettings })
        .eq("id", subaccountId).eq("user_id", userId).eq("verse_id", existing.verse_id);
      if (settingsError) throw settingsError;
      return;
    }
  }

  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({
      deactivated_at: nowIso,
      is_default: false,
      is_pinned: false,
      acc_settings: nextSettings,
    })
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .is("deactivated_at", null);

  if (error) throw error;
}

/**
 * Reactivate a deactivated subaccount.
 */
export async function reactivateSubaccount(userId, subaccountId) {
  const { data: existing, error: fetchErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, verse_id, versetype, profiledata, acc_settings")
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .maybeSingle();
  if (fetchErr) throw fetchErr;

  const currentSettings =
    existing?.acc_settings && typeof existing.acc_settings === "object" && !Array.isArray(existing.acc_settings)
      ? existing.acc_settings
      : {};
  const { deactivation, ...rest } = currentSettings;

  if (existing?.verse_id != null) {
    const { data: verse, error: verseError } = await supabase.from("verses")
      .select("is_predefined")
      .eq("verse_id", existing.verse_id)
      .maybeSingle();
    if (verseError) throw verseError;
    if (verse && verse.is_predefined !== true) {
      const { data: membership, error: membershipError } = await supabase.from("verse_memberships")
        .select("role")
        .eq("verse_id", existing.verse_id)
        .eq("user_id", userId)
        .maybeSingle();
      if (membershipError) throw membershipError;
      const { error: lifecycleError } = await supabase.rpc("ensure_self_verse_identity_v1", {
        p_user_id: Number(userId),
        p_verse_id: Number(existing.verse_id),
        p_verse_type: existing.versetype,
        p_profiledata: existing.profiledata || {},
        p_acc_settings: rest,
        p_role: membership?.role || "member",
      });
      if (lifecycleError) throw lifecycleError;
      return;
    }
  }

  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({ deactivated_at: null, acc_settings: rest })
    .eq("id", subaccountId)
    .eq("user_id", userId);

  if (error) throw error;
}

/**
 * Update display slot ordering.
 * @param {number} userId
 * @param {Array<{subaccountId: number, slot: number}>} slotMap
 */
export async function updateSlotOrder(userId, slotMap) {
  // Clear all existing slots for this user first
  await supabase
    .from("verse_sub_accounts")
    .update({ display_slot: null })
    .eq("user_id", userId)
    .not("display_slot", "is", null);

  // Set the new slot assignments
  for (const { subaccountId, slot } of slotMap) {
    await supabase
      .from("verse_sub_accounts")
      .update({ display_slot: slot })
      .eq("id", subaccountId)
      .eq("user_id", userId);
  }
}

export async function setBackerBadgeVisibility(userId, subaccountId, showBackerBadge) {
  const entitlement = await getBackerBadgeEntitlement(userId);
  if (!entitlement.isBacker) {
    const error = new Error("Backer badge entitlement not found");
    error.status = 400;
    error.code = "backer_badge_unavailable";
    throw error;
  }

  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ show_backer_badge: showBackerBadge !== false })
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .select("id, user_id, show_backer_badge")
    .single();

  if (error) throw error;

  return {
    subaccountId: data.id,
    ...deriveBackerBadgeDisplayState({
      entitlement,
      showBackerBadge: data.show_backer_badge !== false,
    }),
  };
}

/**
 * Touch last_active_at for a subaccount.
 */
export async function touchSubaccountActivity(subaccountId) {
  await supabase
    .from("verse_sub_accounts")
    .update({ last_active_at: new Date().toISOString() })
    .eq("id", subaccountId);
}

// --- Internal ---

function buildActivityMeta(sa) {
  return {
    lastActiveAt: sa.last_active_at || null,
    hasProfileData: !!(sa.profiledata && Object.keys(sa.profiledata).length > 0),
    hasSettings: !!(sa.acc_settings && Object.keys(sa.acc_settings).length > 0),
  };
}

function extractSocialCounts(rawSettings) {
  const settings =
    rawSettings && typeof rawSettings === "object" && !Array.isArray(rawSettings)
      ? rawSettings
      : {};

  const hasFollowSystem =
    "followers" in settings ||
    "followers_count" in settings ||
    "followersCount" in settings ||
    "following" in settings ||
    "following_count" in settings ||
    "followingCount" in settings;

  if (!hasFollowSystem) return { followers: null, following: null };

  const followersRaw = settings.followers_count ?? settings.followersCount ?? settings.followers;
  const followingRaw = settings.following_count ?? settings.followingCount ?? settings.following;

  const followers = Array.isArray(followersRaw)
    ? followersRaw.length
    : Number.isFinite(Number(followersRaw))
    ? Math.max(0, Number(followersRaw))
    : 0;

  const following = Array.isArray(followingRaw)
    ? followingRaw.length
    : Number.isFinite(Number(followingRaw))
    ? Math.max(0, Number(followingRaw))
    : 0;

  return { followers, following };
}

async function getBackerBadgeEntitlement(userId) {
  const { data, error } = await supabase
    .from("rora")
    .select("is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;
  return normalizeBackerBadgeEntitlement(data || {});
}

// SELF-VERSE REBUILD — Phase 2 Identity Layer
// Owner: self-verse-only
// Policy: Instance-native self-verse identity. Operates on `(user_id, verse_id)`.
//   - Resolves and creates self-verse subaccount rows keyed by verse instance.
//   - Bypasses the legacy `create_sub_account` RPC (which is template-keyed).
//   - Predefined-only callers must NOT use this module; they continue to use
//     `roraArch/models/identityModel.subAccCreation` (legacy versetype path).
// Future-phase repair: Phase 7 may consolidate creation through this module
//   once the predefined entry handler is modernized to always pass verseId.
// See: docs/self-verse-rebuild/phase-2/PHASE_2_IDENTITY_MODEL_DECISION.md

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

function isDuplicateError(error) {
  const code = String(error?.code || "").trim().toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "23505" || message.includes("duplicate key") || message.includes("already exists");
}

function normalizeVerseType(value) {
  return String(value || "").trim().toLowerCase();
}

function buildDefaultProfileData(user, verseType = "", verseId = null) {
  const safeUsername = String(user?.username || `user-${user?.id ?? "unknown"}`);
  const safeName = String(user?.name || user?.username || `user-${user?.id ?? "unknown"}`);
  const base = {
    username: safeUsername,
    displayName: safeName,
    pfp: user?.pfp ?? null,
    banner: user?.banner ?? null,
    bio: user?.bio ?? null,
    name: safeName,
  };

  if (normalizeVerseType(verseType) !== "channel_hub") return base;

  return {
    displayName: safeName,
    pfp: user?.pfp ?? null,
    metadata: {
      accountKind: "channel_hub_member",
      identifier: `ch-${Number(verseId) || "verse"}-${user?.id ?? "user"}`,
      recipe: "channel_hub",
    },
  };
}

/**
 * Resolve a user's self-verse subaccount by instance.
 *
 * Reads `verse_sub_accounts` directly on `(user_id, verse_id)`. Includes
 * deactivated rows so callers can distinguish "missing" from "deactivated".
 *
 * @param {number} userId
 * @param {number} verseId
 * @returns {Promise<object|null>} subaccount row or null
 */
export async function resolveSelfVerseIdentity(userId, verseId) {
  const numericUser = Number(userId);
  const numericVerse = Number(verseId);
  if (!Number.isFinite(numericUser) || numericUser <= 0) return null;
  if (!Number.isFinite(numericVerse) || numericVerse <= 0) return null;

  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("user_id", numericUser)
    .eq("verse_id", numericVerse)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

/**
 * Create or restore a self-verse subaccount keyed by `(user_id, verse_id)`.
 *
 * Bypasses the legacy `create_sub_account` RPC. Performs:
 *   1. Direct INSERT into `verse_sub_accounts` with verse_id populated.
 *   2. On UNIQUE conflict, looks up the existing row by (user_id, verse_id).
 *      If deactivated and not purged, reactivates it and returns the restored row.
 *   3. Upserts a `verse_memberships` row keyed by (verse_id, user_id) and links
 *      `subaccount_id` to the resolved subaccount.
 *
 * @param {object} user - The authenticated user row (must have .id).
 * @param {object} verse - The verse row (must have .verse_id and .template_key).
 * @param {string} [role='member'] - Membership role.
 * @returns {Promise<object>} The self-verse subaccount row.
 */
export async function createSelfVerseIdentity(user, verse, role = "member") {
  if (!user?.id) {
    throw new Error("createSelfVerseIdentity requires a valid user.id");
  }
  const verseId = Number(verse?.verse_id);
  if (!Number.isFinite(verseId) || verseId <= 0) {
    throw new Error("createSelfVerseIdentity requires a valid verse.verse_id");
  }
  const verseType = normalizeVerseType(verse?.template_key);
  if (!verseType) {
    throw new Error("createSelfVerseIdentity requires a verse.template_key");
  }

  // Safety fence: this path is for self-verse instances only. Predefined
  // verses (single global instance, e.g. aesthetics) MUST go through the
  // legacy uniqueness path keyed on (user_id, versetype) — otherwise a
  // user can end up with one legacy row (verse_id NULL) AND one
  // self-verse row (verse_id = predefined_id), both surfacing as the
  // same verse card. Refuse the insert and let the caller re-route.
  try {
    const { data: verseRow } = await supabase
      .from("verses")
      .select("verse_id, is_predefined")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (verseRow?.is_predefined === true) {
      const err = new Error(
        "createSelfVerseIdentity refused: target verse is predefined; route through legacy subAccCreation(user, versetype) instead."
      );
      err.code = "PREDEFINED_VERSE_REJECTED";
      throw err;
    }
  } catch (err) {
    if (err?.code === "PREDEFINED_VERSE_REJECTED") throw err;
    // Lookup failure is non-fatal — fall through and let the insert
    // proceed; existing uniqueness constraints + caller-side resolution
    // remain in effect.
  }

  const profiledata = buildDefaultProfileData(user, verseType, verseId);
  const safeRole = String(role || "member").trim().toLowerCase();

  let row = null;

  const { data: inserted, error: insertError } = await supabase
    .from("verse_sub_accounts")
    .insert({
      user_id: user.id,
      versetype: verseType,
      verse_id: verseId,
      profiledata,
      acc_settings: {},
    })
    .select()
    .single();

  if (insertError) {
    if (!isDuplicateError(insertError)) throw insertError;

    const { data: existing, error: existingError } = await supabase
      .from("verse_sub_accounts")
      .select("*")
      .eq("user_id", user.id)
      .eq("verse_id", verseId)
      .maybeSingle();
    if (existingError) throw existingError;
    if (!existing) throw insertError;

    row = existing;
    if (existing.deactivated_at && !existing.purged_at) {
      const { data: reactivated, error: reactivateError } = await supabase
        .from("verse_sub_accounts")
        .update({
          deactivated_at: null,
          purge_after: null,
          purged_at: null,
          leave_reason: null,
        })
        .eq("id", existing.id)
        .select()
        .single();
      if (reactivateError) throw reactivateError;
      row = reactivated;
    }
  } else {
    row = inserted;
  }

  if (!row) {
    const err = new Error("createSelfVerseIdentity returned no row");
    err.code = "EMPTY_SELF_VERSE_IDENTITY_RESULT";
    throw err;
  }

  const { error: membershipError } = await supabase
    .from("verse_memberships")
    .upsert(
      {
        verse_id: verseId,
        user_id: user.id,
        role: safeRole,
        subaccount_id: row.id,
        status: "active",
      },
      { onConflict: "verse_id,user_id" }
    );

  if (membershipError) {
    logger.error(
      { err: membershipError, userId: user.id, verseId, verseType, subaccountId: row.id },
      "createSelfVerseIdentity membership upsert failed"
    );
  }

  return row;
}

/**
 * PHASE 11A Task 4 — verify a user's existence inside a self-verse instance.
 *
 * Confirms BOTH:
 *   - an active `verse_memberships` row keyed by (verse_id, user_id)
 *   - an active `verse_sub_accounts` row keyed by (user_id, verse_id)
 *
 * Returns a structured `{ ok, hasMembership, hasSubaccount, role, status,
 * subaccountId, sameTemplateOtherVerseSubs }` summary so verification
 * probes (and future owner-control-room "real users" surfaces) can prove
 * identity is correctly bound to the INSTANCE — not collapsed to the
 * template via legacy `(user_id, versetype)` rows from a sibling self-verse.
 *
 * `sameTemplateOtherVerseSubs` is the count of additional subaccount rows
 * the user holds in OTHER verses sharing the same template_key. It exists
 * to detect identity collisions that would indicate a regression to
 * pre-Phase-2 behavior — non-zero is fine (a user can join multiple
 * self-verses built from the same template), but ALL such rows must
 * carry distinct verse_id values.
 */
export async function verifyMemberInVerse({ userId, verseId } = {}) {
  const numericUser = Number(userId);
  const numericVerse = Number(verseId);
  if (!Number.isFinite(numericUser) || numericUser <= 0) {
    return { ok: false, reason: "invalid userId", hasMembership: false, hasSubaccount: false };
  }
  if (!Number.isFinite(numericVerse) || numericVerse <= 0) {
    return { ok: false, reason: "invalid verseId", hasMembership: false, hasSubaccount: false };
  }

  const [
    { data: membership, error: membershipError },
    { data: subaccount,  error: subaccountError },
    { data: verseRow,    error: verseError },
  ] = await Promise.all([
    supabase
      .from("verse_memberships")
      .select("id, role, status, subaccount_id, joined_at")
      .eq("verse_id", numericVerse)
      .eq("user_id", numericUser)
      .maybeSingle(),
    supabase
      .from("verse_sub_accounts")
      .select("id, versetype, verse_id, deactivated_at, purged_at")
      .eq("user_id", numericUser)
      .eq("verse_id", numericVerse)
      .maybeSingle(),
    supabase
      .from("verses")
      .select("verse_id, template_key, slug, is_predefined")
      .eq("verse_id", numericVerse)
      .maybeSingle(),
  ]);

  if (membershipError) throw membershipError;
  if (subaccountError) throw subaccountError;
  if (verseError) throw verseError;

  let sameTemplateOtherVerseSubs = 0;
  let collidingTemplateNullVerseId = false;
  if (verseRow?.template_key) {
    const { data: kinSubs, error: kinError } = await supabase
      .from("verse_sub_accounts")
      .select("id, verse_id")
      .eq("user_id", numericUser)
      .eq("versetype", verseRow.template_key);
    if (kinError) throw kinError;
    for (const sub of kinSubs || []) {
      if (sub.id === subaccount?.id) continue;
      if (sub.verse_id === null || sub.verse_id === undefined) {
        collidingTemplateNullVerseId = true;
      } else {
        sameTemplateOtherVerseSubs += 1;
      }
    }
  }

  const hasMembership = !!membership && membership.status === "active";
  const hasSubaccount = !!subaccount && !subaccount.deactivated_at && !subaccount.purged_at;
  const linked       = !!(membership && subaccount && membership.subaccount_id === subaccount.id);

  return {
    ok: hasMembership && hasSubaccount && linked,
    hasMembership,
    hasSubaccount,
    linked,
    role:           membership?.role || null,
    status:         membership?.status || null,
    membershipId:   membership?.id ?? null,
    subaccountId:   subaccount?.id ?? null,
    verseTemplateKey:  verseRow?.template_key || null,
    verseIsPredefined: verseRow?.is_predefined === true,
    sameTemplateOtherVerseSubs,
    // True if a legacy template-keyed subaccount exists alongside the
    // instance-keyed one. Indicates a Phase 2 backfill miss; surfaced so
    // probes can flag without failing healthy normal cases.
    collidingTemplateNullVerseId,
  };
}

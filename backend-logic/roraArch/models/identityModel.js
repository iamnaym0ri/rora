// SELF-VERSE REBUILD — Phase 2 Boundary Banner (updated from Phase 1)
// Owner: shared (predefined + self-verse legacy fallback)
// Policy: Identity contract used by both paths. After Phase 2, `subAccCreation`
//   is dual-mode: when `verseId` is supplied, it delegates to the instance-native
//   `createSelfVerseIdentity` in `verseArch/selfVerse/selfVerseIdentity.js`;
//   when `verseId` is absent it preserves the legacy template-keyed RPC path
//   used by predefined entry until Phase 7 modernizes that handler.
// Future-phase repair: Phase 7 will unify the predefined entry to always pass
//   `verseId` so the legacy branch can be retired.
// See: docs/self-verse-rebuild/phase-2/PHASE_2_HUB_AWARENESS_PLAN.md

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { birthdayColumns, emailColumns, emailIndexCandidates, normalizeEmail, protectedFieldsMode } from "../contracts/protectedFields.js";
import { createSelfVerseIdentity } from "../../verseArch/selfVerse/selfVerseIdentity.js";
import { withoutCachedDmReadPositions } from "../../verseArch/contracts/dmThreadCachePrivacy.js";
import {
  escapeUsernameSearchPattern,
  normalizeUsernameSearchLimit,
  normalizeUsernameSearchQuery,
  rankUsernameMatches,
} from "../contracts/userSearchContract.js";

function isDuplicateSubaccountError(error) {
  const code = String(error?.code || "").trim().toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "23505" || message.includes("duplicate key") || message.includes("already exists");
}

export async function saveUser(username, password, name, email, birthDate) {
  if (protectedFieldsMode() === "sealed") {
    // save_user_v2 (2026-09-13_protected_fields_sealed.sql) validates
    // the date in SQL and stores only the sealed columns and derivatives.
    const address = normalizeEmail(email);
    const sealedEmail = emailColumns({ id: "new", email: address, mode: "sealed" });
    const sealedBirthday = birthdayColumns({ id: "new", birthDate, mode: "sealed" });
    const { data, error } = await supabase.rpc("save_user_v2", {
      p_username: username, p_password: password, p_name: name,
      p_email_enc: sealedEmail.email_enc, p_email_bidx: sealedEmail.email_bidx,
      p_birth_date: birthDate || null, p_birth_date_enc: sealedBirthday.birth_date_enc,
      p_age_band: sealedBirthday.age_band, p_is_minor: sealedBirthday.is_minor,
    });
    if (error) throw error;
    // Context binding needs the real id; the "new" placeholders are rebound now.
    return writeProtectedAccountFields({ ...data[0], email: null, birth_date: null }, { email: address, birthDate });
  }
  const { data, error } = await supabase.rpc("save_user", {
    p_username: username,
    p_password: password,
    p_name: name,
    p_email: email,
    ...(birthDate ? { p_birth_date: birthDate } : {}),
  });

  if (error) throw error;
  const row = data[0];
  // Protected copies need the row id for their context binding, so they are
  // written right after the identity is allocated. In `off` this is a no-op;
  // in `dual` the plaintext the RPC wrote stays beside them.
  await writeProtectedAccountFields(row, { email, birthDate });
  return row;
}

/**
 * Seal an account's email and birthday beside (dual) or instead of (sealed)
 * the plaintext columns. Called after any write that allocates or changes
 * them. Returns the row merged with what was written.
 */
export async function writeProtectedAccountFields(row, { email = undefined, birthDate = undefined } = {}) {
  const mode = protectedFieldsMode();
  if (mode === "off" || !row?.id) return row;
  const patch = {};
  const address = email !== undefined ? email : row.email;
  if (address) {
    const columns = emailColumns({ id: row.id, email: address, mode });
    patch.email_enc = columns.email_enc;
    patch.email_bidx = columns.email_bidx;
    if (mode === "sealed") patch.email = null;
  }
  const birthday = birthDate !== undefined ? birthDate : row.birth_date;
  if (birthday) {
    const columns = birthdayColumns({ id: row.id, birthDate: birthday, mode });
    patch.birth_date_enc = columns.birth_date_enc;
    patch.age_band = columns.age_band;
    patch.is_minor = columns.is_minor;
    if (mode === "sealed") patch.birth_date = null;
  }
  if (!Object.keys(patch).length) return row;
  const { error } = await supabase.from("rora").update(patch).eq("id", row.id);
  if (error) throw error;
  return { ...row, ...patch };
}

/**
 * Exact-address lookup. Through the keyed blind index first (every key still
 * configured), then — while rows are still being backfilled — the plaintext
 * column. `sealed` mode never touches plaintext.
 */
async function findUserByAddress(email) {
  const mode = protectedFieldsMode();
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  if (mode !== "off") {
    const { data, error } = await supabase
      .from("rora")
      .select("*")
      .in("email_bidx", emailIndexCandidates(normalized))
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (data || mode === "sealed") return data;
  }
  // Exact, case-insensitive, and never a wildcard: the previous `ilike` let
  // `%` and `_` in the input match other people's addresses.
  const { data, error } = await supabase
    .from("rora")
    .select("*")
    .ilike("email", normalized.replace(/[\\%_]/g, "\\$&"))
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function findUser(email) {
  return findUserByAddress(email);
}

export async function findUserById(userId) {
  const numericId = Number(userId);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  const { data, error } = await supabase
    .from("rora")
    .select("*")
    .eq("id", numericId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Find user by email (case-insensitive; blind index first).
 */
export async function findUserByEmail(email) {
  return findUserByAddress(email);
}

/**
 * Find user by username (case-insensitive).
 */
export async function findUserByUsername(username) {
  const { data, error } = await supabase
    .from("rora")
    .select("*")
    .ilike("username", username)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function searchUsersByUsername(query, { limit = 12 } = {}) {
  const normalizedQuery = normalizeUsernameSearchQuery(query);
  if (!normalizedQuery) return [];

  const safeLimit = normalizeUsernameSearchLimit(limit);
  const candidateLimit = Math.min(safeLimit * 4, 80);
  const pattern = `%${escapeUsernameSearchPattern(normalizedQuery)}%`;
  const { data: users, error: usersError } = await supabase
    .from("rora")
    .select("id, username, name")
    .ilike("username", pattern)
    .order("username", { ascending: true })
    .limit(candidateLimit);

  if (usersError) throw usersError;

  const rankedUsers = rankUsernameMatches(users || [], normalizedQuery, safeLimit);
  const userIds = rankedUsers
    .map((user) => Number(user?.id))
    .filter((userId) => Number.isInteger(userId) && userId > 0);
  if (!userIds.length) return [];

  const [profilesResult, settingsResult] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("user_id, profile_picture, privacy_settings")
      .in("user_id", userIds),
    supabase
      .from("rora_main_settings")
      .select("user_id, settings")
      .in("user_id", userIds),
  ]);

  if (profilesResult.error) throw profilesResult.error;
  if (settingsResult.error) throw settingsResult.error;

  const profileByUserId = new Map(
    (profilesResult.data || []).map((profile) => [Number(profile.user_id), profile])
  );
  const settingsByUserId = new Map(
    (settingsResult.data || []).map((row) => [Number(row.user_id), row.settings || {}])
  );

  return rankedUsers.map((user) => {
    const profile = profileByUserId.get(Number(user.id)) || {};
    const settings = settingsByUserId.get(Number(user.id)) || {};
    const profileVisibility = String(
      settings?.privacy?.profileVisibility
      || profile?.privacy_settings?.profileVisibility
      || "public"
    ).toLowerCase();
    return {
      id: Number(user.id),
      username: user.username || null,
      name: user.name || null,
      pfp: profile.profile_picture || null,
      profileVisibility,
      isPrivate: profileVisibility === "private" || profileVisibility === "friends",
    };
  });
}

/**
 * Resolve a username to its canonical stored form (case-insensitive).
 * Returns { userId, canonicalUsername } or null if not found.
 */
export async function resolveCanonicalUsername(username) {
  const { data, error } = await supabase
    .from("rora")
    .select("id, username")
    .ilike("username", username)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return { userId: data.id, canonicalUsername: data.username };
}

/**
 * Batch-resolve @handles to Main users, case-insensitively.
 *
 * The Main-content resolver this replaces did `.in("username", lowerNames)` —
 * an exact match against lowercased input. 11 of 40 live accounts store a
 * mixed-case username, so every @mention of those people resolved to nothing
 * and silently emitted no notification. `ilike` is the same comparison
 * `findUserByUsername` and `resolveCanonicalUsername` already use.
 *
 * Returns `{ userId, username }` with the CANONICAL stored casing, so a
 * notification renders the handle the way its owner spells it.
 *
 * @param {string[]} usernames - raw handles, with or without a leading @
 * @returns {Promise<Array<{ userId: number, username: string }>>}
 */
export async function resolveUsernames(usernames) {
  const handles = [...new Set(
    (Array.isArray(usernames) ? usernames : [])
      .map((name) => String(name || "").trim().replace(/^@/, ""))
      // `,` `.` `(` `)` are PostgREST `or=` separators; a handle carrying one
      // would split the filter into pieces. Usernames cannot contain them, so
      // dropping such input is a guard, not a restriction.
      .filter((name) => /^[A-Za-z0-9_-]{1,40}$/.test(name))
  )];
  if (handles.length === 0) return [];

  // PostgREST has no case-insensitive `in`; `or=(ilike...)` is the equivalent.
  const filter = handles
    .map((handle) => `username.ilike.${escapeUsernameSearchPattern(handle)}`)
    .join(",");

  const { data, error } = await supabase
    .from("rora")
    .select("id, username")
    .or(filter)
    .limit(handles.length * 2);

  if (error) throw error;

  // `ilike` without wildcards is an exact case-insensitive match, but guard
  // anyway so an escaped-through wildcard can never widen the result set.
  const wanted = new Set(handles.map((handle) => handle.toLowerCase()));
  return (data || [])
    .filter((row) => wanted.has(String(row.username || "").toLowerCase()))
    .map((row) => ({ userId: row.id, username: row.username }));
}

/**
 * Ensure profile row has all default fields filled.
 * Only sets fields that are null/missing — never overwrites existing values.
 */
export async function ensureProfileDefaults(userId, defaults) {
  const { data: existing, error: fetchErr } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;

  if (!existing) {
    // No profile row exists — create one with defaults
    const { error: insertErr } = await supabase
      .from("user_profiles")
      .insert({ user_id: userId, ...defaults });
    if (insertErr) throw insertErr;
    return;
  }

  // Only patch null/empty fields
  const patch = {};
  for (const [key, defaultValue] of Object.entries(defaults)) {
    if (key === "user_id") continue;
    const current = existing[key];
    if (current === null || current === undefined || current === "") {
      // For bio, "" is the default so don't overwrite null with ""
      if (key === "bio" && current === null && defaultValue === "") continue;
      if (defaultValue !== null && defaultValue !== undefined && defaultValue !== "") {
        patch[key] = defaultValue;
      }
    }
  }

  if (Object.keys(patch).length > 0) {
    const { error: updateErr } = await supabase
      .from("user_profiles")
      .update(patch)
      .eq("user_id", userId);
    if (updateErr) throw updateErr;
  }
}

export async function findUserByIdentifier(identifier) {
  const raw = typeof identifier === "string" ? identifier.trim() : identifier;
  if (raw == null || raw === "") return null;

  const numericId = Number(raw);
  if (Number.isInteger(numericId) && numericId > 0) {
    const { data, error } = await supabase
      .from("rora")
      .select("*")
      .eq("id", numericId)
      .maybeSingle();

    if (error) throw error;
    if (data) return data;
  }

  const usernameMatch = await findUserByUsername(String(raw));
  if (usernameMatch) return usernameMatch;

  const emailMatch = await findUserByEmail(String(raw));
  if (emailMatch) return emailMatch;

  return null;
}

export async function findUserProfile(userId) {
  const { data, error } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (error) throw error;
  return data;
}

/**
 * Create a sub-account for a user in a given verse type.
 *
 * Dual-mode after Phase 2:
 *   - `verseId` supplied → delegate to `createSelfVerseIdentity`, which writes
 *     a row keyed by `(user_id, verse_id)` and upserts the membership.
 *   - `verseId` absent → legacy template-keyed RPC path, retained for the
 *     predefined entry handler that has not yet been modernized.
 *
 * @param {object} user - The user object (must have .id)
 * @param {string} type - The verse type key (e.g. "aesthetics")
 * @param {number} [verseId] - Verse instance ID. When provided routes through
 *   the Phase 2 instance-native identity layer.
 * @param {string} [role='member'] - Optional membership role
 * @returns {object} The created or restored subaccount row
 */
/**
 * Release 2.2.19e (owner brief: "why the iphone is failing for verse creation"). A new persona copies the person's
 * profile picture and banner. `req.user` is the SESSION copy of the account, and `updateProfile` stores the pictures
 * that are live at that moment: a new upload is still in its safety check, so the session keeps the previous one.
 * When the check clears it, the release worker removes the previous object, but no session is told. The persona then
 * carried a removed picture, the media fence refused it (`media_is_being_removed`), and the creation failed after its
 * Verse row existed (production 15 Nov 10:42Z and 10:48Z, verses 315 and 316). The live columns are the truth; the
 * session's values are used only when they cannot be read.
 */
export async function liveProfilePictures(userId) {
  const { data, error } = await supabase
    .from("user_profiles")
    .select("profile_picture, banner_picture")
    .eq("user_id", Number(userId))
    .maybeSingle();
  if (error) throw error;
  return { pfp: data?.profile_picture ?? null, banner: data?.banner_picture ?? null };
}

/**
 * REFINEMENT List 03 part 2 (owner: "changing one's pfp ... it should tell the server to serve the new one"). The
 * pictures as they are NOW, for the session copy of the account: a held picture is published by the release worker,
 * long after the request that uploaded it wrote the session, and another device's session never sees an update at
 * all. sessionGuard.validateSessionUser reads this beside the account row.
 */
export async function liveIdentityProfile(userId) {
  const { data, error } = await supabase
    .from("user_profiles")
    .select("profile_picture, banner_picture, background_image")
    .eq("user_id", Number(userId))
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function withLiveProfilePictures(user) {
  try {
    const live = await liveProfilePictures(user.id);
    return { ...user, pfp: live.pfp, banner: live.banner };
  } catch (error) {
    logger.warn({ err: error, context: "subAccCreation.liveProfilePictures" },
      "Could not read the live profile pictures; the persona uses the session's copy");
    return user;
  }
}

export async function subAccCreation(sessionUser, type, verseId, role = "member") {
  if (!sessionUser?.id) {
    throw new Error("subAccCreation requires a valid user.id");
  }
  const user = await withLiveProfilePictures(sessionUser);

  const verseType = String(type || "").trim().toLowerCase();
  if (!verseType) {
    throw new Error("subAccCreation requires a verse type");
  }

  const numericVerseId = verseId == null ? null : Number(verseId);
  let predefinedVerseId = null;

  // If a verseId was passed, look up the verse to see whether it is
  // predefined. Predefined verses (e.g. aesthetics) are single-instance
  // by definition — a user should have exactly ONE subaccount row for
  // them, keyed on (user_id, versetype) regardless of which call site
  // is invoking us. Routing them through the self-verse path (keyed on
  // verse_id) creates a second row alongside the legacy one and shows
  // up as a duplicated card in the cockpit. Force the legacy path so
  // the uniqueness contract is consistent.
  if (numericVerseId != null && Number.isFinite(numericVerseId) && numericVerseId > 0) {
    let isPredefined = false;
    try {
      const { data: verseRow, error: verseErr } = await supabase
        .from("verses")
        .select("verse_id, is_predefined")
        .eq("verse_id", numericVerseId)
        .maybeSingle();
      if (!verseErr && verseRow?.is_predefined === true) isPredefined = true;
    } catch {
      // Best effort — if the lookup fails we fall through to the
      // self-verse path; the caller's intent stands.
    }
    if (!isPredefined) {
      return createSelfVerseIdentity(
        user,
        { verse_id: numericVerseId, template_key: verseType },
        role
      );
    }
    // Predefined → drop the verseId and take the legacy uniqueness path
    // below so we don't create a second row. The Verse id is kept only to
    // link the persona's membership afterwards (ensurePredefinedMembership).
    predefinedVerseId = numericVerseId;
  }

  const safeUsername = String(user.username || `user-${user.id}`);
  const safeName = String(user.name || user.username || `user-${user.id}`);

  const defaultSubData = {
    username: safeUsername,
    pfp: user.pfp ?? null,
    banner: user.banner ?? null,
    bio: user.bio ?? null,
    name: safeName,
  };

  const aestheticsVerse = {
    prefs: {
      dm_allow: "all",
      profile_visibility: "public",
    },
    blocked: [],
    chatrooms: [],
    followers: [],
    following: [],
    dm_threads: [],
    followers_count: 0,
    following_count: 0,
  };

  const defaultAccSettings = verseType === "aesthetics" ? aestheticsVerse : {};

  const { data, error } = await supabase.rpc("create_sub_account", {
    p_user_id: user.id,
    p_versetype: verseType,
    p_profiledata: defaultSubData,
    p_acc_settings: defaultAccSettings,
  });

  let created = Array.isArray(data) ? data[0] : data;
  if (error) {
    if (!isDuplicateSubaccountError(error)) throw error;

    const { data: existing, error: existingError } = await supabase
      .from("verse_sub_accounts")
      .select("*")
      .eq("user_id", user.id)
      .eq("versetype", verseType)
      .maybeSingle();
    if (existingError) throw existingError;
    if (!existing) throw error;

    created = existing;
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
      created = reactivated;
    }
  }

  if (!created) {
    const emptyResultError = new Error("create_sub_account returned no row");
    emptyResultError.code = "EMPTY_CREATE_SUB_ACCOUNT_RESULT";
    throw emptyResultError;
  }

  if (predefinedVerseId != null && created.id && !created.deactivated_at && !created.purged_at) {
    await ensurePredefinedMembership({ userId: user.id, verseId: predefinedVerseId, subaccountId: created.id, role });
  }

  return withoutCachedDmReadPositions(created);
}

/**
 * Link a predefined Verse's single persona to an active membership (owner report 12 Nov 2026: new accounts were
 * told "No subaccount found" in Aesthetic).
 *
 * A predefined Verse keeps ONE legacy persona per (user, versetype) with verse_id NULL (subAccCreation, c3ecdf427).
 * Every request that carries the Verse id resolves the persona through verseModel.fetchSubAccountUser Mode 2, which
 * reads ONLY the active verse_memberships row and its subaccount_id (Phase 10B). Since 26 May the predefined path
 * wrote no membership, so every account made since then got a 404 on feed, settings, explore, DMs and the tracker.
 *
 * Writes only what is missing: a new active membership when there is NO row for (verse, user), or the subaccount link
 * on an ACTIVE membership that has none. A left or banned membership is never reactivated here, and the persona row
 * is not touched (its verse_id stays NULL, so the legacy unique index keeps guarding against a second persona).
 * Returns "created" | "linked" | "kept", or null for an incomplete call.
 */
export async function ensurePredefinedMembership({ userId, verseId, subaccountId, role = "member" } = {}) {
  const uid = Number(userId);
  const vid = Number(verseId);
  const sid = Number(subaccountId);
  if (![uid, vid, sid].every((value) => Number.isInteger(value) && value > 0)) return null;

  const { data: existing, error } = await supabase
    .from("verse_memberships")
    .select("id, status, subaccount_id")
    .eq("verse_id", vid)
    .eq("user_id", uid)
    .maybeSingle();
  if (error) throw error;

  if (!existing) {
    const safeRole = String(role || "member").trim().toLowerCase() || "member";
    const { error: insertError } = await supabase
      .from("verse_memberships")
      .upsert(
        { verse_id: vid, user_id: uid, role: safeRole, subaccount_id: sid, status: "active" },
        { onConflict: "verse_id,user_id", ignoreDuplicates: true },
      );
    if (insertError) throw insertError;
    return "created";
  }

  if (String(existing.status || "").toLowerCase() === "active" && existing.subaccount_id == null) {
    const { error: linkError } = await supabase
      .from("verse_memberships")
      .update({ subaccount_id: sid })
      .eq("id", existing.id)
      .eq("status", "active")
      .is("subaccount_id", null);
    if (linkError) throw linkError;
    return "linked";
  }

  return "kept";
}

export async function findUsersByIds(userIds) {
  const ids = (userIds || []).map(Number).filter(Number.isFinite);
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("rora")
    .select("id, username, name")
    .in("id", ids);

  if (error) throw error;
  return data || [];
}

export async function editUserProfile(bio, pfp, banner, backgroundImage, userId) {
  const patch = {
    bio,
    profile_picture: pfp,
    banner_picture: banner,
  };

  if (backgroundImage !== undefined) {
    patch.background_image = backgroundImage;
  }

  const { data, error } = await supabase
    .from("user_profiles")
    .update(patch)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getUsernameChangedAt(userId) {
  const { data, error } = await supabase
    .from("rora")
    .select("username, username_changed_at")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data;
}

export async function isUsernameTaken(username, excludeUserId) {
  const { data, error } = await supabase
    .from("rora")
    .select("id")
    .ilike("username", username)
    .neq("id", excludeUserId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function updateUsername(userId, newUsername) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("rora")
    .update({ username: newUsername, username_changed_at: now })
    .eq("id", userId)
    .select("username, username_changed_at")
    .single();
  if (error) throw error;
  return data;
}

export async function updateEmail(userId, newEmail) {
  const address = normalizeEmail(newEmail);
  const { data, error } = await supabase
    .from("rora")
    .update({ ...emailColumns({ id: userId, email: address }), email_verified: true })
    .eq("id", userId)
    .select("id, email, email_bidx")
    .single();
  return { data: data ? { ...data, email: address } : data, error };
}

/**
 * Store a new password hash.
 *
 * Takes an ALREADY-HASHED value — hashing belongs to the service that also
 * enforces the password policy, so a plaintext password can never reach the
 * model by accident. Throws rather than returning `{ error }`: a password
 * write that silently fails would leave the caller reporting success while
 * revoking every other session, locking the user out of an account whose
 * password never changed.
 */
export async function updatePassword(userId, passwordHash) {
  if (typeof passwordHash !== "string" || !passwordHash.startsWith("$2")) {
    throw new Error("updatePassword: expected a bcrypt hash");
  }

  const { data, error } = await supabase
    .from("rora")
    .update({ password: passwordHash })
    .eq("id", userId)
    .select("id")
    .single();

  if (error) throw error;
  return data;
}

export async function updateDisplayName(userId, nextName) {
  const normalizedName = typeof nextName === "string" ? nextName.trim() : "";
  const { data, error } = await supabase
    .from("rora")
    .update({ name: normalizedName || null })
    .eq("id", userId)
    .select("id, name")
    .single();

  if (error) throw error;
  return data;
}

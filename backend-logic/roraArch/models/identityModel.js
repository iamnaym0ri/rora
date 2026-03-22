import { supabase } from "../../shared/db.js";
import { sanitizePostgrestValue } from "../../shared/sanitizePostgrest.js";

export async function saveUser(username, password, name, email) {
  const { data, error } = await supabase.rpc("save_user", {
    p_username: username,
    p_password: password,
    p_name: name,
    p_email: email,
  });

  if (error) throw error;
  return data[0];
}

export async function findUser(email) {
  const { data, error } = await supabase
    .from("rora")
    .select("*")
    .eq("email", email)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Find user by email (case-insensitive).
 */
export async function findUserByEmail(email) {
  const { data, error } = await supabase
    .from("rora")
    .select("*")
    .ilike("email", email)
    .maybeSingle();

  if (error) throw error;
  return data;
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
  const safe = sanitizePostgrestValue(identifier);
  let query = supabase.from("rora").select("*");

  if (!isNaN(Number(safe))) {
    query = query.or(
      `email.eq.${safe},username.eq.${safe},id.eq.${Number(safe)}`
    );
  } else {
    query = query.or(
      `email.eq.${safe},username.eq.${safe}`
    );
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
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

export async function subAccCreation(user, type) {
  if (!user?.id) {
    throw new Error("subAccCreation requires a valid user.id");
  }

  const verseType = String(type || "").trim().toLowerCase();
  if (!verseType) {
    throw new Error("subAccCreation requires a verse type");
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

  if (error) throw error;

  const created = Array.isArray(data) ? data[0] : data;
  if (!created) {
    const emptyResultError = new Error("create_sub_account returned no row");
    emptyResultError.code = "EMPTY_CREATE_SUB_ACCOUNT_RESULT";
    throw emptyResultError;
  }
  return created;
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

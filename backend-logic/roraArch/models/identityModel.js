import { supabase } from "../../shared/db.js";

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

export async function findUserByIdentifier(identifier) {
  let query = supabase.from("rora").select("*");

  if (!isNaN(Number(identifier))) {
    query = query.or(
      `email.eq.${identifier},username.eq.${identifier},id.eq.${Number(identifier)}`
    );
  } else {
    query = query.or(
      `email.eq.${identifier},username.eq.${identifier}`
    );
  }

  const { data, error } = await query.single();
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

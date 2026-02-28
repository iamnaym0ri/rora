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
  const defaultSubData = {
    username: user.username,
    pfp: user.pfp ?? null,
    banner: user.banner ?? null,
    bio: user.bio ?? null,
    name: user.name,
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

  const defaultAccSettings = type === "aesthetics" ? aestheticsVerse : {};

  const { data, error } = await supabase.rpc("create_sub_account", {
    p_user_id: user.id,
    p_versetype: type,
    p_profiledata: defaultSubData,
    p_acc_settings: defaultAccSettings,
  });

  if (error) throw error;
  return data[0];
}

export async function editUserProfile(bio, pfp, banner, userId) {
  const { data, error } = await supabase
    .from("user_profiles")
    .update({
      bio,
      profile_picture: pfp,
      banner_picture: banner,
    })
    .eq("user_id", userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

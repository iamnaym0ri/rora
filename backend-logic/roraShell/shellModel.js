import { supabase } from "../shared/db.js";

export async function saveUser(username, password, name, email) {
  const { data, error } = await supabase.rpc("save_user", {
    p_username: username,
    p_password: password,
    p_name: name,
    p_email: email
  });

  if (error) throw error;
  return data[0];
}

export async function findUser(email) {
  const { data, error } = await supabase
    .from("rora")
    .select("*")
    .eq("email", email)
    .single();

  if (error) throw error;
  return data;
}

export async function findUserByIdentifier(identifier) {
  console.log("findUserByIdentifier", identifier);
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
    pfp: user.pfp,
    banner: user.banner,
    bio: user.bio,
    name: user.name
  };

  const { data, error } = await supabase.rpc("create_sub_account", {
    p_user_id: user.id,
    p_versetype: type,
    p_profiledata: defaultSubData,
    p_acc_settings: {}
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
      banner_picture: banner
    })
    .eq("user_id", userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function notification(reciverId, senderId, type, sType, message, sendersMsg, link, pfp, status) {
  const { data, error } = await supabase.rpc("create_notification", {
    p_receiver_id: reciverId,
    p_sender_id: senderId,
    p_type: type,
    p_secondary_type: sType,
    p_message: message,
    p_sender_message: sendersMsg,
    p_link: link,
    p_pfp: pfp,
    p_status: status
  });

  if (error) throw error;
  return data;
}

export async function getNotifications(userId) {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function prevFriendReqst(reciverId, senderId, duplicate, other) {
  let query = supabase.from("notifications").select("*");
  
  //Duplicate checks if you already sent friend request
  if (duplicate) {
    query = query.eq("sender_id", reciverId).eq("user_id", senderId);
  } else if (other) {
    //Other checks if friend request was accepted
    query = query
      .eq("sender_id", reciverId)
      .eq("user_id", senderId)
      .eq("type", "notify");
  } else {
    query = query.eq("sender_id", senderId).eq("user_id", reciverId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function updateTag(id, state) {
  const update =
    state === "accept"
      ? { friend_status: "accepted" }
      : { friend_status: "rejected" };

  const filter =
    state === "accept"
      ? { sender_id: id, type: "friend_request" }
      : { user_id: id, type: "friend_request" };

  const { data, error } = await supabase
    .from("notifications")
    .update(update)
    .match(filter)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function friends(user_id, friends_id) {
  const { data, error } = await supabase
    .from("friends")
    .insert({ user_id, friend_id: friends_id })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function myFriends(user_id) {
  const { data, error } = await supabase
    .from("friends")
    .select("*")
    .eq("user_id", user_id);

  if (error) throw error;
  return data;
}

export async function removeFriend(friendId, friendU, friendPfp, userId) {
  const { data, error } = await supabase.rpc("remove_friend", {
    p_user_id: userId,
    p_friend_id: friendId,
    p_friend_username: friendU,
    p_friend_pfp: friendPfp
  });

  if (error) throw error;
  return data;
}

export async function upload(media, hashtags, tweet, type, userId) {
  const payload =
    type === "post"
      ? {
          user_id: userId,
          verse_subaccount_id: null,
          post_type: "post",
          text_content: null,
          media,
          hashtags,
          mentions: [],
          post_location: {},
          visibility: "public",
          metadata: {}
        }
      : {
          user_id: userId,
          verse_subaccount_id: null,
          post_type: "tweet",
          text_content: tweet,
          media: null,
          hashtags: null,
          mentions: [],
          post_location: {},
          visibility: "public",
          metadata: {}
        };

  const { data, error } = await supabase
    .from("rora_posts")
    .insert(payload)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function allPostsWithUsersAndLikes(userId) {
  const { data, error } = await supabase.rpc(
    "all_posts_with_users_and_likes",
    { p_user_id: userId }
  );

  if (error) throw error;

  return data.map(post => ({
    ...post,
    user: post.user_profile,
    user_profile: undefined
  }));
}

export async function getInteractionsForPost(postId) {
  const { data, error } = await supabase.rpc(
    "get_interactions_for_post",
    { p_post_id: postId }
  );

  if (error) throw error;

  // keep frontend contract intact
  return data.map(comment => ({
    ...comment,
    user: comment.user_profile,
    user_profile: undefined
  }));
}

export async function createInteraction({ postId, userId, text, parent_comment_id }) {
  const { data, error } = await supabase.rpc("create_interaction", {
    p_post_id: postId,
    p_user_id: userId,
    p_text: text,
    p_parent_comment_id: parent_comment_id
  });

  if (error) throw error;

  return {
    ...data[0],
    user: data[0].user_profile,
    user_profile: undefined
  };
}

export async function toggleLike({ postId, userId }) {
  const { data, error } = await supabase.rpc("toggle_like", {
    p_post_id: postId,
    p_user_id: userId
  });

  if (error) throw error;

  return data[0];
}
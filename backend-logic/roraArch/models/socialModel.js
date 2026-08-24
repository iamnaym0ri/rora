import { supabase } from "../../shared/db.js";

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
    p_status: status,
  });

  if (error) throw error;
  return data;
}

export async function getNotifications(userId) {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) throw error;
  return data;
}

export async function prevFriendReqst(reciverId, senderId, duplicate, other) {
  let query = supabase.from("notifications").select("*");

  if (duplicate) {
    query = query.eq("sender_id", reciverId).eq("user_id", senderId);
  } else if (other) {
    query = query
      .eq("sender_id", reciverId)
      .eq("user_id", senderId)
      .eq("type", "notify");
  } else {
    query = query.eq("sender_id", senderId).eq("user_id", reciverId);
  }

  query = query.limit(50);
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

export async function createFriendship(userA, userB) {
  const { error } = await supabase.rpc("create_friendship", {
    p_user_a: userA,
    p_user_b: userB,
  });
  if (error) throw error;
}

export async function myFriends(user_id) {
  const { data, error } = await supabase
    .from("friends")
    .select("*")
    .eq("user_id", user_id)
    .limit(500);

  if (error) throw error;
  return data;
}

export async function getRelationshipRows(userId, targetUserIds = []) {
  const viewerId = Number(userId);
  const targetIds = Array.from(
    new Set(
      (targetUserIds || [])
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value > 0 && value !== viewerId)
    )
  );
  if (!Number.isInteger(viewerId) || viewerId <= 0 || !targetIds.length) {
    return { friends: [], outgoingRequests: [], incomingRequests: [] };
  }

  const [friendsResult, outgoingResult, incomingResult] = await Promise.all([
    supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", viewerId)
      .in("friend_id", targetIds),
    supabase
      .from("notifications")
      .select("user_id, friend_status")
      .eq("type", "friend_request")
      .eq("sender_id", viewerId)
      .in("user_id", targetIds)
      .limit(500),
    supabase
      .from("notifications")
      .select("sender_id, friend_status")
      .eq("type", "friend_request")
      .eq("user_id", viewerId)
      .in("sender_id", targetIds)
      .limit(500),
  ]);

  if (friendsResult.error) throw friendsResult.error;
  if (outgoingResult.error) throw outgoingResult.error;
  if (incomingResult.error) throw incomingResult.error;

  return {
    friends: friendsResult.data || [],
    outgoingRequests: outgoingResult.data || [],
    incomingRequests: incomingResult.data || [],
  };
}

export async function removeFriend(friendId, friendU, friendPfp, userId) {
  const { data, error } = await supabase.rpc("remove_friend", {
    p_user_id: userId,
    p_friend_id: friendId,
    p_friend_username: friendU,
    p_friend_pfp: friendPfp,
  });

  if (error) throw error;
  return data;
}

export async function cancelOutgoingFriendRequest(senderId, receiverId) {
  const { data: pendingRows, error: readErr } = await supabase
    .from("notifications")
    .select("id, friend_status")
    .eq("type", "friend_request")
    .eq("sender_id", senderId)
    .eq("user_id", receiverId)
    .limit(50);

  if (readErr) throw readErr;

  const pendingIds = (pendingRows || [])
    .filter((row) => {
      const status = String(row?.friend_status || "").toLowerCase();
      return !["accepted", "rejected", "removed"].includes(status);
    })
    .map((row) => row.id)
    .filter((id) => id != null);

  if (!pendingIds.length) return [];

  const { data, error } = await supabase
    .from("notifications")
    .update({ friend_status: "removed" })
    .in("id", pendingIds)
    .select("id");

  if (error) throw error;
  return data || [];
}

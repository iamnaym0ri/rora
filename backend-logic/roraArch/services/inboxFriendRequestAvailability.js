import { supabase } from "../../shared/db.js";
import { accountEligible, relationAllows } from "../../pushArch/pushEligibility.js";

export const FRIEND_REQUEST_UNAVAILABLE_MESSAGE = "This friend request is currently unavailable.";

// An inbox event is historical evidence, not authority to create a friendship.
// Use the same current account/relationship checks as inbox identity display,
// and require the sender's still-pending request for this exact recipient.
export async function friendRequestAvailable(event, userId, db = supabase) {
  const senderId = Number(event.actor_id);
  if (!Number.isSafeInteger(senderId) || senderId <= 0 || senderId === Number(userId)) return false;
  if (!await relationAllows(Number(userId), senderId, db)
    || !await accountEligible(senderId, db)) return false;
  const { data, error } = await db.from("notifications").select("friend_status")
    .eq("user_id", userId).eq("sender_id", senderId).eq("type", "friend_request").limit(50);
  if (error) throw error;
  return (data || []).some(row => !["accepted", "rejected", "removed"]
    .includes(String(row.friend_status || "").toLowerCase()));
}

// Read-time presentation only: preserve the stored actionable request so a
// temporarily unavailable actor can become eligible again without data repair.
// Apply before v2 counts/filters so an unavailable request is neither an unread
// item nor an actionable button. It remains visible under All and Requests.
export async function projectFriendRequestAvailability(events, userId, db = supabase) {
  const availability = new Map();
  return Promise.all(events.map(async event => {
    if (event.event_type !== "friend_request_received" || event.status !== "actionable") return event;
    const actor = String(event.actor_id);
    if (!availability.has(actor)) availability.set(actor, friendRequestAvailable(event, userId, db));
    if (await availability.get(actor)) return event;
    return { ...event, status: "unavailable", actionAvailability: "unavailable",
      message: FRIEND_REQUEST_UNAVAILABLE_MESSAGE, body_preview: null, resolved_message: null,
      target_type: null, target_id: null,
      action_payload: { actions: [] }, nav_target: {}, focus_target: {} };
  }));
}

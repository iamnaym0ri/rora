import { supabase } from "../../shared/db.js";
import { emitInboxChanged, emitMainThreadChanged } from "../../realtimeArch/realtimeEmit.js";

export async function readInboxConversationSnapshot(userId, eventMax = null, observedIds = null, db = supabase) {
  const { data, error } = await db.rpc("inbox_conversation_snapshot_v2", {
    p_user_id: Number(userId), p_max_event_id: eventMax, p_observed_event_ids: observedIds,
  });
  if (error) throw error;
  return data;
}
export async function mutateInboxPresentation({ userId, action, eventMax, itemIds, threads, observedIds }, db = supabase) {
  const { data, error } = await db.rpc("mutate_inbox_presentation_v2", {
    p_user_id: Number(userId), p_action: action, p_event_max: eventMax,
    p_items: itemIds, p_threads: threads, p_observed_event_ids: observedIds,
  });
  if (error) throw error;
  emitInboxChanged(userId);
  for (const threadId of data?.changedThreads || []) emitMainThreadChanged({ threadId });
  return data;
}

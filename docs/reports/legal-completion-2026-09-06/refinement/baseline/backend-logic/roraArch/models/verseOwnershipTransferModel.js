import { supabase } from "../../shared/db.js";

function unwrapRpcRow(data) {
  if (Array.isArray(data)) return data[0] || null;
  return data || null;
}

export async function requestOwnershipTransfer({ ownerUserId, recipientUserId, verseIds }) {
  const { data, error } = await supabase.rpc("request_verse_ownership_transfer_v1", {
    p_owner_user_id: ownerUserId,
    p_recipient_user_id: recipientUserId,
    p_verse_ids: verseIds,
  });
  if (error) throw error;
  return unwrapRpcRow(data);
}

export async function acceptOwnershipTransfer({ transferRequestId, recipientUserId }) {
  const { data, error } = await supabase.rpc("accept_verse_ownership_transfer_v1", {
    p_transfer_request_id: transferRequestId,
    p_recipient_user_id: recipientUserId,
  });
  if (error) throw error;
  return unwrapRpcRow(data);
}

export async function rejectOwnershipTransfer({ transferRequestId, recipientUserId }) {
  const { data, error } = await supabase.rpc("reject_verse_ownership_transfer_v1", {
    p_transfer_request_id: transferRequestId,
    p_recipient_user_id: recipientUserId,
  });
  if (error) throw error;
  return unwrapRpcRow(data);
}

import { supabase } from "../../shared/db.js";

const DEACTIVATION_TABLE = "account_deactivation_requests";
const DORMANCY_TABLE = "verse_dormancy_records";

export async function findActiveDeactivation(userId) {
  const { data, error } = await supabase
    .from(DEACTIVATION_TABLE)
    .select("*")
    .eq("user_id", Number(userId))
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function listActiveDeactivatedUserIds(userIds) {
  const ids = [...new Set((userIds || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from(DEACTIVATION_TABLE)
    .select("user_id")
    .in("user_id", ids)
    .eq("status", "active");
  if (error) throw error;
  return [...new Set((data || []).map((row) => Number(row.user_id)).filter(Number.isFinite))];
}

export async function createDeactivation({
  userId,
  reactivateAfter,
  reason,
  additionalInfo,
  force,
  planSnapshot,
  requestedFrom,
}) {
  const { data, error } = await supabase
    .from(DEACTIVATION_TABLE)
    .insert({
      user_id: Number(userId),
      status: "active",
      reactivate_after: reactivateAfter,
      reason_code: reason,
      additional_info: additionalInfo || null,
      forced: force === true,
      plan_snapshot: planSnapshot || {},
      requested_from: requestedFrom || null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function markDeactivationReactivated(userId) {
  const { data, error } = await supabase
    .from(DEACTIVATION_TABLE)
    .update({ status: "reactivated", reactivated_at: new Date().toISOString() })
    .eq("user_id", Number(userId))
    .eq("status", "active")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function beginVerseDormancy({ userId, kind, restoreAfter = null }) {
  const { data, error } = await supabase.rpc("begin_account_verse_dormancy", {
    p_user_id: Number(userId),
    p_kind: kind,
    p_restore_after: restoreAfter,
  });
  if (error) throw error;
  return data || [];
}

export async function restoreVerseDormancy({ userId, kind, resolution }) {
  const { data, error } = await supabase.rpc("restore_account_verse_dormancy", {
    p_user_id: Number(userId),
    p_kind: kind,
    p_resolution: resolution,
  });
  if (error) throw error;
  return Number(data || 0);
}

export async function finalizeDeletedOwnerVerses(userId) {
  const { data, error } = await supabase.rpc("finalize_deleted_owner_verses", {
    p_user_id: Number(userId),
  });
  if (error) throw error;
  return Number(data || 0);
}

export async function findDormancyForVerse(verseId) {
  const { data, error } = await supabase
    .from(DORMANCY_TABLE)
    .select("verse_id, lifecycle_kind, prior_status, started_at, restore_after, resolved_at, resolution")
    .eq("verse_id", Number(verseId))
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function listDormantJoinedVerses(userId) {
  const { data: memberships, error: membershipError } = await supabase
    .from("verse_memberships")
    .select("verse_id, role, status")
    .eq("user_id", Number(userId))
    .neq("status", "inactive");
  if (membershipError) throw membershipError;

  const ids = [...new Set((memberships || []).map((row) => Number(row.verse_id)).filter(Number.isFinite))];
  if (ids.length === 0) return [];

  const { data: verses, error: verseError } = await supabase
    .from("verses")
    .select("verse_id, slug, template_key, visibility, status, builder_config, compiled_payload, is_predefined")
    .in("verse_id", ids)
    .eq("status", "dormant");
  if (verseError) throw verseError;

  return (verses || []).map((verse) => ({
    ...verse,
    name: verse?.compiled_payload?.name || verse?.builder_config?.name || verse.slug,
    membership_role: memberships.find((row) => Number(row.verse_id) === Number(verse.verse_id))?.role || "member",
    lifecycle_preview_only: true,
  }));
}

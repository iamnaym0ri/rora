// Channel Hub member profile — bounded data access.
//
// Every query here is explicitly column-listed and explicitly Verse-scoped.
// `select("*")` is deliberately never used: a new column added to
// `verse_sub_accounts` or `verse_memberships` must not be able to reach the
// projection builder, let alone the wire.

import { supabase } from "../../../shared/db.js";
import { CHANNEL_HUB_CONTEXT_LIMITS } from "../context/contextLimits.js";

const SUBACCOUNT_COLUMNS = "id, user_id, verse_id, versetype, status, profiledata, moderation_state";
const MEMBERSHIP_COLUMNS = "id, verse_id, user_id, role, subaccount_id, status, joined_at, metadata";

export function createChannelHubProfileModel(client = supabase) {
  return Object.freeze({
    async getVerse({ verseId }) {
      const { data, error } = await client
        .from("verses")
        .select("verse_id, owner_user_id, template_key, status, is_predefined, visibility")
        .eq("verse_id", verseId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    // Scoped by verse_id in the WHERE clause, so a subaccount belonging to a
    // DIFFERENT Verse can never be returned even if its id is guessed.
    async getSubaccount({ verseId, subaccountId }) {
      const { data, error } = await client
        .from("verse_sub_accounts")
        .select(SUBACCOUNT_COLUMNS)
        .eq("id", subaccountId)
        .eq("verse_id", verseId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    async getSubaccountForUser({ verseId, userId }) {
      const { data, error } = await client
        .from("verse_sub_accounts")
        .select(SUBACCOUNT_COLUMNS)
        .eq("verse_id", verseId)
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    // Any status — the projection needs to tell "restricted" from "removed"
    // from "never a member", and each renders differently.
    async getMembershipBySubaccount({ verseId, subaccountId }) {
      const { data, error } = await client
        .from("verse_memberships")
        .select(MEMBERSHIP_COLUMNS)
        .eq("verse_id", verseId)
        .eq("subaccount_id", subaccountId)
        .order("status", { ascending: true })
        .limit(1);
      if (error) throw error;
      return (data && data[0]) || null;
    },

    async getActiveMembershipForUser({ verseId, userId }) {
      const { data, error } = await client
        .from("verse_memberships")
        .select(MEMBERSHIP_COLUMNS)
        .eq("verse_id", verseId)
        .eq("user_id", userId)
        .eq("status", "active")
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    /**
     * Live presence for ONE subaccount. Reuses the Channel Hub context window
     * constant so the profile and the People pane can never disagree about
     * what "active" means. Returns `"active"` or `null` — never a richer state.
     */
    async getPresenceState({ subaccountId }) {
      const cutoff = new Date(Date.now() - (CHANNEL_HUB_CONTEXT_LIMITS.PRESENCE_WINDOW_SECONDS * 1000)).toISOString();
      const { data, error } = await client
        .from("verse_chat_presence")
        .select("subaccount_id, last_seen_at")
        .eq("subaccount_id", subaccountId)
        .gte("last_seen_at", cutoff)
        .limit(1);
      if (error) throw error;
      return data && data.length ? "active" : null;
    },

    /** Canonical transactional mutation RPC (CAS + receipts + audit + media). */
    async mutateProfileDocument({
      verseId,
      userId,
      subaccountId,
      nextDocument,
      expectedRevision,
      idempotencyKey,
      fingerprint,
      changedFields,
      auditEventType,
    }) {
      const { data, error } = await client.rpc("mutate_channel_hub_profile_v1", {
        p_verse_id: verseId,
        p_actor_user_id: userId,
        p_subaccount_id: subaccountId,
        p_expected_revision: expectedRevision,
        p_idempotency_key: idempotencyKey,
        p_fingerprint: fingerprint,
        p_next_document: nextDocument,
        p_changed_fields: changedFields,
        p_audit_event_type: auditEventType,
      }).maybeSingle();
      if (error) throw error;
      return data || { outcome: "internal_error" };
    },
  });
}

export const channelHubProfileModel = createChannelHubProfileModel();

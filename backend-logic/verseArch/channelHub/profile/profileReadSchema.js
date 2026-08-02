// Canonical column allowlists for the Channel Hub profile GET graph.
// Kept database-client-free so disposable PostgreSQL proofs can import the
// exact production selections without initializing Supabase.

export const CHANNEL_HUB_PROFILE_READ_COLUMNS = Object.freeze({
  verses: Object.freeze(["verse_id", "owner_user_id", "template_key", "status", "is_predefined", "visibility"]),
  verse_sub_accounts: Object.freeze(["id", "user_id", "verse_id", "versetype", "profiledata"]),
  verse_memberships: Object.freeze(["id", "verse_id", "user_id", "role", "subaccount_id", "status", "joined_at"]),
  verse_chat_presence: Object.freeze(["subaccount_id", "last_seen_at"]),
  moderation_subject_state: Object.freeze(["subject_type", "subject_id", "visibility_state", "decision_state"]),
});

export function channelHubProfileReadColumnList(table) {
  const selected = CHANNEL_HUB_PROFILE_READ_COLUMNS[table];
  if (!selected) throw new TypeError(`Unknown Channel Hub profile read table: ${String(table)}`);
  return selected.join(", ");
}

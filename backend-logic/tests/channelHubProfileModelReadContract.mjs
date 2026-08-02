#!/usr/bin/env node

import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test_service_role_key_placeholder";

const {
  CHANNEL_HUB_PROFILE_READ_COLUMNS,
  createChannelHubProfileModel,
} = await import("../verseArch/channelHub/profile/profileModel.js");

const CANONICAL_SCHEMA = Object.freeze({
  verses: new Set(["verse_id", "owner_user_id", "template_key", "status", "is_predefined", "visibility"]),
  verse_sub_accounts: new Set([
    "id", "user_id", "versetype", "profiledata", "acc_settings", "is_default", "is_pinned",
    "display_slot", "deactivated_at", "last_active_at", "created_at", "purge_after", "purged_at",
    "leave_reason", "show_backer_badge", "verse_id",
  ]),
  verse_memberships: new Set([
    "id", "verse_id", "user_id", "role", "subaccount_id", "status", "joined_at", "created_at",
  ]),
  verse_chat_presence: new Set(["subaccount_id", "last_seen_at"]),
  moderation_subject_state: new Set([
    "subject_type", "subject_id", "visibility_state", "decision_state",
  ]),
});

const calls = [];
function rowsFor(table) {
  if (table === "verses") return [{ verse_id: 41, owner_user_id: 900, template_key: "channel_hub", status: "active", is_predefined: false, visibility: "public" }];
  if (table === "verse_sub_accounts") return [{ id: 7001, user_id: 501, verse_id: 41, versetype: "self_verse", profiledata: {} }];
  if (table === "verse_memberships") return [{ id: 11, verse_id: 41, user_id: 501, role: "member", subaccount_id: 7001, status: "active", joined_at: "2026-01-01T00:00:00.000Z" }];
  if (table === "verse_chat_presence") return [{ subaccount_id: 7001, last_seen_at: "2026-01-01T00:00:00.000Z" }];
  if (table === "moderation_subject_state") return [{ subject_type: "verse_profile", subject_id: "7001", visibility_state: "visible", decision_state: "clean" }];
  return [];
}

class Query {
  constructor(table) {
    this.table = table;
    this.columns = "";
    this.filters = [];
  }
  select(columns) { this.columns = columns; calls.push({ table: this.table, columns, filters: this.filters }); return this; }
  eq(column, value) { this.filters.push([column, value]); return this; }
  gte(column, value) { this.filters.push([column, value]); return this; }
  order() { return this; }
  async maybeSingle() { return { data: rowsFor(this.table)[0] || null, error: null }; }
  async limit() { return { data: rowsFor(this.table), error: null }; }
}

const client = {
  from(table) { return new Query(table); },
  rpc() { throw new Error("the profile GET graph must never call the mutation RPC"); },
};
const model = createChannelHubProfileModel(client);

await model.getVerse({ verseId: 41 });
await model.getSubaccount({ verseId: 41, subaccountId: 7001 });
await model.getSubaccountForUser({ verseId: 41, userId: 501 });
await model.getMembershipBySubaccount({ verseId: 41, subaccountId: 7001 });
await model.getActiveMembershipForUser({ verseId: 41, userId: 501 });
await model.getPresenceState({ subaccountId: 7001 });
await model.getProfileModerationState({ subaccountId: 7001 });

process.stdout.write("Channel Hub profile — production-shaped read model\n");

for (const [table, columns] of Object.entries(CHANNEL_HUB_PROFILE_READ_COLUMNS)) {
  const inventory = CANONICAL_SCHEMA[table];
  assert.ok(inventory, `missing canonical inventory for ${table}`);
  for (const column of columns) {
    assert.equal(inventory.has(column), true, `${table}.${column} does not exist in the canonical schema`);
  }
}
process.stdout.write("  ✓ every selected field exists in the canonical production-shaped schema\n");

const selected = calls.map((call) => [call.table, call.columns]);
assert.equal(selected.some(([table, columns]) => table === "verse_sub_accounts" && /\bstatus\b|moderation_state/.test(columns)), false);
assert.equal(selected.some(([table, columns]) => table === "verse_memberships" && /\bmetadata\b/.test(columns)), false);
process.stdout.write("  ✓ the three disproven columns are absent from every read\n");

const moderationCall = calls.find((call) => call.table === "moderation_subject_state");
assert.ok(moderationCall);
assert.deepEqual(moderationCall.filters, [
  ["subject_type", "verse_profile"],
  ["subject_id", "7001"],
]);
process.stdout.write("  ✓ profile moderation comes from the canonical verse_profile subject authority\n");

process.stdout.write("\n3 passed, 0 failed\n");

#!/usr/bin/env node
import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test_service_role_key_placeholder";

const { createChannelHubProfileModel } = await import(
  "../verseArch/channelHub/profile/profileModel.js"
);

let called = null;
const client = {
  from() {
    throw new Error("profile mutation must not use a direct table update");
  },
  rpc(name, args) {
    called = { name, args };
    return {
      async maybeSingle() {
        return {
          data: {
            outcome: "accepted",
            replayed: false,
            revision: 8,
            current_revision: 8,
            changed_fields: ["bio"],
            profiledata: { bio: "saved", chProfile: { revision: 8 } },
          },
          error: null,
        };
      },
    };
  },
};

const model = createChannelHubProfileModel(client);
const result = await model.mutateProfileDocument({
  verseId: 41,
  userId: 501,
  subaccountId: 7001,
  nextDocument: { bio: "saved" },
  expectedRevision: 7,
  idempotencyKey: "profile_model_key_01",
  fingerprint: "a".repeat(64),
  changedFields: ["bio"],
  auditEventType: "channel_hub_account.updated",
});

assert.equal(called.name, "mutate_channel_hub_profile_v1");
assert.deepEqual(called.args, {
  p_verse_id: 41,
  p_actor_user_id: 501,
  p_subaccount_id: 7001,
  p_expected_revision: 7,
  p_idempotency_key: "profile_model_key_01",
  p_fingerprint: "a".repeat(64),
  p_next_document: { bio: "saved" },
  p_changed_fields: ["bio"],
  p_audit_event_type: "channel_hub_account.updated",
});
assert.equal(result.outcome, "accepted");
assert.equal(result.revision, 8);

process.stdout.write("Channel Hub profile model RPC contract passed (1/1)\n");

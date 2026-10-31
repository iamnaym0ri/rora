// PS-SWEEP 19 (CS-6 item 2 gap G1, PS-SAFE-API-912; contract cs6-send-2026-10-31.2): the Channel Hub byte
// route serves a sender their own attachment while its media check is open, and nobody else. The database
// half (get_channel_hub_attachment_access_target_v2 returns owner_held to the sender alone) is proven in
// tests/cs6OwnerHeldMedia.pgproof.mjs G7; this proves the service and model halves.
import { describe, expect, it } from "vitest";
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const { createChannelHubAttachmentService } = await import("../verseArch/channelHub/attachments/attachmentService.js");
const { makeAttachmentModel } = await import("../verseArch/channelHub/attachments/attachmentModel.js");

const MESSAGE = "33333333-0000-4000-8000-000000000004";
const ATTACHMENT = "44444444-0000-4000-8000-000000000001";
const SENDER = 30, PEER = 31;

function harness({ ownerHeld, visibilityFor }) {
  const seen = [];
  const service = createChannelHubAttachmentService({
    async resolveAuthority() { return { ok: true }; },
    async getActiveRecipeInstance() { return { id: "r", recipe_key: "channel_hub", status: "active" }; },
    model: {
      async allocateStage() {},
      async getAccessTarget(args) {
        seen.push(args);
        return { messageId: MESSAGE, attachmentId: ATTACHMENT, verseId: 140, roomId: 61, channelId: 71, ownerHeld,
          bucket: "channel-hub-private", objectKey: "hub.jpg", message: { id: MESSAGE, user_id: SENDER, sender_subaccount_id: 900 } };
      },
      async getAttachmentPresentation() { return { mimeType: "image/png", displayName: "a.png", mediaClass: "image", sizeBytes: 3 }; },
    },
    storage: { async upload() {} },
    async moderationFilter(messages, viewer) {
      const visibility = visibilityFor(viewer);
      return visibility ? messages.map((m) => ({ ...m, _moderation: { viewerVisibility: visibility } })) : [];
    },
  });
  const resolve = (actor) => service.resolveAccessTarget({ actorUserId: actor, pathVerseId: 140, messageId: MESSAGE, attachmentId: ATTACHMENT });
  return { resolve, seen };
}

describe("CS-6 G1: Channel Hub sender's own held attachment", () => {
  it("serves the sender while the database marks it owner_held and the filter shows the sender's held view", async () => {
    const { resolve, seen } = harness({ ownerHeld: true, visibilityFor: (v) => (v === SENDER ? "under_review_notice" : null) });
    await expect(resolve(SENDER)).resolves.toMatchObject({ bucket: "channel-hub-private", objectKey: "hub.jpg", mimeType: "image/png" });
    expect(seen[0]).toMatchObject({ messageId: MESSAGE, attachmentId: ATTACHMENT, viewerUserId: SENDER });
  });

  it("refuses an under-review view the database did not mark (v1, or migration 19 absent)", async () => {
    const { resolve } = harness({ ownerHeld: false, visibilityFor: () => "under_review_notice" });
    await expect(resolve(SENDER)).rejects.toMatchObject({ code: "CHANNEL_HUB_ATTACHMENT_NOT_FOUND", httpStatus: 404 });
  });

  it("refuses anyone but the sender, even if a row came back marked", async () => {
    const { resolve } = harness({ ownerHeld: true, visibilityFor: () => "under_review_notice" });
    await expect(resolve(PEER)).rejects.toMatchObject({ code: "CHANNEL_HUB_ATTACHMENT_NOT_FOUND", httpStatus: 404 });
  });

  it("refuses a removal notice and an omitted message to the sender", async () => {
    for (const visibility of ["removed_notice", null]) {
      const { resolve } = harness({ ownerHeld: true, visibilityFor: () => visibility });
      await expect(resolve(SENDER)).rejects.toMatchObject({ httpStatus: 404 });
    }
  });

  it("released messages are unchanged: full views pass for everyone the filter admits", async () => {
    const { resolve } = harness({ ownerHeld: false, visibilityFor: () => "full" });
    await expect(resolve(PEER)).resolves.toMatchObject({ objectKey: "hub.jpg" });
  });
});

describe("CS-6 G1: attachmentModel calls v2 with the viewer and falls back to v1 only when v2 is absent", () => {
  const row = { message_id: MESSAGE, attachment_id: ATTACHMENT, verse_id: 140, room_id: 61, channel_id: 71, actor_user_id: SENDER,
    sender_subaccount_id: 900, content: "x", content_enc: null, message_created_at: "2026-10-31T00:00:00Z",
    storage_bucket: "channel-hub-private", storage_object_key: "hub.jpg" };
  const client = (answers) => {
    const calls = [];
    return { calls, rpc: async (name, args) => { calls.push([name, args]); return answers[name](); } };
  };

  it("passes the viewer to v2 and reads owner_held", async () => {
    const c = client({ get_channel_hub_attachment_access_target_v2: () => ({ data: [{ ...row, owner_held: true }], error: null }) });
    const target = await makeAttachmentModel(c).getAccessTarget({ messageId: MESSAGE, attachmentId: ATTACHMENT, viewerUserId: SENDER });
    expect(c.calls).toEqual([["get_channel_hub_attachment_access_target_v2", { p_message_id: MESSAGE, p_attachment_id: ATTACHMENT, p_viewer: SENDER }]]);
    expect(target).toMatchObject({ ownerHeld: true, bucket: "channel-hub-private", message: { user_id: SENDER } });
  });

  it("falls back to v1 (owner_held false) when v2 does not exist", async () => {
    const c = client({
      get_channel_hub_attachment_access_target_v2: () => ({ data: null, error: { code: "PGRST202", message: "not found" } }),
      get_channel_hub_attachment_access_target: () => ({ data: [row], error: null }),
    });
    const target = await makeAttachmentModel(c).getAccessTarget({ messageId: MESSAGE, attachmentId: ATTACHMENT, viewerUserId: SENDER });
    expect(c.calls.map(([n]) => n)).toEqual(["get_channel_hub_attachment_access_target_v2", "get_channel_hub_attachment_access_target"]);
    expect(target.ownerHeld).toBe(false);
  });

  it("any other v2 error is not swallowed", async () => {
    const c = client({ get_channel_hub_attachment_access_target_v2: () => ({ data: null, error: { code: "57014", message: "timeout" } }) });
    await expect(makeAttachmentModel(c).getAccessTarget({ messageId: MESSAGE, attachmentId: ATTACHMENT, viewerUserId: SENDER }))
      .rejects.toMatchObject({ code: "57014" });
    expect(c.calls).toHaveLength(1);
  });
});

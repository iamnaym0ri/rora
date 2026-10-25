/**
 * VERSE-B6S2 CP-08 W-2 — Channel Hub messages with up to five attachments, the
 * API half (the database half is tests/channelHubMultiAttachmentPgProof.mjs).
 *
 *   SCHEMA   0–5 distinct attachments per send; stage slots 0–15.
 *   ROUTE    no attachment, or one in slot 0 → the unchanged 12-argument
 *            function (old clients and an unmigrated database behave exactly as
 *            before); 2–5, or one left in a slot above 0 (SR-C00-01) → v2.
 *   ABSENT   v2 not installed → 503 CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE.
 *   RECEIPT  every attachment, in message order, reaches the receipt and the
 *            post-commit hook; the message is held for admission.
 *
 * Isolated: the real schemas, model and service; the database client is a double.
 * Run: npx vitest run tests/verseB6S2ChannelHubMultiAttachment.test.mjs
 */
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const { channelHubSendIdempotencyRequestSchema, CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE } = await import("../verseArch/channelHub/contracts/sendIdempotencySchemas.js");
const { channelHubAttachmentStageRequestSchema } = await import("../verseArch/channelHub/attachments/attachmentSchemas.js");
const { makeReliableSendModel } = await import("../verseArch/channelHub/send/reliableSendModel.js");
const { createReliableSendService } = await import("../verseArch/channelHub/send/reliableSendService.js");

const ACTION = "11111111-1111-4111-8111-111111111111";
const MESSAGE = "22222222-2222-4222-8222-222222222222";
const ids = (n) => Array.from({ length: n }, (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i + 1).padStart(12, "0")}`);
const request = (attachmentIds, body = "") => ({
  version: 1, actionKey: ACTION, target: { verseId: 41, roomId: 7, channelId: 9 }, body, replyToMessageId: null,
  attachments: attachmentIds.map((id, i) => ({ clientAttachmentId: id, name: `p${i}.png`, mediaType: "image/png" })),
});
const row = (stageId, ordinal) => ({
  message_id: MESSAGE, message_created_at: "2026-10-26T12:00:00.000Z", replayed: false, receipt_room_id: 7, receipt_channel_id: 9,
  attachment_id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(ordinal + 1).padStart(12, "0")}`, attachment_stage_id: stageId, attachment_ordinal: ordinal,
  attachment_display_name: `p${ordinal}.png`, attachment_media_class: "image", attachment_mime_type: "image/png", attachment_size_bytes: 1024,
});

// `slots` answers the model's stage-slot read (own stages only: actor 5, Verse 41).
function rpcDouble(handler, { slots = {}, slotError = null } = {}) {
  const calls = [];
  const reads = [];
  const from = (table) => {
    const filters = {};
    const chain = {
      select: () => chain,
      eq: (col, value) => { filters[col] = value; return chain; },
      maybeSingle: async () => {
        reads.push({ table, filters: { ...filters } });
        if (slotError) return { data: null, error: slotError };
        const own = filters.actor_user_id === 5 && filters.verse_id === 41 && filters.id in slots;
        return { data: own ? { ordinal: slots[filters.id] } : null, error: null };
      },
    };
    return chain;
  };
  return { calls, reads, client: { from, rpc: async (name, args) => { calls.push({ name, args }); return handler(name, args); } } };
}

describe("SCHEMA", () => {
  test("0–5 attachments; a sixth or a repeated stage is refused", () => {
    expect(channelHubSendIdempotencyRequestSchema.safeParse(request(ids(5))).success).toBe(true);
    expect(channelHubSendIdempotencyRequestSchema.safeParse(request(ids(6))).success).toBe(false);
    const [one] = ids(1);
    expect(channelHubSendIdempotencyRequestSchema.safeParse(request([one, one])).success).toBe(false);
    expect(channelHubSendIdempotencyRequestSchema.safeParse(request([], "text only")).success).toBe(true);
  });

  test("stage slots 0–15 (string or number); 16 is refused", () => {
    const stage = (ordinal) => channelHubAttachmentStageRequestSchema.safeParse({ version: 1, actionKey: ACTION, roomId: 7, channelId: 9, ordinal });
    expect(stage(0).data?.ordinal).toBe(0);
    expect(stage("7").data?.ordinal).toBe(7);
    expect(stage(15).success).toBe(true);
    expect(stage(16).success).toBe(false);
    expect(stage(-1).success).toBe(false);
  });
});

describe("ROUTE: which database function a send uses", () => {
  const base = { actorUserId: 5, verseId: 41, roomId: 7, channelId: 9, senderSubaccountId: 88, actionKey: ACTION, requestFingerprint: "f".repeat(64), content: "", replyToMessageId: null, messageId: MESSAGE };

  test("one attachment → the unchanged v1 call, byte for byte", async () => {
    const { calls, client } = rpcDouble(() => ({ data: [row(ids(1)[0], 0)], error: null }), { slots: { [ids(1)[0]]: 0 } });
    const out = await makeReliableSendModel(client).commitTextMessage({ ...base, attachmentStageId: ids(1)[0], attachmentStageIds: ids(1) });
    expect(calls).toEqual([{ name: "apply_channel_hub_message_send", args: expect.objectContaining({ p_attachment_stage_id: ids(1)[0] }) }]);
    expect(calls[0].args).not.toHaveProperty("p_attachment_stage_ids");
    expect(out.attachments).toHaveLength(1);
  });

  test("no attachment → v1 with a null stage", async () => {
    const { calls, client } = rpcDouble(() => ({ data: [{ ...row(null, 0), attachment_id: null }], error: null }));
    const out = await makeReliableSendModel(client).commitTextMessage({ ...base, content: "hi", attachmentStageIds: [] });
    expect(calls[0]).toMatchObject({ name: "apply_channel_hub_message_send", args: { p_attachment_stage_id: null } });
    expect(out.attachments).toEqual([]);
  });

  test("three attachments → v2 with the ordered list; rows come back in message order", async () => {
    const list = ids(3);
    const { calls, client } = rpcDouble(() => ({ data: [row(list[1], 1), row(list[0], 0), row(list[2], 2)], error: null }));
    const out = await makeReliableSendModel(client).commitTextMessage({ ...base, attachmentStageIds: list });
    expect(calls).toEqual([{ name: "apply_channel_hub_message_send_v2", args: expect.objectContaining({ p_attachment_stage_ids: list }) }]);
    expect(out.attachments.map((a) => a.ordinal)).toEqual([0, 1, 2]);
    expect(out.attachments.map((a) => a.stageId)).toEqual(list);
  });

  // iMac SR-C00-01: stage two, remove the first; the file left is in slot 1.
  test("SR-C00-01: one attachment left in slot 1 (remove/replace to one) → v2 with that stage, not v1", async () => {
    const [left] = ids(2).slice(1);
    const { calls, reads, client } = rpcDouble(() => ({ data: [row(left, 0)], error: null }), { slots: { [left]: 1 } });
    const out = await makeReliableSendModel(client).commitTextMessage({ ...base, attachmentStageId: left, attachmentStageIds: [left] });
    expect(reads).toEqual([{ table: "channel_hub_attachment_stages", filters: { id: left, actor_user_id: 5, verse_id: 41 } }]);
    expect(calls).toEqual([{ name: "apply_channel_hub_message_send_v2", args: expect.objectContaining({ p_attachment_stage_ids: [left], p_action_id: ACTION }) }]);
    expect(out.attachments.map((a) => [a.ordinal, a.stageId])).toEqual([[0, left]]);
  });

  test("SR-C00-01: a replay of that send takes the same function (the slot is the stage's own)", async () => {
    const [left] = ids(2).slice(1);
    const { calls, client } = rpcDouble(() => ({ data: [{ ...row(left, 0), replayed: true }], error: null }), { slots: { [left]: 1 } });
    const model = makeReliableSendModel(client);
    await model.commitTextMessage({ ...base, attachmentStageIds: [left] });
    const again = await model.commitTextMessage({ ...base, attachmentStageIds: [left] });
    expect(calls.map((c) => c.name)).toEqual(["apply_channel_hub_message_send_v2", "apply_channel_hub_message_send_v2"]);
    expect(again.replayed).toBe(true);
  });

  test("SR-C00-01: someone else's stage, or none, stays on v1 (which refuses it as before)", async () => {
    const foreign = ids(1)[0];
    const { calls, client } = rpcDouble(() => ({ data: null, error: { code: "R4B04", message: "channel_hub_attachment_stage_unavailable" } }));
    await expect(makeReliableSendModel(client).commitTextMessage({ ...base, attachmentStageIds: [foreign] })).rejects.toMatchObject({ code: "R4B04" });
    expect(calls.map((c) => c.name)).toEqual(["apply_channel_hub_message_send"]);
  });

  test("SR-C00-01: a slot-1 single on a database without v2 → typed unavailable; a failed slot read writes nothing", async () => {
    const [left] = ids(2).slice(1);
    const absent = rpcDouble(() => ({ data: null, error: { code: "PGRST202" } }), { slots: { [left]: 1 } });
    await expect(makeReliableSendModel(absent.client).commitTextMessage({ ...base, attachmentStageIds: [left] }))
      .rejects.toMatchObject({ code: "reliable_send_multi_unavailable" });
    const failing = rpcDouble(() => ({ data: [row(left, 0)], error: null }), { slotError: { code: "57014", message: "timeout" } });
    await expect(makeReliableSendModel(failing.client).commitTextMessage({ ...base, attachmentStageIds: [left] })).rejects.toMatchObject({ code: "57014" });
    expect(failing.calls).toEqual([]);
  });

  test.each([["PGRST202"], ["42883"]])("v2 not installed (%s) → typed unavailable", async (code) => {
    const { client } = rpcDouble(() => ({ data: null, error: { code, message: "missing" } }));
    await expect(makeReliableSendModel(client).commitTextMessage({ ...base, attachmentStageIds: ids(2) }))
      .rejects.toMatchObject({ code: "reliable_send_multi_unavailable" });
  });
});

function service(model) {
  const hooks = [];
  const svc = createReliableSendService({
    resolveAuthority: async () => ({
      verse: { verse_id: 41, template_key: "aesthetic_club", status: "active" },
      room: { id: 7, verse_id: 41, name: "Main", status: "active" },
      channel: { id: 9, room_id: 7, verse_id: 41, slug: "general", status: "active", recipe_instance_id: "44444444-4444-4444-8444-444444444444" },
      senderSubaccount: { id: 88, user_id: 5, verse_id: 41 },
    }),
    getActiveRecipeInstance: async () => ({ id: "44444444-4444-4444-8444-444444444444", verse_id: 41, recipe_key: "channel_hub", status: "active" }),
    model,
    onCreated: async (args) => { hooks.push(args); },
  });
  return { svc, hooks };
}

describe("RECEIPT and ABSENT through the service", () => {
  test("three attachments: the receipt and the hook carry all three; the message is held", async () => {
    const list = ids(3);
    const { svc, hooks } = service(makeReliableSendModel(rpcDouble(() => ({ data: list.map((id, i) => row(id, i)), error: null })).client));
    const receipt = await svc.send({ actorUserId: 5, pathVerseId: 41, request: request(list) });
    expect(receipt.attachments.map((a) => [a.ordinal, a.stageId])).toEqual(list.map((id, i) => [i, id]));
    expect(hooks[0].attachments).toHaveLength(3);
    expect(hooks[0].admissionHeld).toBe(true);
  });

  test("SR-C00-01 through the service: one file left in slot 1 sends; a failed slot read is a typed 503 with nothing written", async () => {
    const [left] = ids(2).slice(1);
    const ok = rpcDouble(() => ({ data: [row(left, 0)], error: null }), { slots: { [left]: 1 } });
    const receipt = await service(makeReliableSendModel(ok.client)).svc.send({ actorUserId: 5, pathVerseId: 41, request: request([left]) });
    expect(receipt.attachments.map((a) => a.stageId)).toEqual([left]);
    expect(ok.calls.map((c) => c.name)).toEqual(["apply_channel_hub_message_send_v2"]);
    const failing = rpcDouble(() => ({ data: [row(left, 0)], error: null }), { slotError: { code: "57014" } });
    await expect(service(makeReliableSendModel(failing.client)).svc.send({ actorUserId: 5, pathVerseId: 41, request: request([left]) }))
      .rejects.toMatchObject({ code: CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.TEMPORARY_FAILURE, httpStatus: 503 });
    expect(failing.calls).toEqual([]);
  });

  test("v2 absent → 503 CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE", async () => {
    const { svc } = service(makeReliableSendModel(rpcDouble(() => ({ data: null, error: { code: "PGRST202" } })).client));
    await expect(svc.send({ actorUserId: 5, pathVerseId: 41, request: request(ids(2)) }))
      .rejects.toMatchObject({ code: CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.MULTI_ATTACHMENT_UNAVAILABLE, httpStatus: 503 });
  });
});

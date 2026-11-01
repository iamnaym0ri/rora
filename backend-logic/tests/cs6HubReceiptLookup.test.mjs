// PLATFORM-SWEEP release 2.2, CS6-HUB-RELEASE-RECEIPT (android #1603): the read-only canonical receipt of a
// Channel Hub reliable send (verseArch/channelHub/send/sendReceiptLookup.js). The contract's examples are
// what this code produces for each scenario (docs/reports/platform-sweep-2026-10/server/contracts/
// cs6-hub-receipt-contract.json); UPDATE_CONTRACT_FIXTURES=1 rewrites them from the code.
import fs from "node:fs";
import { describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const {
  CHANNEL_HUB_RECEIPT_LOOKUP_CONTRACT,
  CHANNEL_HUB_RECEIPT_STATE,
  ChannelHubReceiptLookupError,
  createChannelHubReceiptLookup,
} = await import("../verseArch/channelHub/send/sendReceiptLookup.js");
const { channelHubReliableSendReceiptSchema } = await import("../verseArch/channelHub/contracts/sendIdempotencySchemas.js");
const { ChannelHubChatAuthorityError } = await import("../verseArch/services/channelHubChatAuthority.js");
const { createReceiptLookupHandler } = await import("../verseArch/channelHub/send/reliableSendHandler.js");

const CONTRACT_URL = new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-hub-receipt-contract.json", import.meta.url);
const contract = JSON.parse(fs.readFileSync(CONTRACT_URL, "utf8"));

const USER = 30, OTHER = 28, VERSE = 293, ROOM = 11, CHANNEL = 12, PERSONA = 501;
const ACTION = "6f1c2b9e-4d3a-4f6b-9c1e-2a7d5b8e0f13";
const MESSAGE = "9b0e4c71-2f5a-4e8d-b3c6-1d7a9f2e5c40";
const CREATED = "2026-10-31T21:15:04.512Z";

const receiptRow = (over = {}) => ({ actor_user_id: USER, verse_id: VERSE, action_id: ACTION, room_id: ROOM, channel_id: CHANNEL,
  sender_subaccount_id: PERSONA, message_id: MESSAGE, created_at: CREATED, request_fingerprint: "a".repeat(64), ...over });
// Review R4 (migration 25): what deleting the message leaves behind its receipt (no message id, no content).
const tombstoneRow = (over = {}) => ({ actor_user_id: USER, verse_id: VERSE, action_id: ACTION, room_id: ROOM, channel_id: CHANNEL,
  sender_subaccount_id: PERSONA, receipt_created_at: CREATED, deleted_at: "2026-10-31T21:20:00.000Z", ...over });
const heldRow = (state, over = {}) => ({ id: "4e2a9c10-7b3d-4f51-8e6a-0c9d2b7f1a35", user_id: USER, surface: "verse_chat", state,
  operation_scope: `channel_hub:${VERSE}`, operation_key: ACTION, target_context: { verseId: String(VERSE), roomId: String(ROOM), channelId: String(CHANNEL) },
  release_in_doubt_at: null, decision_detail: null, ...over });
const attachmentRows = [
  { id: "c1d2e3f4-0a1b-4c2d-8e3f-405162738495", message_id: MESSAGE, stage_id: "d1e2f3a4-1b2c-4d3e-9f40-516273849506", ordinal: 1,
    display_name: "square.png", media_class: "image", mime_type: "image/png", size_bytes: 2048 },
  { id: "b1c2d3e4-9f0a-4b1c-8d2e-3f4051627384", message_id: MESSAGE, stage_id: "e1f2a3b4-2c3d-4e4f-a051-627384950617", ordinal: 0,
    display_name: "notes.pdf", media_class: "document", mime_type: "application/pdf", size_bytes: 4096 },
];

const readAuthority = (over = {}) => ({ senderSubaccount: null, membership: { verse_id: VERSE, user_id: USER, subaccount_id: PERSONA, role: "owner" }, ...over });

function harness(seed = {}, { failures = {}, authority, recipe = "channel_hub", onFrom } = {}) {
  const mem = createMemoryTables({ channel_hub_send_receipts: [], channel_hub_send_receipt_tombstones: [], channel_hub_message_attachments: [], held_texts: [], ...seed }, { failures });
  // What the real chat authority returns for action "read" (release 2.2.1, live smoke S4): no senderSubaccount (it is
  // resolved only for write, presence and access_request); the persona is on the validated active membership.
  const resolveAuthority = vi.fn(authority || (async () => readAuthority()));
  const db = () => ({ from: (name) => { onFrom?.(name, mem); return mem.client.from(name); } });
  const lookup = createChannelHubReceiptLookup({
    resolveAuthority,
    getActiveRecipeInstance: async () => ({ id: 7, status: "active", recipe_key: recipe }),
    db,
  });
  const ask = (over = {}) => lookup({ actorUserId: USER, pathVerseId: String(VERSE), actionKey: ACTION, roomId: String(ROOM), channelId: String(CHANNEL), ...over });
  return { mem, ask, resolveAuthority };
}

async function refusal(promise) {
  try { await promise; } catch (error) { return { status: error.httpStatus, code: error.code }; }
  return null;
}

// Each scenario of the contract, in order: name -> the answer the code gives.
async function scenarios() {
  const out = {};
  out.committedAfterRelease = await harness({ channel_hub_send_receipts: [receiptRow()], held_texts: [heldRow("released")] }).ask();
  out.committedWithAttachments = await harness({ channel_hub_send_receipts: [receiptRow()], channel_hub_message_attachments: attachmentRows }).ask();
  out.releaseRacedOrdinarySend = await harness({ channel_hub_send_receipts: [receiptRow()], held_texts: [heldRow("released", { decision_detail: "operation_committed" })] }).ask();
  out.releaseCommittedBetweenReads = await harness({ held_texts: [heldRow("released")] }, {
    onFrom: (name, mem) => { if (name === "held_texts" && !mem.tables.channel_hub_send_receipts.length) mem.tables.channel_hub_send_receipts.push(receiptRow()); },
  }).ask();
  out.held = await harness({ held_texts: [heldRow("held")] }).ask();
  out.releaseInDoubt = await harness({ held_texts: [heldRow("releasing", { release_in_doubt_at: "2026-10-31T21:15:00.000Z" })] }).ask();
  out.committedUnavailable = await harness({ held_texts: [heldRow("released")] }).ask();
  out.cancelled = await harness({ held_texts: [heldRow("withdrawn")] }).ask();
  out.refused = await harness({ held_texts: [heldRow("refused")] }).ask();
  out.releaseFailed = await harness({ held_texts: [heldRow("release_failed", { decision_detail: "CHAT_TARGET_UNAVAILABLE" })] }).ask();
  out.expired = await harness({ held_texts: [heldRow("expired")] }).ask();
  out.unknown = await harness({ held_texts: [heldRow("unresolved")] }).ask();
  out.notReceived = await harness().ask();
  out.committedThenDeleted = await harness({ channel_hub_send_receipt_tombstones: [tombstoneRow()] }).ask();
  out.committedThenDeletedOtherRoom = await refusal(harness({ channel_hub_send_receipt_tombstones: [tombstoneRow({ room_id: ROOM + 1 })] }).ask());
  out.tombstoneReadFailed = await refusal(harness({}, { failures: { "channel_hub_send_receipt_tombstones:select": { code: "42P01", message: "relation does not exist" } } }).ask());
  out.otherAccountsAction = await harness({ channel_hub_send_receipts: [receiptRow({ actor_user_id: OTHER })], held_texts: [heldRow("held", { user_id: OTHER })] }).ask();
  out.wrongRoom = await refusal(harness({ channel_hub_send_receipts: [receiptRow({ room_id: ROOM + 1 })] }).ask());
  out.wrongChannelHeld = await refusal(harness({ held_texts: [heldRow("held", { target_context: { verseId: String(VERSE), roomId: String(ROOM), channelId: String(CHANNEL + 5) } })] }).ask());
  out.otherPersona = await refusal(harness({ channel_hub_send_receipts: [receiptRow({ sender_subaccount_id: PERSONA + 1 })] }).ask());
  out.invalidActionKey = await refusal(harness().ask({ actionKey: "not-a-uuid" }));
  out.missingTarget = await refusal(harness().ask({ channelId: undefined }));
  out.notChannelHub = await refusal(harness({}, { recipe: "reader" }).ask());
  out.accessLost = await refusal(harness({}, { authority: async () => { throw new ChannelHubChatAuthorityError("CHAT_ACCESS_DENIED", 403, "Chat access denied"); } }).ask());
  out.receiptReadFailed = await refusal(harness({}, { failures: { "channel_hub_send_receipts:select": { code: "57014", message: "statement timeout" } } }).ask());
  out.heldReadFailed = await refusal(harness({}, { failures: { "held_texts:select": { code: "57014", message: "statement timeout" } } }).ask());
  return out;
}

describe("review R4: a committed-then-deleted send is never 'safe to resend'", () => {
  test("the lost response -> deletion -> status sequence: committed, then committed_unavailable (no replay allowed)", async () => {
    const { mem, ask } = harness({ channel_hub_send_receipts: [receiptRow()] });
    expect((await ask())).toMatchObject({ state: "committed", exactReplayAllowed: false });
    const [gone] = mem.tables.channel_hub_send_receipts.splice(0, 1); // the deletion (migration 25 writes the tombstone)
    mem.tables.channel_hub_send_receipt_tombstones.push(tombstoneRow({ receipt_created_at: gone.created_at }));
    const after = await ask();
    expect(after).toMatchObject({ state: "committed_unavailable", reason: "message_deleted", exactReplayAllowed: false });
    expect(after).not.toHaveProperty("receipt");
  });

  test("review R4 round 2, the rollout: a send committed and deleted BEFORE migration 25 (no tombstone) is unknown, never safe to resend", async () => {
    const { mem, ask } = harness({ channel_hub_send_receipts: [receiptRow()] });
    expect(await ask()).toMatchObject({ state: "committed" });
    mem.tables.channel_hub_send_receipts.splice(0, 1); // deleted before the migration: no tombstone is written
    const after = await ask();
    expect(after).toMatchObject({ state: "unknown", reason: "unproven_absence", exactReplayAllowed: false });
    // a contract-following recovery replays only when exactReplayAllowed: nothing is sent
    const recovery = after.exactReplayAllowed ? "replayed" : "kept";
    expect(recovery).toBe("kept");
  });

  test("control: a genuinely new action the server never saw is unknown too (absence is never proof); unreadable tables are 503", async () => {
    expect(await harness().ask()).toMatchObject({ state: "unknown", reason: "unproven_absence", exactReplayAllowed: false });
    expect(await refusal(harness({}, { failures: { "channel_hub_send_receipt_tombstones:select": { code: "57014", message: "timeout" } } }).ask()))
      .toMatchObject({ status: 503 });
    for (const answer of Object.values(await scenarios())) {
      if (answer && typeof answer === "object" && "exactReplayAllowed" in answer) expect(answer.exactReplayAllowed).toBe(false);
    }
  });

  test("the send path maps the database's refusal of a replay after deletion (R4A04) to a definite 410, never a retry", async () => {
    const { RELIABLE_SEND_DB_CODE } = await import("../verseArch/channelHub/send/reliableSendDbCodes.js");
    const { CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE } = await import("../verseArch/channelHub/contracts/sendIdempotencySchemas.js");
    expect(RELIABLE_SEND_DB_CODE.COMMITTED_UNAVAILABLE).toBe("R4A04");
    const src = fs.readFileSync(new URL("../verseArch/channelHub/send/reliableSendService.js", import.meta.url), "utf8");
    expect(src).toMatch(/error\?\.code === RELIABLE_SEND_DB_CODE\.COMMITTED_UNAVAILABLE\) \{\s*return new ReliableSendError\(\s*CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE\.COMMITTED_UNAVAILABLE,\s*410,/);
    expect(CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.COMMITTED_UNAVAILABLE).toBe("CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE");
  });
});

describe("CS6-HUB-RELEASE-RECEIPT lookup", () => {
  test("the contract's examples are exactly what the code answers (UPDATE_CONTRACT_FIXTURES=1 rewrites them)", async () => {
    const produced = await scenarios();
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") {
      const next = { ...contract, examples: Object.fromEntries(Object.entries(produced).map(([k, v]) => [k, { response: v }])) };
      fs.writeFileSync(CONTRACT_URL, `${JSON.stringify(next, null, 2)}\n`);
      return;
    }
    expect(contract.version).toBe(CHANNEL_HUB_RECEIPT_LOOKUP_CONTRACT);
    expect(Object.keys(contract.examples)).toEqual(Object.keys(produced));
    for (const [name, value] of Object.entries(produced)) expect(contract.examples[name].response, name).toEqual(value);
  });

  test("a committed answer carries the canonical reliable-send receipt (same schema as a POST replay), attachments in message order", async () => {
    const { ask } = harness({ channel_hub_send_receipts: [receiptRow()], channel_hub_message_attachments: attachmentRows });
    const body = await ask();
    expect(body.state).toBe(CHANNEL_HUB_RECEIPT_STATE.COMMITTED);
    expect(channelHubReliableSendReceiptSchema.parse(body.receipt)).toEqual(body.receipt);
    expect(body.receipt).toMatchObject({ messageId: MESSAGE, createdAt: CREATED, status: "duplicate", replayed: true, retryable: false,
      target: { verseId: VERSE, roomId: ROOM, channelId: CHANNEL } });
    expect(body.receipt.attachments.map((a) => a.ordinal)).toEqual([0, 1]);
    expect(body.exactReplayAllowed).toBe(false);
  });

  test("only not_received allows an exact replay; every other state forbids sending", async () => {
    const produced = await scenarios();
    for (const [name, value] of Object.entries(produced)) {
      if (!value || !value.state) continue;
      expect(value.exactReplayAllowed, name).toBe(value.state === CHANNEL_HUB_RECEIPT_STATE.NOT_RECEIVED);
    }
  });

  test("the lookup never writes: no insert, update, upsert or delete in any scenario", async () => {
    const writes = [];
    const { ask } = harness({ channel_hub_send_receipts: [receiptRow()], held_texts: [heldRow("released")] }, { onFrom: (name, mem) => writes.push(mem.writes) });
    await ask();
    expect(writes.flat()).toEqual([]);
  });

  test("the target and persona are re-checked through the read authority; another account's action is invisible", async () => {
    const { ask, resolveAuthority } = harness({ channel_hub_send_receipts: [receiptRow({ actor_user_id: OTHER })] });
    const body = await ask();
    expect(body).toMatchObject({ state: CHANNEL_HUB_RECEIPT_STATE.UNKNOWN, reason: "unproven_absence", exactReplayAllowed: false });
    expect(resolveAuthority).toHaveBeenCalledWith({ requestVerseId: VERSE, actorUserId: USER, roomId: ROOM, channelId: CHANNEL, action: "read", requireChannel: true });
  });

  test("release 2.2.1 (live S4): the persona is the read authority's membership; a read never carries senderSubaccount; no persona fails closed", async () => {
    // The live defect: with the real read authority (senderSubaccount null) every receipt and tombstone was 409.
    const committed = await harness({ channel_hub_send_receipts: [receiptRow()] }).ask();
    expect(committed.state).toBe(CHANNEL_HUB_RECEIPT_STATE.COMMITTED);
    const deleted = await harness({ channel_hub_send_receipt_tombstones: [tombstoneRow()] }).ask();
    expect(deleted).toMatchObject({ state: CHANNEL_HUB_RECEIPT_STATE.COMMITTED_UNAVAILABLE, reason: "message_deleted", exactReplayAllowed: false });
    // A write-shaped authority still works (senderSubaccount wins when present).
    const writeShaped = await harness({ channel_hub_send_receipts: [receiptRow()] }, { authority: async () => ({ senderSubaccount: { id: PERSONA } }) }).ask();
    expect(writeShaped.state).toBe(CHANNEL_HUB_RECEIPT_STATE.COMMITTED);
    // No persona at all: refused, for a receipt and for a tombstone (never committed, never committed_unavailable).
    const noPersona = { authority: async () => readAuthority({ membership: { verse_id: VERSE, user_id: USER, subaccount_id: null } }) };
    expect(await refusal(harness({ channel_hub_send_receipts: [receiptRow()] }, noPersona).ask())).toEqual({ status: 409, code: "CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH" });
    expect(await refusal(harness({ channel_hub_send_receipt_tombstones: [tombstoneRow()] }, noPersona).ask())).toEqual({ status: 409, code: "CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH" });
    // A different current persona: refused for a tombstone too.
    expect(await refusal(harness({ channel_hub_send_receipt_tombstones: [tombstoneRow({ sender_subaccount_id: PERSONA + 1 })] }).ask())).toEqual({ status: 409, code: "CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH" });
  });

  test("errors are typed: 400 invalid, 409 target or persona mismatch, 404 not a Channel Hub, 503 when a read fails", async () => {
    const p = await scenarios();
    expect(p.invalidActionKey).toEqual({ status: 400, code: "CHANNEL_HUB_RECEIPT_INVALID" });
    expect(p.missingTarget).toEqual({ status: 400, code: "CHANNEL_HUB_RECEIPT_INVALID" });
    expect(p.wrongRoom).toEqual({ status: 409, code: "CHANNEL_HUB_RECEIPT_TARGET_MISMATCH" });
    expect(p.wrongChannelHeld).toEqual({ status: 409, code: "CHANNEL_HUB_RECEIPT_TARGET_MISMATCH" });
    expect(p.otherPersona).toEqual({ status: 409, code: "CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH" });
    expect(p.notChannelHub).toEqual({ status: 404, code: "CHAT_TARGET_UNAVAILABLE" });
    expect(p.accessLost).toEqual({ status: 403, code: "CHAT_ACCESS_DENIED" });
    expect(p.receiptReadFailed).toEqual({ status: 503, code: "CHANNEL_HUB_RECEIPT_TEMPORARY_FAILURE" });
    expect(p.heldReadFailed).toEqual({ status: 503, code: "CHANNEL_HUB_RECEIPT_TEMPORARY_FAILURE" });
  });

  test("the handler answers no-store JSON, maps typed errors and hides unexpected ones as 503", async () => {
    const res = () => { const r = { headers: {}, statusCode: 0, body: null }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.status = (s) => { r.statusCode = s; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
    const req = { user: { id: USER }, params: { id: String(VERSE), actionKey: ACTION }, query: { roomId: String(ROOM), channelId: String(CHANNEL) } };
    const ok = res();
    await createReceiptLookupHandler({ lookup: async (args) => ({ state: "not_received", args }) })(req, ok);
    expect(ok.statusCode).toBe(200);
    expect(ok.headers["Cache-Control"]).toBe("no-store");
    expect(ok.body.args).toEqual({ actorUserId: USER, pathVerseId: String(VERSE), actionKey: ACTION, roomId: String(ROOM), channelId: String(CHANNEL) });
    const typed = res();
    await createReceiptLookupHandler({ lookup: async () => { throw new ChannelHubReceiptLookupError("CHANNEL_HUB_RECEIPT_TARGET_MISMATCH", 409, "x"); } })(req, typed);
    expect([typed.statusCode, typed.body.code]).toEqual([409, "CHANNEL_HUB_RECEIPT_TARGET_MISMATCH"]);
    const boom = res();
    await createReceiptLookupHandler({ lookup: async () => { throw new Error("db down"); } })(req, boom);
    expect([boom.statusCode, boom.body.code]).toEqual([503, "CHANNEL_HUB_RECEIPT_TEMPORARY_FAILURE"]);
    const anon = res();
    await createReceiptLookupHandler({ lookup: async () => ({}) })({ ...req, user: null }, anon);
    expect(anon.statusCode).toBe(401);
  });

  test("the route is a GET behind requireAuth and its own rate limit, mounted on the verses router", async () => {
    const src = fs.readFileSync(new URL("../verseArch/channelHub/send/reliableSendRoutes.js", import.meta.url), "utf8");
    expect(src).toMatch(/CHANNEL_HUB_SEND_RECEIPT_ROUTE = "\/:id\/channel-hub\/messages\/send-receipts\/:actionKey"/);
    expect(src).toMatch(/router\.get\(\s*CHANNEL_HUB_SEND_RECEIPT_ROUTE,\s*requireAuth,\s*receiptLookupRateLimit,\s*attachVerseRuntimeContext,\s*lookupReliableChannelHubReceipt,\s*\)/);
    expect(src).not.toMatch(/router\.get\([^)]*screenTextBeforeWrite/);
    const { default: router } = await import("../verseArch/channelHub/send/reliableSendRoutes.js");
    const layer = router.stack.find((l) => l.route?.path === "/:id/channel-hub/messages/send-receipts/:actionKey");
    expect(layer?.route?.methods).toEqual({ get: true });
  });
});

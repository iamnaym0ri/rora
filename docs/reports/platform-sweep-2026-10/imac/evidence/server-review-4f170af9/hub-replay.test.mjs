// PLATFORM-SWEEP release 2.2, CS6-HUB-RELEASE-RECEIPT (android #1603): the read-only canonical receipt of a
// Channel Hub reliable send (verseArch/channelHub/send/sendReceiptLookup.js). The contract's examples are
// what this code produces for each scenario (docs/reports/platform-sweep-2026-10/server/contracts/
// cs6-hub-receipt-contract.json); UPDATE_CONTRACT_FIXTURES=1 rewrites them from the code.
import fs from "node:fs";
import { describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const { createMemoryTables } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/tests/helpers/memoryTables.mjs");
const {
  CHANNEL_HUB_RECEIPT_LOOKUP_CONTRACT,
  CHANNEL_HUB_RECEIPT_STATE,
  ChannelHubReceiptLookupError,
  createChannelHubReceiptLookup,
} = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/channelHub/send/sendReceiptLookup.js");
const { channelHubReliableSendReceiptSchema } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/channelHub/contracts/sendIdempotencySchemas.js");
const { ChannelHubChatAuthorityError } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/services/channelHubChatAuthority.js");
const { createReceiptLookupHandler } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/channelHub/send/reliableSendHandler.js");

const CONTRACT_URL = new URL("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/docs/reports/platform-sweep-2026-10/server/contracts/cs6-hub-receipt-contract.json", import.meta.url);
const contract = JSON.parse(fs.readFileSync(CONTRACT_URL, "utf8"));

const USER = 30, OTHER = 28, VERSE = 293, ROOM = 11, CHANNEL = 12, PERSONA = 501;
const ACTION = "6f1c2b9e-4d3a-4f6b-9c1e-2a7d5b8e0f13";
const MESSAGE = "9b0e4c71-2f5a-4e8d-b3c6-1d7a9f2e5c40";
const CREATED = "2026-10-31T21:15:04.512Z";

const receiptRow = (over = {}) => ({ actor_user_id: USER, verse_id: VERSE, action_id: ACTION, room_id: ROOM, channel_id: CHANNEL,
  sender_subaccount_id: PERSONA, message_id: MESSAGE, created_at: CREATED, request_fingerprint: "a".repeat(64), ...over });
const heldRow = (state, over = {}) => ({ id: "4e2a9c10-7b3d-4f51-8e6a-0c9d2b7f1a35", user_id: USER, surface: "verse_chat", state,
  operation_scope: `channel_hub:${VERSE}`, operation_key: ACTION, target_context: { verseId: String(VERSE), roomId: String(ROOM), channelId: String(CHANNEL) },
  release_in_doubt_at: null, decision_detail: null, ...over });
const attachmentRows = [
  { id: "c1d2e3f4-0a1b-4c2d-8e3f-405162738495", message_id: MESSAGE, stage_id: "d1e2f3a4-1b2c-4d3e-9f40-516273849506", ordinal: 1,
    display_name: "square.png", media_class: "image", mime_type: "image/png", size_bytes: 2048 },
  { id: "b1c2d3e4-9f0a-4b1c-8d2e-3f4051627384", message_id: MESSAGE, stage_id: "e1f2a3b4-2c3d-4e4f-a051-627384950617", ordinal: 0,
    display_name: "notes.pdf", media_class: "document", mime_type: "application/pdf", size_bytes: 4096 },
];

function harness(seed = {}, { failures = {}, authority, recipe = "channel_hub", onFrom } = {}) {
  const mem = createMemoryTables({ channel_hub_send_receipts: [], channel_hub_message_attachments: [], held_texts: [], ...seed }, { failures });
  const resolveAuthority = vi.fn(authority || (async () => ({ senderSubaccount: { id: PERSONA } })));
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


test("REGRESSION: deleted receipt plus migration25 tombstone cannot authorize resend", async () => {
 const h=harness({channel_hub_send_receipts:[receiptRow()]});
 expect((await h.ask()).state).toBe("committed");
 // Exact deletion effect of protected_conversation_mutation_v1: receipts are deleted with the message.
 h.mem.tables.channel_hub_send_receipts.length=0;
 h.mem.tables.channel_hub_send_receipt_tombstones=[{...receiptRow(), deleted_at:CREATED}];
 const result=await h.ask();
 expect(result.state).toBe("committed_unavailable");
 expect(result.exactReplayAllowed).toBe(false);
});

test("REGRESSION R4 rollout: absence after a pre-migration deletion is unknown and never safe to replay", async () => {
 const h=harness({channel_hub_send_receipts:[receiptRow()]});
 expect((await h.ask()).state).toBe("committed");
 // This is the proven pgproof pre-migration-delete -> migration25 state, not a failed DB read.
 h.mem.tables.channel_hub_send_receipts.length=0;
 h.mem.tables.channel_hub_send_receipt_tombstones=[];
 const result=await h.ask();
 expect(result.state).toBe("unknown");
 expect(result.reason).toBe("unproven_absence");
 expect(result.exactReplayAllowed).toBe(false);
 fs.writeFileSync(new URL('./hub-rollout-result.json',import.meta.url),JSON.stringify({source:"4f170af9",scenario:"commit -> lost response -> delete before migration25 -> apply25 -> status",result},null,2)+'\n');
});

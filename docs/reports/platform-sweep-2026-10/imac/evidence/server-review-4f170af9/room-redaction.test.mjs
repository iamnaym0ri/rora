// PLATFORM-SWEEP release 2.2, CS6-ROOM-RETRY (contract cs6-room-retry; migration 22): the API layer of the
// keyed native room send, through the REAL verseService handlers over in-memory tables (the database rules
// themselves are proven on postgres by tests/verseChatOperations.pgproof.mjs). The contract's examples are what
// these handlers answer; UPDATE_CONTRACT_FIXTURES=1 rewrites them.
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial } from "/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/shared/protectedData.js";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const MESSAGE = "9b0e4c71-2f5a-4e8d-b3c6-1d7a9f2e5c40";
const ORIGINAL = "2c4e6a80-1b3d-4f57-9a1c-3e5f7a9b1d2f";
const KEY = "6f1c2b9e-4d3a-4f6b-9c1e-2a7d5b8e0f13";
const NOW = Date.parse("2026-11-01T10:00:00.000Z");
const mocks = vi.hoisted(() => ({ memory: null, writes: [], writeError: null, afterWrite: null, messages: new Map() }));

vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/verseModel.js", () => ({
  sendRoomMessage: vi.fn(async (args) => {
    mocks.writes.push(args);
    if (mocks.writeError) { const e = mocks.writeError; mocks.afterWrite?.(); throw e; }
    const row = { id: MESSAGE, verse_type: args.verseType, channel_key: args.channelKey, room_id: null, channel_id: null,
      sender_subaccount_id: args.senderSubAccId, content: args.content, reply_to_message_id: args.replyToId, created_at: "2026-11-01T10:00:00.000Z" };
    mocks.messages.set(MESSAGE, row);
    return row;
  }),
  getVerseChatMessageForMutation: vi.fn(async ({ messageId }) => mocks.messages.get(messageId) || null),
}));
vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/shared/verseContentSubstrate.js", () => ({
  fetchSubAccountUserForRequest: vi.fn(async () => ({ id: 501, user_id: 30, acc_settings: {} })),
  fetchSelfVerseFeedPool: vi.fn(), verseIsPredefined: vi.fn(), fetchAuthorizedSelfVersePost: vi.fn(), resolveSelfVersePostVerseId: vi.fn(),
}));
vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/moderationArch/moderationHooks.js", () => ({
  moderateVerseChatMessage: vi.fn(async () => ({})), moderateVerseDm: vi.fn(), moderateVerseIdentityField: vi.fn(),
  invalidateVerseInternalModerationCache: vi.fn(), filterVerseDmMessages: vi.fn(async (x) => x), filterVerseChatMessages: vi.fn(async (x, userId) => (await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/moderationArch/moderation/readFilter.js")).filterContentList(x, {subjectType:"verse_chat_message",viewerUserId:userId})),
  filterComments: vi.fn(async (x) => x), filterSinglePost: vi.fn(async (x) => x), moderateComment: vi.fn(), moderateVerseProfile: vi.fn(async () => ({})),
}));

const { createMemoryTables } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/tests/helpers/memoryTables.mjs");
const service = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/verseService.js");
const op = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/verseArch/chat/roomOperation.js");
const gate = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/middlewares/textScreeningGate.js");
const CONTRACT_URL = new URL("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/docs/reports/platform-sweep-2026-10/server/contracts/cs6-room-retry-contract.json", import.meta.url);
const contract = JSON.parse(fs.readFileSync(CONTRACT_URL, "utf8"));

let cancelAnswer = null;
function freshTables(seed = {}) {
  mocks.messages = new Map(); mocks.writeError = null; mocks.afterWrite = null; mocks.writes = [];
  mocks.memory = createMemoryTables({ verse_chat_operation_receipts: [], verse_chat_operation_tombstones: [], media_admissions: [], held_texts: [], ...seed }, {
    rpc: { cancel_verse_chat_operation_v1: async () => { if (cancelAnswer instanceof Error) throw cancelAnswer; return [cancelAnswer]; } },
  });
}
function response() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.status = (code) => { res.statusCode = code; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.setHeader = res.set;
  res.json = (payload) => { res.body = payload; return res; };
  return res;
}
const request = ({ key = KEY, body = {}, files = [] } = {}) => {
  const headers = key ? { "idempotency-key": key } : {};
  return { verseCtx: { userId: 30, verseType: "anime", verseId: null }, user: { id: 30 },
    body: { verseType: "anime", channelKey: "general", content: "[sweep-test] hello", ...body }, files, headers,
    get(name) { return headers[String(name).toLowerCase()]; }, query: {}, params: {} };
};
async function send(args) { const res = response(); await service.sendChatMessage(request(args), res); return res; }
async function status(id = KEY) { const res = response(); await service.getRoomOperationStatus({ user: { id: 30 }, params: { operationId: id } }, res); return res; }
async function cancel(id = KEY) { const res = response(); await service.cancelRoomOperationRequest({ user: { id: 30 }, params: { operationId: id } }, res); return res; }
const view = (res) => ({ status: res.statusCode, body: res.body && JSON.parse(JSON.stringify(res.body, (k, v) => (k === "traceId" ? undefined : v))) });
async function receiptFor(args = {}, { createdAt = new Date(NOW).toISOString(), replaces = null } = {}) {
  const operation = await op.requestRoomOperation(request(args), 30);
  return { user_id: 30, operation_id: operation.id, request_hash: operation.requestHash, message_id: MESSAGE, replaces_message_id: replaces, created_at: createdAt };
}

beforeEach(() => {
  mocks.writes = []; mocks.writeError = null; mocks.afterWrite = null; mocks.messages = new Map(); cancelAnswer = null;
  freshTables();
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW);
});



vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/moderationArch/moderation/repository.js", () => ({
 getSubjectModerationMap: vi.fn(async () => new Map([[MESSAGE,{subject_type:"verse_chat_message",subject_id:MESSAGE,owner_user_id:30,visibility_state:"removed",decision_state:"actioned",reason_codes:["spam"],metadata:{}}]])),
 getUserReportedSubjectIds: vi.fn(async () => new Set()),
}));
vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/roraArch/services/contactBoundary.js",()=>({filterContactContent:vi.fn(async x=>x)}));
vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/roraArch/models/lifecycleVisibility.js",()=>({filterLifecycleContent:vi.fn(async x=>x)}));

test("REGRESSION R3: real moderation redaction survives status; empty result refuses", async () => {
 const raw={id:MESSAGE,verse_type:"anime",channel_key:"general",room_id:null,channel_id:null,sender_subaccount_id:501,content:"[sweep-test] removed content fixture",media:[{url:"https://fixture.invalid/removed.png"}]};
 mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor());
 mocks.messages.set(MESSAGE,raw);
 const real=await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/moderationArch/moderation/readFilter.js");
 const filtered=await real.filterContentList([raw],{subjectType:"verse_chat_message",viewerUserId:30});
 expect(filtered).toHaveLength(1);
 expect(filtered[0]._moderation.viewerVisibility).toBe("removed_notice");
 expect(filtered[0].content).not.toBe(raw.content);
 mocks.memory.tables.media_admissions.push({subject_type:"verse_chat_message",subject_id:MESSAGE,state:"checking",admitted_at:"2026-11-01T10:00:00.000Z"});
 const res=await status();
 expect(res.statusCode).toBe(200);
 expect(res.body.result.message.content).not.toBe(raw.content);
 expect(res.body.result.message._moderation?.viewerVisibility).toBe("removed_notice");
 expect(res.body.result.message._moderation.admission.state).toBe("checking");
 expect(res.body.result.message._moderation.review.stage).toBe("automated");
 fs.writeFileSync(new URL('./room-redaction-result.json',import.meta.url),JSON.stringify({source:"4f170af9",ordinaryRead:{count:filtered.length,visibility:filtered[0]._moderation.viewerVisibility,originalTextPresent:filtered[0].content===raw.content},status:{http:res.statusCode,originalTextPresent:res.body.result.message.content===raw.content,visibility:res.body.result.message._moderation?.viewerVisibility??null,admission:res.body.result.message._moderation.admission,review:res.body.result.message._moderation.review}},null,2)+'\n');
 // Control: the handler respects an empty filter result; the gap is specifically redacted nonempty rows.
 const hooks=await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic/moderationArch/moderationHooks.js");
 hooks.filterVerseChatMessages.mockResolvedValueOnce([]);
 const denied=await status();
 expect(denied.statusCode).toBe(410);
 expect(denied.body).toEqual({code:"operation_committed_unavailable",committed:true,operationId:KEY});
});

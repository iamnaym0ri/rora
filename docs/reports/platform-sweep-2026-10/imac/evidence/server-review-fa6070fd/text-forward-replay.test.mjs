// Reviewer reproductions; baseline mock harness from fa6070fd tests/msgMediaSafetySend.test.mjs. Assertions document current defects, not acceptance.
// Media safety (MSG) — API contract proofs for Main DM send, forward, edit,
// group avatar, operation status/cancel and Look Into send. Real services; the
// database, storage and moderation boundaries are module mocks.
// Run: REDIS_URL= npx vitest run tests/msgMediaSafetySend.test.mjs
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = {};
  state.reset = () => {
    Object.assign(state, {
      inserted: [], effects: [], uploads: [], mutations: [], dispatched: 0, pending: 0,
      receipt: null, tombstoned: false, cancel: { state: "cancelled" },
      uploadError: null, insertError: null, insertVisibleAt: undefined, admissionRow: null, dbInserts: [], dbDeletes: [], dmInsertError: null, touchError: null, activities: [], verseSettings: {},
      ownerView: (message) => message, slotAdmissions: [], filterSource: null,
      readPayload: null, readThreads: [], membershipAbsent: false,
      shareView: (rows) => rows,
      stagedResolutions: [], stagedError: null,
      dmBlockReadError: null,
    });
  };
  state.reset();
  return state;
});

vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/db.js", () => {
  // A generic chain: inserts are recorded and echoed back; reads answer [].
  const from = (table) => {
    let inserted = null;
    const chain = {
      select: () => chain, eq: () => chain, neq: () => chain, in: () => chain, limit: () => chain, order: () => chain, not: () => chain,
      insert: (row) => { inserted = row; h.dbInserts.push([table, row]); return chain; },
      delete: () => { h.dbDeletes.push(table); return chain; },
      single: () => chain, maybeSingle: () => chain,
      then: (resolve, reject) => Promise.resolve({ data: inserted ? { ...inserted, created_at: "2026-10-06T10:00:00.000Z", visible_at: h.insertVisibleAt !== undefined ? h.insertVisibleAt : null } : [],
        count: 0, error: table === 'dm_members' ? h.dmBlockReadError : null }).then(resolve, reject),
    };
    return chain;
  };
  return { supabase: {
    storage: { from: () => ({ download: async () => ({ data: new Blob([Buffer.from("GIF89a")]), error: null }) }) },
    from,
    rpc: (name) => { h.effects.push(`rpc:${name}`); return { then: (resolve) => Promise.resolve({ data: null, error: null }).then(resolve) }; },
  } };
});
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/verseArch/verseModel.js", () => ({
  isSubAccMemberOfThread: async () => true,
  insertDmMessage: async () => { h.effects.push("insertDmMessage"); if (h.dmInsertError) throw h.dmInsertError; return { id: "dm-text", created_at: "c", visible_at: "c" }; },
  touchDmThread: async () => { h.effects.push("touchDmThread"); if (h.touchError) throw h.touchError; },
  getDmThreadMemberSubAccIds: async () => [500, 501],
  upsertDmMessageActivity: async (args) => { h.effects.push("activity"); h.activities.push(args); },
  getVerseSettingsForSubAccId: async ({ subAccId }) => h.verseSettings[subAccId] ?? null,
  fetchSubAccountUser: async () => ({ id: 500, profiledata: { displayName: "Ana" } }),
  fetchVerseById: async () => ({ verse_id: 9, slug: "s" }),
}));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/rateLimit.js", () => ({ rateLimit: () => (_req, _res, next) => next(), rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/mediaArch/mediaInvalidation.js", () => ({ requireMediaPurgeCheckpoint: vi.fn(), runMediaRemovalTask: vi.fn(), removeFencedMediaObject: vi.fn() }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/resourceStorage.js", async (importOriginal) => ({ ...(await importOriginal()), deleteResourceObject: vi.fn() }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/mainPostAccess.js", () => ({ refreshSharedPostMessages: async (rows, viewer) => h.shareView(rows, viewer), sharedPostId: () => null, accessiblePostReference: async () => true }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/contracts/directMessagePolicy.js", () => ({ checkDirectMessagePolicy: async () => ({ allowed: true }) }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/models/identityModel.js", () => ({ findUserByIdentifier: async () => null }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/models/socialModel.js", () => ({ myFriends: async () => [{ friend_id: 30 }] }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/models/verseHubModel.js", () => ({ getUsersByIds: async () => [] }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/models/blockModel.js", () => ({
  isBlocked: async () => false, filterRestrictorsOf: async () => [], getBidirectionalBlockedIds: async () => [], getRestrictedUserIds: async () => [],
}));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/models/messageSignalModel.js", () => ({
  SIGNAL_SOURCES: { DIRECT: "direct", LOOK_INTO: "look_into" },
  directRecipients: async () => { h.effects.push("recipients"); return [30]; },
  lookIntoRecipients: async () => { h.effects.push("lookIntoRecipients"); return [40]; },
  signalUnread: async () => { h.effects.push("signalUnread"); return 1; },
  clearUnreadSignals: async () => 0,
}));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/moderationArch/moderationHooks.js", () => ({
  moderateMainDm: async () => { h.effects.push("moderateMainDm"); },
  moderateVerseDm: async () => { h.effects.push("moderateVerseDm"); },
  filterMainMessages: async (rows) => rows.map((row) => h.ownerView(row)).filter(Boolean),
  filterVerseDmMessages: async (rows) => rows,
}));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/mediaWorkerDispatch.js", () => ({ requestMediaWorkerDispatch: () => { h.dispatched += 1; } }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/mediaReleaseDrainer.js", () => ({ noteMediaAdmissionPending: () => { h.pending += 1; } }));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/models/mediaAdmissionModel.js", () => ({
  latestAdmission: async () => h.admissionRow,
  latestAdmissions: async () => new Map(),
  admitSlotMedia: async (args) => { h.slotAdmissions.push(args); return { state: args.admission.hold ? "awaiting_review" : "checking", admitted_at: "2026-10-06T10:00:00Z" }; },
}));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/mediaUpload.js", () => ({
  uploadToBucket: async ({ file, folder, ownerId }) => {
    h.uploads.push({ folder, ownerId, mime: file.mimetype });
    if (h.uploadError) throw h.uploadError;
    const n = h.uploads.length;
    return { publicUrl: `/media/owned/obj-${n}`, bucket: "rora-media", mediaId: `obj-${n}`, objectKey: `${folder}/k${n}`, sha256: String(n).repeat(64).slice(0, 64), mime: file.mimetype, bytes: file.buffer.length, mediaClass: file.mimetype.startsWith("video/") ? "video" : file.mimetype.startsWith("audio/") ? "audio" : "image" };
  },
}));
vi.mock('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/mainMessageAttachments.js', () => ({
  resolveMainMessageAttachments: async args => {
    h.stagedResolutions.push(args);
    if (h.stagedError) throw h.stagedError;
    return {
      attachments: args.attachments.map(item => ({ name: item.source.name, type: 'image/png', size: 20,
        url: `/media/owned/staged-${item.slot}`, storageProvider: 'supabase', storageBucket: 'rora-media', storageObjectKey: `main/messages/2/28/staged-${item.slot}` })),
      objects: args.attachments.map(item => ({ objectId: `staged-${item.slot}`, bucket: 'rora-media', objectKey: `main/messages/2/28/staged-${item.slot}`,
        mime: 'image/png', class: 'image', sha256: String(item.slot).repeat(64), bytes: 20 })),
    };
  },
}));
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/reliability/operationIdentity.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    requestOperation: async (req, userId, kind) => {
      const key = req.headers?.["idempotency-key"];
      return key ? { id: key, userId: Number(userId), kind, requestHash: "h", secret: "s", context: "c" } : null;
    },
    readOperationResult: async () => h.receipt,
    operationTombstoned: async () => h.tombstoned,
    cancelOperation: async () => h.cancel,
  };
});
vi.mock("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/models/messagingModel.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    visibleAtOf: real.visibleAtOf,
    getThreadForUser: async (userId, threadId) => h.membershipAbsent ? null : h.readPayload || ({ thread: { id: threadId, kind: Number(threadId) === 77 ? "group" : "dm", participants: [{ userId: 28 }, { userId: 30 }] }, messages: [] }),
    listThreadsForUser: async () => h.readThreads,
    getBackendMode: async () => "db",
    findOrCreateDirectThread: async () => ({ id: 2 }),
    findMessageForParticipant: async ({ messageId }) => (h.filterSource && String(messageId) === String(h.filterSource.id) ? h.filterSource
      : { id: Number(messageId), threadId: 2, senderId: 28, body: "x", meta: {}, attachments: [], createdAt: "2026-10-06T10:00:00Z", visibleAt: null }),
    addMessage: async (args) => {
      h.inserted.push(args);
      if (h.insertError) throw h.insertError;
      const created = "2026-10-06T10:00:00.000Z";
      return { id: 9001, thread_id: args.threadId, sender_id: args.senderUserId, body: args.body, meta: args.meta, attachments: args.meta.attachments || null, created_at: created,
        visible_at: h.insertVisibleAt !== undefined ? h.insertVisibleAt : (args.held ? null : created) };
    },
    markThreadRead: async () => ({ changed: false }),
    reopenAllSeats: async () => { h.effects.push("reopenAllSeats"); return 0; },
    mutateOwnedMessage: async (args) => { h.mutations.push(args); if (h.mutationError) throw h.mutationError; return { outcome: "updated", result: { id: args.messageId, body: "y", meta: {} } }; },
    getThreadRow: async (id) => ({ id, kind: "group", title: "G", meta: {} }),
    updateThread: async () => ({}),
    listSeats: async () => [{ user_id: 28, role: "owner" }, { user_id: 30, role: "member" }],
    getSeat: async (threadId, userId) => ({ user_id: userId, role: Number(userId) === 28 ? "owner" : "member" }),
    createThreadWithParticipants: async () => ({ id: 77, kind: "group" }),
  };
});

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
const caps = await import("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/schemaCapabilities.js");
const messaging = await import("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/services/messagingService.js");
const operations = await import("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/reliability/operationService.js");

const OP = "779e7900-0000-4000-8000-000000000001";
function req({ body = {}, files = [], key = OP, params = {}, query = {}, file = null } = {}) {
  const headers = key ? { "idempotency-key": key } : {};
  return { user: { id: 28 }, session: { user: { id: 28 } }, body, files, file, params, query, headers, get: (name) => headers[String(name).toLowerCase()] };
}
function res() {
  const out = { statusCode: 200, body: undefined, headers: {} };
  out.status = (code) => { out.statusCode = code; return out; };
  out.json = (body) => { out.body = body; return out; };
  out.set = (name, value) => { out.headers[name] = value; return out; };
  return out;
}
const png = { buffer: Buffer.from("png-bytes"), mimetype: "image/png", originalname: "a.png", size: 9 };
const mov = { buffer: Buffer.from("mov-bytes"), mimetype: "video/quicktime", originalname: "clip.mov", size: 9 };
const typed = async (code, extra = {}) => (await import("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/shared/mediaErrors.js")).mediaError(code, extra);

beforeEach(() => {
  h.reset();
  delete process.env.RORA_MEDIA_ADMISSION_MODE;
  caps.__setSchemaCapability(null);
  for (const key of Object.values(caps.CAPABILITY_KEYS)) caps.__setSchemaCapability(key, true);
});


import { readFileSync } from 'node:fs';
import { screenTextBeforeWrite } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/middlewares/textScreeningGate.js';
import { mainMessageForwardSchema } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/schemas/mainMessageMutationSchema.js';
import { screenText, compileTermList } from '../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/moderationArch/textSafety/textScreening.js';
const CANARY='zqxv-canary-refuse';
const sourceText=readFileSync(new URL('../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/roraArch/mainController.js',import.meta.url),'utf8');
function routeGate(path){
 const line=sourceText.split('\n').find(l=>l.startsWith('router.post("'+path+'"'));
 const m=line.match(/screenTextBeforeWrite\("([^"\n]+)", (\[[^\]]+\])\)/);
 expect(m).toBeTruthy(); return screenTextBeforeWrite(m[1],JSON.parse(m[2]));
}
it('REPRO 011-A: forward schema rejects text; real body gate passes; actual service copies the refused canary',async()=>{
 const body={sourceThreadId:2,messageId:504,targetUserId:30};
 expect(mainMessageForwardSchema.safeParse({...body,body:CANARY}).success).toBe(false);
 const parsed=mainMessageForwardSchema.parse(body);
 h.filterSource={id:504,threadId:2,senderId:30,body:CANARY,meta:{},attachments:[],createdAt:'c',visibleAt:'v'};
 h.ownerView=row=>({...row,_moderation:{viewerVisibility:'full'}});
 const q=req({key:null,body:parsed}),r=res();let nexted=false;
 routeGate('/messages/forward')(q,r,()=>{nexted=true;});
 expect(screenText(CANARY).decision).toBe('refuse');expect(nexted).toBe(true);
 await messaging.forwardMessage(q,r);
 expect(r.statusCode).toBe(201);expect(h.inserted).toHaveLength(1);expect(h.inserted[0].body).toBe(CANARY);expect(h.inserted[0].held).toBe(false);
});
it('REPRO 011-B: a previously committed same-id message is 201 in the service but new route gate reports 422',async()=>{
 h.receipt={id:9001,thread_id:2,threadId:2,senderId:28,body:CANARY,meta:{},createdAt:'2026-10-06T10:00:00Z',visibleAt:'v'};
 h.ownerView=row=>({...row,_moderation:{viewerVisibility:'full'}});
 const q=req({body:{threadId:2,text:CANARY}}),existing=res();
 await messaging.sendMessage(q,existing);
 expect(existing.statusCode).toBe(201);expect(existing.body.payload.id).toBe(9001);
 const gated=res();let nexted=false;routeGate('/messages/send')(q,gated,()=>{nexted=true;});
 expect(nexted).toBe(false);expect(gated.statusCode).toBe(422);expect(gated.body.code).toBe('content_refused');expect(h.inserted).toHaveLength(0);
});
it('REPRO 011-C: accepted no-id term is returned as plaintext in matched log field',()=>{
 const termList={terms:compileTermList([{terms:[{term:CANARY,tier:'refuse'}]}]),versions:['fixture']};
 expect(screenText(CANARY,{termList}).matched).toEqual([CANARY]);
});

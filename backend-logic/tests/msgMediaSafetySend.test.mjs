// Media safety (MSG) — API contract proofs for Main DM send, forward, edit,
// group avatar, operation status/cancel and Look Into send. Real services; the
// database, storage and moderation boundaries are module mocks.
// Run: REDIS_URL= npx vitest run tests/msgMediaSafetySend.test.mjs
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  // REFINEMENT List 01 S4: the GIPHY key is read when the proxy module loads; its value is never used here.
  process.env.GIPHY_API_KEY ||= "fixture-only";
  const state = {};
  state.reset = () => {
    Object.assign(state, {
      inserted: [], effects: [], uploads: [], mutations: [], dispatched: 0, pending: 0, wakes: 0, wakeError: null,
      persistedEnvelope: false, currentMessage: undefined, currentError: null, admissionError: null,
      dmCurrent: undefined, dmReadError: null, accessError: null, accessReads: [], verseOwnerView: row => row,
      receipt: null, tombstoned: false, cancel: { state: "cancelled" },
      uploadError: null, insertError: null, insertVisibleAt: undefined, admissionRow: null, dbInserts: [], dbDeletes: [], dmInsertError: null, touchError: null, activities: [], verseSettings: {},
      ownerView: (message) => message, slotAdmissions: [], filterSource: null,
      readPayload: null, readThreads: [], membershipAbsent: false,
      shareView: (rows) => rows,
      stagedResolutions: [], stagedError: null,
      dmBlockReadError: null, providerReads: [], providerError: null, providerFetches: [],
      // List 01 S4: GIPHY's by-id answer (the real resolver runs on it) and the Look Into text inserts.
      giphyItem: { id: 'fixture225', rating: 'g', images: {
        original: { url: 'https://media2.giphy.com/media/fixture225/giphy.gif', width: '480', height: '270' },
        fixed_width_downsampled: { url: 'https://media2.giphy.com/media/fixture225/200w_d.gif' } } },
      giphyError: null, dmTextInserts: [], knownContentCalls: 0,
    });
  };
  state.reset();
  return state;
});

vi.mock('../roraArch/services/gifProxyService.js', async importOriginal => {
  const real = await importOriginal();
  return {
    ...real,
    resolveConfiguredGif: async descriptor => {
      h.providerReads.push(descriptor);
      if (h.providerError) throw h.providerError;
      return { id: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif' };
    },
    // List 01 S4: the REAL resolver (rating, CDN allowlist, id match) over a fake GIPHY by-id answer.
    resolvePickerGifReference: async descriptor => {
      h.providerReads.push({ provider: descriptor.provider, providerId: descriptor.providerId });
      if (h.providerError) throw h.providerError;
      return real.resolvePickerGifReference(descriptor, { client: { get: async () => {
        if (h.giphyError) throw h.giphyError;
        return { data: { data: h.giphyItem } };
      } } });
    },
  };
});
vi.mock('../shared/publicAssetFetch.js', async importOriginal => ({
  ...(await importOriginal()),
  fetchPublicAsset: async url => {
    h.providerFetches.push(url);
    return new Response(Buffer.from('GIF89a'), { status: 200 });
  },
}));

vi.mock("../shared/db.js", () => {
  // A generic chain: inserts are recorded and echoed back; reads answer [].
  const from = (table) => {
    let inserted = null;
    const chain = {
      select: () => chain, eq: () => chain, neq: () => chain, in: () => chain, limit: () => chain, order: () => chain, not: () => chain,
      insert: (row) => { inserted = row; h.dbInserts.push([table, row]); return chain; },
      delete: () => { h.dbDeletes.push(table); return chain; },
      single: () => chain, maybeSingle: () => chain,
      then: (resolve, reject) => Promise.resolve({ data: !inserted && table === 'dm_messages' && h.dmCurrent !== undefined ? h.dmCurrent() : inserted ? { ...inserted, ...(h.persistedEnvelope && table === 'dm_messages' ? { media_admission: { ...inserted.media_admission, admissionId: 'admission-fixture' } } : {}), created_at: "2026-10-06T10:00:00.000Z", visible_at: h.insertVisibleAt !== undefined ? h.insertVisibleAt : null } : [],
        count: 0, error: table === 'dm_members' ? h.dmBlockReadError : table === 'dm_messages' && !inserted ? h.dmReadError : null }).then(resolve, reject),
    };
    return chain;
  };
  return { supabase: {
    storage: { from: () => ({ download: async () => ({ data: new Blob([Buffer.from("GIF89a")]), error: null }) }) },
    from,
    rpc: (name) => { h.effects.push(`rpc:${name}`); return { then: (resolve) => Promise.resolve({ data: null, error: null }).then(resolve) }; },
  } };
});
vi.mock("../verseArch/verseModel.js", () => ({
  isSubAccMemberOfThread: async () => true,
  insertDmMessage: async (args) => { h.effects.push("insertDmMessage"); h.dmTextInserts.push(args); if (h.dmInsertError) throw h.dmInsertError; return { id: "dm-text", created_at: "c", visible_at: "c" }; },
  touchDmThread: async () => { h.effects.push("touchDmThread"); if (h.touchError) throw h.touchError; },
  getDmThreadMemberSubAccIds: async () => [500, 501],
  upsertDmMessageActivity: async (args) => { h.effects.push("activity"); h.activities.push(args); },
  getVerseSettingsForSubAccId: async ({ subAccId }) => h.verseSettings[subAccId] ?? null,
  fetchSubAccountUser: async () => ({ id: 500, profiledata: { displayName: "Ana" } }),
  fetchVerseById: async () => ({ verse_id: 9, slug: "s" }),
}));
vi.mock('../roraArch/services/lookIntoMessageAccess.js', async importOriginal => ({
  ...(await importOriginal()),
  authorizeLookIntoMessageTarget: async args => {
    h.accessReads.push(args);
    if (h.accessError) throw h.accessError;
    return { ...args, subaccountId: 500 };
  },
}));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimit: () => (_req, _res, next) => next(), rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../mediaArch/mediaInvalidation.js", () => ({ requireMediaPurgeCheckpoint: vi.fn(), runMediaRemovalTask: vi.fn(), removeFencedMediaObject: vi.fn() }));
vi.mock("../shared/resourceStorage.js", async (importOriginal) => ({ ...(await importOriginal()), deleteResourceObject: vi.fn() }));
vi.mock("../roraArch/services/mainPostAccess.js", () => ({ refreshSharedPostMessages: async (rows, viewer) => h.shareView(rows, viewer), sharedPostId: () => null, accessiblePostReference: async () => true }));
vi.mock("../roraArch/contracts/directMessagePolicy.js", () => ({ checkDirectMessagePolicy: async () => ({ allowed: true }), checkMinorDirectThread: async () => ({ allowed: true }) }));
vi.mock("../roraArch/models/identityModel.js", () => ({ findUserByIdentifier: async () => null }));
vi.mock("../roraArch/models/socialModel.js", () => ({ myFriends: async () => [{ friend_id: 30 }] }));
vi.mock("../roraArch/models/verseHubModel.js", () => ({ getUsersByIds: async () => [] }));
vi.mock("../roraArch/models/blockModel.js", () => ({
  isBlocked: async () => false, filterRestrictorsOf: async () => [], getBidirectionalBlockedIds: async () => [], getRestrictedUserIds: async () => [],
}));
vi.mock("../roraArch/models/messageSignalModel.js", () => ({
  SIGNAL_SOURCES: { DIRECT: "direct", LOOK_INTO: "look_into" },
  directRecipients: async () => { h.effects.push("recipients"); return [30]; },
  lookIntoRecipients: async () => { h.effects.push("lookIntoRecipients"); return [40]; },
  signalUnread: async () => { h.effects.push("signalUnread"); return 1; },
  clearUnreadSignals: async () => 0,
}));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateMainDm: async () => { h.effects.push("moderateMainDm"); },
  moderateVerseDm: async () => { h.effects.push("moderateVerseDm"); },
  filterMainMessages: async (rows) => rows.map((row) => h.ownerView(row)).filter(Boolean),
  filterVerseDmMessages: async (rows) => rows.map(h.verseOwnerView).filter(Boolean),
}));
vi.mock("../shared/mediaWorkerDispatch.js", () => ({ requestMediaWorkerDispatch: () => { h.dispatched += 1; } }));
vi.mock("../roraArch/services/mediaReleaseDrainer.js", () => ({ noteMediaAdmissionPending: () => { h.pending += 1; }, wakeMediaReleaseDrainer: () => { h.wakes++; if (h.wakeError) throw h.wakeError; } }));
vi.mock("../roraArch/models/mediaAdmissionModel.js", () => ({
  latestAdmission: async () => { if (h.admissionError) throw h.admissionError; return typeof h.admissionRow === "function" ? h.admissionRow() : h.admissionRow; },
  latestAdmissions: async () => new Map(),
  admitSlotMedia: async (args) => { h.slotAdmissions.push(args); return { state: args.admission.hold ? "awaiting_review" : "checking", admitted_at: "2026-10-06T10:00:00Z" }; },
}));
vi.mock("../shared/mediaUpload.js", () => ({
  uploadToBucket: async ({ file, folder, ownerId }) => {
    h.uploads.push({ folder, ownerId, mime: file.mimetype });
    if (h.uploadError) throw h.uploadError;
    const n = h.uploads.length;
    return { publicUrl: `/media/owned/obj-${n}`, bucket: "rora-media", mediaId: `obj-${n}`, objectKey: `${folder}/k${n}`, sha256: String(n).repeat(64).slice(0, 64), mime: file.mimetype, bytes: file.buffer.length, mediaClass: file.mimetype.startsWith("video/") ? "video" : file.mimetype.startsWith("audio/") ? "audio" : "image" };
  },
}));
vi.mock('../roraArch/services/mainMessageAttachments.js', () => ({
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
vi.mock("../roraArch/reliability/operationIdentity.js", async (importOriginal) => {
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
vi.mock("../roraArch/models/messagingModel.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    visibleAtOf: real.visibleAtOf,
    getThreadForUser: async (userId, threadId) => h.membershipAbsent ? null : h.readPayload || ({ thread: { id: threadId, kind: Number(threadId) === 77 ? "group" : "dm", participants: [{ userId: 28 }, { userId: 30 }] }, messages: [] }),
    listThreadsForUser: async () => h.readThreads,
    getBackendMode: async () => "db",
    findOrCreateDirectThread: async () => ({ id: 2 }),
    findMessageForParticipant: async ({ messageId }) => {
      if (String(messageId) === '9001') {
        if (h.currentError) throw h.currentError;
        if (h.currentMessage !== undefined) return h.currentMessage();
      }
      return (h.filterSource && String(messageId) === String(h.filterSource.id) ? h.filterSource
      : { id: Number(messageId), threadId: 2, senderId: 28, body: "x", meta: {}, attachments: [], createdAt: "2026-10-06T10:00:00Z", visibleAt: null });
    },
    addMessage: async (args) => {
      h.inserted.push(args);
      if (h.insertError) throw h.insertError;
      const created = "2026-10-06T10:00:00.000Z";
      return { id: 9001, thread_id: args.threadId, sender_id: args.senderUserId, body: args.body, meta: { ...args.meta, ...(h.persistedEnvelope ? { mediaAdmission: { ...args.meta.mediaAdmission, admissionId: 'admission-fixture' } } : {}) }, attachments: args.meta.attachments || null, created_at: created,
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
const caps = await import("../shared/schemaCapabilities.js");
const messaging = await import("../roraArch/services/messagingService.js");
const operations = await import("../roraArch/reliability/operationService.js");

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
const typed = async (code, extra = {}) => (await import("../shared/mediaErrors.js")).mediaError(code, extra);

beforeEach(() => {
  h.reset();
  delete process.env.RORA_MEDIA_ADMISSION_MODE;
  caps.__setSchemaCapability(null);
  for (const key of Object.values(caps.CAPABILITY_KEYS)) caps.__setSchemaCapability(key, true);
});

describe("F-MW2 conversation read projections", () => {
  const raw = { id: 288, senderId: 28, body: "synthetic", visibleAt: null, meta: { mediaAdmission: { revision: "internal-digest" } } };
  const thread = { id: 2, kind: "dm", participants: [{ userId: 28 }, { userId: 30 }], lastMessage: raw };
  beforeEach(() => {
    h.readThreads = [thread];
    h.readPayload = { thread, messages: [raw], pagination: { hasMore: false, nextBefore: null } };
  });

  for (const endpoint of ["getThreads", "getThread"]) {
    it(`${endpoint} keeps the filtered preview's admission annotations`, async () => {
      h.ownerView = (row) => ({ ...row, _moderation: { viewerVisibility: "under_review_notice",
        admission: { state: "checking", since: "held-at" }, review: { stage: "automated" } } });
      const r = res();
      await messaging[endpoint](req({ params: { threadId: 2 } }), r);
      expect(r.statusCode).toBe(200);
      const preview = endpoint === "getThreads" ? r.body.threads[0].lastMessage : r.body.thread.lastMessage;
      expect(preview._moderation.admission).toEqual({ state: "checking", since: "held-at" });
      expect(preview.meta.mediaAdmission).toBeUndefined();
      if (endpoint === "getThread") expect(r.body.messages[0]._moderation).toEqual(preview._moderation);
    });

    it(`${endpoint} omits a preview refused by the viewer's visibility filter`, async () => {
      h.ownerView = () => null;
      const r = res();
      await messaging[endpoint](req({ params: { threadId: 2 } }), r);
      expect(r.statusCode).toBe(200);
      const preview = endpoint === "getThreads" ? r.body.threads[0].lastMessage : r.body.thread.lastMessage;
      expect(preview).toBeNull();
      if (endpoint === "getThread") expect(r.body.messages).toEqual([]);
    });

    it(`${endpoint} preserves a removed preview's redaction`, async () => {
      h.ownerView = (row) => ({ ...row, body: "[This message has been removed]", _moderation: { viewerVisibility: "removed_notice" } });
      const r = res();
      await messaging[endpoint](req({ params: { threadId: 2 } }), r);
      expect(r.statusCode).toBe(200);
      const preview = endpoint === "getThreads" ? r.body.threads[0].lastMessage : r.body.thread.lastMessage;
      expect(preview.body).toBe("[This message has been removed]");
    });
  }

  it("an older page filters its newest preview without adding it to the page or changing cursors", async () => {
    const old = { id: 200, senderId: 28, body: "older", visibleAt: "delivered" };
    h.readPayload = { thread, messages: [old], pagination: { hasMore: true, nextBefore: "cursor" } };
    h.ownerView = (row) => row.id === 288 ? null : row;
    const r = res();
    await messaging.getThread(req({ params: { threadId: 2 }, query: { before: "cursor" } }), r);
    expect(r.statusCode).toBe(200);
    expect(r.body.thread.lastMessage).toBeNull();
    expect(r.body.messages.map((m) => m.id)).toEqual([200]);
    expect(r.body.pagination).toEqual(h.readPayload.pagination);
  });
});

describe("POST /messages/send", () => {
  it("text only: unchanged and instant — 201, recipient effects at send, no admission", async () => {
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2, text: "hello" } }), r);
    expect(r.statusCode).toBe(201);
    expect(typeof r.body.payload.id).toBe("number");
    expect(r.body.payload._moderation).toBeUndefined();
    expect(r.body.payload.visibleAt).toBe("2026-10-06T10:00:00.000Z");
    expect(h.inserted[0].held).toBe(false);
    expect(h.inserted[0].meta.mediaAdmission).toBeUndefined();
    expect(h.effects).toContain("reopenAllSeats");
    await new Promise((r2) => setTimeout(r2, 0));
    expect(h.effects).toContain("signalUnread");
    expect(h.dispatched).toBe(0);
  });

  it("media: held in the insert, 201 with numeric id (C5), owner admission view, NO recipient effect at send", async () => {
    h.admissionRow = { state: "checking", admitted_at: "2026-10-06T10:00:00Z" };
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2, text: "look" }, files: [png, mov] }), r);
    expect(r.statusCode).toBe(201);
    expect(r.body.payload.id).toBe(9001);
    expect(r.body.payload.visibleAt).toBeNull();
    expect(r.body.payload._moderation.admission).toEqual({ state: "checking", since: "2026-10-06T10:00:00Z" });
    expect(r.body.payload._moderation.review).toEqual({ stage: "automated" });
    expect(r.body.payload.meta.mediaAdmission).toBeUndefined(); // never sent to any client
    const insert = h.inserted[0];
    expect(insert.held).toBe(true);
    expect(insert.meta.mediaAdmission.requiredCapabilities).toEqual(["suitability.image", "suitability.video"]);
    expect(insert.meta.mediaAdmission.objects.map((o) => [o.mime, o.class])).toEqual([["image/png", "image"], ["video/quicktime", "video"]]);
    expect(insert.meta.mediaAdmission.objects.every((o) => /^[0-9a-f]{64}$/.test(o.sha256) || o.sha256.length === 64)).toBe(true);
    await new Promise((r2) => setTimeout(r2, 0));
    expect(h.effects).not.toContain("reopenAllSeats");
    expect(h.effects).not.toContain("signalUnread");
    expect(h.effects).toContain("moderateMainDm");
    expect(h.dispatched).toBe(1);
    expect(h.pending).toBe(1);
    expect(h.uploads.every((u) => u.ownerId === 28 && u.folder === "main/messages/2/28")).toBe(true);
  });

  it("audio/pdf/text are held for a human (unsupported_media_class)", async () => {
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [{ buffer: Buffer.from("ID3...."), mimetype: "audio/mpeg", originalname: "a.mp3", size: 7 }] }), r);
    expect(r.statusCode).toBe(201);
    expect(h.inserted[0].meta.mediaAdmission.hold).toEqual({ stage: "human", reason: "unsupported_media_class" });
    expect(r.body.payload._moderation.admission).toMatchObject({ state: "awaiting_review", reasonCode: "unsupported_media_class" });
    expect(r.body.payload._moderation.review).toEqual({ stage: "human" });
  });

  it("storage MIME refusal after the receipt check: 400 unsupported_media_type, source storage, definite + not_committed, nothing inserted", async () => {
    h.uploadError = await typed("unsupported_media_type", { source: "storage", storageStatus: 400, storageStatusCode: "415" });
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [mov] }), r);
    expect(r.statusCode).toBe(400);
    expect(r.body).toMatchObject({ code: "unsupported_media_type", source: "storage", definite: true, operation: { state: "not_committed" } });
    expect(h.inserted).toHaveLength(0);
  });

  it("transient storage failure: 503 media_upload_transient + Retry-After, never definite", async () => {
    h.uploadError = await typed("media_upload_transient");
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), r);
    expect(r.statusCode).toBe(503);
    expect(r.body.code).toBe("media_upload_transient");
    expect(r.body.definite).toBeUndefined();
    expect(r.headers["Retry-After"]).toBeTruthy();
  });

  it("key conflict 409 and expired stage 410 are typed", async () => {
    h.uploadError = await typed("media_upload_key_conflict");
    const a = res(); await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), a);
    expect([a.statusCode, a.body.code]).toEqual([409, "media_upload_key_conflict"]);
    h.uploadError = await typed("media_upload_expired");
    const b = res(); await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), b);
    expect([b.statusCode, b.body.code]).toEqual([410, "media_upload_expired"]);
  });

  it("refuse_new: media gets 503 media_uploads_paused before any upload; text is unaffected", async () => {
    process.env.RORA_MEDIA_ADMISSION_MODE = "refuse_new";
    const media = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), media);
    expect([media.statusCode, media.body.code]).toEqual([503, "media_uploads_paused"]);
    expect(h.uploads).toHaveLength(0);
    const text = res();
    await messaging.sendMessage(req({ body: { threadId: 2, text: "still works" } }), text);
    expect(text.statusCode).toBe(201);
  });

  it("hold_all: media is admitted and held for a human", async () => {
    process.env.RORA_MEDIA_ADMISSION_MODE = "hold_all";
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), r);
    expect(r.statusCode).toBe(201);
    expect(h.inserted[0].meta.mediaAdmission.hold).toEqual({ stage: "human", reason: "admission_mode_hold_all" });
  });

  it("rollback-safe: a schema without admission refuses media (fail closed) and keeps text", async () => {
    caps.__setSchemaCapability(caps.CAPABILITY_KEYS.mediaAdmissions, false);
    const media = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), media);
    expect([media.statusCode, media.body.code]).toEqual([503, "media_uploads_paused"]);
    expect(h.inserted).toHaveLength(0);
    const text = res();
    await messaging.sendMessage(req({ body: { threadId: 2, text: "hi" } }), text);
    expect(text.statusCode).toBe(201);
  });

  it("a database that did not hold the media row: the message is withdrawn and the send refused", async () => {
    h.insertVisibleAt = "2026-10-06T10:00:00.000Z";
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), r);
    expect([r.statusCode, r.body.code, r.body.reason]).toEqual([503, "media_uploads_paused", "admission_not_enforced"]);
    expect(h.mutations).toEqual([expect.objectContaining({ messageId: 9001, operation: "delete" })]);
  });

  it("commit outcomes: a lost insert answer is outcome_unknown; a DB guard refusal is operation_cancelled (definite)", async () => {
    h.insertError = new TypeError("fetch failed");
    const lost = res();
    await messaging.sendMessage(req({ body: { threadId: 2, text: "x" } }), lost);
    expect([lost.statusCode, lost.body.code]).toEqual([503, "outcome_unknown"]);
    expect(lost.body.definite).toBeUndefined();
    h.insertError = { code: "P0001", message: "operation_cancelled" };
    const cancelled = res();
    await messaging.sendMessage(req({ body: { threadId: 2, text: "x" } }), cancelled);
    expect(cancelled.statusCode).toBe(409);
    expect(cancelled.body).toMatchObject({ code: "operation_cancelled", definite: true });
  });

  it("a tombstoned operation is refused before staging (409 operation_cancelled, definite)", async () => {
    h.tombstoned = true;
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), r);
    expect(r.statusCode).toBe(409);
    expect(r.body).toMatchObject({ code: "operation_cancelled", definite: true });
    expect(h.uploads).toHaveLength(0);
  });

  // REFINEMENT List 01 S4 (M1): a picker GIF is the server-resolved GIPHY reference in meta.providerGif.
  const giphyRef = { provider: 'giphy', providerId: 'fixture225', url: 'https://media2.giphy.com/media/fixture225/giphy.gif',
    previewUrl: 'https://media2.giphy.com/media/fixture225/200w_d.gif', width: 480, height: 270 };
  it("S4: a crafted GIF url is never stored; the id is resolved and only GIPHY's own URL is kept", async () => {
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2, gif: JSON.stringify({ url: "https://evil.example/x.gif", provider: "giphy", providerId: "fixture225",
      previewUrl: "https://evil.example/p.gif" }) } }), r);
    expect(r.statusCode).toBe(201);
    expect(h.inserted).toHaveLength(1);
    expect(h.inserted[0].meta.providerGif).toEqual(giphyRef);
    expect(JSON.stringify(h.inserted)).not.toContain("evil.example");
  });

  it.each([false, true])('S4 Main: GIF plus text (multipart GIF=%s) is delivered at once: no known-content call, no storage write, GIPHY reference stored', async multipart => {
    const { __setKnownContentStageForTests } = await import('../mediaArch/knownContent/admissionStage.js');
    __setKnownContentStageForTests({ admit: async () => { h.knownContentCalls += 1; return { scanned: true, providers: ['x'] }; } });
    try {
      const gif = { provider: 'giphy', providerId: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif' };
      const r = res();
      await messaging.sendMessage(req({ body: { threadId: 2, text: '[sweep-test] fixture text', gif: multipart ? JSON.stringify(gif) : gif } }), r);
      expect(r.statusCode).toBe(201);
      expect(h.providerReads).toEqual([{ provider: 'giphy', providerId: 'fixture225' }]);
      expect([h.knownContentCalls, h.uploads.length, h.providerFetches.length]).toEqual([0, 0, 0]);
      expect(h.inserted).toHaveLength(1);
      expect(h.inserted[0].body).toBe('[sweep-test] fixture text');
      expect(h.inserted[0].meta.providerGif).toEqual(giphyRef);
      expect(h.inserted[0].meta.attachments).toBeUndefined();
      expect(h.inserted[0].meta.mediaAdmission).toBeUndefined();
      expect(h.inserted[0].held).toBe(false);
      // The reader gets it as one more attachment (what installed builds render); the field itself stays on the server.
      expect(r.body.payload.attachments).toEqual([{ type: 'gif', name: 'GIF', ...giphyRef }]);
      expect(r.body.payload.meta).not.toHaveProperty('providerGif');
      expect(h.effects).toContain('recipients');
    } finally { __setKnownContentStageForTests(null); }
  });

  // Each case its own id: a successful by-id answer is cached (allowed), a refused one never is.
  it.each([['an unknown id', 'unknown1', () => { h.giphyError = Object.assign(Error('404'), { response: { status: 404 } }); }],
    ['an id GIPHY answers for another GIF', 'mismatch1', () => { h.giphyItem = { ...h.giphyItem, id: 'other' }; }],
    ['an over-rated id (pg-13)', 'rated13', () => { h.giphyItem = { ...h.giphyItem, id: 'rated13', rating: 'pg-13' }; }],
    ['an over-rated id (r)', 'ratedr', () => { h.giphyItem = { ...h.giphyItem, id: 'ratedr', rating: 'r' }; }],
    ['an unrated answer', 'unrated', () => { h.giphyItem = { ...h.giphyItem, id: 'unrated', rating: '' }; }],
    ['a non-GIPHY URL in GIPHY\'s answer', 'offcdn', () => { h.giphyItem = { ...h.giphyItem, id: 'offcdn', images: { original: { url: 'https://evil.example/x.gif' } } }; }],
  ])('S4 Main: %s is the transient send error and writes nothing', async (_label, providerId, arrange) => {
    arrange();
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2, gif: { provider: 'giphy', providerId, url: `https://media.giphy.com/media/${providerId}/giphy.gif` } } }), r);
    expect([r.statusCode, r.body.code]).toEqual([503, 'media_upload_transient']);
    expect(h.inserted).toHaveLength(0);
    expect(h.uploads).toHaveLength(0);
  });

  it('S4 Main: a client-supplied meta.providerGif is stripped, with or without a GIF', async () => {
    const planted = { provider: 'giphy', providerId: 'planted', url: 'https://evil.example/grabber.gif' };
    const a = res(); await messaging.sendMessage(req({ body: { threadId: 2, text: 'fixture', meta: JSON.stringify({ providerGif: planted }) } }), a);
    expect(a.statusCode).toBe(201);
    expect(h.inserted[0].meta).not.toHaveProperty('providerGif');
    const b = res(); await messaging.sendMessage(req({ key: '779e7900-0000-4000-8000-000000000002', body: { threadId: 2, meta: { providerGif: planted },
      gif: { provider: 'giphy', providerId: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif' } } }), b);
    expect(b.statusCode).toBe(201);
    expect(h.inserted[1].meta.providerGif).toEqual(giphyRef);
    expect(JSON.stringify(h.inserted)).not.toContain('evil.example');
  });

  it('W-10 provider outage writes nothing; a committed replay does not call the provider', async () => {
    const body = { threadId: 2, text: 'fixture', gif: { provider: 'giphy', providerId: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif' } };
    h.providerError = await typed('media_upload_transient');
    const unavailable = res(); await messaging.sendMessage(req({ body }), unavailable);
    expect(unavailable.statusCode).toBe(503); expect(h.inserted).toHaveLength(0); expect(h.uploads).toHaveLength(0);
    h.providerReads = []; h.receipt = { id: 9001, thread_id: 2 };
    const replay = res(); await messaging.sendMessage(req({ body }), replay);
    expect(replay.statusCode).toBe(201); expect(h.providerReads).toHaveLength(0); expect(h.providerFetches).toHaveLength(0);
  });

  it("a replay of a committed held message returns 201 with the owner view", async () => {
    h.receipt = { id: 9001, thread_id: 2 };
    h.admissionRow = { state: "awaiting_review", admitted_at: "a", decided_at: "d", hold_reason: "coverage_incomplete" };
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2 }, files: [png] }), r);
    expect(r.statusCode).toBe(201);
    expect(r.body.payload.id).toBe(9001);
    expect(r.body.payload._moderation.admission).toEqual({ state: "awaiting_review", since: "d", reasonCode: "coverage_incomplete" });
    expect(h.inserted).toHaveLength(0);
  });

  it("client-supplied attachments or admission metadata never reach the row", async () => {
    const r = res();
    await messaging.sendMessage(req({ body: { threadId: 2, text: "x", meta: JSON.stringify({ attachments: [{ url: "https://evil.example/a.png" }], mediaAdmission: { mode: "publish_first" }, feedShare: { recipientUserId: 9 }, theme: "a" }) } }), r);
    expect(h.inserted[0].meta).toEqual({ theme: "a" });
    expect(h.inserted[0].held).toBe(false);
  });
});

describe('Batch 4 staged Main message commit', () => {
  const attachments = [0, 1, 2].map(slot => ({ slot, source: { name: `Original ${slot}.png`, type: 'image/png', size: 50_000_000, sha256: String(slot).repeat(64) } }));
  const body = () => ({ threadId: 2, text: '', stagedAttachments: attachments });

  it('all three stages enter one canonical held message with original names and no file reupload', async () => {
    const r = res(); await messaging.sendMessage(req({ body: body() }), r);
    expect(r.statusCode).toBe(201); expect(h.inserted).toHaveLength(1); expect(h.uploads).toEqual([]);
    expect(h.stagedResolutions).toEqual([{ userId: 28, threadId: 2, operation: expect.objectContaining({ id: OP, kind: 'main_message' }), attachments }]);
    expect(h.inserted[0]).toMatchObject({ held: true, body: '[attachment]', operation: { id: OP } });
    expect(h.inserted[0].meta.attachments.map(item => item.name)).toEqual(attachments.map(item => item.source.name));
    expect(h.inserted[0].meta.mediaAdmission.objects).toHaveLength(3);
    expect(h.effects).not.toContain('signalUnread'); expect(h.effects).not.toContain('reopenAllSeats');
    expect(h.dispatched).toBe(1);
  });

  it('a known message receipt wins over expired/published stage checks and does not replay effects', async () => {
    h.receipt = { id: 9001, thread_id: 2 };
    h.stagedError = await typed('media_upload_expired');
    const r = res(); await messaging.sendMessage(req({ body: body() }), r);
    expect(r.statusCode).toBe(201); expect(h.inserted).toEqual([]); expect(h.stagedResolutions).toEqual([]);
    expect(h.uploads).toEqual([]); expect(h.dispatched).toBe(0);
  });

  it('expired/missing stage refusal never partially commits a multiple-file message', async () => {
    h.stagedError = await typed('media_upload_expired');
    const r = res(); await messaging.sendMessage(req({ body: body() }), r);
    expect(r.statusCode).toBe(410); expect(r.body.code).toBe('media_upload_expired');
    expect(h.inserted).toEqual([]); expect(h.dispatched).toBe(0); expect(h.uploads).toEqual([]);
  });

  it('stage sends require a durable operation and prohibit mixing multipart files', async () => {
    const noKey = res(); await messaging.sendMessage(req({ body: body(), key: null }), noKey);
    expect(noKey.body.code).toBe('invalid_operation_identity');
    const mixed = res(); await messaging.sendMessage(req({ body: body(), files: [png] }), mixed);
    expect(mixed.body.code).toBe('attachment_unavailable');
    expect(h.stagedResolutions).toEqual([]); expect(h.inserted).toEqual([]);
  });

  it('cancellation and missing current membership stop before stage reads and inserts', async () => {
    h.tombstoned = true;
    const cancelled = res(); await messaging.sendMessage(req({ body: body() }), cancelled);
    expect(cancelled.body.code).toBe('operation_cancelled'); expect(h.stagedResolutions).toEqual([]);
    expect(h.inserted).toEqual([]);
    h.tombstoned = false; h.membershipAbsent = true;
    const absent = res(); await messaging.sendMessage(req({ body: body() }), absent);
    expect(absent.statusCode).toBe(403); expect(h.stagedResolutions).toEqual([]); expect(h.inserted).toEqual([]);
  });

  it('lost commit responses preserve outcome_unknown and use existing Main operation status recovery', async () => {
    h.insertError = new TypeError('fetch failed');
    const r = res(); await messaging.sendMessage(req({ body: body() }), r);
    expect(r.statusCode).toBe(503); expect(r.body.code).toBe('outcome_unknown'); expect(r.body.definite).toBeUndefined();
    expect(h.inserted).toHaveLength(1); expect(h.dispatched).toBe(0);
  });

  it('private media hold prerequisites are still checked with a reply target', async () => {
    process.env.RORA_MEDIA_ADMISSION_MODE = 'refuse_new';
    const r = res(); await messaging.sendMessage(req({ body: { ...body(), replyToMessageId: 9000 } }), r);
    expect(r.body.code).toBe('media_uploads_paused'); expect(h.stagedResolutions).toEqual([]); expect(h.inserted).toEqual([]);
  });
});

describe("forward, edit and group avatar", () => {
  it("forwarding does not copy a feed-share recipient authority marker", async () => {
    h.filterSource = { id: 504, threadId: 2, senderId: 30, body: "x", meta: { feedShare: { recipientUserId: 28 } }, attachments: [], createdAt: "c", visibleAt: "v" };
    h.ownerView = row => ({ ...row, _moderation: { viewerVisibility: "full" } });
    const r=res(); await messaging.forwardMessage(req({ key:null, body:{ sourceThreadId:2,messageId:504,targetUserId:30 } }),r);
    expect(r.statusCode).toBe(201); expect(h.inserted[0].meta).not.toHaveProperty('feedShare');
  });
  it("a source the forwarder cannot fully see is not found", async () => {
    h.filterSource = { id: 501, threadId: 2, senderId: 30, body: "x", meta: {}, attachments: [], createdAt: "c", visibleAt: null };
    h.ownerView = (row) => ({ ...row, _moderation: { viewerVisibility: "under_review_notice" } });
    const r = res();
    await messaging.forwardMessage(req({ key: null, body: { sourceThreadId: 2, messageId: 501, targetUserId: 30 } }), r);
    expect(r.statusCode).toBe(404);
    expect(h.inserted).toHaveLength(0);
  });

  it("a visible source's attachments are re-staged as the forwarder's objects and admitted; no recipient effect", async () => {
    h.filterSource = { id: 502, threadId: 2, senderId: 30, body: "x", meta: { mediaAdmission: { revision: "old" } }, createdAt: "c", visibleAt: "v",
      attachments: [{ type: "image/png", name: "a.png", storageProvider: "supabase", storageBucket: "rora-media", storageObjectKey: "main/messages/2/30/a.png", url: "/media/owned/x" }] };
    h.ownerView = (row) => ({ ...row, _moderation: { viewerVisibility: "full" } });
    const r = res();
    await messaging.forwardMessage(req({ key: null, body: { sourceThreadId: 2, messageId: 502, targetUserId: 30 } }), r);
    expect(r.statusCode).toBe(201);
    expect(h.uploads).toEqual([{ folder: "main/messages/2/28", ownerId: 28, mime: "image/png" }]);
    expect(h.inserted[0].held).toBe(true);
    expect(h.inserted[0].meta.mediaAdmission.revision).not.toBe("old");
    expect(r.body.payload._moderation.admission.state).toBe("checking");
    await new Promise((r2) => setTimeout(r2, 0));
    expect(h.effects).not.toContain("signalUnread");
  });

  it("a URL-only (external) attachment is refused rather than copied", async () => {
    h.filterSource = { id: 503, threadId: 2, senderId: 30, body: "x", meta: {}, createdAt: "c", visibleAt: "v", attachments: [{ type: "image/png", url: "https://evil.example/a.png" }] };
    h.ownerView = (row) => ({ ...row, _moderation: { viewerVisibility: "full" } });
    const r = res();
    await messaging.forwardMessage(req({ key: null, body: { sourceThreadId: 2, messageId: 503, targetUserId: 30 } }), r);
    expect([r.statusCode, r.body.code]).toEqual([400, "external_media_unverified"]);
  });

  it("edit: a lost mutation answer is outcome_unknown (the client rereads)", async () => {
    h.mutationError = new TypeError("fetch failed");
    const r = res();
    await messaging.editMessage({ ...req({ key: null, body: { threadId: 2, body: "y" } }), params: { messageId: "9001" } }, r);
    expect([r.statusCode, r.body.code]).toEqual([503, "outcome_unknown"]);
  });

  it("D-001 group avatar: owned by the uploader, admitted into a pending slot (live avatar unchanged)", async () => {
    const r = res();
    await messaging.createGroup({ ...req({ key: null, body: { title: "G", participantUserIds: "[30]" } }), file: png }, r);
    expect(r.statusCode).toBe(201);
    expect(h.uploads).toEqual([{ folder: "main/groups/77", ownerId: 28, mime: "image/png" }]);
    expect(h.slotAdmissions[0]).toMatchObject({ subjectType: "main_group_avatar", subjectId: "77", ownerUserId: 28 });
    expect(h.slotAdmissions[0].pendingTarget).toMatchObject({ table: "main_message_threads", key: { id: 77 }, path: ["avatarUrl"], value: "/media/owned/obj-1" });
    expect(r.body.avatar.admission.state).toBe("checking");
  });
});

describe("GET /actions/:kind/:op and POST …/cancel", () => {
  const params = { kind: "main_message", operationId: OP };
  it("committed share recovery runs current resource projection and preserves the committed fact when preview is withheld", async () => {
    h.receipt={id:9001,thread_id:2};
    h.filterSource={id:9001,threadId:2,senderId:28,body:'PRIVATE SNAPSHOT',meta:{type:'shared_content',feedShare:{recipientUserId:30},sharedContent:{contentId:'100',source:'verse',text:'PRIVATE SNAPSHOT'}}};
    h.shareView=(rows,viewer) => { expect(viewer).toBe(28); return rows.map(row=>({...row,body:'Shared content is unavailable.',meta:{type:'shared_content',sharedContent:{contentId:'100',unavailable:true}}})); };
    const r=res(); await operations.getOperationResult(req({params}),r);
    expect(r.body).toMatchObject({state:'committed',committed:true,result:{payload:{id:9001,meta:{sharedContent:{unavailable:true}}}}});
    expect(JSON.stringify(r.body)).not.toContain('PRIVATE'); expect(h.inserted).toHaveLength(0);
  });
  it("not found stays exactly 404 {code:'operation_not_found'} for C5", async () => {
    const r = res();
    await operations.getOperationResult(req({ params }), r);
    expect(r.statusCode).toBe(404);
    expect(r.body).toEqual({ code: "operation_not_found" });
  });
  it("a tombstone is 404 {code:'operation_cancelled', state:'cancelled'}", async () => {
    h.tombstoned = true;
    const r = res();
    await operations.getOperationResult(req({ params }), r);
    expect([r.statusCode, r.body]).toEqual([404, { code: "operation_cancelled", state: "cancelled" }]);
  });
  it("the owner's held message is 200 committed with the owner view (not 410)", async () => {
    h.receipt = { id: 9001, thread_id: 2 };
    h.admissionRow = { state: "checking", admitted_at: "t0" };
    h.ownerView = (row) => ({ ...row, _moderation: { moderationState: "soft_hidden", viewerVisibility: "under_review_notice" } });
    const r = res();
    await operations.getOperationResult(req({ params }), r);
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ state: "committed", committed: true, result: { payload: { id: 9001, _moderation: { viewerVisibility: "under_review_notice", admission: { state: "checking", since: "t0" } } } } });
  });
  it("cancel answers cancelled, or committed with the real result (never recalled)", async () => {
    const a = res();
    await operations.cancelOperationRequest(req({ params }), a);
    expect([a.statusCode, a.body]).toEqual([200, { state: "cancelled" }]);
    h.cancel = { state: "committed", resultId: "9001" };
    h.receipt = { id: 9001, thread_id: 2 };
    const b = res();
    await operations.cancelOperationRequest(req({ params }), b);
    expect(b.statusCode).toBe(200);
    expect(b.body.state).toBe("committed");
    expect(b.body.result.payload.id).toBe(9001);
  });
  it("cancel is limited to guarded kinds, and an unavailable database is a retryable 503", async () => {
    const a = res();
    await operations.cancelOperationRequest(req({ params: { kind: "main_post", operationId: OP } }), a);
    expect([a.statusCode, a.body.code]).toEqual([400, "operation_cancel_unsupported"]);
    h.cancel = Promise.reject(Object.assign(new Error("operation_cancel_unavailable"), { code: "operation_cancel_unavailable" }));
    h.cancel.catch(() => {});
    const b = res();
    await operations.cancelOperationRequest(req({ params }), b);
    expect([b.statusCode, b.body.code]).toEqual([503, "temporarily_unavailable"]);
    expect(b.headers["Retry-After"]).toBeTruthy();
  });
});

describe("POST /messages/look-into/send", () => {
  const lookIntoReq = (extra = {}) => req({ key: null, body: { verseKey: "aesthetic_club", verseId: 9, threadId: "t-1", text: "hi", ...extra.body }, files: extra.files || [] });
  // REFINEMENT List 01 S4 (L1): a Look Into picker GIF is the GIPHY reference in dm_messages.provider_gif.
  const giphyRef = { provider: 'giphy', providerId: 'fixture225', url: 'https://media2.giphy.com/media/fixture225/giphy.gif',
    previewUrl: 'https://media2.giphy.com/media/fixture225/200w_d.gif', width: 480, height: 270 };
  it('S4 Look Into: text plus GIF is delivered at once with the resolved reference (a crafted url is never stored)', async () => {
    const lookInto = await import('../roraArch/services/lookIntoService.js');
    const gif = { provider: 'giphy', providerId: 'fixture225', url: 'https://evil.example/grabber.gif' };
    const r = res(); await lookInto.sendLookIntoMessage(lookIntoReq({ body: { gif: JSON.stringify(gif) } }), r);
    expect(r.statusCode).toBe(200);
    expect(h.providerReads).toEqual([{ provider: 'giphy', providerId: 'fixture225' }]);
    expect([h.uploads.length, h.providerFetches.length]).toEqual([0, 0]);
    expect(h.dbInserts.filter(([table]) => table === 'dm_messages')).toHaveLength(0);
    expect(h.dmTextInserts).toHaveLength(1);
    expect(h.dmTextInserts[0]).toMatchObject({ content: 'hi', providerGif: giphyRef, mediaUrl: null });
    expect(h.dmTextInserts[0].mediaAdmission ?? null).toBeNull();
    expect(r.body.message.attachments).toEqual([{ type: 'gif', name: 'GIF', ...giphyRef }]);
    expect(JSON.stringify([h.dmTextInserts, r.body])).not.toContain('evil.example');
    expect(h.effects).toContain('touchDmThread');
  });
  it.each([['an unknown id', 'lookunknown', () => { h.giphyError = Object.assign(Error('404'), { response: { status: 404 } }); }],
    ['an over-rated id', 'lookrated', () => { h.giphyItem = { ...h.giphyItem, id: 'lookrated', rating: 'r' }; }]])('S4 Look Into: %s is the transient send error and writes nothing', async (_label, providerId, arrange) => {
    arrange();
    const lookInto = await import('../roraArch/services/lookIntoService.js');
    const r = res(); await lookInto.sendLookIntoMessage(lookIntoReq({ body: { gif: JSON.stringify({ provider: 'giphy', providerId, url: `https://media.giphy.com/media/${providerId}/giphy.gif` }) } }), r);
    expect([r.statusCode, r.body.code]).toEqual([503, 'media_upload_transient']);
    expect(h.dmTextInserts).toHaveLength(0);
    expect(h.dbInserts.filter(([table]) => table === 'dm_messages')).toHaveLength(0);
  });
  it('S4 Look Into: uploads plus a GIF keep the held path for the uploads; the GIF rides as provider_gif', async () => {
    const lookInto = await import('../roraArch/services/lookIntoService.js');
    const r = res(); await lookInto.sendLookIntoMessage(lookIntoReq({ files: [png], body: { gif: JSON.stringify({ provider: 'giphy', providerId: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif' }) } }), r);
    expect(r.statusCode).toBe(200);
    const [, row] = h.dbInserts.find(([table]) => table === 'dm_messages');
    expect(row.provider_gif).toEqual(giphyRef);
    expect(row.attachments).toHaveLength(1);
    expect(row.attachments[0]).not.toMatchObject({ type: 'gif' });
    expect(h.uploads).toHaveLength(1);
    expect(r.body.message.attachments.at(-1)).toEqual({ type: 'gif', name: 'GIF', ...giphyRef });
  });
  it.each(['42703', 'PGRST000'])('Look Into refuses unreadable block membership (%s) before sending', async code => {
    h.dmBlockReadError = { code, message: 'isolated member lookup failed' };
    const lookInto = await import('../roraArch/services/lookIntoService.js');
    const response = res();
    await lookInto.sendLookIntoMessage(lookIntoReq({ files: [png] }), response);
    expect([response.statusCode, response.body.code]).toEqual([403, 'block_check_unavailable']);
    expect(h.uploads).toHaveLength(0);
    expect(h.dbInserts).toHaveLength(0);
  });
  it("text only: unchanged (thread preview, activity, signal at send)", async () => {
    const lookInto = await import("../roraArch/services/lookIntoService.js");
    const r = res();
    await lookInto.sendLookIntoMessage(lookIntoReq(), r);
    expect(r.statusCode).toBe(200);
    expect(r.body.success).toBe(true);
    await new Promise((r2) => setTimeout(r2, 0));
    expect(h.effects).toEqual(expect.arrayContaining(["insertDmMessage", "touchDmThread", "activity", "signalUnread"]));
  });
  it("media: one held insert with attachments and media_admission; no preview, activity, doorbell or signal at send", async () => {
    const lookInto = await import("../roraArch/services/lookIntoService.js");
    const r = res();
    await lookInto.sendLookIntoMessage(lookIntoReq({ files: [png] }), r);
    expect(r.statusCode).toBe(200);
    const [table, row] = h.dbInserts.find(([t]) => t === "dm_messages");
    expect(table).toBe("dm_messages");
    expect(row.media_admission.requiredCapabilities).toEqual(["suitability.image"]);
    expect(row.attachments).toHaveLength(1);
    expect(row.attachments[0]._storageObjectKey).toBeUndefined();
    expect(r.body.message._moderation.admission.state).toBe("checking");
    expect(r.body.message.visibleAt).toBeNull();
    await new Promise((r2) => setTimeout(r2, 0));
    expect(h.effects).not.toContain("insertDmMessage");
    expect(h.effects).not.toContain("touchDmThread");
    expect(h.effects).not.toContain("activity");
    expect(h.effects).not.toContain("signalUnread");
    expect(h.effects).toContain("moderateVerseDm");
    expect(h.dispatched).toBe(1);
  });
  it("media refusals are typed (and keep the legacy `error` field)", async () => {
    const lookInto = await import("../roraArch/services/lookIntoService.js");
    h.uploadError = await typed("unsupported_media_type", { source: "storage" });
    const r = res();
    await lookInto.sendLookIntoMessage(lookIntoReq({ files: [mov] }), r);
    expect(r.statusCode).toBe(400);
    expect(r.body).toMatchObject({ code: "unsupported_media_type", source: "storage" });
    expect(typeof r.body.error).toBe("string");
    process.env.RORA_MEDIA_ADMISSION_MODE = "refuse_new";
    h.uploadError = null;
    const p = res();
    await lookInto.sendLookIntoMessage(lookIntoReq({ files: [png] }), p);
    expect([p.statusCode, p.body.code]).toEqual([503, "media_uploads_paused"]);
  });
});

describe("Look Into text: a failure that may follow a commit is never 'retry'", () => {
  const lookIntoReq = () => req({ key: null, body: { verseKey: "aesthetic_club", verseId: 9, threadId: "t-1", text: "hi" } });
  it("a lost insert answer is outcome_unknown; a DB refusal is definite; a post-commit failure is outcome_unknown", async () => {
    const lookInto = await import("../roraArch/services/lookIntoService.js");
    h.dmInsertError = new TypeError("fetch failed");
    const lost = res(); await lookInto.sendLookIntoMessage(lookIntoReq(), lost);
    expect([lost.statusCode, lost.body.code]).toEqual([503, "outcome_unknown"]);
    expect(lost.headers["Retry-After"]).toBeUndefined();
    h.dmInsertError = { code: "40001", message: "could not serialize" };
    const refused = res(); await lookInto.sendLookIntoMessage(lookIntoReq(), refused);
    expect([refused.statusCode, refused.body.code]).toEqual([503, "temporarily_unavailable"]);
    h.dmInsertError = null; h.touchError = new Error("preview write failed");
    const after = res(); await lookInto.sendLookIntoMessage(lookIntoReq(), after);
    expect([after.statusCode, after.body.code]).toEqual([503, "outcome_unknown"]);
  });
});

describe("Look Into text activity follows Verse's rules (MOD review)", () => {
  it("skips a recipient with notifications.dms off and uses Verse's rollup key", async () => {
    const lookInto = await import("../roraArch/services/lookIntoService.js");
    h.verseSettings = { 501: { notifications: { dms: false } } };
    const r = res();
    await lookInto.sendLookIntoMessage(req({ key: null, body: { verseKey: "aesthetic_club", verseId: 9, threadId: "t-1", text: "hi" } }), r);
    expect(r.statusCode).toBe(200);
    expect(h.activities).toEqual([]);
    h.verseSettings = {};
    const again = res();
    await lookInto.sendLookIntoMessage(req({ key: null, body: { verseKey: "aesthetic_club", verseId: 9, threadId: "t-1", text: "hi" } }), again);
    expect(h.activities.map((a) => [a.recipientSubAccId, a.dedupeKey])).toEqual([[501, "aesthetic_club:dm:t-1:500"]]);
  });
});

// W-10: the database AFTER trigger may release while INSERT RETURNING still
// contains visible_at=NULL. The response must use the current authorized view.
describe('W-10 fresh released message responses', () => {
  const at = '2026-11-03T10:00:00.000Z';
  const gif = { provider: 'giphy', providerId: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif' };
  function setup(surface = 'main') {
    h.persistedEnvelope = true;
    const inserted = () => surface === 'main' ? h.inserted[0] : h.dbInserts.find(([table]) => table === 'dm_messages')[1];
    h.admissionRow = () => ({ id: 'admission-fixture', subject_type: surface === 'main' ? 'main_dm_message' : 'verse_dm_message',
      subject_id: surface === 'main' ? '9001' : inserted().id, owner_user_id: 28, state: 'released', released_at: at,
      revision: (surface === 'main' ? inserted().meta.mediaAdmission : inserted().media_admission).revision });
    h.currentMessage = () => ({ id: 9001, threadId: 2, senderId: 28, body: 'current text',
      meta: { mediaAdmission: { ...inserted().meta.mediaAdmission, admissionId: 'admission-fixture' } },
      attachments: inserted().meta.attachments, createdAt: at, visibleAt: at });
    h.dmCurrent = () => ({ ...inserted(), content: 'current text', visible_at: at, created_at: at,
      media_admission: { ...inserted().media_admission, admissionId: 'admission-fixture' },
      sender: { id: 500, profiledata: { displayName: 'Ana' } } });
  }
  // List 01 S4: a picker GIF is no longer admitted media, so an upload drives the admission release here.
  async function send(surface) {
    const r = res();
    if (surface === 'main') await messaging.sendMessage(req({ body: { threadId: 2, text: 'original text' }, files: [png] }), r);
    else if (surface === 'forward') {
      h.filterSource = { id: 502, threadId: 2, senderId: 30, body: 'source text', meta: {}, visibleAt: at, _moderation: { viewerVisibility: 'full' },
        attachments: [{ type: 'image/gif', name: 'a.gif', storageProvider: 'supabase', storageBucket: 'rora-media', storageObjectKey: 'main/messages/2/30/a.gif', url: '/media/owned/x' }] };
      await messaging.forwardMessage(req({ key: null, body: { sourceThreadId: 2, messageId: 502, targetUserId: 30 } }), r);
    } else {
      const lookInto = await import('../roraArch/services/lookIntoService.js');
      await lookInto.sendLookIntoMessage(req({ key: null, body: { verseKey: 'aesthetic_club', verseId: 9, threadId: 't-1', text: 'original text' }, files: [png] }), r);
    }
    return r;
  }
  const view = (r, surface) => surface === 'look' ? r.body.message : r.body.payload;
  for (const surface of ['main', 'forward', 'look']) {
    it(`${surface}: released current text and GIF, no stale hold or duplicate recipient effects`, async () => {
      setup(surface === 'look' ? 'look' : 'main');
      const r = await send(surface); expect(r.statusCode).toBe(surface === 'look' ? 200 : 201);
      const msg = view(r, surface); expect(msg.visibleAt).toBe(at);
      expect(surface === 'look' ? msg.text : msg.body).toBe('current text');
      expect(msg.attachments).toHaveLength(1); expect(msg._moderation?.viewerVisibility).not.toBe('under_review_notice');
      expect(JSON.stringify(msg)).not.toContain('admission-fixture'); expect(h.wakes).toBe(1);
      for (const effect of ['recipients', 'reopenAllSeats', 'signalUnread', 'activity', 'touchDmThread']) expect(h.effects).not.toContain(effect);
      expect(h.mutations).toEqual([]); expect(h.dbDeletes).toEqual([]);
      if (surface === 'look') expect(h.accessReads).toEqual([{userId:28,verseKey:'aesthetic_club',verseId:9,threadId:'t-1'}]);
    });
    it(`${surface}: already visible insert with correlated release is never withdrawn`, async () => {
      setup(surface === 'look' ? 'look' : 'main'); h.insertVisibleAt = at;
      const r = await send(surface); expect(r.statusCode).toBe(surface === 'look' ? 200 : 201);
      expect(h.mutations).toEqual([]); expect(h.dbDeletes).toEqual([]);
    });
    it.each(['removed_notice','stripped'])('%s '+surface+' preserves current moderation projection', async visibility => {
      setup(surface === 'look' ? 'look' : 'main');
      const redact = row => ({ ...row, body: '[removed]', text: '[removed]', attachments: [], _moderation: {viewerVisibility:visibility} });
      if (surface === 'look') h.verseOwnerView = redact; else h.ownerView = row => row.id === 502 ? row : redact(row);
      const r = await send(surface); expect(r.statusCode).toBe(surface === 'look' ? 200 : 201);
      const msg = view(r,surface); expect(msg.attachments).toEqual([]); expect(msg._moderation.viewerVisibility).toBe(visibility);
      expect(surface === 'look' ? msg.text : msg.body).toBe('[removed]');
    });
    it.each(['missing','read_error','late_block_error','wrong_thread','wrong_sender','wrong_revision','not_visible','filtered','ledger_error','wrong_admission','wrong_owner','wrong_subject'])(`${surface}: %s is unknown with no cleanup`, async mode => {
      setup(surface === 'look' ? 'look' : 'main');
      const currentKey = surface === 'look' ? 'dmCurrent' : 'currentMessage', original = h[currentKey];
      if (mode === 'missing') h[currentKey] = () => null;
      if (mode === 'read_error') { h.currentError = Error('read failed'); h.dmReadError = {message:'read failed'}; }
      if (mode === 'late_block_error') { h.currentError = Error('blocked_contact'); h.dmReadError = {message:'blocked_contact'}; }
      if (mode === 'wrong_thread') h[currentKey] = () => ({...original(),threadId:3,thread_id:'other'});
      if (mode === 'wrong_sender') h[currentKey] = () => ({...original(),senderId:30,sender_subaccount_id:501});
      if (mode === 'not_visible') h[currentKey] = () => ({...original(),visibleAt:null,visible_at:null});
      if (mode === 'wrong_revision') h[currentKey] = () => { const row=original(); if(surface==='look')row.media_admission.revision='changed';else row.meta.mediaAdmission.revision='changed';return row; };
      if (mode === 'filtered') { h.ownerView = row => row.id === 502 ? row : null; h.verseOwnerView = () => null; }
      if (mode === 'ledger_error') h.admissionError = Error('ledger unavailable');
      const admission = h.admissionRow;
      if (mode === 'wrong_admission') h.admissionRow = () => ({...admission(),id:'other'});
      if (mode === 'wrong_owner') h.admissionRow = () => ({...admission(),owner_user_id:30});
      if (mode === 'wrong_subject') h.admissionRow = () => ({...admission(),subject_id:'other'});
      const r=await send(surface); expect([r.statusCode,r.body.code]).toEqual([503,'outcome_unknown']);
      expect(h.mutations).toEqual([]); expect(h.dbDeletes).toEqual([]);
      expect(surface==='look'?h.dbInserts.filter(([t])=>t==='dm_messages'):h.inserted).toHaveLength(1);
      expect(r.headers['Retry-After']).toBeUndefined();
    });
    it(`${surface}: outbox nudge failure does not change committed result`, async () => {
      setup(surface==='look'?'look':'main'); h.wakeError=Error('nudge unavailable');
      expect((await send(surface)).statusCode).toBe(surface==='look'?200:201);
    });
  }
  it('Main multipart GIF descriptor preserves the same current response', async()=>{
    setup(); const r=await send('main',true);expect(r.statusCode).toBe(201);expect(r.body.payload.body).toBe('current text');
  });
  it('Look Into revoked current access is unknown, without deleting the committed message',async()=>{
    setup('look'); h.accessError=Object.assign(Error('blocked_user'),{lookIntoAccess:true,status:403,code:'blocked_user'});
    const r=await send('look');expect([r.statusCode,r.body.code]).toEqual([503,'outcome_unknown']);expect(h.dbDeletes).toEqual([]);
  });
  it('Look Into opens the current sealed body before projecting it', async () => {
    const { resetKeyringCache } = await import('../shared/protectedData.js');
    const { messageColumns } = await import('../roraArch/contracts/protectedConversations.js');
    vi.stubEnv('RORA_PROTECTED_CONVERSATIONS', 'sealed');
    vi.stubEnv('RORA_DATA_KEY_ACTIVE', 'responsefixture');
    vi.stubEnv('RORA_DATA_KEY_RESPONSEFIXTURE', Buffer.alloc(32, 6).toString('base64'));
    resetKeyringCache();
    try {
      setup('look'); const current = h.dmCurrent;
      h.dmCurrent = () => { const row = current(); return { ...row, ...messageColumns({ table: 'dm_messages', id: row.id, text: 'current sealed text' }) }; };
      const r = await send('look'); expect(r.statusCode).toBe(200); expect(r.body.message.text).toBe('current sealed text');
      expect(r.body.message.content_enc).toBeUndefined(); expect(JSON.stringify(r.body)).not.toContain('original text');
    } finally { vi.unstubAllEnvs(); resetKeyringCache(); }
  });

});

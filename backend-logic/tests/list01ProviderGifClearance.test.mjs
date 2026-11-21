// REFINEMENT List 01 S1 ("gifs dont send"): a picker GIF in a Main DM, end to end through the REAL upload staging
// (uploadToBucket -> stageMediaUpload) and the REAL known-content stage, with production's matcher shape: Arachnid
// Shield plus PhotoDNA, whose clearances are recorded under its runtime generation ("photodna@<hex>"). The database
// is a fake that keeps migration 16's clearances and enforces migration 31's recorder lookup (owner, source digest
// and the exact matcher set). Before the fix the recorder got "v1:arachnid_shield,photodna", missed the clearance,
// and every send answered 503 media_upload_transient (prod logs 21 Nov 19:31-19:33Z, reason
// provider_clearance_unavailable). Database, storage, moderation and thread models are module mocks.
import { beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import sharp from "sharp";

const h = vi.hoisted(() => ({ bytes: null, inserted: [], clearances: [], stages: new Map(), recorder: [], objects: new Map() }));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../roraArch/services/gifProxyService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  resolveConfiguredGif: async () => ({ id: "fixture225", url: "https://media.giphy.com/media/fixture225/giphy.gif" }),
}));
vi.mock("../shared/publicAssetFetch.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchPublicAsset: async () => new Response(h.bytes, { status: 200 }),
}));
// Migration 16 (known_content_clearances), the upload registry and migration 31's recorder, as the API sees them.
vi.mock("../shared/supabaseAdmin.js", () => {
  const rpc = async (name, a) => {
    switch (name) {
      case "account_is_hidden": return { data: false, error: null };
      case "known_content_evidence_store_ready_v1": return { data: true, error: null };
      case "known_content_prior_matches_v1": return { data: [], error: null };
      case "known_content_prior_match_v1": return { data: false, error: null };
      case "record_known_content_clearances_v1":
        for (const d of a.p_sha256s) h.clearances.push({ owner: a.p_owner, sha256: d, matchers: a.p_matchers });
        return { data: null, error: null };
      case "known_content_clearances_v1":
        return { data: a.p_sha256s.filter((d) => h.clearances.some((c) => c.owner === a.p_owner && c.sha256 === d && c.matchers === a.p_matchers)), error: null };
      case "reserve_media_upload_v1": {
        const stage = h.stages.get(a.p_request_key) || { id: crypto.randomUUID(), object_id: crypto.randomUUID(), object_key: a.p_key, status: "reserved", sha256: a.p_sha256, owner: a.p_owner };
        h.stages.set(a.p_request_key, stage);
        return { data: { ...stage }, error: null };
      }
      case "finish_media_upload_v1": {
        for (const s of h.stages.values()) if (s.id === a.p_id) s.status = "stored";
        return { data: null, error: null };
      }
      case "register_media_upload_alias_v1": return { data: null, error: null };
      case "record_provider_gif_clearance_v1": {
        h.recorder.push(a);
        const stage = [...h.stages.values()].find((s) => s.id === a.p_stage);
        if (!stage || stage.owner !== a.p_owner || stage.sha256 !== a.p_sha256 || stage.status !== "stored") return { data: null, error: { code: "P0001", message: "provider_gif_stage_unavailable" } };
        const cleared = h.clearances.some((c) => c.owner === a.p_owner && c.sha256 === a.p_source_sha256 && c.matchers === a.p_matchers);
        return cleared ? { data: true, error: null } : { data: null, error: { code: "P0001", message: "provider_gif_l1_unavailable" } };
      }
      default: return { data: null, error: { code: "PGRST202" } };
    }
  };
  const storage = {
    getBucket: async () => ({ data: { public: false }, error: null }),
    from: () => ({
      upload: async (key, buffer) => { h.objects.set(key, Buffer.from(buffer)); return { error: null }; },
      download: async (key) => ({ data: h.objects.has(key) ? new Blob([h.objects.get(key)]) : null, error: h.objects.has(key) ? null : { message: "missing" } }),
    }),
  };
  return { supabaseAdmin: { rpc, storage } };
});
vi.mock("../shared/db.js", () => {
  const from = () => {
    const chain = { select: () => chain, eq: () => chain, in: () => chain, limit: () => chain, order: () => chain, maybeSingle: () => chain, single: () => chain,
      then: (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject) };
    return chain;
  };
  return { supabase: { from, rpc: () => Promise.resolve({ data: null, error: null }) } };
});
vi.mock("../shared/rateLimit.js", () => ({ rateLimit: () => (_req, _res, next) => next(), rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../roraArch/services/mainPostAccess.js", () => ({ refreshSharedPostMessages: async (rows) => rows, sharedPostId: () => null, accessiblePostReference: async () => true }));
vi.mock("../roraArch/contracts/directMessagePolicy.js", () => ({ checkDirectMessagePolicy: async () => ({ allowed: true }), checkMinorDirectThread: async () => ({ allowed: true }) }));
vi.mock("../roraArch/models/blockModel.js", () => ({
  isBlocked: async () => false, filterRestrictorsOf: async () => [], getBidirectionalBlockedIds: async () => [], getRestrictedUserIds: async () => [],
}));
vi.mock("../roraArch/models/messageSignalModel.js", () => ({
  SIGNAL_SOURCES: { DIRECT: "direct", LOOK_INTO: "look_into" },
  directRecipients: async () => [30], lookIntoRecipients: async () => [], signalUnread: async () => 1, clearUnreadSignals: async () => 0,
}));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateMainDm: async () => {}, moderateVerseDm: async () => {},
  filterMainMessages: async (rows) => rows, filterVerseDmMessages: async (rows) => rows,
}));
vi.mock("../shared/mediaWorkerDispatch.js", () => ({ requestMediaWorkerDispatch: () => {} }));
vi.mock("../roraArch/services/mediaReleaseDrainer.js", () => ({ noteMediaAdmissionPending: () => {}, wakeMediaReleaseDrainer: () => {} }));
vi.mock("../roraArch/models/mediaAdmissionModel.js", () => ({ latestAdmission: async () => null, latestAdmissions: async () => new Map(), admitSlotMedia: async () => ({}) }));
vi.mock("../roraArch/reliability/operationIdentity.js", async (importOriginal) => ({
  ...(await importOriginal()),
  requestOperation: async (req, userId, kind) => ({ id: req.headers["idempotency-key"], userId: Number(userId), kind, requestHash: "h", secret: "s", context: "c" }),
  readOperationResult: async () => null,
  operationTombstoned: async () => false,
}));
vi.mock("../roraArch/models/messagingModel.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    visibleAtOf: real.visibleAtOf,
    getThreadForUser: async (_userId, threadId) => ({ thread: { id: threadId, kind: "dm", participants: [{ userId: 28 }, { userId: 30 }] }, messages: [] }),
    findMessageForParticipant: async () => null,
    addMessage: async (args) => {
      h.inserted.push(args);
      return { id: 9001, thread_id: args.threadId, sender_id: args.senderUserId, body: args.body, meta: args.meta, attachments: args.meta.attachments || null,
        created_at: "2026-11-21T19:31:54.000Z", visible_at: args.held ? null : "2026-11-21T19:31:54.000Z" };
    },
    markThreadRead: async () => ({ changed: false }),
    reopenAllSeats: async () => 0,
  };
});

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
const caps = await import("../shared/schemaCapabilities.js");
const { createKnownContentStage, __setKnownContentStageForTests } = await import("../mediaArch/knownContent/admissionStage.js");
const { supabaseAdmin } = await import("../shared/supabaseAdmin.js");
const messaging = await import("../roraArch/services/messagingService.js");

const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "fixture@example.invalid" };
const GENERATION = "0123456789abcdef";
const matcher = (id, generation = null) => ({ id, enabled: true, calls: 0,
  ...(generation ? { mediaClasses: new Set(["image", "animated_image"]), status: () => ({ state: "ready" }), generation: () => generation } : {}),
  async match() { this.calls += 1; return { status: "no_match", provider: id }; } });
// Production's shape (health 21 Nov: arachnid_shield + photodna, ready): PhotoDNA names its clearances with its generation.
function productionStage() {
  return createKnownContentStage({ env: ENV, db: supabaseAdmin, reporter: {}, handleMatch: vi.fn(), log: { info() {}, warn() {}, error() {} },
    registry: { enabled: [matcher("arachnid_shield"), matcher("photodna", GENERATION)], describe: () => [] },
    matchFence: { has: () => false, add() {}, refresh: async () => true } });
}
const gif = { provider: "giphy", providerId: "fixture225", url: "https://media.giphy.com/media/fixture225/giphy.gif", width: 3, height: 3 };
function req(body, key = crypto.randomUUID()) {
  const headers = { "idempotency-key": key };
  return { user: { id: 28 }, session: { user: { id: 28 } }, body, files: [], params: {}, query: {}, headers, get: (n) => headers[String(n).toLowerCase()] };
}
function res() {
  const out = { statusCode: 200, body: undefined };
  out.status = (c) => { out.statusCode = c; return out; };
  out.json = (b) => { out.body = b; return out; };
  out.set = () => out;
  return out;
}

beforeEach(async () => {
  h.bytes = await sharp({ create: { width: 3, height: 3, channels: 3, background: "#4477aa" } }).gif().toBuffer();
  h.inserted = []; h.clearances = []; h.stages = new Map(); h.recorder = []; h.objects = new Map();
  caps.__setSchemaCapability(null);
  for (const key of Object.values(caps.CAPABILITY_KEYS)) caps.__setSchemaCapability(key, true);
  __setKnownContentStageForTests(null);
});

describe("List 01 S1: a picker GIF sends in a Main DM with PhotoDNA enabled", () => {
  it("sends: 201, the clearance is found under the generation-qualified matcher set, the GIF is held for admission", async () => {
    __setKnownContentStageForTests(productionStage());
    const r = res();
    await messaging.sendMessage(req({ threadId: 2, gif }), r);
    expect(r.statusCode).toBe(201);
    const expected = `v1:arachnid_shield,photodna@${GENERATION}`;
    expect(h.clearances.map((c) => c.matchers)).toContain(expected);
    expect(h.recorder).toHaveLength(1);
    expect(h.recorder[0]).toMatchObject({ p_owner: 28, p_provider: "giphy", p_provider_id: "fixture225", p_source_sha256: sha(h.bytes), p_matchers: expected });
    expect(h.inserted).toHaveLength(1);
    expect(h.inserted[0].meta.attachments[0]).toMatchObject({ type: "gif", provider: "giphy", providerId: "fixture225" });
    expect(h.inserted[0].held).toBe(true);
  });

  it("regression (the 4689ed29 shape): ids without the generation miss the clearance and the send is refused 503", async () => {
    const real = productionStage();
    __setKnownContentStageForTests({ ...real, admit: async (args) => { const { matchers: _dropped, ...known } = await real.admit(args); return known; } });
    const r = res();
    await messaging.sendMessage(req({ threadId: 2, gif }), r);
    expect(r.statusCode).toBe(503);
    expect(r.body).toMatchObject({ code: "media_upload_transient" });
    expect(h.recorder[0].p_matchers).toBe("v1:arachnid_shield,photodna");
    expect(h.inserted).toHaveLength(0);
  });
});

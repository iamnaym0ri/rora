// Round 2.2.6 S-04: the owner's "Cloudflare CSAM notice" (Cloudflare's CSAM Scanning Tool has no detection API; it
// emails file paths). Service: resolve → withhold FIRST → service-authority read → normal match handling. Route: the
// REAL privilege router, root only, step-up bound to the location digest, audit before the change. MOCKS ONLY: the
// "file" is a benign generated buffer and the match handler is a recorder; nothing is scanned or reported.
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import crypto from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://media.fixture.invalid";
process.env.RORA_MEDIA_REFERENCE_SECRET = "fixture-media-reference-secret-0123456789";
process.env.SUPABASE_MEDIA_BUCKET = "rora-media";

const mocks = vi.hoisted(() => {
  const ROOT = { id: "11111111-1111-4111-8111-111111111111", username: "root", tier: "root", status: "active" };
  const state = { actor: { ...ROOT }, audits: [], intents: [], notices: [] };
  const supabase = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }), rpc: async () => ({ data: null, error: null }) };
  return { state, ROOT, supabase };
});
vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
// The route's real service uses the admin client: it records the withhold call (after the audit row) and answers
// already_withheld, so the success path runs end to end without any match handling.
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: {
  rpc: async (name, args) => { mocks.state.notices.push({ name, args, auditsBefore: mocks.state.audits.length }); return { data: "already_withheld", error: null }; },
  from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }),
  storage: { from: () => ({ download: async () => ({ data: null, error: { message: "unused" } }) }) },
} }));
vi.mock("../mediaArch/mediaInvalidation.js", () => ({ dispatchMediaInvalidation: async () => {} }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null), filterLifecycleContent: async (x) => x }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: true })) }));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: true, remaining: 99, resetAt: Date.now() + 60_000 })),
  getRateLimitHealth: vi.fn(async () => ({ backend: "memory", configured: true, ready: true, latencyMs: 1 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => ({
  validateSession: vi.fn(async () => ({ account: mocks.state.actor, session: { id: "22222222-2222-4222-8222-222222222222" } })),
  isSafetySystemActor: () => false,
}));
vi.mock("../moderationArch/privilege/executionIntentService.js", () => ({
  issueIntent: vi.fn(),
  consumeIntent: vi.fn(async (args) => {
    mocks.state.intents.push(args);
    if (args.plaintextToken !== "intent-ok") throw Object.assign(new Error("denied"), { status: 403, code: "intent_denied" });
    return { intentId: "intent-1" };
  }),
}));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordPrivilegedEvent: vi.fn(async () => {}), getSubjectAuditTrail: vi.fn(async () => []) }));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => ({
  recordAuditEvent: async () => ({ ok: true }),
  recordAuditEventRequired: async (params) => { mocks.state.audits.push({ ...params, at: mocks.state.notices.length }); return { ok: true }; },
}));
vi.mock("../moderationArch/moderation/policyService.js", () => ({ getActivePolicy: vi.fn(async () => ({ id: 1, version: "active", policy_config: {} })), invalidatePolicyCache: vi.fn(() => {}) }));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({ invalidateEmergencyCache: vi.fn(() => {}) }));

const notice = await import("../mediaArch/knownContent/cloudflareNotice.js");
const { mintObjectReference, resetMediaReferenceKeys } = await import("../mediaArch/mediaReference.js");
const { resetMediaBucketRegistry } = await import("../mediaArch/mediaContract.js");
const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { isPrivPortalApiPath } = await import("../moderationArch/privilege/privPortalRouteAllowlist.js");
const { canDo } = await import("../moderationArch/privilege/privilegePolicyGate.js");
const { EXECUTION_INTENT_REQUIRED } = await import("../moderationArch/privilege/privilegeSafetyGuard.js");
resetMediaBucketRegistry?.(); resetMediaReferenceKeys?.();

const KEY = "posts/77/fixture-image.png";
const BYTES = Buffer.from("benign generated fixture bytes");
const reference = mintObjectReference({ bucket: "rora-media", objectKey: KEY });
const GATEWAY_URL = `https://media.fixture.invalid/media/v1/o/${reference}`;

function db({ withhold = "withheld", owner = 77, bytes = BYTES, withholdError = null } = {}) {
  const calls = [];
  return { calls,
    rpc: async (name, args) => { calls.push(["rpc", name, args]); return withholdError ? { data: null, error: withholdError } : { data: withhold, error: null }; },
    from: (table) => ({ select: () => ({ eq: (c1, v1) => ({ eq: (c2, v2) => ({ maybeSingle: async () => { calls.push(["read", table, v1, v2]); return { data: owner == null ? null : { owner_user_id: owner }, error: null }; } }) }) }) }),
    storage: { from: (bucket) => ({ download: async (key) => { calls.push(["download", bucket, key]); return bytes ? { data: { arrayBuffer: async () => bytes, type: "image/png" }, error: null } : { data: null, error: { message: "gone" } }; } }) },
  };
}
const recorder = () => { const seen = []; const fn = async (args) => { seen.push(args); return { caseReference: "RORA-00000000-0000-4000-8000-000000000045", evidenceId: "e-45", steps: { recorded: true, suspended: true, sealed: true, reported: "reporting", alerted: true } }; }; fn.seen = seen; return fn; };
const ACTOR = mocks.ROOT.id;

describe("service", () => {
  test("location: a gateway URL and a bare gateway path resolve; anything else is refused", () => {
    expect(notice.resolveNoticeLocation(GATEWAY_URL)).toEqual({ bucket: "rora-media", objectKey: KEY });
    expect(notice.resolveNoticeLocation(`/media/v1/o/${reference}`)).toEqual({ bucket: "rora-media", objectKey: KEY });
    for (const bad of ["", "https://evil.invalid/media/v1/o/" + reference, "/media/v1/o/forged.tag", "not a url", "x".repeat(3000)]) expect(notice.resolveNoticeLocation(bad)).toBeNull();
  });

  test("withholds FIRST, then reads the bytes with service authority, then runs the normal match handling", async () => {
    const d = db(); const handleMatch = recorder(); const dispatch = vi.fn(async () => {});
    const out = await notice.processCloudflareCsamNotice({ location: GATEWAY_URL, actorId: ACTOR, db: d, handleMatch, dispatchInvalidation: dispatch, log: { warn() {}, error() {} } });
    expect(d.calls.map((c) => c.slice(0, 2).join(":"))).toEqual(["rpc:withhold_media_object_v1", "read:owned_media_objects", "download:rora-media"]);
    expect(d.calls[0][2]).toEqual({ p_bucket: "rora-media", p_key: KEY, p_sha256: null, p_actor: `cloudflare_notice:${ACTOR}` });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(handleMatch.seen).toHaveLength(1);
    const call = handleMatch.seen[0];
    expect(call.bytes.equals(BYTES)).toBe(true); expect(call.uploaderUserId).toBe(77); expect(call.mime).toBe("image/png");
    expect(call.context).toMatchObject({ surface: "cloudflare_notice", publiclyAvailable: true, folder: "posts/77" });
    expect(call.matches).toEqual([{ provider: "cloudflare_csam_scanning", matchRef: { classification: "cloudflare_csam_match", test: false } }]);
    expect(out).toEqual({ status: "withheld", bytes: "sealed_and_handled", caseReference: "RORA-00000000-0000-4000-8000-000000000045", evidenceId: "e-45",
      steps: { recorded: true, suspended: true, sealed: true, reported: "reporting", alerted: true }, ownerKnown: true });
  });

  test("a re-paste of a withheld object runs nothing again (one notice never opens two cases or reports)", async () => {
    const d = db({ withhold: "already_withheld" }); const handleMatch = recorder();
    expect(await notice.processCloudflareCsamNotice({ location: GATEWAY_URL, actorId: ACTOR, db: d, handleMatch, dispatchInvalidation: async () => {}, log: { warn() {}, error() {} } })).toEqual({ status: "already_withheld" });
    expect(d.calls.map((c) => c[0])).toEqual(["rpc"]); expect(handleMatch.seen).toHaveLength(0);
  });

  test("unreadable bytes: still withheld, no match handling, the owner is told to file by hand", async () => {
    const d = db({ bytes: null }); const handleMatch = recorder();
    expect(await notice.processCloudflareCsamNotice({ location: GATEWAY_URL, actorId: ACTOR, db: d, handleMatch, dispatchInvalidation: async () => {}, log: { warn() {}, error() {} } })).toEqual({ status: "withheld", bytes: "unavailable" });
    expect(handleMatch.seen).toHaveLength(0);
  });

  test("an object with no owner (seed or shared media) is still handled; refusals write nothing", async () => {
    const d = db({ owner: null }); const handleMatch = recorder();
    const out = await notice.processCloudflareCsamNotice({ location: GATEWAY_URL, actorId: ACTOR, db: d, handleMatch, dispatchInvalidation: async () => {}, log: { warn() {}, error() {} } });
    expect(out.ownerKnown).toBe(false); expect(handleMatch.seen[0].uploaderUserId).toBeNull();
    for (const [args, code] of [[{ location: "nope", actorId: ACTOR }, "notice_location_unknown"], [{ location: GATEWAY_URL, actorId: "x" }, "notice_actor_required"],
      [{ location: GATEWAY_URL, actorId: ACTOR, resolve: () => ({ bucket: "child-safety-evidence", objectKey: "a.seal" }) }, "notice_location_unknown"]]) {
      const quiet = db();
      await expect(notice.processCloudflareCsamNotice({ ...args, db: quiet, handleMatch: recorder() })).rejects.toMatchObject({ code });
      expect(quiet.calls).toEqual([]);
    }
    await expect(notice.processCloudflareCsamNotice({ location: GATEWAY_URL, actorId: ACTOR, db: db({ withholdError: { code: "08006" } }), handleMatch: recorder() })).rejects.toMatchObject({ code: "notice_withhold_unavailable", status: 503 });
  });
});

describe("route", () => {
  const app = () => { const a = express(); a.use(cookieParser()); a.use(express.json()); a.use("/priv", privilegeRouter); return a; };
  const post = (body) => request(app()).post("/priv/safety/cloudflare-notices").set("Cookie", "priv_csrf=t; priv_session=s").set("x-priv-csrf-token", "t").send(body);
  beforeEach(() => { Object.assign(mocks.state, { actor: { ...mocks.ROOT }, audits: [], intents: [], notices: [] }); });

  test("one allowlisted shape; root only, with an action-bound step-up intent", () => {
    expect(isPrivPortalApiPath("/safety/cloudflare-notices")).toBe(true);
    for (const bad of ["/safety/cloudflare-notices/1", "/safety/cloudflare"]) expect(isPrivPortalApiPath(bad)).toBe(false);
    expect(canDo({ tier: "root" }, "record_cloudflare_csam_notice")).toBe(true);
    for (const tier of ["admin", "mod"]) expect(canDo({ tier }, "record_cloudflare_csam_notice")).toBe(false);
    expect(EXECUTION_INTENT_REQUIRED.has("record_cloudflare_csam_notice")).toBe(true);
  });

  test("an admin is refused before anything; a bad location before the intent; the intent binds the location digest", async () => {
    mocks.state.actor = { ...mocks.ROOT, tier: "admin" };
    expect((await post({ location: GATEWAY_URL, intentToken: "intent-ok" })).status).toBe(403);
    expect([mocks.state.audits, mocks.state.intents]).toEqual([[], []]);
    mocks.state.actor = { ...mocks.ROOT };
    const bad = await post({ location: "https://evil.invalid/x", intentToken: "intent-ok" });
    expect([bad.status, bad.body.code, mocks.state.intents.length]).toEqual([400, "notice_location_unknown", 0]);
    const denied = await post({ location: GATEWAY_URL, intentToken: "wrong" });
    expect(denied.status).toBe(403); expect(mocks.state.audits).toEqual([]);
    const sha = crypto.createHash("sha256").update(GATEWAY_URL).digest("hex");
    expect(mocks.state.intents.at(-1)).toMatchObject({ action: "record_cloudflare_csam_notice", targetType: "platform", targetId: "cloudflare-csam-notice" });
    expect(JSON.stringify(mocks.state.intents.at(-1))).toContain(sha);
  });

  test("with the intent: the audit row (digest only) precedes the withhold; the service answer comes back", async () => {
    const res = await post({ location: GATEWAY_URL, intentToken: "intent-ok" });
    expect([res.status, res.body]).toEqual([200, { ok: true, status: "already_withheld" }]);
    const sha = crypto.createHash("sha256").update(GATEWAY_URL).digest("hex");
    expect(mocks.state.audits).toEqual([expect.objectContaining({ actionType: "cloudflare_csam_notice_recorded", payload: { locationSha256: sha } })]);
    expect(JSON.stringify(mocks.state.audits)).not.toContain(reference);
    expect(mocks.state.notices).toEqual([{ name: "withhold_media_object_v1", args: expect.objectContaining({ p_bucket: "rora-media", p_key: KEY }), auditsBefore: 1 }]);
  });
});

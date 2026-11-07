// Round 2.2.6 S-04: the owner's "Cloudflare CSAM notice" (Cloudflare's CSAM Scanning Tool has no detection API; it
// emails file paths). Service: resolve → withhold FIRST → service-authority read → normal match handling. Route: the
// REAL privilege router, root only, step-up bound to the location digest, audit before the change. MOCKS ONLY: the
// "file" is a benign generated buffer and the match handler is a recorder; nothing is scanned or reported.
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import crypto from "node:crypto";
import fs from "node:fs";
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
// The route's real service uses the admin client: it records the intake call (after the audit row) and answers a
// completed intake, so the success path runs end to end without any match handling.
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: {
  rpc: async (name, args) => { mocks.state.notices.push({ name, args, auditsBefore: mocks.state.audits.length });
    return { data: { intakeId: "00000000-0000-4000-8000-0000000000aa", state: "handled", withhold: "already_withheld", busy: false, caseReference: "RORA-CASE-ROUTE" }, error: null }; },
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

// A JS model of migration 45's intake (begin / advance; the SQL itself is proven in cloudflareNoticeWithhold.pgproof.mjs):
// one intake per object and withhold episode, a claim lease, the documented transitions.
function intakeDb({ owner = 77, ownerErrors = 0, downloads = ["ok"], beginError = null } = {}) {
  // `recorded`: evidence ids the (modelled) database holds a recorded or fallback row for.
  const calls = [], intakes = new Map(), recorded = new Set();
  let withheld = false, clock = 0, ownerFails = ownerErrors;
  const queue = [...downloads];
  const view = (i) => ({ ...i });
  const stamp = () => new Date(Date.parse("2026-11-07T12:00:00Z") + clock).toISOString();
  const d = { calls, intakes, recorded, tick: (ms) => { clock += ms; },
    rpc: async (name, a) => {
      calls.push(["rpc", name, a]);
      if (name === "begin_cloudflare_notice_v1") {
        if (beginError) return { data: null, error: beginError };
        const withhold = withheld ? "already_withheld" : "withheld"; withheld = true;
        const key = `${a.p_bucket}/${a.p_key}`;
        let i = intakes.get(key), created = false;
        if (!i) { i = { intakeId: `00000000-0000-4000-8000-${String(intakes.size + 1).padStart(12, "0")}`, state: "open", attempts: 0, token: null, lease: -1, evidenceId: null, caseReference: null, handlingStartedAt: null }; intakes.set(key, i); created = true; }
        if (["handled", "manual"].includes(i.state)) return { data: { intakeId: i.intakeId, state: i.state, created: false, withhold, busy: false, caseReference: i.caseReference, evidenceId: i.evidenceId }, error: null };
        if (i.token && i.lease > clock) return { data: { intakeId: i.intakeId, state: i.state, created: false, withhold, busy: true }, error: null };
        const lastActivityAt = i.updatedAt ?? null;
        i.token = crypto.randomUUID(); i.lease = clock + a.p_lease_seconds * 1000; // a claim is not activity (updatedAt unchanged)
        return { data: { intakeId: i.intakeId, state: i.state, created, withhold, busy: false, token: i.token, evidenceId: i.evidenceId, attempts: i.attempts, handlingStartedAt: i.handlingStartedAt, lastActivityAt }, error: null };
      }
      if (name === "advance_cloudflare_notice_v1") {
        const i = [...intakes.values()].find((x) => x.intakeId === a.p_intake);
        if (!i || i.token !== a.p_token || i.lease <= clock) return { data: null, error: { message: "cloudflare_notice_claim_lost" } };
        // Migration 45 after iMac #2163: unresolved keeps the evidence id; a replacement only when the database holds no
        // row for the old id and the attempt has settled for 120 s.
        const ok = (a.p_state === "open" && i.state === "open" && a.p_failure)
          || (a.p_state === "handling" && ["open", "unresolved"].includes(i.state) && a.p_evidence && a.p_evidence !== i.evidenceId)
          || (a.p_state === "heartbeat" && i.state === "handling") || (a.p_state === "unresolved" && ["handling", "unresolved"].includes(i.state) && a.p_failure)
          || (a.p_state === "handled" && ["handling", "unresolved"].includes(i.state)) || (a.p_state === "manual" && ["open", "handling", "unresolved"].includes(i.state) && a.p_failure);
        if (!ok) return { data: null, error: { message: "cloudflare_notice_transition_invalid" } };
        if (a.p_state === "handling" && i.state === "unresolved") {
          if (recorded.has(i.evidenceId)) return { data: null, error: { message: "cloudflare_notice_attempt_recorded" } };
          if (Date.parse(i.updatedAt) > Date.parse(stamp()) - 120_000) return { data: null, error: { message: "cloudflare_notice_attempt_settling" } };
        }
        i.updatedAt = stamp();
        if (a.p_state === "heartbeat") { i.lease = clock + a.p_lease_seconds * 1000; i.heartbeats = (i.heartbeats || 0) + 1; return { data: "handling", error: null }; }
        if (a.p_state === "open") Object.assign(i, { attempts: i.attempts + 1, lastFailure: a.p_failure, token: null, lease: -1 });
        if (a.p_state === "unresolved") Object.assign(i, { state: "unresolved", attempts: i.attempts + 1, lastFailure: a.p_failure, token: null, lease: -1 });
        if (a.p_state === "handling") Object.assign(i, { state: "handling", evidenceId: a.p_evidence, ownerState: a.p_owner_state, handlingStartedAt: new Date(Date.parse("2026-11-07T12:00:00Z") + clock).toISOString(), lease: clock + a.p_lease_seconds * 1000 });
        if (a.p_state === "handled") Object.assign(i, { state: "handled", caseReference: a.p_case, token: null, lease: -1 });
        if (a.p_state === "manual") Object.assign(i, { state: "manual", lastFailure: a.p_failure, attempts: i.attempts + 1, token: null, lease: -1 });
        return { data: a.p_state, error: null };
      }
      return { data: null, error: { code: "PGRST202" } };
    },
    from: (table) => ({ select: () => ({ eq: (c1, v1) => ({ eq: (c2, v2) => ({ maybeSingle: async () => {
      calls.push(["read", table, v1, v2]);
      if (ownerFails > 0) { ownerFails -= 1; return { data: null, error: { code: "08006" } }; }
      return { data: owner == null ? null : { owner_user_id: owner }, error: null };
    } }) }) }) }),
    storage: { from: (bucket) => ({ download: async (key) => {
      calls.push(["download", bucket, key]);
      const next = queue.length > 1 ? queue.shift() : queue[0];
      if (next === "ok") return { data: { arrayBuffer: async () => BYTES, type: "image/png" }, error: null };
      if (next === "missing") return { data: null, error: { statusCode: "404", message: "Object not found" } };
      return { data: null, error: { statusCode: "503", message: "temporary" } };
    } }) },
  };
  d.view = (key = `rora-media/${KEY}`) => view(intakes.get(key));
  return d;
}
const recorder = () => { const seen = []; const fn = async (args) => { seen.push(args); return { caseReference: "RORA-00000000-0000-4000-8000-000000000045", evidenceId: args.evidenceId, steps: { recorded: true, suspended: true, sealed: true, reported: "reporting", alerted: true } }; }; fn.seen = seen; return fn; };
const ACTOR = mocks.ROOT.id;
const quietLog = { warn() {}, error() {}, info() {} };
const ENV = { RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const run = (d, extra = {}) => notice.processCloudflareCsamNotice({ location: GATEWAY_URL, actorId: ACTOR, db: d, dispatchInvalidation: async () => {}, log: quietLog, env: ENV,
  manualAlert: async () => ({ sent: true }), sleepImpl: async () => {}, attemptState: async () => ({ known: true, exists: false }), ...extra });

describe("service", () => {
  test("location: a gateway URL and a bare gateway path resolve; anything else is refused", () => {
    expect(notice.resolveNoticeLocation(GATEWAY_URL)).toEqual({ bucket: "rora-media", objectKey: KEY });
    expect(notice.resolveNoticeLocation(`/media/v1/o/${reference}`)).toEqual({ bucket: "rora-media", objectKey: KEY });
    for (const bad of ["", "https://evil.invalid/media/v1/o/" + reference, "/media/v1/o/forged.tag", "not a url", "x".repeat(3000)]) expect(notice.resolveNoticeLocation(bad)).toBeNull();
  });

  test("withhold and the intake first (one step), then the owner and bytes with service authority; the evidence id is recorded before the normal match handling", async () => {
    const d = intakeDb(); const handleMatch = recorder(); const dispatch = vi.fn(async () => {});
    const out = await run(d, { handleMatch, dispatchInvalidation: dispatch, newEvidenceId: () => "00000000-0000-4000-8000-0000000000e1" });
    expect(d.calls.map((c) => (c[0] === "rpc" ? `rpc:${c[1]}${c[1] === "advance_cloudflare_notice_v1" ? `:${c[2].p_state}` : ""}` : `${c[0]}:${c[1]}`)))
      .toEqual(["rpc:begin_cloudflare_notice_v1", "read:owned_media_objects", "download:rora-media", "rpc:advance_cloudflare_notice_v1:handling", "rpc:advance_cloudflare_notice_v1:handled"]);
    expect(d.calls[0][2]).toEqual({ p_bucket: "rora-media", p_key: KEY, p_actor: `cloudflare_notice:${ACTOR}`, p_lease_seconds: 600 });
    expect(d.calls[3][2]).toMatchObject({ p_evidence: "00000000-0000-4000-8000-0000000000e1", p_owner_state: "known", p_lease_seconds: 600 });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(handleMatch.seen).toHaveLength(1);
    const call = handleMatch.seen[0];
    expect(call.bytes.equals(BYTES)).toBe(true); expect(call.uploaderUserId).toBe(77); expect(call.mime).toBe("image/png"); expect(call.evidenceId).toBe("00000000-0000-4000-8000-0000000000e1");
    expect(call.context).toMatchObject({ surface: "cloudflare_notice", publiclyAvailable: true, folder: "posts/77" });
    expect(call.matches).toEqual([{ provider: "cloudflare_csam_scanning", matchRef: { classification: "cloudflare_csam_match", test: false } }]);
    expect(out).toEqual({ status: "handled", intakeId: d.view().intakeId, caseReference: "RORA-00000000-0000-4000-8000-000000000045", evidenceId: "00000000-0000-4000-8000-0000000000e1",
      steps: { recorded: true, suspended: true, sealed: true, reported: "reporting", alerted: true }, ownerKnown: true });
    expect(d.view()).toMatchObject({ state: "handled", caseReference: "RORA-00000000-0000-4000-8000-000000000045" });
    // A re-paste of a handled notice runs nothing again (one notice never opens two cases or reports).
    expect(await run(d, { handleMatch })).toEqual({ status: "already_handled", intakeId: d.view().intakeId, outcome: "handled", caseReference: "RORA-00000000-0000-4000-8000-000000000045" });
    expect(handleMatch.seen).toHaveLength(1);
  });

  test("R1 (iMac fixture): a temporary storage failure is NOT completion; the re-paste reads the bytes and runs the handling once", async () => {
    const d = intakeDb({ downloads: ["transient", "ok"] }); const handleMatch = recorder();
    expect(await run(d, { handleMatch })).toMatchObject({ status: "incomplete", step: "bytes", reason: "bytes_unavailable", retry: true, attempts: 1 });
    expect(handleMatch.seen).toHaveLength(0); expect(d.view()).toMatchObject({ state: "open", attempts: 1, token: null });
    expect((await run(d, { handleMatch })).status).toBe("handled");
    expect(d.calls.filter((c) => c[0] === "download")).toHaveLength(2); expect(handleMatch.seen).toHaveLength(1);
    expect((await run(d, { handleMatch })).status).toBe("already_handled"); expect(handleMatch.seen).toHaveLength(1);
  });

  test("R1 (iMac fixture): a failed owner lookup is not an ownerless object; the re-paste finds the owner and suspends", async () => {
    const d = intakeDb({ ownerErrors: 1 }); const handleMatch = recorder();
    expect(await run(d, { handleMatch })).toMatchObject({ status: "incomplete", step: "owner", reason: "owner_unavailable" });
    expect(handleMatch.seen).toHaveLength(0); expect(d.calls.some((c) => c[0] === "download")).toBe(false);
    const out = await run(d, { handleMatch });
    expect(out.ownerKnown).toBe(true); expect(handleMatch.seen).toHaveLength(1); expect(handleMatch.seen[0].uploaderUserId).toBe(77);
  });

  test("a proven ownerless object (seed or shared media) is still handled, with no uploader", async () => {
    const d = intakeDb({ owner: null }); const handleMatch = recorder();
    const out = await run(d, { handleMatch });
    expect(out.ownerKnown).toBe(false); expect(handleMatch.seen[0].uploaderUserId).toBeNull(); expect(d.view().ownerState).toBe("absent");
  });

  test("bytes gone, or still unreadable after the bounded attempts: manual (recorded) and the owner alert, retried; never 'handled'", async () => {
    const alerts = []; let tries = 0;
    const manualAlert = async (a) => { tries += 1; if (tries === 1) throw new Error("smtp down"); alerts.push(a); return { sent: true }; };
    const gone = intakeDb({ downloads: ["missing"] });
    const out = await run(gone, { handleMatch: recorder(), manualAlert });
    expect(out).toEqual({ status: "manual", intakeId: gone.view().intakeId, reason: "bytes_absent", alerted: true, recorded: true });
    expect(alerts).toEqual([{ to: "owner@example.invalid", intakeId: gone.view().intakeId, failure: "bytes_absent" }]); expect(tries).toBe(2);
    expect(await run(gone, { handleMatch: recorder() })).toMatchObject({ status: "already_handled", outcome: "manual" });
    const flaky = intakeDb({ downloads: ["transient"] }); const handleMatch = recorder();
    expect((await run(flaky, { handleMatch })).status).toBe("incomplete");
    expect((await run(flaky, { handleMatch })).status).toBe("incomplete");
    expect(await run(flaky, { handleMatch })).toMatchObject({ status: "manual", reason: "bytes_unavailable" });
    expect(handleMatch.seen).toHaveLength(0); expect(flaky.view().state).toBe("manual");
    // The alert text names the intake and the reason only: no path, URL or user data.
    const sent = [];
    await notice.sendNoticeManualAlert({ to: "owner@example.invalid", intakeId: "i-1", failure: "bytes_absent", send: async (m) => { sent.push(m); return { sent: true }; } });
    expect(sent[0].text).toMatch(/No evidence was sealed, no case was opened and no report was filed for this notice by Rora/);
    expect(JSON.stringify(sent)).not.toMatch(/posts\/77|media\.fixture|fixture-image/);
  });

  test("interrupted after the evidence id was recorded: a durable attempt finishes with no second case; an empty one is waited for, then handed over (never a second handler)", async () => {
    const T0 = Date.parse("2026-11-07T12:00:00Z");
    const never = async () => new Promise(() => {});
    // Crash between the handling record and the end of the handler (the handler never returned).
    const d = intakeDb();
    void run(d, { handleMatch: never, newEvidenceId: () => "00000000-0000-4000-8000-0000000000e1" });
    await new Promise((r) => setTimeout(r, 20));
    expect(d.view()).toMatchObject({ state: "handling", evidenceId: "00000000-0000-4000-8000-0000000000e1" });
    expect((await run(d, { handleMatch: recorder() })).status).toBe("in_progress"); // the claim is still live
    d.tick(601_000);
    // (a) the attempt left a durable record: handled, no second handler call.
    const handleMatch = recorder(); const seenState = [];
    const recorded = await run(d, { handleMatch, attemptState: async (_db, id) => { seenState.push(id); return { known: true, exists: true, durable: true, caseReference: "RORA-CASE-7" }; } });
    expect(recorded).toEqual({ status: "handled", intakeId: d.view().intakeId, resumed: true, caseReference: "RORA-CASE-7", evidenceId: "00000000-0000-4000-8000-0000000000e1" });
    expect(seenState).toEqual(["00000000-0000-4000-8000-0000000000e1"]); expect(handleMatch.seen).toHaveLength(0);
    // (b) it left nothing: within the orphan window (since the last activity) answer in_progress; after it, hand it
    // to the owner (manual + alert). Never a second handler, never a new evidence id.
    const e = intakeDb(); const alerts = [];
    void run(e, { handleMatch: never, newEvidenceId: () => "00000000-0000-4000-8000-0000000000e2" });
    await new Promise((r) => setTimeout(r, 20));
    e.tick(601_000);
    const again = recorder();
    expect((await run(e, { handleMatch: again, now: () => T0 + 602_000 })).status).toBe("in_progress");
    e.tick(20 * 60_000);
    const late = await run(e, { handleMatch: again, now: () => T0 + 40 * 60_000, manualAlert: async (m) => { alerts.push(m); return { sent: true }; } });
    expect(late).toMatchObject({ status: "manual", reason: "attempt_unfinished", alerted: true, recorded: true });
    expect(again.seen).toHaveLength(0); expect(e.view()).toMatchObject({ state: "manual", evidenceId: "00000000-0000-4000-8000-0000000000e2" });
    expect(alerts.map((m) => m.failure)).toEqual(["attempt_unfinished"]);
    // (b2) a record only in the local spool is waited for, whatever the time.
    const sp = intakeDb();
    void run(sp, { handleMatch: never }); await new Promise((r) => setTimeout(r, 20)); sp.tick(601_000 + 40 * 60_000);
    expect((await run(sp, { handleMatch: recorder(), now: () => T0 + 60 * 60_000, attemptState: async () => ({ known: true, exists: true, durable: false, spoolOnly: true }) })).status).toBe("in_progress");
    // (c) the record cannot be established: nothing runs, nothing is decided.
    const f = intakeDb();
    void run(f, { handleMatch: never }); await new Promise((r) => setTimeout(r, 20)); f.tick(601_000);
    const unknown = recorder();
    expect((await run(f, { handleMatch: unknown, attemptState: async () => ({ known: false }) })).status).toBe("incomplete");
    expect(unknown.seen).toHaveLength(0); expect(f.view().state).toBe("handling");
  });

  test("R1b (iMac #2156): a delayed first handler cannot write after a later paste took its claim; no second handler runs", async () => {
    // The iMac's fixture, with the claim guard a real handler calls before its first durable side effect.
    const T0 = Date.parse("2026-11-07T12:00:00Z");
    const d = intakeDb(); const cases = [];
    let release, entered; const started = new Promise((r) => { entered = r; });
    const first = run(d, { newEvidenceId: () => "00000000-0000-4000-8000-0000000000e1",
      handleMatch: async (a) => {
        entered(); await new Promise((r) => { release = r; });
        if (!(await a.guard("durable"))) return { evidenceId: a.evidenceId, caseReference: null, steps: {}, aborted: true };
        cases.push(a.evidenceId);
        return { evidenceId: a.evidenceId, caseReference: "RORA-FIRST", steps: { recorded: true, sealed: true, suspended: true } };
      } });
    await started;
    d.tick(20 * 60_000);
    const secondHandler = vi.fn(async (a) => { cases.push(a.evidenceId); return { evidenceId: a.evidenceId, caseReference: "RORA-SECOND", steps: { recorded: true } }; });
    const second = await run(d, { now: () => T0 + 20 * 60_000, attemptState: async () => ({ known: true, exists: false, durable: false }),
      newEvidenceId: () => "00000000-0000-4000-8000-0000000000e2", handleMatch: secondHandler });
    release(); const late = await first;
    expect(second).toMatchObject({ status: "manual", reason: "attempt_unfinished" });
    expect(secondHandler).not.toHaveBeenCalled();
    expect(late).toEqual({ status: "stopped", intakeId: d.view().intakeId, reason: "claim_lost" });
    expect(cases).toEqual([]); expect(d.view().state).toBe("manual");
  });

  // A real match handler whose durable paths all fail (evidence store, spool), on a modelled database whose match
  // record COMMITS once per evidence id but whose replies (and, optionally, status reads) are lost (iMac #2163).
  async function failingHandlerSetup({ commitsButLosesReply = false, statusReadable = false } = {}) {
    const { createMatchHandler, knownContentAttemptState } = await import("../mediaArch/knownContent/matchHandling.js");
    const os = await import("node:os"); const path = await import("node:path");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rora-r1-"));
    const blocker = path.join(tmp, "not-a-directory"); fs.writeFileSync(blocker, "fixture");
    const d = intakeDb(); const cases = new Map();
    const intakeRpc = d.rpc;
    d.rpc = async (name, a) => {
      if (name === "record_known_content_match_v1") {
        if (commitsButLosesReply && !cases.has(a.p_evidence_id)) { cases.set(a.p_evidence_id, `RORA-CASE-${cases.size + 1}`); d.recorded.add(a.p_evidence_id); }
        return { data: null, error: { message: "fixture reply lost" } };
      }
      if (name === "known_content_match_status_v1") return { data: null, error: { message: "fixture status unavailable" } };
      if (name === "known_content_attempt_recorded_v1") {
        if (!statusReadable) return { data: null, error: { message: "fixture status unavailable" } };
        return { data: cases.has(a.p_evidence_id) ? { state: "recorded", caseReference: cases.get(a.p_evidence_id) } : { state: "none", caseReference: null }, error: null };
      }
      return intakeRpc(name, a);
    };
    const storageFrom = d.storage.from;
    d.storage.from = (bucket) => (bucket === "rora-media" ? storageFrom(bucket) : {
      upload: async () => ({ error: { code: "fixture_store_unavailable" } }), download: async () => ({ error: { statusCode: "404", message: "Object not found" } }) });
    const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
    const spoolDir = path.join(blocker, "spool");
    const handler = createMatchHandler({ db: d, env: { ...ENV, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }) },
      reporter: null, send: async () => ({ sent: false }), log: quietLog, spoolDir, endStreams: () => {} });
    const ids = [];
    const handleMatch = vi.fn(async (args) => { ids.push(args.evidenceId); return handler(args); });
    const attemptState = (db, id) => knownContentAttemptState(db, id, { spoolDir: path.join(tmp, "empty-spool") });
    return { d, cases, ids, handleMatch, attemptState, cleanup: () => fs.rmSync(tmp, { recursive: true, force: true }) };
  }

  test("R1 (iMac #2163): a committed write whose reply AND status reads are lost is never 'no write': same id kept, then a 'may already exist' hand-off; ONE case, never two", async () => {
    const f = await failingHandlerSetup({ commitsButLosesReply: true, statusReadable: false });
    try {
      let n = 0; const newEvidenceId = () => `00000000-0000-4000-8000-0000000000f${++n}`;
      const alerts = []; const manualAlert = async (m) => { alerts.push(m); return { sent: true }; };
      const first = await run(f.d, { handleMatch: f.handleMatch, newEvidenceId, attemptState: f.attemptState, manualAlert });
      expect(first).toMatchObject({ status: "incomplete", reason: "match_outcome_unknown", evidenceId: "00000000-0000-4000-8000-0000000000f1" });
      expect(f.d.view()).toMatchObject({ state: "unresolved", evidenceId: "00000000-0000-4000-8000-0000000000f1" });
      expect(f.cases.size).toBe(1);
      f.d.tick(10 * 60_000);
      const second = await run(f.d, { handleMatch: f.handleMatch, newEvidenceId, attemptState: f.attemptState, manualAlert });
      expect(second).toMatchObject({ status: "manual", reason: "attempt_outcome_unknown" });
      expect(f.handleMatch).toHaveBeenCalledTimes(1); expect(f.cases.size).toBe(1);
      const sent = [];
      await notice.sendNoticeManualAlert({ to: "owner@example.invalid", intakeId: "i", failure: "attempt_outcome_unknown", send: async (m) => { sent.push(m); return { sent: true }; } });
      expect(sent[0].text).toMatch(/a case MAY already exist\. Check Safety cases in the portal first/);
      expect(sent[0].text).not.toMatch(/no case was opened/);
    } finally { f.cleanup(); }
  });

  test("R1 (iMac #2163): a readable status reconciles by the SAME id: recorded -> handled (no second case); proven absent -> a new id only after the settle window, and the database refuses it if a row exists", async () => {
    // (a) the write committed (reply lost) and the status is readable: the re-paste finds it.
    const f = await failingHandlerSetup({ commitsButLosesReply: true, statusReadable: true });
    try {
      let n = 0; const newEvidenceId = () => `00000000-0000-4000-8000-0000000000f${++n}`;
      expect((await run(f.d, { handleMatch: f.handleMatch, newEvidenceId, attemptState: f.attemptState })).status).toBe("incomplete");
      f.d.tick(10 * 60_000);
      expect(await run(f.d, { handleMatch: f.handleMatch, newEvidenceId, attemptState: f.attemptState }))
        .toMatchObject({ status: "handled", resumed: true, caseReference: "RORA-CASE-1", evidenceId: "00000000-0000-4000-8000-0000000000f1" });
      expect(f.handleMatch).toHaveBeenCalledTimes(1); expect(f.cases.size).toBe(1);
    } finally { f.cleanup(); }
    // (b) nothing committed and the status proves it absent: wait out the settle window, then a NEW attempt with a NEW id.
    const g = await failingHandlerSetup({ commitsButLosesReply: false, statusReadable: true });
    try {
      let n = 0; const newEvidenceId = () => `00000000-0000-4000-8000-0000000000e${++n}`;
      expect((await run(g.d, { handleMatch: g.handleMatch, newEvidenceId, attemptState: g.attemptState })).status).toBe("incomplete");
      // Inside the settle window (measured from the unresolved transition; re-pastes never restart it): wait.
      g.d.tick(30_000);
      expect((await run(g.d, { handleMatch: g.handleMatch, newEvidenceId, attemptState: g.attemptState, now: () => Date.parse("2026-11-07T12:00:00Z") + 30_000 })).status).toBe("in_progress");
      g.d.tick(601_000);
      const again = await run(g.d, { handleMatch: g.handleMatch, newEvidenceId, attemptState: g.attemptState, now: () => Date.parse("2026-11-07T12:00:00Z") + 631_000 });
      expect(again).toMatchObject({ status: "incomplete", reason: "match_outcome_unknown" });
      expect(g.ids).toEqual(["00000000-0000-4000-8000-0000000000e1", "00000000-0000-4000-8000-0000000000e2"]);
      // The database fences the replacement itself: a row for the old id refuses a new attempt.
      g.d.recorded.add("00000000-0000-4000-8000-0000000000e2");
      g.d.tick(601_000);
      const refused = await run(g.d, { handleMatch: g.handleMatch, newEvidenceId, attemptState: async () => ({ known: true, exists: false, durable: false }), now: () => Date.parse("2026-11-07T12:00:00Z") + 4_000_000 });
      expect(refused).toMatchObject({ status: "incomplete", reason: "attempt_reconcile_refused" });
      expect(g.handleMatch).toHaveBeenCalledTimes(2);
    } finally { g.cleanup(); }
  });

  test("R1 (iMac #2167): failed owner or media reads while reconciling an UNRESOLVED attempt are counted durably (same evidence id) and reach the bounded manual hand-off", async () => {
    const T0 = Date.parse("2026-11-07T12:00:00Z");
    for (const variant of ["owner", "media"]) {
      const d = intakeDb({ downloads: variant === "media" ? ["ok", "transient"] : ["ok"] });
      if (variant === "owner") {
        let reads = 0;
        d.from = () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => (++reads === 1 ? { data: { owner_user_id: 77 }, error: null } : { data: null, error: { code: "08006" } }) }) }) }) });
      }
      const handleMatch = vi.fn(async (a) => ({ evidenceId: a.evidenceId, caseReference: null, steps: { recorded: false, durable: "memory_only" } }));
      const alerts = []; const manualAlert = async (m) => { alerts.push(m); return { sent: true }; };
      const proven = async () => ({ known: true, exists: false, durable: false });
      const E1 = "00000000-0000-4000-8000-0000000000c1";
      let n = 0; const newEvidenceId = () => (++n === 1 ? E1 : `00000000-0000-4000-8000-0000000000c${n}`);
      const paste = (at) => run(d, { handleMatch, manualAlert, attemptState: proven, newEvidenceId, now: () => T0 + at });
      expect(await paste(0)).toMatchObject({ status: "incomplete", reason: "match_outcome_unknown" });
      expect(d.view()).toMatchObject({ state: "unresolved", attempts: 1, evidenceId: E1 });
      d.tick(601_000);
      const second = await paste(601_000);
      expect(second).toMatchObject({ status: "incomplete", step: variant === "owner" ? "owner" : "bytes", attempts: 2 });
      expect(d.view()).toMatchObject({ state: "unresolved", attempts: 2, evidenceId: E1, token: null }, variant);
      d.tick(601_000);
      const third = await paste(1_202_000);
      expect(third).toMatchObject({ status: "manual", reason: variant === "owner" ? "owner_unavailable" : "bytes_unavailable", alerted: true, recorded: true }, variant);
      expect(d.view()).toMatchObject({ state: "manual", evidenceId: E1 });
      expect(handleMatch).toHaveBeenCalledTimes(1); expect(alerts).toHaveLength(1);
    }
  });

  test("the open-state retry is unchanged: failed reads on an OPEN intake stay open and count to manual", async () => {
    const d = intakeDb({ downloads: ["transient"] }); const handleMatch = recorder();
    expect(await run(d, { handleMatch })).toMatchObject({ status: "incomplete", attempts: 1 });
    expect(d.view()).toMatchObject({ state: "open", attempts: 1 });
    expect(await run(d, { handleMatch })).toMatchObject({ status: "incomplete", attempts: 2 });
    expect(await run(d, { handleMatch })).toMatchObject({ status: "manual", reason: "bytes_unavailable" });
    expect(handleMatch.seen).toHaveLength(0);
  });

  test("ONE claim duration (600 s) for begin, handling and every heartbeat, in the service and both SQL functions' defaults", async () => {
    expect(notice.NOTICE_CLAIM_SECONDS).toBe(600);
    const d = intakeDb();
    await run(d, { handleMatch: async (a) => { await a.guard("durable"); return { evidenceId: a.evidenceId, caseReference: "C", steps: { recorded: true } }; } });
    const leases = d.calls.filter((c) => c[0] === "rpc").map((c) => [c[1] === "advance_cloudflare_notice_v1" ? c[2].p_state : "begin", c[2].p_lease_seconds]);
    expect(leases).toEqual([["begin", 600], ["handling", 600], ["heartbeat", 600], ["handled", 600]]);
    const sql = fs.readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql", import.meta.url), "utf8");
    expect(sql).toMatch(/begin_cloudflare_notice_v1\(p_bucket text, p_key text, p_actor text, p_lease_seconds integer DEFAULT 600\)/);
    expect(sql).toMatch(/p_failure text DEFAULT NULL, p_lease_seconds integer DEFAULT 600\)/);
    expect(sql).toMatch(/interval '120 seconds'/); expect(notice.NOTICE_RECONCILE_SETTLE_MS).toBe(120_000);
  });

  test("the real handler with a lost claim writes nothing (no storage write, no record, no report); a held claim heartbeats at each durable stage", async () => {
    const { createMatchHandler } = await import("../mediaArch/knownContent/matchHandling.js");
    const writes = [];
    const db = { rpc: async (name) => { writes.push(name); return { data: null, error: { code: "PGRST202" } }; },
      storage: { from: () => ({ upload: async (k) => { writes.push(`upload:${k}`); return { error: null }; }, download: async () => ({ data: null, error: { statusCode: "404" } }), remove: async () => ({}) }) } };
    const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
    const handler = createMatchHandler({ db, env: { ...ENV, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }) },
      reporter: { file: async () => { writes.push("report"); return {}; } }, send: async () => ({ sent: true }), log: quietLog, endStreams: () => {} });
    const out = await handler({ bytes: BYTES, mime: "image/png", mediaClass: "image", uploaderUserId: 77, context: {}, evidenceId: "00000000-0000-4000-8000-0000000000aa",
      matches: [{ provider: "cloudflare_csam_scanning", matchRef: { classification: "cloudflare_csam_match", test: false } }], guard: async () => false });
    expect(out.aborted).toBe(true); expect(writes).toEqual([]);
    const stages = [];
    await handler({ bytes: BYTES, mime: "image/png", mediaClass: "image", uploaderUserId: 77, context: {}, evidenceId: "00000000-0000-4000-8000-0000000000ab",
      matches: [{ provider: "cloudflare_csam_scanning", matchRef: { classification: "cloudflare_csam_match", test: false } }], guard: async (stage) => { stages.push(stage); return true; } });
    expect(stages.slice(0, 2)).toEqual(["durable", "record"]);
  });

  test("interrupted after the handler, before the intake was marked handled: the re-paste finds the match record (no second case)", async () => {
    const d = intakeDb(); const handleMatch = recorder();
    const rpc = d.rpc; let fail = true;
    d.rpc = async (name, a) => (name === "advance_cloudflare_notice_v1" && a.p_state === "handled" && fail ? (fail = false, { data: null, error: { code: "08006" } }) : rpc(name, a));
    expect((await run(d, { handleMatch })).status).toBe("handled");
    expect(d.view().state).toBe("handling");
    d.tick(601_000);
    expect(await run(d, { handleMatch, attemptState: async () => ({ known: true, exists: true, durable: true, caseReference: "RORA-00000000-0000-4000-8000-000000000045" }) })).toMatchObject({ status: "handled", resumed: true });
    expect(handleMatch.seen).toHaveLength(1); expect(d.view().state).toBe("handled");
  });

  test("two concurrent first submissions: one runs the handling, the other answers in_progress", async () => {
    const d = intakeDb(); const handleMatch = recorder();
    const [a, b] = await Promise.all([run(d, { handleMatch }), run(d, { handleMatch })]);
    expect([a.status, b.status].sort()).toEqual(["handled", "in_progress"]);
    expect(handleMatch.seen).toHaveLength(1); expect(d.intakes.size).toBe(1);
  });

  test("refusals write nothing; an unavailable intake step answers 503 before anything else", async () => {
    for (const [args, code] of [[{ location: "nope", actorId: ACTOR }, "notice_location_unknown"], [{ location: GATEWAY_URL, actorId: "x" }, "notice_actor_required"],
      [{ location: GATEWAY_URL, actorId: ACTOR, resolve: () => ({ bucket: "child-safety-evidence", objectKey: "a.seal" }) }, "notice_location_unknown"]]) {
      const quiet = intakeDb();
      await expect(notice.processCloudflareCsamNotice({ ...args, db: quiet, handleMatch: recorder() })).rejects.toMatchObject({ code });
      expect(quiet.calls).toEqual([]);
    }
    const down = intakeDb({ beginError: { code: "08006" } });
    await expect(run(down, { handleMatch: recorder() })).rejects.toMatchObject({ code: "notice_withhold_unavailable", status: 503 });
    expect(down.calls.map((c) => c[1])).toEqual(["begin_cloudflare_notice_v1"]);
  });

  test("the portal reports each outcome truthfully (never 'handled before' for an unfinished notice)", () => {
    const portal = fs.readFileSync(new URL("../../rora-admin-portal/src/screens/CloudflareNoticeScreen.jsx", import.meta.url), "utf8");
    for (const status of ["handled", "already_handled", "in_progress", "pending_recovery", "incomplete", "manual", "stopped"]) expect(portal).toContain(`"${status}"`);
    expect(portal).not.toMatch(/this file was handled before/);
    expect(portal).toMatch(/Paste the same notice again/);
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
    expect([res.status, res.body]).toEqual([200, { ok: true, status: "already_handled", intakeId: "00000000-0000-4000-8000-0000000000aa", outcome: "handled", caseReference: "RORA-CASE-ROUTE" }]);
    const sha = crypto.createHash("sha256").update(GATEWAY_URL).digest("hex");
    expect(mocks.state.audits).toEqual([expect.objectContaining({ actionType: "cloudflare_csam_notice_recorded", payload: { locationSha256: sha } })]);
    expect(JSON.stringify(mocks.state.audits)).not.toContain(reference);
    expect(mocks.state.notices).toEqual([{ name: "begin_cloudflare_notice_v1", args: expect.objectContaining({ p_bucket: "rora-media", p_key: KEY }), auditsBefore: 1 }]);
  });
});

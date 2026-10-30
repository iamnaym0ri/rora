/**
 * PS-AGE-API-904: the parent-link routes on the REAL main router (mounted,
 * requireAuth first, a rate limit, the handler last) and the handlers' HTTP
 * mapping. The lifecycle itself is proven in real SQL (parentLinks.pgproof.mjs).
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/parentLinkRoutes.test.mjs
 */
import { describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ fail: false, reads: 0, opState: "absent" }));
vi.mock("../shared/db.js", () => {
  const chain = () => {
    const q = new Proxy({}, { get: (_t, prop) => (prop === "then" ? (resolve) => { mocks.reads += 1; resolve(mocks.fail ? { data: null, error: { code: "08006", message: "down" } } : { data: [], error: null }); }
      : prop === "maybeSingle" ? async () => { mocks.reads += 1; return mocks.fail ? { data: null, error: { code: "08006" } } : { data: null, error: null }; } : () => q) });
    return q;
  };
  // parent_link_operation_v1 (#1377 R2): in_progress | recorded | absent; any other function is down.
  const rpc = async (name) => (name === "parent_link_operation_v1" && !mocks.fail
    ? { data: [{ state: mocks.opState, kind: null, answer_status: null, answer: null, created_at: null }], error: null }
    : { data: null, error: { code: "08006" } });
  return { supabase: { from: () => chain(), rpc } };
});
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn() } }));

const svc = await import("../roraArch/services/parentLinkService.js");
const res = () => ({ statusCode: 200, headers: {}, status(s) { this.statusCode = s; return this; }, set(k, v) { this.headers[k] = v; return this; }, json(b) { this.body = b; return this; } });
const req = (over = {}) => ({ user: { id: 1 }, body: { confirm: true, parentUsername: "p" }, params: {}, query: {}, headers: {}, get(n) { return this.headers[String(n).toLowerCase()]; }, ...over });

describe("parent-link routes on the real router", () => {
  test("fifteen routes (904 parts 1 and 2), each behind requireAuth and a rate limit, ending in the service's handler", async () => {
    const { default: router } = await import("../roraArch/mainController.js");
    const { default: requireAuth } = await import("../middlewares/requireAuth.js");
    const ctl = await import("../roraArch/services/parentControlsService.js");
    const routes = router.stack.filter((l) => l.route && (l.route.path.startsWith("/parent-link") || l.route.path === "/usage/heartbeat"));
    const table = routes.map((l) => `${Object.keys(l.route.methods)[0].toUpperCase()} ${l.route.path}`).sort();
    expect(table).toEqual([
      "GET /parent-link", "GET /parent-link/links/:linkId/events", "GET /parent-link/operations/:operationId",
      "POST /parent-link/invitations", "POST /parent-link/invitations/:invitationId/accept", "POST /parent-link/invitations/:invitationId/cancel",
      "POST /parent-link/invitations/:invitationId/decline", "POST /parent-link/links/:linkId/end",
      "GET /parent-link/links/:linkId/controls", "PUT /parent-link/links/:linkId/controls", "GET /parent-link/links/:linkId/usage",
      "GET /parent-link/links/:linkId/data", "GET /parent-link/links/:linkId/data/download", "POST /parent-link/links/:linkId/data/delete",
      "POST /usage/heartbeat"].sort());
    const handlers = new Set([svc.readHandler, svc.operationHandler, svc.eventsHandler, svc.inviteHandler, svc.cancelHandler, svc.acceptHandler, svc.declineHandler, svc.endHandler,
      ctl.controlsReadHandler, ctl.controlsWriteHandler, ctl.usageReadHandler, ctl.dataReadHandler, ctl.dataDownloadHandler, ctl.dataDeleteHandler, ctl.heartbeatHandler]);
    for (const l of routes) {
      const stack = l.route.stack.map((s) => s.handle);
      expect(stack[0]).toBe(requireAuth);
      expect(stack.length).toBe(3);
      expect(handlers.has(stack.at(-1))).toBe(true);
    }
  }, 30000);
});

describe("handler mapping", () => {
  test("a change without an Idempotency-Key is 400 operation_id_required, before any read", async () => {
    mocks.reads = 0;
    const ctl = await import("../roraArch/services/parentControlsService.js");
    for (const h of [svc.inviteHandler, svc.cancelHandler, svc.acceptHandler, svc.declineHandler, svc.endHandler, ctl.controlsWriteHandler, ctl.dataDeleteHandler]) {
      const r = res();
      await h(req({ params: { invitationId: "11111111-2222-4333-8444-555555555555", linkId: "11111111-2222-4333-8444-555555555555" } }), r);
      expect([r.statusCode, r.body.code]).toEqual([400, "operation_id_required"]);
      // #1366: every answer, refusals included, names the published contract version.
      expect(r.body.version).toBe("parent-link-2026-10-30.4");
    }
    expect(mocks.reads).toBe(0);
  });
  test("an unavailable store is 503 parent_link_unavailable with Retry-After, never a claim", async () => {
    mocks.fail = true;
    const r = res();
    await svc.operationHandler(req({ params: { operationId: "11111111-2222-4333-8444-555555555555" } }), r);
    expect([r.statusCode, r.body.code, r.headers["Retry-After"]]).toEqual([503, "parent_link_unavailable", "3"]);
    expect(r.body.version).toBe("parent-link-2026-10-30.4");
    mocks.fail = false;
  });
  test("an unknown operation is 404 parent_link_operation_not_found (nothing was changed by it); a malformed id is 400", async () => {
    const r = res();
    await svc.operationHandler(req({ params: { operationId: "11111111-2222-4333-8444-555555555555" } }), r);
    expect([r.statusCode, r.body.code]).toEqual([404, "parent_link_operation_not_found"]);
    const bad = res();
    await svc.operationHandler(req({ params: { operationId: "nope" } }), bad);
    expect([bad.statusCode, bad.body.code]).toEqual([400, "invalid_parent_link_request"]);
  });
  test("an operation still running under that id is 409 parent_link_operation_in_progress, never a 404 that would claim nothing changed (#1377 R2)", async () => {
    mocks.opState = "in_progress";
    const r = res();
    await svc.operationHandler(req({ params: { operationId: "11111111-2222-4333-8444-555555555555" } }), r);
    expect([r.statusCode, r.body.code, r.body.version]).toEqual([409, "parent_link_operation_in_progress", "parent-link-2026-10-30.4"]);
    mocks.opState = "absent";
  });
});

describe("the envelope boundary (iMac #1379)", () => {
  test("the shared middleware refusals before the handlers keep their own shape: requireAuth's 401 carries no parent-link version", async () => {
    const { default: requireAuth } = await import("../middlewares/requireAuth.js");
    for (const path of ["/parent-link", "/usage/heartbeat"]) {
      const r = res();
      let reached = false;
      await requireAuth({ ...req(), user: undefined, session: null, path, route: { path } }, r, () => { reached = true; });
      expect(reached).toBe(false);
      expect(r.statusCode).toBe(401);
      expect(r.body.version).toBeUndefined();
    }
    const fs = await import("node:fs");
    const contract = JSON.parse(fs.readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/parent-link-contract.json", import.meta.url), "utf8"));
    expect(contract.envelope.rule).toMatch(/handler/);
    expect(contract.envelope.middlewareRefusals).toBeTruthy();
  });
});

describe("the contract version (#1366)", () => {
  test("the service's version equals the published contract's, and a success answer carries it", async () => {
    const fs = await import("node:fs");
    const contract = JSON.parse(fs.readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/parent-link-contract.json", import.meta.url), "utf8"));
    expect(svc.PARENT_LINK_VERSION).toBe(contract.version);
    expect(contract.endpoints["GET /rora/main/parent-link"]["200"].version).toBe(contract.version);
    const r = res();
    await svc.handler(async () => ({ status: 201, body: { ok: true, operationId: "x", invitation: {} } }), "t")(req(), r);
    expect(r.body).toEqual({ ok: true, operationId: "x", invitation: {}, version: contract.version });
  });
});

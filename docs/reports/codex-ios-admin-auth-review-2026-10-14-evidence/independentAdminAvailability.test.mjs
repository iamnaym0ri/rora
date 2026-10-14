import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const m = vi.hoisted(() => ({
  accountError: null,
  sessionError: null,
  session: null,
  account: null,
  auditError: null,
  auditDatabaseError: null,
  verifierError: null,
  ipAllowed: true,
  userAllowed: true,
  passwordValid: false,
  queryRejectTable: null,
  sessionInserts: 0,
  sessionInvalidations: 0,
  log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

vi.mock("../shared/logger.js", () => ({ logger: m.log }));
vi.mock("../shared/db.js", () => {
  function query(table) {
    const result = () => table === "privileged_accounts"
      ? { data: m.account, error: m.accountError }
      : table === "privilege_audit_log"
        ? { data: null, error: m.auditDatabaseError }
        : { data: m.session, error: m.sessionError };
    const builder = new Proxy(function noop() {}, {
    apply: () => builder,
    get(_target, prop) {
      if (prop === "then") return (resolve) => resolve(result());
      if (prop === "single" || prop === "maybeSingle") {
        return async () => {
          if (m.queryRejectTable === table) throw new Error("private rejected database promise");
          return result();
        };
      }
      if (prop === "insert") return () => { if (table === "privileged_sessions") m.sessionInserts += 1; return builder; };
      if (prop === "update") return (payload) => {
        if (table === "privileged_sessions" && payload?.invalidated_at) m.sessionInvalidations += 1;
        return builder;
      };
      return () => builder;
    },
  });
    return builder;
  }
  return { supabase: { from: query, rpc: () => query("unused") } };
});
vi.mock("../shared/supabaseAdmin.js", async () => ({ supabaseAdmin: (await import("../shared/db.js")).supabase }));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async ({ key }) => ({ allowed: key.includes(":ip:") ? m.ipAllowed : m.userAllowed, remaining: 0, resetAt: Date.now() + 60_000 })),
  resetRateLimitKey: vi.fn(async () => {}),
  getRateLimitHealth: vi.fn(async () => ({ ready: true })),
}));
vi.mock("../moderationArch/privilege/privilegeAccountModel.js", async () => ({
  ...await vi.importActual("../moderationArch/privilege/privilegeAccountModel.js"),
  verifyPassword: vi.fn(async () => { if (m.verifierError) throw m.verifierError; return m.passwordValid; }),
  getDecryptedTotpSecret: vi.fn(() => "fixture"),
  verifyTotp: vi.fn(() => true),
  suspendAccount: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", async () => ({
  ...await vi.importActual("../moderationArch/privilege/privilegeAuditService.js"),
  recordAuditEvent: vi.fn(async () => ({ ok: true })),
  recordAuditEventRequired: vi.fn(async (params) => {
    if (m.auditError) throw m.auditError;
    return (await vi.importActual("../moderationArch/privilege/privilegeAuditService.js")).recordAuditEventRequired(params);
  }),
}));

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { validateSession } = await import("../moderationArch/privilege/privilegeAuthService.js");
const accountModel = await import("../moderationArch/privilege/privilegeAccountModel.js");
const auditService = await import("../moderationArch/privilege/privilegeAuditService.js");

function app() {
  const server = express();
  server.use(cookieParser());
  server.use(express.json());
  server.use((req, _res, next) => { req.requestId = "fixture-request"; next(); });
  server.use("/p/fixture", privilegeRouter);
  return server;
}

function login() {
  return request(app()).post("/p/fixture/auth/login")
    .set("Cookie", "priv_csrf=fixture-csrf")
    .set("x-priv-csrf-token", "fixture-csrf")
    .send({ username: "fixture", password: "fixture-only", totpCode: "123456" });
}

function sessionRead() {
  return request(app()).get("/p/fixture/auth/me").set("Cookie", "priv_session=fixture-token");
}

beforeEach(() => {
  m.accountError = null;
  m.sessionError = null;
  m.session = null;
  m.account = null;
  m.auditError = null;
  m.auditDatabaseError = null;
  m.verifierError = null;
  m.ipAllowed = true;
  m.userAllowed = true;
  m.passwordValid = false;
  m.queryRejectTable = null;
  m.sessionInserts = 0;
  m.sessionInvalidations = 0;
  vi.clearAllMocks();
});

// Appended to the unchanged author harness prefix (before its describe block).
// All account/session/audit providers and credential verifiers remain isolated.
describe('independent admin availability boundary cases', () => {
  test('missing credentials with an unavailable required audit is service failure', async () => {
    m.auditDatabaseError = new Error('private audit connection reference');
    const response = await request(app()).post('/p/fixture/auth/login')
      .set('Cookie', 'priv_csrf=fixture-csrf').set('x-priv-csrf-token', 'fixture-csrf')
      .send({ username: 'fixture' });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('database_unavailable');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(accountModel.verifyPassword).not.toHaveBeenCalled();
  });

  test('successful audited login issues one protected cookie and one session row', async () => {
    m.account = { id: 'fixture-account', username: 'fixture', status: 'active', tier: 'admin', ip_allowlist: [] };
    m.passwordValid = true;
    m.session = { id: 'fixture-new-session' };
    const response = await login();
    expect(response.status).toBe(200);
    expect(m.sessionInserts).toBe(1);
    expect(m.sessionInvalidations).toBe(0);
    expect(response.headers['set-cookie']).toHaveLength(1);
    expect(response.headers['set-cookie'][0]).toMatch(/priv_session=.+;.*HttpOnly; SameSite=Strict/);
    expect(response.body.account).toEqual({ id: 'fixture-account', username: 'fixture', tier: 'admin' });
    expect(auditService.recordAuditEventRequired).toHaveBeenCalledTimes(1);
  });

  test('non-database verifier failure cannot forge a database diagnosis with a code', async () => {
    m.account = { id: 'fixture-account', status: 'active', tier: 'admin' };
    m.verifierError = Object.assign(new Error('private verifier detail'), { status: 401, code: 'database_unavailable' });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('privilege_auth_unavailable');
    expect(response.body.dependency).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  test('rejected session query preserves its cookie and correlation while denying content', async () => {
    m.queryRejectTable = 'privileged_sessions';
    const response = await sessionRead();
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: 'database_unavailable', requestId: 'fixture-request', retryable: true });
    expect(response.headers['retry-after']).toBe('5');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.body.account).toBeUndefined();
  });

  test('inactive session is a definite denial, independently of the availability path', async () => {
    m.session = { id: 'fixture-session', account_id: 'fixture-account', tier_at_creation: 'admin',
      expires_at: new Date(Date.now() + 60_000).toISOString(), last_activity_at: new Date(0).toISOString() };
    m.account = { id: 'fixture-account', status: 'active', tier: 'admin' };
    const response = await sessionRead();
    expect(response.status).toBe(401);
    expect(response.headers['set-cookie'][0]).toMatch(/^priv_session=;/);
  });

  test('unknown diagnostic text and unsafe codes never reach auth response or auth logger', async () => {
    m.account = { id: 'fixture-account', status: 'active', tier: 'admin' };
    m.verifierError = Object.assign(new Error('PRIVATE-VERIFIER-DETAIL'), { code: 'PRIVATE-CODE!\nsecret' });
    const response = await login();
    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).not.toMatch(/PRIVATE|secret/);
    expect(JSON.stringify(m.log.error.mock.calls)).not.toMatch(/PRIVATE|secret/);
    expect(m.log.error).toHaveBeenCalledWith(expect.objectContaining({ causeCode: 'unclassified', requestId: 'fixture-request' }), expect.any(String));
  });
});

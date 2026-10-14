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

describe("privileged authentication during dependency failure", () => {
  test("an account lookup outage is unavailable, not a credential denial", async () => {
    m.accountError = Object.assign(new Error("private dependency details must stay private"), { code: "ECONNREFUSED" });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(response.body.error).toContain("database");
    expect(response.body.error).not.toContain("credentials");
    expect(JSON.stringify(response.body)).not.toContain("private dependency");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("required audit failure keeps its availability meaning and cannot establish a session", async () => {
    m.auditError = Object.assign(new Error("audit write refused"), { status: 503, code: "privilege_audit_unavailable" });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("privilege_auth_unavailable");
    expect(response.body.error).not.toContain("credentials");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("an upstream 401 cannot impersonate a completed credential decision", async () => {
    m.accountError = Object.assign(new Error("upstream authorization failed"), { status: 401 });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("a genuine credential denial keeps its generic 401 contract", async () => {
    const response = await login();
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Invalid credentials" });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("missing CSRF is still denied before authentication", async () => {
    m.accountError = new Error("must not reach account lookup");
    const response = await request(app()).post("/p/fixture/auth/login").send({ username: "fixture" });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("csrf_invalid");
  });

  test("session query failure propagates instead of becoming definite invalidity", async () => {
    m.sessionError = Object.assign(new Error("query unavailable"), { code: "08006" });
    await expect(validateSession("fixture-token")).rejects.toMatchObject({ code: "database_unavailable", cause: m.sessionError });
  });

  test("session lookup outage denies access while preserving the existing cookie", async () => {
    m.sessionError = Object.assign(new Error("query unavailable"), { code: "08006" });
    const response = await sessionRead();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.body.account).toBeUndefined();
  });

  test("account lookup outage during session validation also preserves the cookie", async () => {
    m.session = { account_id: "fixture-account", expires_at: new Date(Date.now() + 60_000).toISOString() };
    m.accountError = new Error("account read unavailable");
    const response = await sessionRead();
    expect(response.status).toBe(503);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.body.account).toBeUndefined();
  });

  test("a definitely absent session is still rejected and its cookie cleared", async () => {
    const response = await sessionRead();
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Unauthorized" });
    expect(response.headers["set-cookie"]?.some((cookie) => cookie.startsWith("priv_session=;"))).toBe(true);
  });

  test("an expired session still clears its cookie", async () => {
    m.session = { account_id: "fixture-account", expires_at: new Date(Date.now() - 60_000).toISOString() };
    const response = await sessionRead();
    expect(response.status).toBe(401);
    expect(response.headers["set-cookie"]?.some((cookie) => cookie.startsWith("priv_session=;"))).toBe(true);
  });

  test("a suspended account still clears its cookie", async () => {
    m.session = { account_id: "fixture-account", expires_at: new Date(Date.now() + 60_000).toISOString() };
    m.account = { id: "fixture-account", status: "suspended", tier: "admin" };
    const response = await sessionRead();
    expect(response.status).toBe(401);
    expect(response.headers["set-cookie"]?.some((cookie) => cookie.startsWith("priv_session=;"))).toBe(true);
  });

  test("the same session can resume after dependency recovery without a new login", async () => {
    m.session = {
      id: "fixture-session", account_id: "fixture-account", tier_at_creation: "admin",
      expires_at: new Date(Date.now() + 60_000).toISOString(), last_activity_at: new Date().toISOString(),
    };
    m.account = { id: "fixture-account", username: "fixture", status: "active", tier: "admin" };
    m.sessionError = new Error("temporarily unavailable");
    const unavailable = await sessionRead();
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers["set-cookie"]).toBeUndefined();
    m.sessionError = null;
    const recovered = await sessionRead();
    expect(recovered.status).toBe(200);
    expect(recovered.body.account.id).toBe("fixture-account");
    expect(recovered.headers["set-cookie"]).toBeUndefined();
  });

  test("an unauthenticated request remains 401 without a cookie mutation", async () => {
    const response = await request(app()).get("/p/fixture/auth/me");
    expect(response.status).toBe(401);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("an actual required-audit database failure is identified without bypassing the audit", async () => {
    m.auditDatabaseError = Object.assign(new Error("private database reference"), { code: "08006" });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(response.body.error).toContain("database");
    expect(JSON.stringify(response.body)).not.toContain("private database reference");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("unknown password-verifier errors are not diagnosed as database or bad credentials", async () => {
    m.account = { id: "fixture-account", status: "active", tier: "admin" };
    m.verifierError = new Error("private verifier configuration detail");
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("privilege_auth_unavailable");
    expect(response.body.error).not.toMatch(/database|credentials|private/);
  });

  test("IP exhaustion is an audited429 with a retry delay", async () => {
    m.ipAllowed = false;
    const response = await login();
    expect(response.status).toBe(429);
    expect(response.body.code).toBe("privilege_auth_rate_limited");
    expect(Number(response.headers["retry-after"])).toBeGreaterThan(0);
    expect(response.body.retryAfterSeconds).toBe(Number(response.headers["retry-after"]));
    expect(auditService.recordAuditEventRequired).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ reason: "rate_limit_ip" }) }));
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("username exhaustion does not reveal account existence and preserves active-account suspension", async () => {
    m.userAllowed = false;
    const absent = await login();
    m.account = { id: "fixture-account", status: "active", tier: "admin" };
    const existing = await login();
    expect(absent.status).toBe(429);
    expect(existing.status).toBe(429);
    expect(existing.body.code).toBe(absent.body.code);
    expect(existing.body.error).toBe(absent.body.error);
    expect(existing.body.account).toBeUndefined();
    expect(accountModel.suspendAccount).toHaveBeenCalledExactlyOnceWith("fixture-account");
    expect(auditService.recordAuditEventRequired).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ reason: "rate_limit_username" }) }));
  });

  test("rate-limit audit failure still fails closed as database unavailability", async () => {
    m.ipAllowed = false;
    m.auditDatabaseError = new Error("audit database unavailable");
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("a rejected database promise is identified at the account-query boundary", async () => {
    m.queryRejectTable = "privileged_accounts";
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(JSON.stringify(response.body)).not.toContain("private rejected");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("verified credentials cannot establish a cookie when session insertion fails", async () => {
    m.account = { id: "fixture-account", username: "fixture", status: "active", tier: "admin", ip_allowlist: [] };
    m.passwordValid = true;
    m.sessionError = Object.assign(new Error("session insert unavailable"), { code: "08006" });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(m.sessionInserts).toBe(1);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("required successful-login audit failure invalidates the new session and issues no cookie", async () => {
    m.account = { id: "fixture-account", username: "fixture", status: "active", tier: "admin", ip_allowlist: [] };
    m.passwordValid = true;
    m.session = { id: "fixture-new-session" };
    m.auditDatabaseError = Object.assign(new Error("audit insert unavailable"), { code: "08006" });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("database_unavailable");
    expect(m.sessionInserts).toBe(1);
    expect(m.sessionInvalidations).toBe(1);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  test("rate limiting a noninteractive actor keeps the same429 and never suspends that actor", async () => {
    const previous = process.env.RORA_SAFETY_SYSTEM_ACTOR_ID;
    process.env.RORA_SAFETY_SYSTEM_ACTOR_ID = "fixture-automated-actor";
    try {
      m.account = { id: "fixture-automated-actor", status: "active", tier: "admin" };
      m.userAllowed = false;
      const response = await login();
      expect(response.status).toBe(429);
      expect(response.body.code).toBe("privilege_auth_rate_limited");
      expect(accountModel.suspendAccount).not.toHaveBeenCalled();
      expect(accountModel.verifyPassword).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.RORA_SAFETY_SYSTEM_ACTOR_ID;
      else process.env.RORA_SAFETY_SYSTEM_ACTOR_ID = previous;
    }
  });
});

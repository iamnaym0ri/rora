import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  insertError: null,
  inserted: [],
  supabase: {
    from: () => ({
      insert: vi.fn(async (row) => {
        mocks.inserted.push(row);
        return { error: mocks.insertError };
      }),
    }),
  },
}));

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));

const audit = await import("../moderationArch/privilege/privilegeAuditService.js");

describe("privileged audit durability", () => {
  beforeEach(() => {
    mocks.insertError = null;
    mocks.inserted = [];
  });

  test("required audit fails closed when persistence fails", async () => {
    mocks.insertError = new Error("audit database unavailable");
    await expect(audit.recordAuditEventRequired({
      actorAccountId: "11111111-1111-4111-8111-111111111111",
      actorTier: "root",
      actionType: "critical_test",
    })).rejects.toEqual(expect.objectContaining({
      code: "privilege_audit_unavailable",
      status: 503,
    }));
  });

  test("best-effort audit remains compatible for standard-risk events", async () => {
    mocks.insertError = new Error("audit database unavailable");
    await expect(audit.recordAuditEvent({
      actorAccountId: "11111111-1111-4111-8111-111111111111",
      actorTier: "root",
      actionType: "standard_test",
    })).resolves.toEqual(expect.objectContaining({ ok: false }));
  });

  test("unauthenticated actor representation cannot borrow a privileged identity", async () => {
    await audit.recordAuditEventRequired({
      actorKind: "unauthenticated",
      actorAccountId: null,
      actorTier: null,
      actionType: "login_failed",
      targetType: "privileged_account",
      targetId: "22222222-2222-4222-8222-222222222222",
    });
    expect(mocks.inserted[0]).toEqual(expect.objectContaining({
      actor_kind: "unauthenticated",
      actor_account_id: null,
      actor_tier: null,
      target_id: "22222222-2222-4222-8222-222222222222",
    }));

    await expect(audit.recordAuditEventRequired({
      actorKind: "unauthenticated",
      actorAccountId: "22222222-2222-4222-8222-222222222222",
      actorTier: "root",
      actionType: "login_failed",
    })).rejects.toMatchObject({ code: "privilege_audit_unavailable" });
  });
});

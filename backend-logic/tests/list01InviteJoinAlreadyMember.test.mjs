// REFINEMENT List 01 S5: POST /verses/join/:token says whether the caller was already a member before this request
// (`alreadyMember`), additively, so the join toast no longer guesses from membership.joined_at. The REAL
// acceptVerseInvite over an in-memory Verse, invite and membership; identity creation, audit and inbox are mocks.
import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const h = vi.hoisted(() => ({ memberships: new Map(), uses: 0, audits: 0 }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchInviteByToken: async () => ({ id: 41, verse_id: 81, token_tail: "Ww", created_by: 7, revoked_at: null,
    expires_at: new Date(Date.now() + 3600_000).toISOString(), max_uses: 10, use_count: h.uses, recipient_user_id: null }),
  fetchVerseById: async () => ({ verse_id: 81, slug: "harbour", owner_user_id: 7, status: "active", visibility: "invite_only",
    template_key: "aesthetic_club", compiled_payload: { name: "Harbour", routes: {}, manifest: { runtime: { defaultSurface: "feed" } } } }),
  fetchActiveMembership: async (verseId, userId) => h.memberships.get(`${verseId}:${userId}`) || null,
  countRecentMembershipJoins: async () => 0,
  incrementInviteUseCount: async () => { h.uses += 1; return 1; },
}));
vi.mock("../roraArch/models/identityModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  subAccCreation: async (user, _templateKey, verseId, role) => {
    h.memberships.set(`${verseId}:${user.id}`, { verse_id: verseId, user_id: user.id, role, joined_at: "2026-11-21T22:00:00.000Z", status: "active" });
  },
}));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSubAccountUserForRequest: async ({ userId }) => (h.memberships.has(`81:${userId}`) ? { id: 900, user_id: userId } : null),
}));
vi.mock("../verseArch/controlPlane/ownerAuditService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  recordOwnerAuditEvent: async () => { h.audits += 1; },
}));
vi.mock("../roraArch/services/inboxService.js", async (importOriginal) => ({ ...(await importOriginal()), notifyVerseJoined: async () => {} }));

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
const { acceptVerseInvite } = await import("../verseArch/verseService.js");

const app = express();
app.use(express.json());
app.use((req, _res, next) => { req.user = { id: Number(req.get("x-test-user")), username: "fixture" }; next(); });
app.post("/verses/join/:token", acceptVerseInvite);
const join = (user) => request(app).post("/verses/join/Zq7Xw2Pp9Lm4Rt8Vb1Nc6Hd3Jk5Gf0Sa_Ye-Ui2Oo4Ww").set("x-test-user", String(user));

beforeEach(() => { h.memberships = new Map(); h.uses = 0; h.audits = 0; });

describe("List 01 S5: POST /verses/join/:token alreadyMember", () => {
  it("a new member → false; the same member's second call → true (the invite is used once)", async () => {
    const first = await join(30);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ message: "Joined successfully", alreadyMember: false,
      verse: { verse_id: 81, slug: "harbour" }, subAcc: { id: 900 }, membership: { role: "member" } });
    expect([h.uses, h.audits]).toEqual([1, 1]);

    const second = await join(30);
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ message: "Joined successfully", alreadyMember: true,
      verse: { verse_id: 81, slug: "harbour" }, subAcc: { id: 900 }, membership: { role: "member", joined_at: "2026-11-21T22:00:00.000Z" } });
    expect([h.uses, h.audits]).toEqual([1, 1]);
  });

  it("additive: both answers keep the same fields beside alreadyMember", async () => {
    const first = await join(30);
    const second = await join(30);
    expect(Object.keys(first.body).sort()).toEqual(["alreadyMember", "membership", "message", "subAcc", "traceId", "verse"]);
    expect(Object.keys(second.body).sort()).toEqual(Object.keys(first.body).sort());
  });
});

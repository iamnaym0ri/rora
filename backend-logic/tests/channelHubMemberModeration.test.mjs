/**
 * Channel Hub Member Moderation endpoint contract tests
 * (blueprint §7.4, parking3 §15.1).
 *
 *   POST /verses/:verseId/members/:subaccountId/moderate
 *
 * Covers:
 *   * actor permission matrix (owner / mod / member / non-member)
 *   * owner-untouchable guard
 *   * self-moderation rejection
 *   * action semantics for mute / unmute / kick / ban / unban / set_role
 *   * audit event emission
 *   * rate-limit wiring
 *
 * Run with:
 *   npx vitest run backend-logic/tests/channelHubMemberModeration.test.mjs
 */

import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";
// H11 — the reader the chat write path uses. Importing it here is the point:
// the moderation write and the enforcement must agree on one representation,
// and asserting against the authority's own function is what makes that true
// rather than assumed.
import { resolveMuteState } from "../verseArch/services/channelHubChatAuthority.js";

process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const mocks = vi.hoisted(() => {
  const state = {
    verses: new Map(),
    memberships: [],
    auditEvents: [],
    rateLimitDeny: false,
    nextMembershipId: 1,
  };

  function fetchVerseById(verseId) {
    return state.verses.get(Number(verseId)) || null;
  }

  function fetchActiveMembership(verseId, userId) {
    return (
      state.memberships.find(
        (m) =>
          Number(m.verse_id) === Number(verseId) &&
          Number(m.user_id) === Number(userId) &&
          m.status === "active",
      ) || null
    );
  }

  function fetchActiveMembershipBySubAccId({ verseId, subAccId }) {
    return (
      state.memberships.find(
        (m) =>
          Number(m.verse_id) === Number(verseId) &&
          Number(m.subaccount_id) === Number(subAccId) &&
          m.status === "active",
      ) || null
    );
  }

  function fetchMembershipBySubAccId({ verseId, subAccId }) {
    const rows = state.memberships
      .filter(
        (m) =>
          Number(m.verse_id) === Number(verseId) &&
          Number(m.subaccount_id) === Number(subAccId),
      )
      .slice()
      .sort((a, b) => Number(b.id) - Number(a.id));
    return rows[0] || null;
  }

  async function updateMembershipById({ membershipId, patch }) {
    const idx = state.memberships.findIndex((m) => Number(m.id) === Number(membershipId));
    if (idx === -1) throw new Error("not found");
    state.memberships[idx] = { ...state.memberships[idx], ...patch };
    return state.memberships[idx];
  }

  return {
    state,
    verseModel: {
      fetchVerseById: vi.fn(fetchVerseById),
      fetchActiveMembership: vi.fn(fetchActiveMembership),
      fetchActiveMembershipBySubAccId: vi.fn(fetchActiveMembershipBySubAccId),
      fetchMembershipBySubAccId: vi.fn(fetchMembershipBySubAccId),
      updateMembershipById: vi.fn(updateMembershipById),
      // Account-path helpers used by other exports in verseService — stub
      // out the ones referenced by lazy code paths so module load doesn't
      // explode if the test happens to import-trace through.
      fetchSubAccountById: vi.fn(() => null),
      updateProfileDataForSubAccId: vi.fn(async (_id, p) => p),
    },
    rateLimit: {
      rateLimitKeyed: vi.fn(async ({ key }) => ({
        allowed: !state.rateLimitDeny,
        remaining: state.rateLimitDeny ? 0 : 99,
        resetAt: Date.now() + 60_000,
        key,
      })),
    },
    audit: {
      recordVerseAuditEvent: vi.fn(async (entry) => {
        state.auditEvents.push(entry);
      }),
    },
    moderation: {
      moderateVerseProfile: vi.fn(async () => ({})),
    },
  };
});

vi.mock("../verseArch/verseModel.js", () => mocks.verseModel);
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: mocks.rateLimit.rateLimitKeyed,
  getRateLimitHealth: vi.fn(async () => ({ backend: "memory", ready: true })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../verseArch/services/auditService.js", () => ({
  recordVerseAuditEvent: mocks.audit.recordVerseAuditEvent,
}));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateVerseProfile: mocks.moderation.moderateVerseProfile,
}));

const verseService = await import("../verseArch/verseService.js");

function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.user?.id;
    if (!userId) return next();
    const { allowed } = await mocks.rateLimit.rateLimitKeyed({
      key: `${prefix}:${userId}`,
      windowSec,
      limit,
    });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

function attachAuth(userId) {
  return (req, _res, next) => {
    if (userId != null) {
      req.user = { id: userId };
      req.session = { user: { id: userId } };
    }
    next();
  };
}

function requireAuthShim(req, res, next) {
  if (!req.user?.id) {
    return res.status(401).json({ message: "Unauthorized", code: "unauthorized" });
  }
  next();
}

function attachVerseRuntimeContext(req, _res, next) {
  req.verseCtx = {
    userId: req.user?.id || null,
    verseType: "channel_hub",
    verseId: Number(req.params.verseId) || null,
    mode: "self-verse",
    source: {},
    subaccount: null,
    manifest: null,
  };
  next();
}

function buildApp(userId) {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  router.post(
    "/:verseId/members/:subaccountId/moderate",
    attachAuth(userId),
    requireAuthShim,
    rateLimit("vmember_mod", 60, 30),
    attachVerseRuntimeContext,
    verseService.moderateChannelHubMemberHandler,
  );
  app.use("/verses", router);
  return app;
}

function seedVerse(ownerUserId = 100) {
  mocks.state.verses.set(7, {
    verse_id: 7,
    owner_user_id: ownerUserId,
    versetype: "channel_hub",
    status: "active",
    compiled_payload: {},
  });
}

function seedMembership({
  id,
  userId,
  subAccountId,
  role = "member",
  status = "active",
}) {
  const row = {
    id,
    verse_id: 7,
    user_id: userId,
    subaccount_id: subAccountId,
    role,
    status,
    metadata: {},
    joined_at: `2026-01-${String(id).padStart(2, "0")}`,
  };
  mocks.state.memberships.push(row);
  return row;
}

function reset() {
  mocks.state.verses.clear();
  mocks.state.memberships = [];
  mocks.state.auditEvents = [];
  mocks.state.rateLimitDeny = false;
  mocks.state.nextMembershipId = 1;
  vi.clearAllMocks();
}

describe("POST /verses/:verseId/members/:subaccountId/moderate", () => {
  beforeEach(reset);

  test("unauthenticated request returns 401", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 42 });
    const res = await request(buildApp(null))
      .post("/verses/7/members/42/moderate")
      .send({ action: "mute" });
    expect(res.status).toBe(401);
  });

  test("non-member actor returns 403", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 42 });
    const res = await request(buildApp(999))
      .post("/verses/7/members/42/moderate")
      .send({ action: "mute" });
    expect(res.status).toBe(403);
  });

  test("regular member actor returns 403", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 41, role: "member" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(200))
      .post("/verses/7/members/42/moderate")
      .send({ action: "mute" });
    expect(res.status).toBe(403);
  });

  // H11 — CORRECTED IN PHASE 0.
  //
  // This test used to end at `muted_until` being truthy: it certified that the
  // mute was STORED. Nothing anywhere read it, so a moderator got a 200, an
  // audit entry and a green test, and the member kept posting. Storage was
  // never the property worth asserting.
  //
  // It still checks the write — the metadata is the mechanism — but the write
  // is no longer the claim. `commandPanelExecution.contract.mjs` §7 executes the
  // enforcement itself against the chat write authority: a future mute is
  // refused with CHAT_MUTED, an expired one is not, and reads are untouched.
  test("mod actor can mute another member, and the mute is stored in the form the write path reads", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 41, role: "mod" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(200))
      .post("/verses/7/members/42/moderate")
      .send({ action: "mute", durationMinutes: 30, note: "spam" });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.action).toBe("mute");
    expect(res.body.membership.metadata.mute_note).toBe("spam");

    // The stored shape must be exactly what `resolveMuteState` consumes — an
    // absolute, parseable, future instant. A mute stored in any other shape is
    // silently unenforceable, which is the defect in a new costume.
    const untilRaw = res.body.membership.metadata.muted_until;
    expect(untilRaw).toBeTruthy();
    expect(Number.isFinite(Date.parse(untilRaw))).toBe(true);
    expect(Date.parse(untilRaw)).toBeGreaterThan(Date.now());
    expect(resolveMuteState(res.body.membership).muted).toBe(true);
  });

  test("the stored mute is what the chat write path actually refuses on", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 41, role: "mod" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(200))
      .post("/verses/7/members/42/moderate")
      .send({ action: "mute", durationMinutes: 30 });
    expect(res.status).toBe(200);

    // Round-trip the persisted membership through the authority's own reader.
    // This is the assertion whose absence let H11 ship: the moderation write and
    // the chat write path agreeing on one representation.
    const membership = res.body.membership;
    expect(resolveMuteState(membership).muted).toBe(true);
    expect(resolveMuteState({ ...membership, metadata: {} }).muted).toBe(false);
  });

  test("mod cannot ban (owner-only)", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 41, role: "mod" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(200))
      .post("/verses/7/members/42/moderate")
      .send({ action: "ban" });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Only the owner/);
  });

  test("mod cannot change role (owner-only)", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 41, role: "mod" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(200))
      .post("/verses/7/members/42/moderate")
      .send({ action: "set_role", targetRole: "mod" });
    expect(res.status).toBe(403);
  });

  test("owner can ban a member", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "ban", note: "harassment" });
    expect(res.status).toBe(200);
    expect(res.body.membership.status).toBe("banned");
    expect(res.body.membership.metadata.ban_note).toBe("harassment");
  });

  test("owner can promote a member to mod", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "set_role", targetRole: "mod" });
    expect(res.status).toBe(200);
    expect(res.body.membership.role).toBe("mod");
    expect(res.body.membership.metadata.role_previous).toBe("member");
  });

  test("owner can demote a mod to member", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "mod" });
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "set_role", targetRole: "member" });
    expect(res.status).toBe(200);
    expect(res.body.membership.role).toBe("member");
  });

  test("owner is untouchable", async () => {
    // Verse owner is userId=100/subaccount=41. Another owner-role actor
    // (none here) cannot mod owner. We use owner self-attempt:
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 200, subAccountId: 99, role: "mod" });
    // Mod attempts to ban the owner — should fail with owner-only guard
    // first; switch action to mute to bypass the owner-only and hit the
    // untouchable guard.
    const res = await request(buildApp(200))
      .post("/verses/7/members/41/moderate")
      .send({ action: "mute" });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Cannot moderate the verse owner/);
  });

  test("actor cannot moderate themselves", async () => {
    seedVerse();
    seedMembership({ id: 1, userId: 200, subAccountId: 41, role: "mod" });
    const res = await request(buildApp(200))
      .post("/verses/7/members/41/moderate")
      .send({ action: "mute" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/yourself/);
  });

  test("kick changes status to left", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "kick" });
    expect(res.status).toBe(200);
    expect(res.body.membership.status).toBe("left");
    expect(res.body.membership.metadata.removal_reason).toBe("kick");
  });

  test("unmute clears metadata", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    const muted = seedMembership({
      id: 2,
      userId: 300,
      subAccountId: 42,
      role: "member",
    });
    muted.metadata = { muted_until: "2099-01-01T00:00:00Z" };
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "unmute" });
    expect(res.status).toBe(200);
    expect(res.body.membership.metadata.muted_until).toBeUndefined();
    // H11 — clearing the metadata must actually lift the restriction, not just
    // tidy the record.
    expect(resolveMuteState(res.body.membership).muted).toBe(false);
  });

  test("unban returns banned member to active", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({
      id: 2,
      userId: 300,
      subAccountId: 42,
      role: "member",
      status: "banned",
    });
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "unban" });
    expect(res.status).toBe(200);
    expect(res.body.membership.status).toBe("active");
  });

  test("unsupported action returns 400", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "delete_account" });
    expect(res.status).toBe(400);
  });

  test("set_role without targetRole returns 400", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "set_role" });
    expect(res.status).toBe(400);
  });

  test("audit event records the action and target", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "mute", durationMinutes: 15 });
    expect(mocks.audit.recordVerseAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "channel_hub_member.moderated",
        metadata: expect.objectContaining({
          action: "mute",
          target_subaccount_id: 42,
          duration_minutes: 15,
        }),
      }),
    );
  });

  test("rate limit denies with 429", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    seedMembership({ id: 2, userId: 300, subAccountId: 42, role: "member" });
    mocks.state.rateLimitDeny = true;
    const res = await request(buildApp(100))
      .post("/verses/7/members/42/moderate")
      .send({ action: "mute" });
    expect(res.status).toBe(429);
    expect(mocks.rateLimit.rateLimitKeyed).toHaveBeenCalledWith(
      expect.objectContaining({ key: "vmember_mod:100" }),
    );
  });

  test("target with no membership returns 404", async () => {
    seedVerse(100);
    seedMembership({ id: 1, userId: 100, subAccountId: 41, role: "owner" });
    const res = await request(buildApp(100))
      .post("/verses/7/members/999/moderate")
      .send({ action: "mute" });
    expect(res.status).toBe(404);
  });
});

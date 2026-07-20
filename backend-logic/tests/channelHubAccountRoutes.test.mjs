/**
 * Channel Hub account endpoint contract tests (Track A, blueprint §4 of
 * docs/parking3.md).
 *
 * These tests mount the real `verseService` handlers (GET account /
 * PATCH /accounts/me) through an Express router and exercise them via
 * supertest. The intent is to prove the HTTP contract — the same contract
 * the pure tests cannot reach — including:
 *
 *   * auth gate (401 without user)
 *   * rate-limit middleware wiring (429 on deny)
 *   * `attachVerseRuntimeContext` execution (handler reads req.params)
 *   * route order + parameter coercion
 *   * structured `{ reason, field }` error bodies
 *   * cross-verse subaccount rejection
 *   * deactivated-target path returns `deactivated: true` with empty badges
 *   * unsafe legacy URL stripping during serialization
 *   * authoritative owner/mod badge derivation surfaced over the wire
 *
 * Run with:
 *   npx vitest run backend-logic/tests/channelHubAccountRoutes.test.mjs
 */

import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const mocks = vi.hoisted(() => {
  const state = {
    verses: new Map(),
    subaccounts: new Map(),
    memberships: [],
    auditEvents: [],
    rateLimitDeny: false,
  };

  function fetchVerseById(verseId) {
    return state.verses.get(Number(verseId)) || null;
  }

  function fetchSubAccountById({ subAccId }) {
    return state.subaccounts.get(Number(subAccId)) || null;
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
      .sort((a, b) => String(b.joined_at).localeCompare(String(a.joined_at)));
    return rows[0] || null;
  }

  async function updateProfileDataForSubAccId(subAccId, patch, scope = {}) {
    const row = state.subaccounts.get(Number(subAccId));
    if (!row) throw new Error("subaccount not found");
    if (scope.verseId != null && Number(row.verse_id) !== Number(scope.verseId)) return null;
    if (scope.userId != null && Number(row.user_id) !== Number(scope.userId)) return null;
    const prev =
      row.profiledata && typeof row.profiledata === "object"
        ? row.profiledata
        : {};
    const next = mergeProfileData(prev, patch);
    row.profiledata = next;
    state.subaccounts.set(Number(subAccId), row);
    return row;
  }

  async function updateAccSettingsForSubAccId(subAccId, accSettings) {
    const row = state.subaccounts.get(Number(subAccId));
    if (!row) throw new Error("subaccount not found");
    row.acc_settings = accSettings;
    state.subaccounts.set(Number(subAccId), row);
    return row;
  }

  function mergeProfileData(base, patch) {
    if (!patch || typeof patch !== "object") return base;
    const out = { ...base };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      if (
        v &&
        typeof v === "object" &&
        !Array.isArray(v) &&
        base[k] &&
        typeof base[k] === "object" &&
        !Array.isArray(base[k])
      ) {
        out[k] = mergeProfileData(base[k], v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  return {
    state,
    verseModel: {
      DEFAULTS_BY_VERSE_TYPE: {},
      fetchVerseById: vi.fn(fetchVerseById),
      fetchSubAccountById: vi.fn(fetchSubAccountById),
      fetchActiveMembership: vi.fn(fetchActiveMembership),
      fetchActiveMembershipBySubAccId: vi.fn(fetchActiveMembershipBySubAccId),
      fetchMembershipBySubAccId: vi.fn(fetchMembershipBySubAccId),
      updateProfileDataForSubAccId: vi.fn(updateProfileDataForSubAccId),
      updateAccSettingsForSubAccId: vi.fn(updateAccSettingsForSubAccId),
      extractVerseSettingsFromSubAccRow: vi.fn((row) => row?.acc_settings?.verse_settings || {}),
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

// The production handlers resolve recipe identity from the sanctioned Phase 3
// runtime projection provider, never from template_key/versetype.  Keep this
// HTTP fixture on that same authority seam.
verseService.__channelHubProjectionDeps.getRuntimeProjection = async (verseId) => {
  const verse = mocks.state.verses.get(Number(verseId));
  return verse
    ? { lane: "canonical", projection: verse.compiled_payload }
    : { lane: "missing", projection: null };
};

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

// Production mounts `requireAuth` ahead of the rate limiter; the test
// shim mirrors that order so the 401 path is exercised the same way a
// real unauthenticated request would be (the handler's internal 401
// fallback is defense-in-depth, not the primary gate).
function requireAuthShim(req, res, next) {
  if (!req.user?.id) {
    return res
      .status(401)
      .json({ message: "Unauthorized", code: "unauthorized" });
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

function attachSettingsRuntimeContext(req, _res, next) {
  const verseId = Number(req.body?.verseId) || null;
  const membership = mocks.state.memberships.find(
    (row) => Number(row.verse_id) === verseId && Number(row.user_id) === Number(req.user?.id) && row.status === "active",
  );
  req.verseCtx = {
    userId: req.user?.id || null,
    verseType: String(req.body?.verseType || "self-verse"),
    verseId,
    mode: "self-verse",
    source: {},
    subaccount: membership ? mocks.state.subaccounts.get(Number(membership.subaccount_id)) || null : null,
    manifest: null,
  };
  next();
}

function buildApp(userId) {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  router.patch(
    "/:verseId/accounts/me",
    attachAuth(userId),
    requireAuthShim,
    rateLimit("vaccount_patch", 60, 10),
    attachVerseRuntimeContext,
    verseService.patchMyChannelHubAccountHandler,
  );
  router.get(
    "/:verseId/accounts/:subaccountId",
    attachAuth(userId),
    requireAuthShim,
    rateLimit("vaccount_read", 60, 120),
    attachVerseRuntimeContext,
    verseService.getChannelHubAccountHandler,
  );
  router.patch("/settings", attachAuth(userId), requireAuthShim, attachSettingsRuntimeContext, verseService.patchVerseSettings);
  router.put("/settings", attachAuth(userId), requireAuthShim, attachSettingsRuntimeContext, verseService.replaceVerseSettings);
  router.post("/settings/reset", attachAuth(userId), requireAuthShim, attachSettingsRuntimeContext, verseService.resetVerseSettings);
  router.post("/settings/path/delete", attachAuth(userId), requireAuthShim, attachSettingsRuntimeContext, verseService.deleteVerseSettingPath);
  router.post("/settings/path", attachAuth(userId), requireAuthShim, attachSettingsRuntimeContext, verseService.setVerseSettingPath);
  app.use("/verses", router);
  return app;
}

function buildVerseRow({
  verseId = 7,
  ownerUserId = 100,
  style = "creator_card",
  optionalFields = ["banner", "bio", "links"],
  editableFields = ["displayName", "pfp", "banner", "bio", "links"],
  publicFields = [
    "displayName",
    "pfp",
    "metadata.identifier",
    "banner",
    "bio",
    "links",
  ],
  badgesAllowed = ["owner", "mod"],
  identifierMode = "default",
} = {}) {
  return {
    verse_id: verseId,
    owner_user_id: ownerUserId,
    versetype: "channel_hub",
    status: "active",
    compiled_payload: {
      manifest: {
        recipe: { key: "channel_hub" },
        runtime: {
          channelHubAccount: {
            style,
            requiredFields: ["displayName", "pfp", "metadata.identifier"],
            optionalFields,
            editableFields,
            publicFields,
            labels: {},
            caps: {
              displayName: { max: 80 },
              bio: { max: 400 },
              links: { max: 6, labelMax: 60, urlMax: 300 },
            },
            metadata: { identifierMode },
            badges: { allowed: badgesAllowed, self_editable: [] },
            allowedAccountStyles: [style],
          },
        },
      },
    },
  };
}

function buildSubAcc({
  id = 42,
  userId = 9000,
  verseId = 7,
  profiledata = {},
  accSettings = {},
} = {}) {
  return {
    id,
    user_id: userId,
    versetype: "channel_hub",
    verse_id: verseId,
    status: "active",
    profiledata: {
      displayName: "Naym",
      name: "Naym",
      pfp: "https://example.com/a.png",
      metadata: {
        identifier: `ch-${verseId}-${userId}`,
        accountKind: "channel_hub_member",
        recipe: "channel_hub",
      },
      ...profiledata,
    },
    acc_settings: accSettings,
  };
}

function reset() {
  mocks.state.verses.clear();
  mocks.state.subaccounts.clear();
  mocks.state.memberships = [];
  mocks.state.auditEvents = [];
  mocks.state.rateLimitDeny = false;
  vi.clearAllMocks();
}

describe("GET /verses/:verseId/accounts/:subaccountId", () => {
  beforeEach(reset);

  test("active member can view another active member", async () => {
    const verse = buildVerseRow();
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.memberships.push({
      id: 2,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "member",
      status: "active",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.deactivated).toBe(false);
    expect(res.body.isSelf).toBe(false);
    expect(res.body.account.subaccount_id).toBe(42);
    expect(res.body.account.user_id).toBeUndefined();
  });

  test("self view returns user_id and isSelf=true", async () => {
    const verse = buildVerseRow();
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });

    const res = await request(buildApp(300)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.isSelf).toBe(true);
    expect(res.body.account.user_id).toBe(300);
  });

  test("non-member viewer is rejected with 403", async () => {
    const verse = buildVerseRow();
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });

    const res = await request(buildApp(999)).get("/verses/7/accounts/42");
    expect(res.status).toBe(403);
  });

  test("unauthenticated viewer is rejected with 401", async () => {
    const verse = buildVerseRow();
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(42, targetSub);

    const res = await request(buildApp(null)).get("/verses/7/accounts/42");
    expect(res.status).toBe(401);
  });

  test("cross-verse subaccount returns 404", async () => {
    const verseA = buildVerseRow({ verseId: 7 });
    const verseB = buildVerseRow({ verseId: 8 });
    const viewerSub = buildSubAcc({ id: 41, userId: 200, verseId: 7 });
    const targetSub = buildSubAcc({ id: 99, userId: 400, verseId: 8 });
    mocks.state.verses.set(7, verseA);
    mocks.state.verses.set(8, verseB);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(99, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.memberships.push({
      id: 2,
      verse_id: 8,
      user_id: 400,
      subaccount_id: 99,
      role: "member",
      status: "active",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/99");
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Subaccount not found for this verse/);
  });

  test("inconsistent active membership cannot project a foreign subaccount", async () => {
    const verse = buildVerseRow({ verseId: 7 });
    const viewerSub = buildSubAcc({ id: 41, userId: 200, verseId: 7 });
    const foreignSub = buildSubAcc({ id: 99, userId: 400, verseId: 8 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(99, foreignSub);
    mocks.state.memberships.push(
      { id: 1, verse_id: 7, user_id: 200, subaccount_id: 41, role: "member", status: "active", joined_at: "2026-01-01" },
      // Deliberately inconsistent fixture: the Verse A membership points at
      // a Verse B subaccount. The profile boundary must reject both facts.
      { id: 2, verse_id: 7, user_id: 400, subaccount_id: 99, role: "member", status: "active", joined_at: "2026-01-02" },
    );

    const res = await request(buildApp(200)).get("/verses/7/accounts/99");
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Subaccount not found for this verse/);
  });

  test("shared template with a non-Channel-Hub recipe cannot use the Channel Hub projection", async () => {
    const verse = buildVerseRow();
    verse.compiled_payload.manifest.recipe.key = "reader";
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push(
      { id: 1, verse_id: 7, user_id: 200, subaccount_id: 41, role: "member", status: "active", joined_at: "2026-01-01" },
      { id: 2, verse_id: 7, user_id: 300, subaccount_id: 42, role: "member", status: "active", joined_at: "2026-01-02" },
    );

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/recipe identity unavailable/i);
  });

  test("same-verse inactive target returns deactivated card with empty badges", async () => {
    const verse = buildVerseRow();
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    // Historical inactive membership for target — verifies the
    // scoping helper, not the active-membership branch.
    mocks.state.memberships.push({
      id: 2,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "mod",
      status: "left",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.deactivated).toBe(true);
    expect(res.body.account.badges).toEqual([]);
  });

  test("compact policy strips optional fields from non-self projection", async () => {
    const verse = buildVerseRow({
      style: "discord_compact",
      optionalFields: [],
      editableFields: ["displayName", "pfp"],
      publicFields: ["displayName", "pfp", "metadata.identifier"],
    });
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({
      id: 42,
      userId: 300,
      profiledata: {
        banner: "https://example.com/b.png",
        bio: "should be hidden",
        links: [{ label: "x", url: "https://example.com" }],
      },
    });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.memberships.push({
      id: 2,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "member",
      status: "active",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.account.banner).toBeUndefined();
    expect(res.body.account.bio).toBeUndefined();
    expect(res.body.account.links).toBeUndefined();
  });

  test("creator policy exposes banner/bio/links via publicFields", async () => {
    const verse = buildVerseRow();
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({
      id: 42,
      userId: 300,
      profiledata: {
        banner: "https://example.com/banner.png",
        bio: "about me",
        links: [{ label: "site", url: "https://example.com" }],
      },
    });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.memberships.push({
      id: 2,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "member",
      status: "active",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.account.banner).toBe("https://example.com/banner.png");
    expect(res.body.account.bio).toBe("about me");
    expect(res.body.account.links).toEqual([
      { label: "site", url: "https://example.com" },
    ]);
  });

  test("unsafe legacy URLs are stripped before response", async () => {
    const verse = buildVerseRow();
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({
      id: 42,
      userId: 300,
      profiledata: {
        pfp: "javascript:alert(1)",
        banner: "data:text/html,<svg>",
        links: [{ label: "bad", url: "javascript:alert(1)" }],
      },
    });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.memberships.push({
      id: 2,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "member",
      status: "active",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.account.pfp).toBeNull();
    expect(res.body.account.banner).toBeNull();
    expect(res.body.account.links).toEqual([]);
  });

  test("active owner target surfaces owner badge", async () => {
    const verse = buildVerseRow({ ownerUserId: 300 });
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.memberships.push({
      id: 2,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "owner",
      status: "active",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.account.badges).toContain("owner");
  });

  test("active moderator target surfaces mod badge", async () => {
    const verse = buildVerseRow();
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.memberships.push({
      id: 2,
      verse_id: 7,
      user_id: 300,
      subaccount_id: 42,
      role: "moderator",
      status: "active",
      joined_at: "2026-01-02",
    });

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(200);
    expect(res.body.account.badges).toContain("mod");
  });

  test("read rate-limit denies with 429 when exhausted", async () => {
    const verse = buildVerseRow();
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    const targetSub = buildSubAcc({ id: 42, userId: 300 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.subaccounts.set(42, targetSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    mocks.state.rateLimitDeny = true;

    const res = await request(buildApp(200)).get("/verses/7/accounts/42");
    expect(res.status).toBe(429);
    expect(res.body.error).toBe("Too many requests");
    expect(mocks.rateLimit.rateLimitKeyed).toHaveBeenCalledWith(
      expect.objectContaining({ key: "vaccount_read:200" }),
    );
  });
});

describe("PATCH /verses/:verseId/accounts/me", () => {
  beforeEach(reset);

  function seed({ verseOpts = {}, viewerRole = "member" } = {}) {
    const verse = buildVerseRow(verseOpts);
    const viewerSub = buildSubAcc({ id: 41, userId: 200 });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: viewerRole,
      status: "active",
      joined_at: "2026-01-01",
    });
    return { verse, viewerSub };
  }

  test("unauthenticated patch returns 401", async () => {
    seed();
    const res = await request(buildApp(null))
      .patch("/verses/7/accounts/me")
      .send({ displayName: "Foo" });
    expect(res.status).toBe(401);
  });

  test("non-member patch returns 403", async () => {
    seed();
    const res = await request(buildApp(999))
      .patch("/verses/7/accounts/me")
      .send({ displayName: "Foo" });
    expect(res.status).toBe(403);
  });

  test("active member can patch displayName", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ displayName: "Renamed" });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.changedFields).toContain("displayName");
    expect(res.body.account.displayName).toBe("Renamed");
    expect(mocks.verseModel.updateProfileDataForSubAccId).toHaveBeenCalledWith(
      41,
      expect.objectContaining({ displayName: "Renamed" }),
      { verseId: 7, userId: 200 },
    );
  });

  test("inconsistent membership cannot mutate a foreign subaccount", async () => {
    const { viewerSub } = seed();
    viewerSub.verse_id = 8;

    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ displayName: "Must not persist" });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Subaccount not found for this verse/);
    expect(mocks.verseModel.updateProfileDataForSubAccId).not.toHaveBeenCalled();
  });

  test("non-Channel-Hub authoritative recipe is rejected before profile persistence", async () => {
    const { verse } = seed();
    verse.compiled_payload.manifest.recipe.key = "reader";
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ displayName: "Must not persist" });
    expect(res.status).toBe(409);
    expect(mocks.verseModel.updateProfileDataForSubAccId).not.toHaveBeenCalled();
  });

  test("projection-provider failure is a typed fail-closed 503 with no write", async () => {
    seed();
    const original = verseService.__channelHubProjectionDeps.getRuntimeProjection;
    verseService.__channelHubProjectionDeps.getRuntimeProjection = async () => {
      throw new Error("provider unavailable");
    };
    try {
      const res = await request(buildApp(200))
        .patch("/verses/7/accounts/me")
        .send({ displayName: "Must not persist" });
      expect(res.status).toBe(503);
      expect(res.body.error).toMatch(/policy unavailable/i);
      expect(mocks.verseModel.updateProfileDataForSubAccId).not.toHaveBeenCalled();
    } finally {
      verseService.__channelHubProjectionDeps.getRuntimeProjection = original;
    }
  });

  test("forbidden top-level field returns structured 400", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ role: "owner" });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe("forbidden_field");
    expect(res.body.field).toBe("role");
  });

  test("forbidden metadata key returns structured 400", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ metadata: { identifier: "forged" } });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe("forbidden_field");
    expect(res.body.field).toBe("metadata.identifier");
  });

  test("badges cannot be patched", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ badges: ["owner"] });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe("forbidden_field");
    expect(res.body.field).toBe("badges");
  });

  test("unsafe URL on pfp returns 400 invalid_field", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ pfp: "javascript:alert(1)" });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe("invalid_field");
  });

  test("unsafe URL on link returns 400 invalid_field", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ links: [{ label: "x", url: "data:text/html,<svg>" }] });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe("invalid_field");
  });

  test("compact policy drops disallowed optional bio/banner", async () => {
    seed({
      verseOpts: {
        style: "discord_compact",
        optionalFields: [],
        editableFields: ["displayName", "pfp"],
        publicFields: ["displayName", "pfp", "metadata.identifier"],
      },
    });
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ bio: "not allowed", banner: "https://example.com/b.png" });
    expect(res.status).toBe(200);
    expect(res.body.changedFields).not.toContain("bio");
    expect(res.body.changedFields).not.toContain("banner");
  });

  test("audit event fires with channel_hub_account.updated for displayName patch", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ displayName: "NewName" });
    expect(res.status).toBe(200);
    expect(mocks.audit.recordVerseAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "channel_hub_account.updated",
        entityType: "channel_hub_subaccount",
        metadata: expect.objectContaining({
          changedFields: expect.arrayContaining(["displayName"]),
        }),
      }),
    );
  });

  test("audit event uses media_updated for pfp-only patch", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ pfp: "https://example.com/new.png" });
    expect(res.status).toBe(200);
    expect(mocks.audit.recordVerseAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "channel_hub_account.media_updated",
      }),
    );
  });

  test("audit event uses links_updated for links-only patch", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ links: [{ label: "Site", url: "https://example.com" }] });
    expect(res.status).toBe(200);
    expect(mocks.audit.recordVerseAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "channel_hub_account.links_updated",
      }),
    );
  });

  test("patch rate-limit denies with 429 and correct keyspace", async () => {
    seed();
    mocks.state.rateLimitDeny = true;
    const res = await request(buildApp(200))
      .patch("/verses/7/accounts/me")
      .send({ displayName: "x" });
    expect(res.status).toBe(429);
    expect(res.body.error).toBe("Too many requests");
    expect(mocks.rateLimit.rateLimitKeyed).toHaveBeenCalledWith(
      expect.objectContaining({ key: "vaccount_patch:200" }),
    );
  });

  test("invalid verseId returns 400", async () => {
    seed();
    const res = await request(buildApp(200))
      .patch("/verses/not-a-number/accounts/me")
      .send({ displayName: "Foo" });
    expect(res.status).toBe(400);
  });
});

describe("legacy Channel Hub profile settings siblings", () => {
  beforeEach(reset);

  function seedCompactPolicy() {
    const verse = buildVerseRow({
      style: "discord_compact",
      optionalFields: [],
      editableFields: ["displayName", "pfp"],
      publicFields: ["displayName", "pfp", "metadata.identifier"],
    });
    const profile = {
      displayName: "Naym",
      name: "Naym",
      pfp: "https://example.com/a.png",
      bio: "private-before",
      banner: "https://example.com/private-banner.png",
      links: [{ label: "private", url: "https://example.com/private" }],
      metadata: {
        identifier: "ch-7-200",
        accountKind: "channel_hub_member",
        recipe: "channel_hub",
      },
    };
    const viewerSub = buildSubAcc({
      id: 41,
      userId: 200,
      profiledata: profile,
      accSettings: { verse_settings: { profile: { ...profile } } },
    });
    mocks.state.verses.set(7, verse);
    mocks.state.subaccounts.set(41, viewerSub);
    mocks.state.memberships.push({
      id: 1,
      verse_id: 7,
      user_id: 200,
      subaccount_id: 41,
      role: "member",
      status: "active",
      joined_at: "2026-01-01",
    });
    return viewerSub;
  }

  function settingsBody(extra) {
    return { verseType: "self-verse", verseId: 7, ...extra };
  }

  function expectDisallowedProfilePreserved() {
    const stored = mocks.state.subaccounts.get(41);
    expect(stored.profiledata.bio).toBe("private-before");
    expect(stored.profiledata.banner).toBe("https://example.com/private-banner.png");
    expect(stored.profiledata.links).toEqual([
      { label: "private", url: "https://example.com/private" },
    ]);
    expect(stored.acc_settings.verse_settings.profile.bio).toBe("private-before");
    expect(stored.acc_settings.verse_settings.profile.banner).toBe(
      "https://example.com/private-banner.png",
    );
  }

  test("PATCH delegates profile fields to the active policy and persists only the authoritative result", async () => {
    seedCompactPolicy();
    const res = await request(buildApp(200))
      .patch("/verses/settings")
      .send(settingsBody({
        patch: {
          profile: {
            displayName: "Allowed Rename",
            bio: "must-not-write",
            banner: "https://example.com/must-not-write.png",
          },
        },
      }));

    expect(res.status).toBe(200);
    expect(res.headers.deprecation).toBe("true");
    expect(mocks.state.subaccounts.get(41).profiledata.displayName).toBe("Allowed Rename");
    expect(mocks.state.subaccounts.get(41).acc_settings.verse_settings.profile.displayName).toBe(
      "Allowed Rename",
    );
    expectDisallowedProfilePreserved();
  });

  test("PUT cannot replace policy-disallowed Channel Hub profile fields", async () => {
    seedCompactPolicy();
    const res = await request(buildApp(200))
      .put("/verses/settings")
      .send(settingsBody({
        settings: {
          ui: { compactMode: true },
          profile: {
            displayName: "PUT Rename",
            bio: "must-not-write",
            banner: "https://example.com/must-not-write.png",
            links: [{ label: "bad", url: "https://example.com/bad" }],
          },
        },
      }));

    expect(res.status).toBe(200);
    expect(mocks.state.subaccounts.get(41).profiledata.displayName).toBe("PUT Rename");
    expectDisallowedProfilePreserved();
  });

  test("path set cannot bypass policy through profile.bio", async () => {
    seedCompactPolicy();
    const res = await request(buildApp(200))
      .post("/verses/settings/path")
      .send(settingsBody({ path: "profile.bio", value: "must-not-write" }));

    expect(res.status).toBe(200);
    expectDisallowedProfilePreserved();
  });

  test("reset does not clear policy-disallowed profile fields", async () => {
    seedCompactPolicy();
    const res = await request(buildApp(200))
      .post("/verses/settings/reset")
      .send(settingsBody({}));

    expect(res.status).toBe(200);
    expectDisallowedProfilePreserved();
  });

  test("path delete cannot clear a policy-disallowed profile field", async () => {
    seedCompactPolicy();
    const res = await request(buildApp(200))
      .post("/verses/settings/path/delete")
      .send(settingsBody({ path: "profile.bio" }));

    expect(res.status).toBe(200);
    expectDisallowedProfilePreserved();
  });

  test("provider failure is a typed fail-closed response with no profile or settings write", async () => {
    const originalSub = seedCompactPolicy();
    const originalProfile = structuredClone(originalSub.profiledata);
    const originalSettings = structuredClone(originalSub.acc_settings);
    const originalProvider = verseService.__channelHubProjectionDeps.getRuntimeProjection;
    verseService.__channelHubProjectionDeps.getRuntimeProjection = async () => {
      throw new Error("provider unavailable");
    };
    try {
      const res = await request(buildApp(200))
        .put("/verses/settings")
        .send(settingsBody({
          settings: {
            profile: { displayName: "Must Not Persist", bio: "must-not-write" },
          },
        }));

      expect(res.status).toBe(503);
      expect(res.body.code).toBe("CHANNEL_HUB_POLICY_UNAVAILABLE");
      expect(mocks.state.subaccounts.get(41).profiledata).toEqual(originalProfile);
      expect(mocks.state.subaccounts.get(41).acc_settings).toEqual(originalSettings);
      expect(mocks.verseModel.updateProfileDataForSubAccId).not.toHaveBeenCalled();
      expect(mocks.verseModel.updateAccSettingsForSubAccId).not.toHaveBeenCalled();
    } finally {
      verseService.__channelHubProjectionDeps.getRuntimeProjection = originalProvider;
    }
  });
});

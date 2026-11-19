/**
 * VERSE-B6S2 CP-04 / CP-06 server halves — governance and activity truth.
 *
 *   ROLE-ASSIGN  (LG-ALL-members-07) a custom role id passes the HTTP schema of
 *                POST …/members/:subaccountId/moderate; the service decides
 *                what it names. Before: `z.enum(["member","mod"])` → 400.
 *   KEEP-META    (proposed LG-ALL-members-14) member moderation read the target
 *                row WITHOUT metadata and the RPC replaces the column, so every
 *                mute/unmute/kick/ban/role change rewrote it from {}: a timeout
 *                removed the member's custom role.
 *   CUSTOM-AUTH  a custom role's capabilities are honoured where the membership
 *                is read (member moderation, the reports queue, Resource Core).
 *   RANK (O7)    a moderator can't act on a peer or anyone above them.
 *   MUTE-PROJ    the roster shows a running timeout to operators only.
 *   ROLE-ID      (LG-ALL-members-04/05) ids are immutable; removing a held role
 *                needs confirmation and clears it from the holders; a new role
 *                can't take an id former holders still carry.
 *   REPORTS      (S20, LG-C-mod-02) each queue row carries a safe target
 *                summary (persona name, excerpt, channel, title).
 *   DRIFT        (S26, LG-ALL-LOG-02) drift is recorded only when it changes;
 *                owner-audit entries say whether a person or Rora did it.
 *
 * Isolated: the real handlers and routers over in-memory tables; only the
 * engagement card (owner anonymity), the rate limiter and the runtime
 * projection lookup are doubled. Nothing real is written.
 * Run: npx vitest run tests/verseB6S2Governance.test.mjs
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-governance.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-governance.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-governance-not-a-real-key";
  process.env.PUBLIC_SITE_URL = "https://rorasocial.example";
  return { memory: null, failures: {} };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
// Migration #4 (iMac SR-EE2-02): report decisions go through one database function.
const { REPORT_DECISION_RPC, reportDecisionHandler } = await import("./helpers/reportDecisionRpc.mjs");

// The in-memory double returns whole rows whatever `select` names. This
// defect class IS a column list (the membership read without `metadata`), so
// here a plain column list is honoured the way PostgREST honours it: only the
// named columns come back. Embedded or aliased selects pass through unchanged.
// PostgREST also caps a response (max-rows, 1,000 by default, as
// tests/helpers/currentSchemaProofDatabase.mjs configures): a read that asks for
// no range gets at most 1,000 rows. iMac SR-D55-02 is exactly that cap.
const RESPONSE_CAP = 1000;
function projectColumns(builder) {
  let columns = null;
  let ranged = false;
  const pick = (result) => {
    if (!result || result.error || result.data == null) return result;
    const capped = Array.isArray(result.data) && !ranged ? result.data.slice(0, RESPONSE_CAP) : result.data;
    if (!columns) return { ...result, data: capped };
    const keep = (rowValue) => Object.fromEntries(columns.filter((c) => c in rowValue).map((c) => [c, rowValue[c]]));
    return { ...result, data: Array.isArray(capped) ? capped.map(keep) : keep(capped) };
  };
  const proxy = new Proxy(builder, {
    get(target, prop) {
      if (prop === "select") {
        return (cols, ...rest) => {
          const text = typeof cols === "string" ? cols : "";
          columns = text && !/[*():!]/.test(text) ? text.split(",").map((c) => c.trim()).filter(Boolean) : null;
          target.select(cols, ...rest);
          return proxy;
        };
      }
      if (prop === "range") return (...args) => { ranged = true; target.range(...args); return proxy; };
      if (prop === "maybeSingle" || prop === "single") return async () => pick(await target[prop]());
      if (prop === "then") return (resolve, reject) => target.then((r) => resolve(pick(r)), reject);
      const value = target[prop];
      return typeof value === "function" ? (...args) => { value.apply(target, args); return proxy; } : value;
    },
  });
  return proxy;
}

vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (...args) => projectColumns(mocks.memory.client.from(...args)),
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const id = Number(req.get("x-test-user"));
    if (!id) return res.status(401).json({ code: "UNAUTHENTICATED" });
    req.user = { id };
    return next();
  },
}));
vi.mock("../shared/rateLimit.js", async (importOriginal) => ({
  ...(await importOriginal()),
  rateLimitKeyed: async () => ({ allowed: true }),
}));
vi.mock("../roraArch/services/verseEngagementService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  loadVerseCard: async () => ({ isOwner: false, anonymous: false }),
}));

const verseService = await import("../verseArch/verseService.js");
const { default: rolesRoutes } = await import("../verseArch/governance/verseRolesRoutes.js");
const { default: moderationRoutes } = await import("../verseArch/moderationRoutes.js");
const resourceService = await import("../verseArch/resources/verseResourceService.js");
const { driftChanged, driftFingerprint } = await import("../verseArch/services/recipeInstanceService.js");
const { projectAuditActivity } = await import("../verseArch/controlPlane/ownerAuditService.js");
const verseModel = await import("../verseArch/verseModel.js");
const resourcePackService = await import("../verseArch/resourcePacks/resourcePackService.js");

verseService.__channelHubProjectionDeps.getRuntimeProjection = async () => null;

const app = express();
app.use(express.json());
app.post("/verses/:verseId/members/:subaccountId/moderate", (await import("../middlewares/requireAuth.js")).default, verseService.moderateChannelHubMemberHandler);
app.get("/verses/:id/members", (await import("../middlewares/requireAuth.js")).default, verseService.listVerseMembershipsHandler);
app.use("/verses", rolesRoutes);
app.use("/verses", moderationRoutes);
// VERSE-B6S2 R2: the real invite handlers, mounted as verseController mounts them.
{
  const authMw = (await import("../middlewares/requireAuth.js")).default;
  app.post("/verses/:id/invites", authMw, verseService.createVerseInvite);
  app.get("/verses/:id/invites", authMw, verseService.listVerseInvites);
  app.delete("/verses/:id/invites/id/:inviteId", authMw, verseService.revokeVerseInviteById);
}

const VERSE = 71;
const U = { OWNER: 7, MOD: 8, MEMBER: 9, HELPER: 10, CURATOR: 11, MOD2: 12, LEFT: 13, BANNED: 14 };
const SUB = { OWNER: 9701, MOD: 9702, MEMBER: 9703, HELPER: 9704, CURATOR: 9705, MOD2: 9706, LEFT: 9707, BANNED: 9708 };
const ROLES = [
  { id: "helper", label: "Helper", capabilities: ["verse.members.moderate", "verse.members.view", "verse.moderation.review"] },
  { id: "curator", label: "Curator", capabilities: ["verse.resources.manage", "verse.resources.view"] },
];
const as = (user) => ({ "x-test-user": String(user) });
const membership = (key, role, status = "active", metadata = {}) => ({
  id: SUB[key] - 9000, verse_id: VERSE, user_id: U[key], subaccount_id: SUB[key], role, status, joined_at: `2026-10-0${Object.keys(SUB).indexOf(key) + 1}T00:00:00Z`, metadata,
});
const row = (key) => mocks.memory.tables.verse_memberships.find((m) => m.user_id === U[key]);
const membershipWrites = () => mocks.memory.writes.filter((w) => w.table === "verse_memberships" || w.op === "rpc");

function seed() {
  return {
    verses: [{ verse_id: VERSE, name: "Another Lay", slug: "another-lay", owner_user_id: U.OWNER, visibility: "public", status: "active",
      template_key: "channel_hub", is_predefined: false, compiled_payload: {}, governance: { roles: structuredClone(ROLES) } }],
    verse_memberships: [
      membership("OWNER", "owner"),
      membership("MOD", "mod"),
      membership("MEMBER", "member"),
      membership("HELPER", "member", "active", { custom_role: "helper" }),
      membership("CURATOR", "member", "active", { custom_role: "curator", mute_note: "owner-only note" }),
      membership("MOD2", "mod"),
      membership("LEFT", "member", "left"),
      membership("BANNED", "member", "banned", { ban_note: "owner-only ban note" }),
    ],
    verse_sub_accounts: Object.entries(SUB).map(([key, id]) => ({ id, user_id: U[key], verse_id: VERSE, deactivated_at: null, purged_at: null,
      profiledata: { displayName: `${key[0]}${key.slice(1).toLowerCase()} persona` } })),
    verse_audit_events: [],
    verse_owner_audit_events: [],
    verse_chat_channels: [{ id: 31, verse_id: VERSE, name: "general", slug: "general" }],
    verse_chat_messages: [
      { id: 501, channel_id: 31, sender_subaccount_id: SUB.CURATOR, content: `Buy followers now ${"x".repeat(200)}`, content_enc: null, visible_at: "2026-10-24T10:00:00Z" },
      { id: 502, channel_id: 31, sender_subaccount_id: SUB.MEMBER, content: "a held picture caption", content_enc: null, visible_at: null },
    ],
    rora_posts: [{ id: 601, verse_id: String(VERSE), text_content: "", metadata: { showcase: { kind: "work", title: "Night Market" } } }],
    verse_moderation_reports: [
      { id: 1, verse_id: VERSE, target_type: "user", reported_user_id: U.MEMBER, reporter_user_id: U.CURATOR, reporter_type: "user", reason: "harassment", status: "open", created_at: "2026-10-24T10:00:00Z" },
      { id: 2, verse_id: VERSE, target_type: "message", message_id: "501", channel_id: 31, reporter_user_id: U.MEMBER, reporter_type: "user", reason: "spam", status: "open", created_at: "2026-10-24T11:00:00Z" },
      { id: 3, verse_id: VERSE, target_type: "message", message_id: "502", channel_id: 31, reporter_user_id: U.MEMBER, reporter_type: "user", reason: "spam", status: "open", created_at: "2026-10-24T12:00:00Z" },
      { id: 4, verse_id: VERSE, target_type: "post", message_id: "601", reporter_user_id: U.MEMBER, reporter_type: "user", reason: "other", status: "open", created_at: "2026-10-24T13:00:00Z" },
      { id: 5, verse_id: VERSE, target_type: "channel", channel_id: 31, reporter_user_id: U.MEMBER, reporter_type: "user", reason: "other", status: "open", created_at: "2026-10-24T14:00:00Z" },
      { id: 6, verse_id: VERSE, target_type: "verse", reporter_user_id: U.MEMBER, reporter_type: "user", reason: "other", status: "open", created_at: "2026-10-24T15:00:00Z" },
      { id: 7, verse_id: VERSE, target_type: "resource", message_id: "00000000-0000-4000-8000-000000000001", reporter_user_id: U.MEMBER, reporter_type: "user", reason: "other", status: "open", created_at: "2026-10-24T16:00:00Z" },
    ],
    verse_moderation_actions: [
      { id: 70, report_id: 7, action: "created", metadata: { resource_snapshot: { title: "Price list", resourceType: "pdf" } } },
    ],
    verse_resources: [],
    verse_invites: [],
  };
}

beforeEach(() => {
  mocks.failures = {};
  mocks.memory = createMemoryTables(seed(), {
    failures: mocks.failures,
    rpc: {
      mutate_self_verse_membership_v1: (args, tables) => {
        const target = tables.verse_memberships.find((m) => Number(m.id) === Number(args.p_membership_id));
        if (!target) return [];
        Object.assign(target, { role: args.p_role, status: args.p_status, metadata: args.p_metadata });
        return [{ ...target }];
      },
      lifecycle_hidden_subjects: () => [],
      [REPORT_DECISION_RPC]: reportDecisionHandler(() => mocks.memory.client),
    },
  });
});

const moderate = (actor, targetKey, body) => request(app).post(`/verses/${VERSE}/members/${SUB[targetKey]}/moderate`).set(as(actor)).send(body);

describe("ROLE-ASSIGN: custom roles through the real HTTP validation layer", () => {
  test("the owner assigns a custom role; the row keeps the grade `member` and carries the id", async () => {
    const res = await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: "Helper " });
    expect(res.status).toBe(200);
    expect(row("MEMBER")).toMatchObject({ role: "member", metadata: expect.objectContaining({ custom_role: "helper" }) });
    expect(res.body.membership.metadata).toMatchObject({ custom_role: "helper", role_previous: "member" });
  });

  test("an id the Verse doesn't define → 400 unknown_role, nothing written", async () => {
    const res = await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: "ghost" });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe("unknown_role");
    expect(row("MEMBER").metadata).toEqual({});
  });

  test.each([["owner", "reserved_id"], ["guest", "reserved_id"]])("reserved %s → 400 %s", async (id, reason) => {
    const res = await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: id });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe(reason);
  });

  test("a malformed id is refused by the schema (400 invalid_field targetRole)", async () => {
    const res = await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: "bad role" });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ reason: "invalid_field", field: "targetRole" });
  });

  test("only the owner assigns roles (a moderator → 403)", async () => {
    const res = await moderate(U.MOD, "MEMBER", { action: "set_role", targetRole: "helper" });
    expect(res.status).toBe(403);
  });
});

describe("KEEP-META: moderation keeps the rest of the member's row", () => {
  test("a timeout keeps the custom role (and the owner's note) and adds the timeout", async () => {
    const res = await moderate(U.OWNER, "CURATOR", { action: "mute", durationMinutes: 30 });
    expect(res.status).toBe(200);
    expect(row("CURATOR").metadata).toMatchObject({ custom_role: "curator", mute_note: "owner-only note", muted_until: expect.any(String) });
    // The answer carries what this action wrote and the role, never the note already on the row.
    expect(res.body.membership.metadata).toMatchObject({ custom_role: "curator", muted_until: expect.any(String) });
    expect(res.body.membership.metadata).not.toHaveProperty("mute_note");
  });

  test("ending the timeout keeps the custom role", async () => {
    await moderate(U.OWNER, "CURATOR", { action: "mute", durationMinutes: 30 });
    const res = await moderate(U.OWNER, "CURATOR", { action: "unmute" });
    expect(res.status).toBe(200);
    expect(row("CURATOR").metadata.custom_role).toBe("curator");
    expect(row("CURATOR").metadata.muted_until).toBeUndefined();
  });

  test("a ban keeps the custom role on the row (an unban restores the same member)", async () => {
    await moderate(U.OWNER, "CURATOR", { action: "ban", note: "spam" });
    expect(row("CURATOR")).toMatchObject({ status: "banned", metadata: expect.objectContaining({ custom_role: "curator", ban_note: "spam" }) });
  });
});

describe("RANK (O7): a moderator can't act on a peer or anyone above them", () => {
  test("a moderator times out a member", async () => {
    expect((await moderate(U.MOD, "MEMBER", { action: "mute", durationMinutes: 10 })).status).toBe(200);
  });

  test.each([
    ["a peer moderator", U.MOD, "MOD2", "mute"],
    ["a peer moderator (kick)", U.MOD, "MOD2", "kick"],
    ["a custom-role moderator", U.MOD, "HELPER", "kick"],
    ["a built-in moderator, as a custom-role moderator", U.HELPER, "MOD", "mute"],
  ])("%s → 403 rank_peer_or_higher, nothing written", async (_label, actor, target, action) => {
    const before = structuredClone(row(target));
    const res = await moderate(actor, target, { action, durationMinutes: action === "mute" ? 10 : undefined });
    expect(res.status).toBe(403);
    expect(res.body.reason).toBe("rank_peer_or_higher");
    expect(row(target)).toEqual(before);
  });

  test("a custom role granting verse.members.moderate is a moderator (times out a member)", async () => {
    const res = await moderate(U.HELPER, "MEMBER", { action: "mute", durationMinutes: 10 });
    expect(res.status).toBe(200);
  });

  test("the owner can act on moderators", async () => {
    expect((await moderate(U.OWNER, "MOD", { action: "mute", durationMinutes: 10 })).status).toBe(200);
  });

  test("nobody acts on the owner; nobody acts on themselves", async () => {
    expect((await moderate(U.MOD, "OWNER", { action: "mute", durationMinutes: 10 })).status).toBe(403);
    expect((await moderate(U.MOD, "MOD", { action: "mute", durationMinutes: 10 })).status).toBe(400);
  });

  test("a member who left can't be timed out or kicked (400 member_not_active)", async () => {
    const mute = await moderate(U.MOD, "LEFT", { action: "mute", durationMinutes: 10 });
    expect(mute.status).toBe(400);
    expect(mute.body.reason).toBe("member_not_active");
    expect((await moderate(U.MOD, "LEFT", { action: "kick" })).status).toBe(400);
  });

  test("revoked: once the owner removes the custom role, its holder can't moderate", async () => {
    mocks.memory.tables.verses[0].governance = { roles: [ROLES[1]] };
    const res = await moderate(U.HELPER, "MEMBER", { action: "mute", durationMinutes: 10 });
    expect(res.status).toBe(403);
  });

  test("a plain member can't moderate", async () => {
    expect((await moderate(U.MEMBER, "CURATOR", { action: "mute", durationMinutes: 10 })).status).toBe(403);
  });
});

describe("CUSTOM-AUTH: custom roles count where the membership is read", () => {
  test("a custom role with verse.moderation.review reads the reports queue", async () => {
    const res = await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.HELPER));
    expect(res.status).toBe(200);
  });

  test("a custom role with verse.resources.manage manages Resource Core", async () => {
    const listed = await resourceService.listResources({ verseId: VERSE, userId: U.CURATOR }, {});
    expect(listed.viewer).toMatchObject({ canManage: true, canCreate: true });
  });

  // The projection above said yes while every write gate re-normalized the
  // context without the role definitions and said no (fixed with S2-7).
  test("…and its WRITES pass too: create, then edit a link resource", async () => {
    const created = await resourceService.createResource({ verseId: VERSE, userId: U.CURATOR },
      { resource_type: "link", title: "Visitor guide", url: "https://example.org/guide", visibility: "members" });
    expect(created).toMatchObject({ ok: true });
    const id = created.resource?.id;
    const edited = await resourceService.updateResource({ verseId: VERSE, userId: U.CURATOR }, id, { title: "Visitor guide (2026)" });
    expect(edited).toMatchObject({ ok: true, resource: expect.objectContaining({ title: "Visitor guide (2026)" }) });
    const refused = await resourceService.createResource({ verseId: VERSE, userId: U.HELPER },
      { resource_type: "link", title: "x", url: "https://example.org/x", visibility: "members" });
    expect(refused).toMatchObject({ ok: false, httpStatus: 403 });
  });

  test("control: a plain member doesn't", async () => {
    expect((await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER))).status).toBe(403);
    const listed = await resourceService.listResources({ verseId: VERSE, userId: U.MEMBER }, {});
    expect(listed.viewer.canManage).toBe(false);
  });
});

describe("MUTE-PROJ: operators see a running timeout; nobody sees the notes", () => {
  beforeEach(() => {
    row("CURATOR").metadata = { custom_role: "curator", muted_until: "2999-01-01T00:00:00.000Z", mute_note: "owner-only note" };
    row("MEMBER").metadata = { muted_until: "2001-01-01T00:00:00.000Z" };
  });

  test.each([[U.OWNER, "owner"], [U.MOD, "moderator"], [U.HELPER, "custom moderator"]])("%s (%s) gets `restriction`", async (user) => {
    const res = await request(app).get(`/verses/${VERSE}/members`).set(as(user));
    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.members.map((m) => [m.subaccount_id, m]));
    expect(byId[SUB.CURATOR].restriction).toEqual({ mutedUntil: "2999-01-01T00:00:00.000Z" });
    expect(byId[SUB.MEMBER].restriction).toBeNull();
    expect(JSON.stringify(res.body)).not.toContain("owner-only");
  });

  test("a member gets no `restriction` field at all", async () => {
    const res = await request(app).get(`/verses/${VERSE}/members`).set(as(U.MEMBER));
    expect(res.status).toBe(200);
    expect(res.body.members.every((m) => !("restriction" in m))).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain("owner-only");
  });
});

describe("ROLE-ID: role identity on PUT /verses/:id/roles", () => {
  const put = (body) => request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send(body);
  const governanceIds = () => mocks.memory.tables.verses[0].governance.roles.map((r) => r.id);

  test("removing a held role without confirmation → 409 ROLE_IN_USE with the holder count; nothing written", async () => {
    const res = await put({ roles: [ROLES[1]] });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: "ROLE_IN_USE", roles: [{ id: "helper", label: "Helper", holderCount: 1 }] });
    expect(governanceIds()).toEqual(["helper", "curator"]);
    expect(row("HELPER").metadata.custom_role).toBe("helper");
  });

  test("an id edit is a removal plus a creation, so it is refused the same way (no silent strip)", async () => {
    const res = await put({ roles: [ROLES[0], { ...ROLES[1], id: "curators" }] });
    expect(res.status).toBe(409);
    expect(res.body.roles).toEqual([{ id: "curator", label: "Curator", holderCount: 1 }]);
    expect(row("CURATOR").metadata.custom_role).toBe("curator");
  });

  // The clear itself is the database function's (one transaction; proven in
  // verseCustomRoleIdentityPgProof R2–R6 and the panel-writes proof R1–R6).
  // Here: the route maps its answer.
  test("confirmed (database function present): 200 completed with the cleared holders", async () => {
    mocks.memory = createMemoryTables(seed(), { rpc: {
      apply_verse_custom_roles_v1: () => ({ ok: true, roles: [ROLES[1]], removedRoleIds: ["helper"], clearedHolders: { helper: 1 } }),
      lifecycle_hidden_subjects: () => [] } });
    const res = await put({ roles: [ROLES[1]], removeRoleIds: ["helper"] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ roles: [{ id: "curator" }], removedRoleIds: ["helper"], clearedHolders: { helper: 1 }, outcome: { state: "completed" } });
  });

  // iMac SR-D55-01 (fallback): without the function, a removal that would
  // clear a holder is refused BEFORE any write; nothing else can be erased.
  test("without the database function: a confirmed removal of a held role → 503 ROLE_REMOVAL_UNAVAILABLE; governance and holders untouched", async () => {
    const mutations = [];
    mocks.memory = createMemoryTables(seed(), { rpc: {
      mutate_self_verse_membership_v1: (args) => { mutations.push(args); return []; },
      lifecycle_hidden_subjects: () => [] } });
    const governanceBefore = JSON.stringify(mocks.memory.tables.verses[0].governance);
    const res = await put({ roles: [ROLES[1]], removeRoleIds: ["helper"] });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: "ROLE_REMOVAL_UNAVAILABLE", reason: "holder_clear_requires_upgrade", roles: [{ id: "helper", holderCount: 1 }] });
    expect(JSON.stringify(mocks.memory.tables.verses[0].governance)).toBe(governanceBefore);
    expect(mutations).toEqual([]);
    expect(row("HELPER").metadata.custom_role).toBe("helper");
  });

  test("relabelling keeps the id and its holders", async () => {
    const res = await put({ roles: [ROLES[0], { ...ROLES[1], label: "Archivist" }] });
    expect(res.status).toBe(200);
    expect(mocks.memory.tables.verses[0].governance.roles[1]).toMatchObject({ id: "curator", label: "Archivist" });
    expect(row("CURATOR").metadata.custom_role).toBe("curator");
  });

  test("a new role can't take an id former holders still carry → 409 ROLE_ID_HAS_HOLDERS", async () => {
    row("LEFT").metadata = { custom_role: "ghost" };
    const res = await put({ roles: [...ROLES, { id: "ghost", label: "Ghost", capabilities: ["verse.members.view"] }] });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: "ROLE_ID_HAS_HOLDERS", roles: [{ id: "ghost", holderCount: 1 }] });
  });

  test("removeRoleIds naming a role the change keeps → 400", async () => {
    const res = await put({ roles: ROLES, removeRoleIds: ["helper"] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("REMOVE_ROLE_ID_NOT_REMOVED");
  });

  test("holders unreadable → 503 ROLE_HOLDERS_UNAVAILABLE; nothing written", async () => {
    mocks.failures["verse_memberships:select"] = { message: "fixture outage" };
    const res = await put({ roles: [ROLES[1]], removeRoleIds: ["helper"] });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("ROLE_HOLDERS_UNAVAILABLE");
    delete mocks.failures["verse_memberships:select"];
    expect(governanceIds()).toEqual(["helper", "curator"]);
  });

  test("a role nobody holds is removed without confirmation", async () => {
    row("CURATOR").metadata = {};
    const res = await put({ roles: [ROLES[0]] });
    expect(res.status).toBe(200);
    expect(res.body.removedRoleIds).toEqual(["curator"]);
  });
});

describe("SR-D55: the iMac's findings on d55c902b", () => {
  const put = (body) => request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send(body);

  test("SR-D55-02 (fallback path): 1,001 holders with the only helper holder last → still ROLE_IN_USE; its id can't be reused", async () => {
    for (let i = 0; i < 1001; i += 1) {
      mocks.memory.tables.verse_memberships.push({ id: 5000 + i, verse_id: VERSE, user_id: 6000 + i, role: "member", subaccount_id: 7000 + i, status: "active", joined_at: "2026-10-09T00:00:00Z", metadata: { custom_role: "curator" } });
    }
    // The only helper holder comes last, by id AND in storage order, so an
    // unpaged read capped at 1,000 rows never sees it (the iMac's probe).
    const helperRow = row("HELPER");
    mocks.memory.tables.verse_memberships = mocks.memory.tables.verse_memberships.filter((m) => m !== helperRow);
    helperRow.id = 9999;
    mocks.memory.tables.verse_memberships.push(helperRow);
    const res = await put({ roles: [ROLES[1]] });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: "ROLE_IN_USE", roles: [{ id: "helper", holderCount: 1 }] });
    mocks.memory.tables.verses[0].governance = { roles: [ROLES[1]] }; // removed elsewhere, holder kept
    const reuse = await put({ roles: ROLES });
    expect(reuse.status).toBe(409);
    expect(reuse.body).toMatchObject({ code: "ROLE_ID_HAS_HOLDERS", roles: [{ id: "helper", holderCount: 1 }] });
  });

  test("SR-D55-02 (GET /roles): holder counts past the 1,000-row cap are complete", async () => {
    for (let i = 0; i < 1001; i += 1) {
      mocks.memory.tables.verse_memberships.push({ id: 5000 + i, verse_id: VERSE, user_id: 6000 + i, role: "member", subaccount_id: 7000 + i, status: "active", joined_at: "2026-10-09T00:00:00Z", metadata: { custom_role: "curator" } });
    }
    const helperRow = row("HELPER");
    mocks.memory.tables.verse_memberships = mocks.memory.tables.verse_memberships.filter((m) => m !== helperRow);
    helperRow.id = 9999;
    mocks.memory.tables.verse_memberships.push(helperRow);
    const res = await request(app).get(`/verses/${VERSE}/roles`).set(as(U.OWNER));
    expect(res.status).toBe(200);
    const count = Object.fromEntries(res.body.roles.map((r) => [r.id, r.holderCount]));
    expect(count.helper).toBe(1);
    expect(count.curator).toBe(1002);
  });

  // The iMac's two interleavings (#805): a timeout, and a reassignment,
  // committed between the holder read and what used to be the clear. The
  // fallback no longer writes anything for this change, so neither is lost.
  test.each([
    ["a timeout", (m) => ({ ...m, muted_until: "2999-01-01T00:00:00.000Z", mute_note: "concurrent" })],
    ["a reassignment to curator", (m) => ({ ...m, custom_role: "curator" })],
  ])("SR-D55-01 (fallback): %s committed during the change is kept; the answer is 503, never 200 completed", async (_label, concurrent) => {
    const mutations = [];
    mocks.memory = createMemoryTables(seed(), { rpc: {
      mutate_self_verse_membership_v1: (args) => { mutations.push(args); return []; },
      lifecycle_hidden_subjects: () => [] } });
    const read = verseModel.listCustomRoleHolderRows;
    const spy = vi.spyOn(verseModel, "listCustomRoleHolderRows");
    spy.mockImplementation(async (...args) => {
      const rows = await read(...args);
      row("HELPER").metadata = concurrent(row("HELPER").metadata); // commits right after the read
      return rows;
    });
    try {
      const res = await put({ roles: [ROLES[1]], removeRoleIds: ["helper"] });
      expect(res.status).toBe(503);
      expect(res.body.code).toBe("ROLE_REMOVAL_UNAVAILABLE");
    } finally { spy.mockRestore(); }
    expect(mutations).toEqual([]);
    expect(row("HELPER").metadata).toEqual(concurrent(seed().verse_memberships.find((m) => m.user_id === U.HELPER).metadata));
    expect(mocks.memory.tables.verses[0].governance.roles.map((r) => r.id)).toEqual(["helper", "curator"]);
  });

  test("without the database function: changes that clear nobody still save (new role, relabel, removing an unheld role)", async () => {
    mocks.memory = createMemoryTables(seed(), { rpc: { lifecycle_hidden_subjects: () => [] } });
    const added = await put({ roles: [...ROLES, { id: "greeter", label: "Greeter", capabilities: ["verse.members.view"] }] });
    expect(added.status).toBe(200);
    const relabelled = await put({ roles: [ROLES[0], { ...ROLES[1], label: "Archivist" }, { id: "greeter", label: "Greeter", capabilities: ["verse.members.view"] }] });
    expect(relabelled.status).toBe(200);
    const removedUnheld = await put({ roles: [ROLES[0], { ...ROLES[1], label: "Archivist" }] });
    expect(removedUnheld.status).toBe(200);
    expect(removedUnheld.body).toMatchObject({ removedRoleIds: ["greeter"], outcome: { state: "completed" } });
    expect(mocks.memory.tables.verses[0].governance.roles.map((r) => [r.id, r.label])).toEqual([["helper", "Helper"], ["curator", "Archivist"]]);
  });

  test("the database path's refusals map to the same answers (apply_verse_custom_roles_v1 present)", async () => {
    const answers = [
      [{ ok: false, code: "ROLE_IN_USE", roles: [{ id: "helper", label: "Helper", holderCount: 3 }] }, 409],
      [{ ok: false, code: "ROLE_ID_HAS_HOLDERS", roles: [{ id: "ghost", holderCount: 1 }] }, 409],
      [{ ok: false, code: "REMOVE_ROLE_ID_NOT_REMOVED", roleIds: ["curator"] }, 400],
      [{ ok: true, roles: [ROLES[1]], removedRoleIds: ["helper"], clearedHolders: { helper: 4 } }, 200],
    ];
    for (const [answer, status] of answers) {
      mocks.memory = createMemoryTables(seed(), { rpc: { apply_verse_custom_roles_v1: () => answer, lifecycle_hidden_subjects: () => [] } });
      const res = await put({ roles: [ROLES[1]], removeRoleIds: ["helper"] });
      expect(res.status).toBe(status);
      if (status === 200) expect(res.body).toMatchObject({ removedRoleIds: ["helper"], clearedHolders: { helper: 4 }, outcome: { state: "completed" } });
      else expect(res.body.code).toBe(answer.code);
    }
  });

  test("an assignment refused by the database (RL001, the role was just removed) → 409 role_removed", async () => {
    mocks.memory = createMemoryTables(seed(), { rpc: {
      mutate_self_verse_membership_v1: () => { throw Object.assign(new Error("custom_role_undefined"), { code: "RL001" }); },
      lifecycle_hidden_subjects: () => [],
    } });
    const res = await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: "helper" });
    expect(res.status).toBe(409);
    expect(res.body.reason).toBe("role_removed");
  });

  test("SR-D55-03: actorless entries and resource_created are system; a person's change is authored", () => {
    expect(projectAuditActivity({ action_type: "resource.resource_created", actor_user_id: null }).kind).toBe("system");
    expect(projectAuditActivity({ action_type: "resource.resource_created", actor_user_id: 7 }).kind).toBe("system");
    expect(projectAuditActivity({ action_type: "owner.config.patched", actor_user_id: null }).kind).toBe("system");
    expect(projectAuditActivity({ action_type: "resource.resource_deleted", actor_user_id: 7 }).kind).toBe("authored");
    expect(projectAuditActivity({ action_type: "owner.governance.changed", actor_user_id: 7 }).kind).toBe("authored");
  });

  test("SR-D55-04: kicking a departed member → 400 member_not_active; every refusal carries a reason", async () => {
    const kick = await moderate(U.MOD, "LEFT", { action: "kick" });
    expect(kick.status).toBe(400);
    expect(kick.body.reason).toBe("member_not_active");
    const refusals = await Promise.all([
      moderate(U.MEMBER, "CURATOR", { action: "mute", durationMinutes: 5 }),
      moderate(U.MOD, "MEMBER", { action: "ban" }),
      moderate(U.MOD, "MOD", { action: "mute", durationMinutes: 5 }),
      moderate(U.MOD, "OWNER", { action: "mute", durationMinutes: 5 }),
      moderate(U.OWNER, "MEMBER", { action: "unban" }),
      request(app).post(`/verses/${VERSE}/members/424242/moderate`).set(as(U.OWNER)).send({ action: "mute", durationMinutes: 5 }),
    ]);
    expect(refusals.map((r) => [r.status, r.body.reason])).toEqual([
      [403, "not_authorized"], [403, "owner_only"], [400, "self"], [403, "owner_untouchable"], [400, "member_not_banned"], [404, "target_not_found"],
    ]);
  });
});

// VERSE-B6S2 SR-ROLES-CAS-01: PUT /roles replaced the whole list with no
// revision, so a save from a stale read removed a role another of the owner's
// devices had added. `expectedRolesRevision` (optional) makes it a
// compare-and-set; without it nothing changes.
describe("SR-ROLES-CAS-01: an optional roles revision on PUT /verses/:id/roles", () => {
  const put = (body) => request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send(body);
  const get = () => request(app).get(`/verses/${VERSE}/roles`).set(as(U.OWNER));
  const GREETER = { id: "greeter", label: "Greeter", capabilities: ["verse.members.view"] };
  const ids = () => mocks.memory.tables.verses[0].governance.roles.map((r) => r.id);

  test("GET and a saved PUT carry rolesRevision; the PUT's equals the next GET's", async () => {
    mocks.memory = createMemoryTables(seed(), { rpc: { lifecycle_hidden_subjects: () => [] } });
    const first = await get();
    expect(first.body.rolesRevision).toMatch(/^[0-9a-f]{16}$/);
    const saved = await put({ roles: [...ROLES, GREETER], expectedRolesRevision: first.body.rolesRevision });
    expect(saved.status).toBe(200);
    expect(saved.body.rolesRevision).toMatch(/^[0-9a-f]{16}$/);
    expect(saved.body.rolesRevision).not.toBe(first.body.rolesRevision);
    expect((await get()).body.rolesRevision).toBe(saved.body.rolesRevision);
  });

  test("a save from a stale read (another device added a role) → 409 REVISION_CONFLICT with the current roles; nothing written", async () => {
    mocks.memory = createMemoryTables(seed(), { rpc: { lifecycle_hidden_subjects: () => [] } });
    const deviceA = (await get()).body.rolesRevision;
    expect((await put({ roles: [...ROLES, GREETER] })).status).toBe(200); // device B
    const stale = await put({ roles: [ROLES[0], { ...ROLES[1], label: "Archivist" }], expectedRolesRevision: deviceA });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: "REVISION_CONFLICT", reason: "roles_changed" });
    expect(stale.body.roles.map((r) => r.id)).toEqual(["helper", "curator", "greeter"]);
    expect(stale.body.rolesRevision).toBe((await get()).body.rolesRevision);
    expect(ids()).toEqual(["helper", "curator", "greeter"]);
    expect(mocks.memory.tables.verses[0].governance.roles[1].label).toBe("Curator");
  });

  test("the same stale save without expectedRolesRevision behaves as before (the unheld role is removed)", async () => {
    mocks.memory = createMemoryTables(seed(), { rpc: { lifecycle_hidden_subjects: () => [] } });
    expect((await put({ roles: [...ROLES, GREETER] })).status).toBe(200);
    const legacy = await put({ roles: [ROLES[0], { ...ROLES[1], label: "Archivist" }] });
    expect(legacy.status).toBe(200);
    expect(ids()).toEqual(["helper", "curator"]);
  });

  test("database path: the stored list is passed as p_expected_roles only on request; a conflict found under the lock is 409", async () => {
    const calls = [];
    const stored = seed().verses[0].governance.roles;
    mocks.memory = createMemoryTables(seed(), { rpc: {
      apply_verse_custom_roles_v1: (args) => { calls.push(args); return { ok: false, code: "REVISION_CONFLICT", roles: [...stored, GREETER] }; },
      lifecycle_hidden_subjects: () => [] } });
    const revision = (await get()).body.rolesRevision;
    const raced = await put({ roles: [ROLES[0]], expectedRolesRevision: revision });
    expect(raced.status).toBe(409);
    expect(raced.body).toMatchObject({ code: "REVISION_CONFLICT", reason: "roles_changed" });
    expect(raced.body.roles.map((r) => r.id)).toEqual(["helper", "curator", "greeter"]);
    expect(calls[0].p_expected_roles).toEqual(stored);
    calls.length = 0;
    mocks.memory = createMemoryTables(seed(), { rpc: {
      apply_verse_custom_roles_v1: (args) => { calls.push(args); return { ok: true, roles: args.p_roles, removedRoleIds: [], clearedHolders: {} }; },
      lifecycle_hidden_subjects: () => [] } });
    expect((await put({ roles: [...ROLES, GREETER] })).status).toBe(200);
    expect("p_expected_roles" in calls[0]).toBe(false);
  });

  test.each([[123], ["abc"], ["0123456789ABCDEF"], [null]])("expectedRolesRevision %j is refused 400 before any read or write", async (bad) => {
    const calls = [];
    mocks.memory = createMemoryTables(seed(), { rpc: {
      apply_verse_custom_roles_v1: (args) => { calls.push(args); return { ok: true, roles: args.p_roles }; },
      lifecycle_hidden_subjects: () => [] } });
    const res = await put({ roles: ROLES, expectedRolesRevision: bad });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("ROLES_REVISION_INVALID");
    expect(calls).toEqual([]);
  });
});

describe("REPORTS: each queue row says what it is about", () => {
  test("the owner's queue carries a target summary per row, and never the reporter", async () => {
    const res = await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.OWNER));
    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.reports.map((r) => [r.id, r.target_summary]));
    expect(byId[1]).toEqual({ kind: "member", displayName: "Member persona", subaccountId: SUB.MEMBER });
    expect(byId[2]).toMatchObject({ kind: "message", held: false, author: "Curator persona", channel: "general" });
    expect(byId[2].excerpt.length).toBeLessThanOrEqual(140);
    expect(byId[2].excerpt.startsWith("Buy followers now")).toBe(true);
    expect(byId[3]).toMatchObject({ kind: "message", excerpt: null, held: true });
    expect(byId[4]).toEqual({ kind: "post", title: "Night Market", excerpt: null });
    expect(byId[5]).toEqual({ kind: "channel", name: "general" });
    expect(byId[6]).toEqual({ kind: "verse", name: "Another Lay" });
    expect(byId[7]).toEqual({ kind: "resource", title: "Price list" });
    for (const report of res.body.reports) {
      expect(report.reporter).toMatchObject({ kind: "member" });
      expect(report.reporter_user_id).toBeUndefined();
    }
  });

  test("a failed read leaves that summary null; the queue still answers", async () => {
    mocks.failures["verse_chat_messages:select"] = { message: "fixture outage" };
    const res = await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.OWNER));
    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.reports.map((r) => [r.id, r.target_summary]));
    expect(byId[2]).toBeNull();
    expect(byId[1]).toMatchObject({ kind: "member" });
  });

  test("the by-id read carries the same summary", async () => {
    const res = await request(app).get(`/verses/${VERSE}/moderation/reports/2`).set(as(U.MOD));
    expect(res.status).toBe(200);
    expect(res.body.report.target_summary).toMatchObject({ kind: "message", channel: "general" });
  });
});

describe("DRIFT and ACTIVITY", () => {
  const drift = (channels, extra = {}) => ({
    has_drift: channels.length > 0, missing_starter: { rooms: [], channels }, recipe_definition_changed: false,
    live_recipe_hash: "h1", live_owner_added: { rooms: 0, channels: 0 }, ...extra,
  });

  test("the first drift is recorded; the same drift read again is not", () => {
    expect(driftChanged({}, drift(["welcome"]))).toBe(true);
    expect(driftChanged(drift(["welcome"]), drift(["welcome"]))).toBe(false);
  });

  test("order and owner-added counts don't make new drift; a new missing channel does", () => {
    expect(driftChanged(drift(["a", "b"]), drift(["b", "a"], { live_owner_added: { rooms: 3, channels: 9 } }))).toBe(false);
    expect(driftChanged(drift(["a"]), drift(["a", "b"]))).toBe(true);
    expect(driftChanged(drift(["a"]), drift(["a"], { recipe_definition_changed: true }))).toBe(true);
    expect(driftFingerprint(drift(["b", "a"]))).toBe(driftFingerprint(drift(["a", "b"])));
  });

  test("no drift and nothing recorded: nothing to record", () => {
    expect(driftChanged(null, drift([]))).toBe(false);
  });

  test("owner-audit entries say who acted: Rora's bookkeeping is `system`", () => {
    expect(projectAuditActivity({ action_type: "owner.recipe.drift.detected", actor_user_id: 7, target_type: null, created_at: "t" }))
      .toEqual({ kind: "system", action: "owner.recipe.drift.detected", actor: { kind: "system" }, target: { type: null, id: null }, at: "t" });
    expect(projectAuditActivity({ action_type: "owner.config.patched", actor_user_id: 7, actor_subaccount_id: 9701, target_type: "verse", target_id: 71, created_at: "t" }))
      .toEqual({ kind: "authored", action: "owner.config.patched", actor: { kind: "person", userId: 7, subaccountId: 9701 }, target: { type: "verse", id: "71" }, at: "t" });
    expect(projectAuditActivity({ action_type: "resource.resource_created", actor_user_id: null }).actor).toEqual({ kind: "system" });
  });
});

describe("cp-v2 fixtures (wire answers of the real handlers; UPDATE_CONTRACT_FIXTURES=1 refreshes)", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures");
  const scrub = (value) => JSON.parse(JSON.stringify(value, (key, v) => (key === "traceId" ? "<trace id>" : v)));
  const check = (name, contract, resultState, note, res) => {
    const text = `${JSON.stringify(scrub({ contract, case: note, resultState, status: res.status, body: res.body }), null, 2)}\n`;
    const file = path.join(dir, `${name}.json`);
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    expect(fs.readFileSync(file, "utf8")).toBe(text);
  };
  beforeEach(() => { vi.useFakeTimers({ now: new Date("2026-10-26T09:00:00.000Z"), toFake: ["Date"] }); });
  afterEach(() => { vi.useRealTimers(); });

  test("members.set-role.custom", async () => {
    check("members.set-role.custom", "C6-S2-GOV-ASSIGN", "confirmed", "The owner gives a member the custom role `helper`.",
      await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: "helper" }));
  });
  test("members.refused.unknown-role", async () => {
    check("members.refused.unknown-role", "C6-S2-GOV-ASSIGN", "refused_invalid", "A role id this Verse doesn't define.",
      await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: "ghost" }));
  });
  test("members.refused.rank", async () => {
    check("members.refused.rank", "C6-S2-GOV-RANK", "refused_permission", "A moderator tries to time out another moderator (O7).",
      await moderate(U.MOD, "MOD2", { action: "mute", durationMinutes: 10 }));
  });
  test("members.mute.confirmed", async () => {
    check("members.mute.confirmed", "C6-S2-GOV-RANK", "confirmed", "A moderator times out a member for 10 minutes.",
      await moderate(U.MOD, "MEMBER", { action: "mute", durationMinutes: 10 }));
  });
  test("members.list.operator", async () => {
    row("CURATOR").metadata = { custom_role: "curator", muted_until: "2026-10-26T10:00:00.000Z", mute_note: "owner-only note" };
    check("members.list.operator", "C6-S2-GOV-RESTRICTION", "confirmed", "The roster as the owner: `custom_role` and a running timeout (`restriction`); never the notes.",
      await request(app).get(`/verses/${VERSE}/members`).set(as(U.OWNER)));
  });
  test("roles.refused.in-use", async () => {
    check("roles.refused.in-use", "C6-S2-GOV-ROLES", "refused_invalid", "Removing a held role without confirming it.",
      await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({ roles: [ROLES[1]] }));
  });
  test("roles.removed.confirmed", async () => {
    // The database function's answer (migration #2), as the route maps it.
    mocks.memory = createMemoryTables(seed(), { rpc: {
      apply_verse_custom_roles_v1: () => ({ ok: true, roles: [ROLES[1]], removedRoleIds: ["helper"], clearedHolders: { helper: 1 } }),
      lifecycle_hidden_subjects: () => [] } });
    check("roles.removed.confirmed", "C6-S2-GOV-ROLES", "confirmed", "Removing it with `removeRoleIds`: the holder stays as a member.",
      await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({ roles: [ROLES[1]], removeRoleIds: ["helper"] }));
  });
  test("roles.refused.revision-conflict", async () => {
    // SR-ROLES-CAS-01: a save from a stale read; the answer carries the current roles.
    await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER))
      .send({ roles: [...ROLES, { id: "greeter", label: "Greeter", capabilities: ["verse.members.view"] }] });
    check("roles.refused.revision-conflict", "C6-S2-GOV-ROLES", "stale", "A save from a stale read (another device added a role): nothing written; re-read and re-apply.",
      await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({ roles: ROLES, expectedRolesRevision: "0000000000000000" }));
  });
  test("roles.removal-unavailable", async () => {
    check("roles.removal-unavailable", "C6-S2-GOV-ROLES", "unavailable", "Before migration #2: removing a role members hold is refused, nothing written.",
      await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({ roles: [ROLES[1]], removeRoleIds: ["helper"] }));
  });
  test("members.refused.not-active", async () => {
    check("members.refused.not-active", "C6-S2-GOV-RANK", "refused_invalid", "A moderator tries to kick a member who already left.",
      await moderate(U.MOD, "LEFT", { action: "kick" }));
  });
  test("reports.list.owner", async () => {
    check("reports.list.owner", "C6-S2-GOV-REPORTS", "confirmed", "The owner's queue, each row with its `target_summary`; the reporter is never named.",
      await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.OWNER)));
  });
});

// VERSE-B6S2 (CP-04 named limit): custom roles in resource packs.
describe("resource packs honour custom roles (and refuse an archived Verse)", () => {
  test("a custom role holding verse.resources.manage may list packs; one without it is refused", async () => {
    const curator = await resourcePackService.listResourcePacks({ verseId: VERSE, userId: U.CURATOR });
    expect(curator.ok).toBe(true);
    expect(Array.isArray(curator.packs)).toBe(true);
    const helper = await resourcePackService.listResourcePacks({ verseId: VERSE, userId: U.HELPER });
    expect(helper).toMatchObject({ ok: false, httpStatus: 403 });
    const member = await resourcePackService.listResourcePacks({ verseId: VERSE, userId: U.MEMBER });
    expect(member).toMatchObject({ ok: false, httpStatus: 403 });
  });
  test("an archived Verse: 404, as Resource Core answers", async () => {
    mocks.memory.tables.verses[0].status = "archived";
    const owner = await resourcePackService.listResourcePacks({ verseId: VERSE, userId: U.OWNER });
    expect(owner).toMatchObject({ ok: false, httpStatus: 404 });
  });
});

// ─── VERSE-B6S2 android CP04-CONTRACT-01 (#812) R1–R3 ─────────────────────
const reportRow = (id) => mocks.memory.tables.verse_moderation_reports.find((r) => r.id === id);
const reportWrites = () => mocks.memory.writes.filter((w) => ["verse_moderation_reports", "verse_moderation_actions"].includes(w.table));
const decide = (actor, id, body) => request(app).patch(`/verses/${VERSE}/moderation/reports/${id}`).set(as(actor)).send(body);

describe("R1: reading the queue is review; deciding a report is resolve", () => {
  test("a custom role with review only reads the queue and one report, and can't decide (403, nothing written)", async () => {
    const queue = await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.HELPER));
    expect(queue.status).toBe(200);
    expect(queue.body.reports.length).toBe(7);
    expect((await request(app).get(`/verses/${VERSE}/moderation/reports/1`).set(as(U.HELPER))).status).toBe(200);
    const before = structuredClone(reportRow(1));
    const res = await decide(U.HELPER, 1, { status: "resolved", resolution_note: "handled" });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: "MODERATION_RESOLVE_REQUIRED", reason: "not_authorized" });
    expect(reportRow(1)).toEqual(before);
    expect(reportWrites()).toEqual([]);
  });

  test("a custom role granted resolve decides; so does the built-in moderator (unchanged)", async () => {
    mocks.memory.tables.verses[0].governance.roles[0].capabilities.push("verse.moderation.resolve");
    expect((await decide(U.HELPER, 1, { status: "reviewing" })).status).toBe(200);
    expect((await decide(U.MOD, 2, { status: "dismissed" })).status).toBe(200);
    expect(reportRow(2)).toMatchObject({ status: "dismissed", resolved_by: U.MOD });
  });

  test("a member can't read the queue (403 MODERATION_REVIEW_REQUIRED)", async () => {
    const res = await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER));
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: "MODERATION_REVIEW_REQUIRED", reason: "not_authorized" });
  });

  test("the same decision sent again (a lost answer) is answered replayed: nothing rewritten, no second action", async () => {
    const first = await decide(U.MOD, 1, { status: "resolved" });
    expect(first.status).toBe(200);
    expect(first.body.replayed).toBeUndefined();
    const decided = structuredClone(reportRow(1));
    const writes = reportWrites().length;
    vi.useFakeTimers({ now: new Date("2026-10-27T00:00:00.000Z"), toFake: ["Date"] });
    try {
      const again = await decide(U.MOD, 1, { status: "resolved" });
      expect(again.status).toBe(200);
      expect(again.body.replayed).toBe(true);
      expect(again.body.report.status).toBe("resolved");
    } finally { vi.useRealTimers(); }
    expect(reportRow(1)).toEqual(decided);
    expect(reportWrites().length).toBe(writes);
    // Another person sending the same status is not a replay of THEIR decision
    // (iMac SR-EE2-02): 409 REVISION_CONFLICT with the committed report, nothing written.
    const other = await decide(U.OWNER, 1, { status: "resolved" });
    expect(other.status).toBe(409);
    expect(other.body).toMatchObject({ code: "REVISION_CONFLICT", reason: "decided_elsewhere", report: { status: "resolved", resolved_by: U.MOD } });
    expect(reportRow(1)).toEqual(decided);
    expect(reportWrites().length).toBe(writes);
  });

  test("refusals carry a reason: invalid transition, escalated is the owner's, unknown report", async () => {
    await decide(U.MOD, 1, { status: "resolved" });
    const back = await decide(U.MOD, 1, { status: "reviewing" });
    expect(back.status).toBe(409);
    expect(back.body.reason).toBe("invalid_transition");
    await decide(U.MOD, 2, { status: "escalated" });
    const escalated = await decide(U.MOD, 2, { status: "resolved" });
    expect(escalated.status).toBe(403);
    expect(escalated.body.reason).toBe("owner_only");
    expect((await decide(U.OWNER, 2, { status: "resolved" })).status).toBe(200);
    const missing = await decide(U.MOD, 999, { status: "resolved" });
    expect(missing.status).toBe(404);
    expect(missing.body.reason).toBe("report_not_found");
  });

  test("a member's report: 201, the same open report again is 200 duplicate (never a second filing)", async () => {
    const body = { target_type: "user", reported_user_id: U.CURATOR, reason: "harassment" };
    const first = await request(app).post(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER)).send(body);
    expect(first.status).toBe(201);
    const again = await request(app).post(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER)).send(body);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ duplicate: true, report: { id: first.body.report.id } });
    expect(mocks.memory.tables.verse_moderation_reports.filter((r) => r.reported_user_id === U.CURATOR).length).toBe(1);
  });

  test("the queue pages by cursor to its end; a failed read is 503, not an empty queue", async () => {
    const page1 = await request(app).get(`/verses/${VERSE}/moderation/reports?limit=4`).set(as(U.OWNER));
    expect(page1.body.reports.map((r) => r.id)).toEqual([7, 6, 5, 4]);
    expect(page1.body.nextCursor).toBe(4);
    const page2 = await request(app).get(`/verses/${VERSE}/moderation/reports?limit=4&cursor=4`).set(as(U.OWNER));
    expect(page2.body.reports.map((r) => r.id)).toEqual([3, 2, 1]);
    expect(page2.body.nextCursor).toBeNull();
    mocks.failures["verse_moderation_reports:select"] = { message: "fixture outage" };
    const failed = await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.OWNER));
    expect(failed.status).toBe(503);
    expect(failed.body.code).toBe("REPORTS_READ_FAILED");
  });
});

describe("R3: one member's history, owner-only notes, rank on a fresh read", () => {
  const history = (actor, query = "") => request(app).get(`/verses/${VERSE}/audit/events?subaccount_id=${SUB.MEMBER}${query}`).set(as(actor));
  const seedHistory = () => {
    mocks.memory.tables.verse_audit_events.push(
      { id: 41, verse_id: VERSE, actor_user_id: U.OWNER, event_type: "member.note", entity_type: "verse_membership", entity_id: "703", summary: "Owner added a member note", created_at: "2026-10-20T10:00:00Z", metadata: { action: "note", target_subaccount_id: SUB.MEMBER, note: "first" } },
      { id: 42, verse_id: VERSE, actor_user_id: U.MOD, event_type: "member.moderated", entity_type: "verse_membership", entity_id: "703", summary: "Member muted", created_at: "2026-10-21T10:00:00Z", metadata: { action: "mute", target_subaccount_id: SUB.MEMBER } },
      { id: 43, verse_id: VERSE, actor_user_id: U.MOD, event_type: "member.moderated", entity_type: "verse_membership", entity_id: "705", summary: "Member muted", created_at: "2026-10-22T10:00:00Z", metadata: { action: "mute", target_subaccount_id: SUB.CURATOR } },
      { id: 44, verse_id: VERSE, actor_user_id: U.OWNER, event_type: "member.note", entity_type: "verse_membership", entity_id: "703", summary: "Owner added a member note", created_at: "2026-10-23T10:00:00Z", metadata: { action: "note", target_subaccount_id: SUB.MEMBER, note: "second" } },
    );
  };

  test("the owner pages one member's history to its end; other members' events never appear", async () => {
    seedHistory();
    const page1 = await history(U.OWNER, "&limit=2");
    expect(page1.status).toBe(200);
    expect(page1.body.events.map((e) => e.id)).toEqual([44, 42]);
    expect(page1.body).toMatchObject({ nextCursor: 42, complete: false, filter: { type: null, subaccountId: SUB.MEMBER } });
    const page2 = await history(U.OWNER, "&limit=2&cursor=42");
    expect(page2.body.events.map((e) => e.id)).toEqual([41]);
    expect(page2.body).toMatchObject({ nextCursor: null, complete: true });
  });

  test("history is the owner's: a moderator is refused; a bad id is 400; a failed read is 503", async () => {
    expect((await history(U.MOD)).status).toBe(403);
    const bad = await request(app).get(`/verses/${VERSE}/audit/events?subaccount_id=abc`).set(as(U.OWNER));
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("INVALID_REQUEST");
    mocks.failures["verse_audit_events:select"] = { message: "fixture outage" };
    const failed = await history(U.OWNER);
    expect(failed.status).toBe(503);
    expect(failed.body).toMatchObject({ code: "AUDIT_READ_FAILED", reason: "unavailable" });
  });

  test("an owner's note is saved and read back in that member's history; a moderator can't write one", async () => {
    const saved = await request(app).post(`/verses/${VERSE}/members/${SUB.MEMBER}/notes`).set(as(U.OWNER)).send({ note: "Asked to keep posts on topic." });
    expect(saved.status).toBe(201);
    const back = await history(U.OWNER);
    expect(back.body.events[0]).toMatchObject({ id: saved.body.auditEventId, event_type: "member.note", metadata: { target_subaccount_id: SUB.MEMBER, note: "Asked to keep posts on topic." } });
    const before = mocks.memory.tables.verse_audit_events.length;
    expect((await request(app).post(`/verses/${VERSE}/members/${SUB.MEMBER}/notes`).set(as(U.MOD)).send({ note: "x" })).status).toBe(403);
    expect(mocks.memory.tables.verse_audit_events.length).toBe(before);
  });

  test("rank is read fresh: a member given a moderating custom role becomes a peer; a removed role makes them a member again", async () => {
    expect((await moderate(U.OWNER, "MEMBER", { action: "set_role", targetRole: "helper" })).status).toBe(200);
    const peer = await moderate(U.MOD, "MEMBER", { action: "mute", durationMinutes: 10 });
    expect(peer.status).toBe(403);
    expect(peer.body.reason).toBe("rank_peer_or_higher");
    mocks.memory.tables.verses[0].governance = { roles: [ROLES[1]] };
    expect((await moderate(U.MOD, "MEMBER", { action: "mute", durationMinutes: 10 })).status).toBe(200);
  });
});

// VERSE-B6S2 CP-04 (S2-17; owner O1/O3/O9): the Reader and Showcase panels now
// declare invites, a Showcase report entry and the Showcase queue. The HTTP side is
// the same for every recipe: these run the real handlers on a Verse whose stored
// manifest is a real Reader or Showcase compile.
describe("CP-04 (S2-17): a Reader or Showcase Verse uses the same invite, report and queue handlers", async () => {
  const { createRequire } = await import("node:module");
  const tc = createRequire(import.meta.url)("../verseArch/templateCompiler/index.cjs");
  const compiled = (archetype, recipe) => {
    const r = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
    const cfg = { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name: "Another Lay", slug: "another-lay",
      archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter };
    return tc.validateCompiledPayload("aesthetic_club", tc.compileVersePayload("aesthetic_club", cfg, { verseId: VERSE }).payload).payload;
  };
  test.each([["editorial_journal", "reader"], ["gallery_showcase", "showcase_wall"]])("%s/%s: the owner mints and lists an invite; a member is refused; a member reports the Verse; a moderator reads it in the queue", async (archetype, recipe) => {
    const manifest = compiled(archetype, recipe);
    expect(manifest.manifest.recipe.key).toBe(recipe);
    Object.assign(mocks.memory.tables.verses[0], { template_key: "aesthetic_club", compiled_payload: manifest });
    const made = await request(app).post(`/verses/${VERSE}/invites`).set(as(U.OWNER)).send({});
    expect(made.status).toBe(201);
    const list = await request(app).get(`/verses/${VERSE}/invites`).set(as(U.OWNER));
    expect(list.body.invites[0]).toMatchObject({ id: made.body.id, status: "active" });
    expect((await request(app).post(`/verses/${VERSE}/invites`).set(as(U.MEMBER)).send({})).status).toBe(403);
    // The seed's member already has an open report of this Verse (report 6), so another member files it.
    const report = await request(app).post(`/verses/${VERSE}/moderation/reports`).set(as(U.CURATOR)).send({ target_type: "verse", reason: "spam" });
    expect(report.status).toBe(201);
    const queue = await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.MOD));
    expect(queue.status).toBe(200);
    expect(queue.body.reports.some((row) => String(row.id) === String(report.body.report.id) && row.target_type === "verse")).toBe(true);
  });
});

describe("R2: invites (creation is not delivery; tokens only in the create answer)", () => {
  const create = (actor, body = {}) => request(app).post(`/verses/${VERSE}/invites`).set(as(actor)).send(body);

  test("create → 201 with id and tail; the list never carries a token and finds the link by id; revoke by id, then again", async () => {
    const made = await create(U.OWNER);
    expect(made.status).toBe(201);
    // 2.2.19k S7 (E2): 10 characters, so the short link stays short.
    expect(made.body.token).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(made.body).toMatchObject({ id: expect.any(Number), token_tail: made.body.token.slice(-6), inbox_emitted: false, recipient_user_id: null });
    expect(mocks.memory.tables.verse_invites[0].token).toBeUndefined();
    const list = await request(app).get(`/verses/${VERSE}/invites`).set(as(U.OWNER));
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toContain(made.body.token);
    expect(list.body.invites[0]).toMatchObject({ id: made.body.id, token_tail: made.body.token_tail, status: "active", revocable: true });
    const revoked = await request(app).delete(`/verses/${VERSE}/invites/id/${made.body.id}`).set(as(U.OWNER));
    expect(revoked.body).toMatchObject({ revoked: true, id: made.body.id, message: "Invite revoked" });
    const again = await request(app).delete(`/verses/${VERSE}/invites/id/${made.body.id}`).set(as(U.OWNER));
    expect(again.body).toMatchObject({ revoked: true, message: "Invite already revoked" });
  });

  test("a built-in moderator may mint (access.manage); a role without it, or a member, is refused with nothing written", async () => {
    expect((await create(U.MOD)).status).toBe(201);
    const helper = await create(U.HELPER);
    expect(helper.status).toBe(403);
    expect((await create(U.MEMBER)).status).toBe(403);
    expect(mocks.memory.tables.verse_invites.length).toBe(1);
  });

  test("five links in an hour by one person → 429 INVITE_RATE_LIMIT_ACTOR, nothing written; a foreign id → 404", async () => {
    for (let n = 0; n < 5; n += 1) expect((await create(U.OWNER)).status).toBe(201);
    const sixth = await create(U.OWNER);
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe("INVITE_RATE_LIMIT_ACTOR");
    expect(mocks.memory.tables.verse_invites.length).toBe(5);
    mocks.memory.tables.verse_invites.push({ id: 900, verse_id: 99, created_by: 1, token_hash: "h", token_tail: "zzzzzz", expires_at: "2099-01-01T00:00:00Z", use_count: 0, revoked_at: null });
    expect((await request(app).delete(`/verses/${VERSE}/invites/id/900`).set(as(U.OWNER))).status).toBe(404);
    expect(mocks.memory.tables.verse_invites.find((r) => r.id === 900).revoked_at).toBeNull();
  });
});

describe("R3 roles projection: each switch says what it grants, per recipe", () => {
  const grants = async () => Object.fromEntries((await request(app).get(`/verses/${VERSE}/roles`).set(as(U.OWNER))).body.grantableCapabilities.map((c) => [c.key, c]));
  test("access.manage and diagnostics.view say what they gate; chat is a Channel Hub switch", async () => {
    mocks.memory.tables.verses[0].compiled_payload = { manifest: { recipe: { key: "channel_hub" } } };
    const hub = await grants();
    expect(hub["verse.access.manage"].label).toBe("Create and revoke invite links");
    expect(hub["verse.diagnostics.view"].label).toBe("Read this Verse's health and diagnostics");
    expect(hub["verse.chat.write"].recipeApplicable).toBe(true);
    expect(hub["verse.moderation.resolve"]).toMatchObject({ label: "Resolve moderation reports", recipeApplicable: true });
    mocks.memory.tables.verses[0].compiled_payload = { manifest: { recipe: { key: "showcase" } } };
    expect((await grants())["verse.chat.write"].recipeApplicable).toBe(false);
    mocks.memory.tables.verses[0].compiled_payload = {};
    expect((await grants())["verse.chat.write"].recipeApplicable).toBe(true);
  });
});

describe("cp-v2 fixtures, CP-04 increment 2 (android #812)", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures");
  const scrub = (value, token) => JSON.parse(JSON.stringify(value, (key, v) => {
    if (key === "traceId") return "<trace id>";
    if (typeof v === "string" && token && v.includes(token)) return v.replace(token, "<token: 10 characters, shown only in this answer>");
    if (key === "token_tail" && typeof v === "string" && token && v === token.slice(-6)) return "<last 6 characters of the token>";
    return v;
  }));
  const check = (name, contract, resultState, note, res, token = null) => {
    const text = `${JSON.stringify(scrub({ contract, case: note, resultState, status: res.status, body: res.body }, token), null, 2)}\n`;
    const file = path.join(dir, `${name}.json`);
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    expect(fs.readFileSync(file, "utf8")).toBe(text);
  };
  beforeEach(() => { vi.useFakeTimers({ now: new Date("2026-10-26T09:00:00.000Z"), toFake: ["Date"] }); });
  afterEach(() => { vi.useRealTimers(); });

  test("reports.decide.resolved", async () => {
    check("reports.decide.resolved", "C6-S2-GOV-REPORTS", "confirmed", "A moderator resolves a report (resolve capability).",
      await decide(U.MOD, 1, { status: "resolved", resolution_note: "Spoke to them." }));
  });
  test("reports.decide.replayed", async () => {
    await decide(U.MOD, 1, { status: "resolved", resolution_note: "Spoke to them." });
    check("reports.decide.replayed", "C6-S2-GOV-REPORTS", "confirmed", "The same decision sent again after a lost answer: `replayed`, nothing rewritten.",
      await decide(U.MOD, 1, { status: "resolved", resolution_note: "Spoke to them." }));
  });
  test("reports.refused.resolve-required", async () => {
    check("reports.refused.resolve-required", "C6-S2-GOV-REPORTS", "refused_permission", "A custom role that may read the queue but not decide.",
      await decide(U.HELPER, 1, { status: "resolved" }));
  });
  test("reports.refused.review-required", async () => {
    check("reports.refused.review-required", "C6-S2-GOV-REPORTS", "refused_permission", "A member opens the queue.",
      await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER)));
  });
  test("reports.refused.resolve-only", async () => {
    mocks.memory.tables.verses[0].governance.roles[0].capabilities = ["verse.moderation.resolve"];
    check("reports.refused.resolve-only", "C6-S2-GOV-REPORTS", "refused_permission", "A custom role that may decide but not read the queue: deciding needs both (SR-EE2-01).",
      await decide(U.HELPER, 1, { status: "resolved" }));
  });
  test("reports.refused.decided-elsewhere", async () => {
    await decide(U.MOD, 1, { status: "resolved", resolution_note: "Spoke to them." });
    check("reports.refused.decided-elsewhere", "C6-S2-GOV-REPORTS", "stale", "Someone else already decided it (or decided meanwhile): nothing written; the committed report comes back (SR-EE2-02).",
      await decide(U.OWNER, 1, { status: "resolved" }));
  });
  test("reports.refused.decision-unavailable", async () => {
    // SR-S214-01: before migration #4 is applied, every decision is refused with nothing written.
    const realRpc = mocks.memory.client.rpc;
    mocks.memory.client.rpc = async (name, args) => (name === REPORT_DECISION_RPC
      ? { data: null, error: { code: "PGRST202", message: `Could not find the function public.${REPORT_DECISION_RPC}` } }
      : realRpc(name, args));
    try {
      check("reports.refused.decision-unavailable", "C6-S2-GOV-REPORTS", "unavailable",
        "Migration #4 not applied yet: the decision is refused before any write (SR-S214-01). Not saved; try again after the release.",
        await decide(U.MOD, 1, { status: "resolved" }));
    } finally { mocks.memory.client.rpc = realRpc; }
  });
  test("reports.refused.transition", async () => {
    await decide(U.MOD, 1, { status: "resolved" });
    check("reports.refused.transition", "C6-S2-GOV-REPORTS", "refused_invalid", "Reopening a resolved report.",
      await decide(U.MOD, 1, { status: "reviewing" }));
  });
  test("reports.refused.owner-only", async () => {
    await decide(U.MOD, 2, { status: "escalated" });
    check("reports.refused.owner-only", "C6-S2-GOV-REPORTS", "refused_permission", "A moderator decides an escalated report: the owner's.",
      await decide(U.MOD, 2, { status: "resolved" }));
  });
  test("reports.create.member", async () => {
    check("reports.create.member", "C6-S2-GOV-REPORTS", "confirmed", "A member reports another member.",
      await request(app).post(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER)).send({ target_type: "user", reported_user_id: U.CURATOR, reason: "harassment" }));
  });
  test("reports.create.duplicate", async () => {
    const body = { target_type: "user", reported_user_id: U.CURATOR, reason: "harassment" };
    await request(app).post(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER)).send(body);
    check("reports.create.duplicate", "C6-S2-GOV-REPORTS", "confirmed", "The same member reports the same target again while it is open.",
      await request(app).post(`/verses/${VERSE}/moderation/reports`).set(as(U.MEMBER)).send(body));
  });
  test("members.history.page", async () => {
    mocks.memory.tables.verse_audit_events.push(
      { id: 41, verse_id: VERSE, actor_user_id: U.OWNER, event_type: "member.note", entity_type: "verse_membership", entity_id: "703", summary: "Owner added a member note", created_at: "2026-10-20T10:00:00Z", metadata: { action: "note", target_subaccount_id: SUB.MEMBER, note: "Asked to keep posts on topic." } },
      { id: 42, verse_id: VERSE, actor_user_id: U.MOD, event_type: "member.moderated", entity_type: "verse_membership", entity_id: "703", summary: "Member muted", created_at: "2026-10-21T10:00:00Z", metadata: { action: "mute", target_subaccount_id: SUB.MEMBER } },
    );
    check("members.history.page", "C6-S2-GOV-HISTORY", "confirmed", "The owner reads one member's history (last page: `complete`).",
      await request(app).get(`/verses/${VERSE}/audit/events?subaccount_id=${SUB.MEMBER}`).set(as(U.OWNER)));
  });
  test("members.history.read-failed", async () => {
    mocks.failures["verse_audit_events:select"] = { message: "fixture outage" };
    check("members.history.read-failed", "C6-S2-GOV-HISTORY", "unavailable", "The history read fails: not an empty history.",
      await request(app).get(`/verses/${VERSE}/audit/events?subaccount_id=${SUB.MEMBER}`).set(as(U.OWNER)));
  });
  test("members.note.saved", async () => {
    check("members.note.saved", "C6-S2-GOV-HISTORY", "confirmed", "The owner adds a note (owner only; never shown to the member).",
      await request(app).post(`/verses/${VERSE}/members/${SUB.MEMBER}/notes`).set(as(U.OWNER)).send({ note: "Asked to keep posts on topic." }));
  });
  test("members.refused.rank-custom-peer", async () => {
    check("members.refused.rank-custom-peer", "C6-S2-GOV-RANK", "refused_permission", "A moderator tries to remove a member whose custom role moderates (O7).",
      await moderate(U.MOD, "HELPER", { action: "kick" }));
  });
  test("invites.create.confirmed", async () => {
    const res = await create(U.OWNER);
    check("invites.create.confirmed", "C6-S2-GOV-INVITES", "confirmed", "The owner creates a link. Creation is not delivery: share it yourself.", res, res.body.token);
  });
  test("invites.list.owner", async () => {
    const made = await create(U.OWNER);
    check("invites.list.owner", "C6-S2-GOV-INVITES", "confirmed", "The list: id and tail only, never a token.",
      await request(app).get(`/verses/${VERSE}/invites`).set(as(U.OWNER)), made.body.token);
  });
  test("invites.revoke.confirmed", async () => {
    const made = await create(U.OWNER);
    check("invites.revoke.confirmed", "C6-S2-GOV-INVITES", "confirmed", "Revoking from the list, by id.",
      await request(app).delete(`/verses/${VERSE}/invites/id/${made.body.id}`).set(as(U.OWNER)));
  });
  test("invites.refused.rate-limit", async () => {
    for (let n = 0; n < 5; n += 1) await create(U.OWNER);
    check("invites.refused.rate-limit", "C6-S2-GOV-INVITES", "unavailable", "A sixth link within the hour by the same person: try again later.", await create(U.OWNER));
  });
  test("invites.refused.permission", async () => {
    check("invites.refused.permission", "C6-S2-GOV-INVITES", "refused_permission", "A member without `verse.access.manage`.", await create(U.HELPER));
  });
  const create = (actor, body = {}) => request(app).post(`/verses/${VERSE}/invites`).set(as(actor)).send(body);
});

// ─── VERSE-B6S2 CP04-AUTH-ANALYTICS-01 (coordinator, under O15) ────────────
// The analytics summaries are gated on `verse.analytics.view`, no longer on the
// moderation review gate. Built-in roles: unchanged. Custom roles: what their
// switches say.
describe("CP04-AUTH-ANALYTICS-01: the analytics summaries are verse.analytics.view", async () => {
  const authority = await import("../verseArch/authority/verseAuthority.js");
  const summary = (user) => request(app).get(`/verses/${VERSE}/analytics/summary`).set(as(user));
  const channel = (user) => request(app).get(`/verses/${VERSE}/channels/31/analytics`).set(as(user));
  const withAnalyst = () => {
    mocks.memory.tables.verses[0].governance.roles.push({ id: "analyst", label: "Analyst", capabilities: ["verse.analytics.view"] });
    row("MEMBER").metadata = { custom_role: "analyst" };
  };

  test("every role spelling: the old gate (review) and the new gate (analytics.view) agree for built-in roles", () => {
    const spellings = [...authority.VERSE_ROLE_KEYS, ...Object.keys(authority.ROLE_ALIASES), ...authority.WITHDRAWN_ROLE_SPELLINGS, "unknown", ""];
    const rows = [];
    for (const role of spellings) {
      for (const status of ["active", "left", "banned"]) {
        const actor = authority.resolveVerseActor({ viewerUserId: 9, ownerUserId: 7, membership: { user_id: 9, role, status, metadata: {} }, customRoles: null });
        const before = authority.can(actor, authority.VERSE_CAPABILITY.MODERATION_REVIEW);
        const after = authority.can(actor, authority.VERSE_CAPABILITY.ANALYTICS_VIEW);
        rows.push({ role, status, before, after });
      }
    }
    const owner = authority.resolveVerseActor({ viewerUserId: 7, ownerUserId: 7, membership: null });
    rows.push({ role: "(canonical owner)", status: "-", before: authority.can(owner, authority.VERSE_CAPABILITY.MODERATION_REVIEW), after: authority.can(owner, authority.VERSE_CAPABILITY.ANALYTICS_VIEW) });
    expect(rows.filter((r) => r.before !== r.after)).toEqual([]);
    expect(rows.find((r) => r.role === "mod" && r.status === "active")).toMatchObject({ before: true, after: true });
    expect(rows.find((r) => r.role === "member" && r.status === "active")).toMatchObject({ before: false, after: false });
  });

  test.each([["reader"], ["channel_hub"], ["showcase_wall"]])("recipe %s, through both real routes: owner and mod 200; member, outsider and a review-only role 403; an analytics-only role 200", async (recipeKey) => {
    mocks.memory.tables.verses[0].compiled_payload = { manifest: { recipe: { key: recipeKey } } };
    withAnalyst();
    const matrix = {};
    for (const [name, user] of [["owner", U.OWNER], ["mod", U.MOD], ["member", U.CURATOR], ["outsider", 99], ["custom review-only", U.HELPER], ["custom analytics-only", U.MEMBER]]) {
      matrix[name] = [(await summary(user)).status, (await channel(user)).status];
    }
    expect(matrix).toEqual({
      owner: [200, 200], mod: [200, 200], member: [403, 403], outsider: [403, 403],
      "custom review-only": [403, 403], "custom analytics-only": [200, 200],
    });
    const refused = await summary(U.HELPER);
    expect(refused.body).toMatchObject({ code: "ANALYTICS_VIEW_REQUIRED", reason: "not_authorized" });
  });

  test("the review-only role still reads the report queue (its own gate is unchanged)", async () => {
    expect((await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.HELPER))).status).toBe(200);
  });

  test("fixture analytics.refused.permission", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures", "analytics.refused.permission.json");
    const res = await summary(U.HELPER);
    const text = `${JSON.stringify(JSON.parse(JSON.stringify({ contract: "C6-S2-GOV-ROLES", case: "A custom role that may review reports but not read analytics opens Insights.", resultState: "refused_permission", status: res.status, body: res.body }, (k, v) => (k === "traceId" ? "<trace id>" : v))), null, 2)}\n`;
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    expect(fs.readFileSync(file, "utf8")).toBe(text);
  });
});

// ─── VERSE-B6S2 iMac SR-EE2-01..04 (#832) ─────────────────────────────────
// Pause the first report read after it returned (the iMac's interleaving),
// commit a rival decision, then let the paused request finish.
function pauseFirstReportRead(reportId) {
  let reached, resume;
  const seen = new Promise((r) => { reached = r; });
  const release = new Promise((r) => { resume = r; });
  const originalFrom = mocks.memory.client.from;
  let armed = true;
  mocks.memory.client.from = (table) => {
    const q = originalFrom(table);
    if (table !== "verse_moderation_reports") return q;
    let writing = false;
    for (const verb of ["update", "insert", "delete", "upsert"]) {
      const original = q[verb]; q[verb] = (...args) => { writing = true; return original(...args); };
    }
    const read = q.maybeSingle;
    q.maybeSingle = async () => {
      const result = await read();
      if (!writing && armed && result.data?.id === reportId) {
        armed = false;
        const snapshot = structuredClone(result);
        reached(); await release;
        return snapshot;
      }
      return result;
    };
    return q;
  };
  return { seen, resume, restore: () => { mocks.memory.client.from = originalFrom; } };
}
const actionCount = (id) => mocks.memory.tables.verse_moderation_actions.filter((r) => r.report_id === id).length;

describe("SR-EE2-01: deciding a report needs review AND resolve", () => {
  const saveRoles = (capabilities) => request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER))
    .send({ roles: [{ id: "helper", label: "Helper", capabilities }, ROLES[1]] });
  test("an owner-saved resolve-only role can neither read nor decide (403 MODERATION_REVIEW_REQUIRED), nothing written", async () => {
    expect((await saveRoles(["verse.moderation.resolve"])).status).toBe(200);
    const before = structuredClone(reportRow(1));
    expect((await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.HELPER))).status).toBe(403);
    const res = await decide(U.HELPER, 1, { status: "reviewing" });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: "MODERATION_REVIEW_REQUIRED", reason: "not_authorized" });
    expect(reportRow(1)).toEqual(before);
    expect(reportWrites()).toEqual([]);
  });
  test("review-only: 403 MODERATION_RESOLVE_REQUIRED; review + resolve: decides", async () => {
    expect((await saveRoles(["verse.moderation.review"])).status).toBe(200);
    expect((await decide(U.HELPER, 1, { status: "reviewing" })).body.code).toBe("MODERATION_RESOLVE_REQUIRED");
    expect((await saveRoles(["verse.moderation.review", "verse.moderation.resolve"])).status).toBe(200);
    expect((await decide(U.HELPER, 1, { status: "reviewing" })).status).toBe(200);
  });
});

describe("SR-EE2-02: a decision committed meanwhile is never overwritten", () => {
  test.each(["resolved", "dismissed"])("a delayed %s after another person's committed resolution: 409 REVISION_CONFLICT, the winner and its history kept", async (pendingStatus) => {
    const gate = pauseFirstReportRead(1);
    const pending = decide(U.MOD, 1, { status: pendingStatus }).then((r) => r); // supertest starts on then()
    await gate.seen;
    let committed, snapshot, actions;
    try {
      committed = await decide(U.OWNER, 1, { status: "resolved" });
      snapshot = structuredClone(reportRow(1));
      actions = actionCount(1);
    } finally { gate.resume(); }
    const late = await pending; gate.restore();
    expect(committed.status).toBe(200);
    expect(late.status).toBe(409);
    expect(late.body).toMatchObject({ code: "REVISION_CONFLICT", reason: "decided_elsewhere", report: { status: "resolved", resolved_by: U.OWNER } });
    expect(reportRow(1)).toEqual(snapshot);
    expect(actionCount(1)).toBe(actions);
  });

  test("the same person's own decision in flight twice: the second to finish is answered replayed, one action", async () => {
    const gate = pauseFirstReportRead(1);
    const pending = decide(U.MOD, 1, { status: "resolved", resolution_note: "Spoke to them." }).then((r) => r);
    await gate.seen;
    let first;
    try { first = await decide(U.MOD, 1, { status: "resolved", resolution_note: "Spoke to them." }); } finally { gate.resume(); }
    const late = await pending; gate.restore();
    expect(first.status).toBe(200);
    expect(late.status).toBe(200);
    expect(late.body.replayed).toBe(true);
    expect(actionCount(1)).toBe(1);
    expect(reportRow(1)).toMatchObject({ status: "resolved", resolved_by: U.MOD });
  });

  // #851: the decision and its history are one database transaction (migration
  // #4); this double emulates its rollback. The SQL, its locking and the iMac's
  // two interleavings: tests/verseB6S2ReportDecisionPgProof.mjs.
  test("a failed history write leaves the report exactly as it was and writes no history (one transaction)", async () => {
    mocks.failures["verse_moderation_actions:insert"] = { message: "fixture outage" };
    const before = structuredClone(reportRow(1));
    const actions = actionCount(1);
    const res = await decide(U.MOD, 1, { status: "resolved" });
    expect(res.status).toBeGreaterThanOrEqual(500);
    // A table row has every column; the seeded double omits NULL ones.
    const present = (row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value != null));
    expect(present(reportRow(1))).toEqual(present(before));
    expect(actionCount(1)).toBe(actions);
  });

  test("without the decision function (migration #4 not applied): 503, available:false, nothing written", async () => {
    const realRpc = mocks.memory.client.rpc;
    mocks.memory.client.rpc = async (name, args) => (name === REPORT_DECISION_RPC
      ? { data: null, error: { code: "PGRST202", message: `Could not find the function public.${REPORT_DECISION_RPC}` } }
      : realRpc(name, args));
    const before = structuredClone(reportRow(1));
    const writes = mocks.memory.writes.length;
    try {
      const res = await decide(U.MOD, 1, { status: "resolved" });
      expect(res.status).toBe(503);
      expect(res.body.available).toBe(false);
      // SR-S214-01: typed, so C6-S2-RS classifies it `unavailable` ("Not saved"), not `uncertain`.
      expect(res.body).toMatchObject({ code: "MODERATION_DECISION_UNAVAILABLE", reason: "unavailable" });
    } finally { mocks.memory.client.rpc = realRpc; }
    expect(reportRow(1)).toEqual(before);
    expect(mocks.memory.writes.slice(writes).filter((w) => w.table.startsWith("verse_moderation"))).toEqual([]);
  });
});

describe("SR-EE2-04: a replayed report and its target effect are told apart", () => {
  test("resolve + remove_target on a held resource, sent again: replayed for the report; the target unchanged and NOT rewritten", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    mocks.memory.tables.verse_resources.push({ id, verse_id: VERSE, resource_type: "text", title: "Held fixture", status: "active", visibility: "members",
      moderation_status: "removed", metadata: { mediaAdmission: { state: "pending", since: "2026-10-24T00:00:00Z" } } });
    const body = { status: "resolved", resolution_action: "remove_target" };
    const first = await decide(U.MOD, 7, body);
    expect(first.status).toBe(200);
    expect(first.body.resourceModeration).toMatchObject({ ok: true, changed: true });
    const before = mocks.memory.writes.length;
    const again = await decide(U.MOD, 7, body);
    expect(again.status).toBe(200);
    expect(again.body.replayed).toBe(true);
    expect(again.body.resourceModeration).toMatchObject({ ok: true, changed: false });
    expect(mocks.memory.writes.slice(before)).toEqual([]);
  });
  test("a target action on its own (no status) on a decided report: the report untouched, the target's own outcome reported", async () => {
    mocks.memory.tables.verse_resources.push({ id: "00000000-0000-4000-8000-000000000001", verse_id: VERSE, resource_type: "text", title: "Clean fixture",
      status: "active", visibility: "members", moderation_status: "clean", metadata: {} });
    await decide(U.MOD, 7, { status: "resolved" });
    const decided = structuredClone(reportRow(7));
    const res = await decide(U.OWNER, 7, { resolution_action: "remove_target" });
    expect(res.status).toBe(200);
    expect(res.body.replayed).toBeUndefined();
    expect(res.body.resourceModeration).toMatchObject({ ok: true, changed: true });
    expect(reportRow(7)).toEqual(decided);
  });
});

describe("SR-EE2-03: a capped grant list proves no absence; the exact read does", async () => {
  const verseModelLive = await import("../verseArch/verseModel.js");
  test("501 active grants: the bounded list says complete:false and omits the oldest; the exact read finds it active", async () => {
    mocks.memory.tables.verse_chat_channel_grants = Array.from({ length: 501 }, (_, i) => ({ id: i + 1, verse_id: VERSE, channel_id: 31, user_id: 1000 + i,
      status: "active", created_at: new Date(Date.UTC(2026, 9, 1) + i * 60000).toISOString(), revoked_at: null }));
    const bounded = await verseModelLive.listVerseChannelGrantsBounded({ verseId: VERSE });
    expect(bounded.complete).toBe(false);
    expect(bounded.grants.length).toBe(500);
    expect(bounded.grants.some((g) => g.user_id === 1000)).toBe(false);
    expect(await verseModelLive.readChannelGrantStatus({ verseId: VERSE, channelId: 31, userId: 1000 })).toMatchObject({ state: "active" });
    expect(await verseModelLive.readChannelGrantStatus({ verseId: VERSE, channelId: 31, userId: 9 })).toMatchObject({ state: "none" });
    mocks.memory.tables.verse_chat_channel_grants[0].status = "revoked";
    expect(await verseModelLive.readChannelGrantStatus({ verseId: VERSE, channelId: 31, userId: 1000 })).toMatchObject({ state: "revoked" });
    mocks.memory.tables.verse_chat_channel_grants = mocks.memory.tables.verse_chat_channel_grants.slice(0, 3);
    expect((await verseModelLive.listVerseChannelGrantsBounded({ verseId: VERSE })).complete).toBe(true);
  });

  // #851: a read that fails is unknown, never `none` or an empty complete list,
  // whatever the failure (a schema-cache miss proves nothing about storage).
  test.each([["PGRST205", "schema cache"], ["42P01", "missing relation"]])("%s (%s): the exact read fails (503 at the route), the bounded list is unavailable, not complete", async (code) => {
    mocks.memory.tables.verse_chat_channel_grants = [];
    expect(await verseModelLive.readChannelGrantStatus({ verseId: VERSE, channelId: 31, userId: 1000 })).toMatchObject({ state: "none" });
    expect(await verseModelLive.listVerseChannelGrantsBounded({ verseId: VERSE })).toMatchObject({ grants: [], complete: true, available: true });
    mocks.failures["verse_chat_channel_grants:select"] = { code, message: "relation \"public.verse_chat_channel_grants\" does not exist" };
    await expect(verseModelLive.readChannelGrantStatus({ verseId: VERSE, channelId: 31, userId: 1000 })).rejects.toMatchObject({ code });
    expect(await verseModelLive.listVerseChannelGrantsBounded({ verseId: VERSE })).toEqual({ grants: [], complete: false, available: false });
    const { readVerseChannelGrantHandler } = await import("../verseArch/verseService.js");
    const res = await new Promise((resolve, reject) => {
      const out = { statusCode: 200, status(c) { this.statusCode = c; return this; }, set() { return this; }, setHeader() {},
        json(body) { resolve({ status: this.statusCode, body }); return this; } };
      Promise.resolve(readVerseChannelGrantHandler({ user: { id: U.OWNER }, params: { id: String(VERSE), channelId: "31", userId: "1000" },
        headers: {}, get: () => undefined }, out)).catch(reject);
    });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: "CHANNEL_GRANT_READ_FAILED", reason: "unavailable" });
  });
});

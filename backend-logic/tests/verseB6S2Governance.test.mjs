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

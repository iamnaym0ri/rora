// Successor review: original assertions retained; RPC fault injection scoped to old mutation RPC; new atomic RPC absent.
// Capped holder moved past sorted page; reuse gets its own dangling-id fixture after expected removal refusal.
// Independent iMac boundary probes. Fixture bootstrap derived from exact d55c902b governance suite.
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

const { createMemoryTables } = await import("../../backend-logic/tests/helpers/memoryTables.mjs");

// The in-memory double returns whole rows whatever `select` names. This
// defect class IS a column list (the membership read without `metadata`), so
// here a plain column list is honoured the way PostgREST honours it: only the
// named columns come back. Embedded or aliased selects pass through unchanged.
function projectColumns(builder) {
  let columns = null;
  const pick = (result) => {
    if (!columns || !result || result.error || result.data == null) return result;
    const keep = (rowValue) => Object.fromEntries(columns.filter((c) => c in rowValue).map((c) => [c, rowValue[c]]));
    return { ...result, data: Array.isArray(result.data) ? result.data.map(keep) : keep(result.data) };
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
      if (prop === "maybeSingle" || prop === "single") return async () => pick(await target[prop]());
      if (prop === "then") return (resolve, reject) => target.then((r) => resolve(pick(r)), reject);
      const value = target[prop];
      return typeof value === "function" ? (...args) => { value.apply(target, args); return proxy; } : value;
    },
  });
  return proxy;
}

vi.mock("../../backend-logic/shared/db.js", () => ({
  supabase: {
    from: (...args) => projectColumns(mocks.memory.client.from(...args)),
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../../backend-logic/middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const id = Number(req.get("x-test-user"));
    if (!id) return res.status(401).json({ code: "UNAUTHENTICATED" });
    req.user = { id };
    return next();
  },
}));
vi.mock("../../backend-logic/shared/rateLimit.js", async (importOriginal) => ({
  ...(await importOriginal()),
  rateLimitKeyed: async () => ({ allowed: true }),
}));
vi.mock("../../backend-logic/roraArch/services/verseEngagementService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  loadVerseCard: async () => ({ isOwner: false, anonymous: false }),
}));

const verseService = await import("../../backend-logic/verseArch/verseService.js");
const { default: rolesRoutes } = await import("../../backend-logic/verseArch/governance/verseRolesRoutes.js");
const { default: moderationRoutes } = await import("../../backend-logic/verseArch/moderationRoutes.js");
const resourceService = await import("../../backend-logic/verseArch/resources/verseResourceService.js");
const { driftChanged, driftFingerprint } = await import("../../backend-logic/verseArch/services/recipeInstanceService.js");
const { projectAuditActivity } = await import("../../backend-logic/verseArch/controlPlane/ownerAuditService.js");

verseService.__channelHubProjectionDeps.getRuntimeProjection = async () => null;

const app = express();
app.use(express.json());
app.post("/verses/:verseId/members/:subaccountId/moderate", (await import("../../backend-logic/middlewares/requireAuth.js")).default, verseService.moderateChannelHubMemberHandler);
app.get("/verses/:id/members", (await import("../../backend-logic/middlewares/requireAuth.js")).default, verseService.listVerseMembershipsHandler);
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


const remove = (roleId = "helper") => request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER))
  .send({ roles: ROLES.filter(r => r.id !== roleId), removeRoleIds: [roleId] });
describe("independent server-review boundaries", () => {
  test("RPC refusal after governance save is partial; holder retains role", async () => {
    const rpc = mocks.memory.client.rpc;
    mocks.memory.client.rpc = async (name, args) => name === "mutate_self_verse_membership_v1" ? ({ data: null, error: { code: "P0002", message: "fixture linked subaccount absent" } }) : rpc(name, args);
    const res = await remove();
    expect(res.status).toBe(200);
    expect(res.body.outcome.state).toBe("partially_applied");
    expect(row("HELPER").metadata.custom_role).toBe("helper");
  });
  test("an empty RPC answer must not certify holder clearing", async () => {
    const rpc = mocks.memory.client.rpc;
    mocks.memory.client.rpc = async (name, args) => name === "mutate_self_verse_membership_v1" ? ({ data: [], error: null }) : rpc(name, args);
    const res = await remove();
    expect(row("HELPER").metadata.custom_role).toBe("helper");
    expect(res.body.outcome.state).toBe("partially_applied");
  });
  test("removing curator must preserve a timeout committed after holder enumeration", async () => {
    const rpc = mocks.memory.client.rpc;
    let injected = false;
    mocks.memory.client.rpc = async (name, args) => {
      if (!injected && name === "mutate_self_verse_membership_v1") {
        injected = true;
        await rpc(name, { ...args, p_metadata: { ...row("CURATOR").metadata,
          muted_until: "2999-01-01T00:00:00.000Z", muted_by: U.MOD, mute_note: "new moderator timeout" } });
      }
      return rpc(name, args);
    };
    const res = await remove("curator");
    expect(res.status).toBe(200);
    expect(row("CURATOR").metadata.custom_role).toBeUndefined();
    process.stdout.write(JSON.stringify({case:"fallback timeout race",status:res.status,outcome:res.body.outcome,metadata:row("CURATOR").metadata})+"\n");
    expect(row("CURATOR").metadata.muted_until).toBe("2999-01-01T00:00:00.000Z");
  });
  test("role removal sees holders beyond a PostgREST 1000-row response cap", async () => {
    mocks.memory.tables.verse_memberships = [
      ...Array.from({length: 1000}, (_, i) => ({id: 20000+i, verse_id: VERSE, user_id: 30000+i,
        subaccount_id: 40000+i, role: "member", status: "active", metadata: {custom_role: "curator"}})),
      {...membership("HELPER", "member", "active", { custom_role: "helper" }), id: 99999}
    ];
    const from = mocks.memory.client.from;
    mocks.memory.client.from = (...args) => {
      const builder = from(...args), select = builder.select;
      builder.select = (columns, ...rest) => {
        const result = select(columns, ...rest);
        if (args[0] === "verse_memberships" && columns === "id, user_id, subaccount_id, role, status, metadata") builder.limit(1000);
        return result;
      };
      return builder;
    };
    const res = await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({ roles: [ROLES[1]] });
    expect.soft(res.status).toBe(409);
    expect.soft(res.body.code).toBe("ROLE_IN_USE");
    // Independent dangling-id reuse scenario after refusal: definitions omit helper, holder still carries it.
    mocks.memory.tables.verses[0].governance.roles = [ROLES[1]];
    const recreate = await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({ roles: ROLES });
    expect.soft(recreate.status).toBe(409);
    expect.soft(recreate.body.code).toBe("ROLE_ID_HAS_HOLDERS");
  });
  test("actorless events are system according to C6-S2-ACT", () => {
    expect(projectAuditActivity({ action_type: "resource.resource_created", actor_user_id: null }).kind).toBe("system");
  });
  test("kick refusal includes the reason promised by C6-S2-GOV-RANK", async () => {
    const res = await moderate(U.MOD, "LEFT", { action: "kick" });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe("member_not_active");
  });
  test("resource-created technical events stay out of authored Activity", () => {
    expect(projectAuditActivity({ action_type: "resource.resource_created", actor_user_id: U.OWNER }).kind).toBe("system");
  });
  test("fallback role clear preserves a concurrent reassignment after its fresh read", async () => {
    const rpc = mocks.memory.client.rpc;
    let injected = false;
    mocks.memory.client.rpc = async (name,args) => {
      if (!injected && name === "mutate_self_verse_membership_v1") {
        injected = true;
        await rpc(name,{...args,p_metadata:{...row("CURATOR").metadata, custom_role:"helper"}});
      }
      return rpc(name,args);
    };
    const res=await remove("curator");
    process.stdout.write(JSON.stringify({case:"fallback reassignment race",status:res.status,outcome:res.body.outcome,metadata:row("CURATOR").metadata})+"\n");
    expect(res.status).toBe(200);
    expect(row("CURATOR").metadata.custom_role).toBe("helper");
  });

});

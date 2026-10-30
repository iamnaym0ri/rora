/**
 * VERSE-B6 B6-1.17 / 1.23 — Command Panel moderation contract and operation
 * retry safety, plus the handler coverage the C6-CMD maps rely on.
 *
 *   R1  the Verse moderation queue projects an allowlist: what was reported,
 *       why, its state and an attribution; never the member reporter's Main
 *       user id or raw metadata (U10).
 *   R2  a member's report is filed once: a retry or second tap answers with the
 *       member's own still-open report of the same target (1.23); a failed
 *       check files nothing; with the SR6-04 index, overlapping filings resolve
 *       to one report.
 *   M1  every intent the Channel Hub provider emits has a router case; every
 *       Showcase panel action has a host case (no dead row in the maps).
 *   L   CH-L1 (access approval) is truthful: approval writes the grant through
 *       the atomic function (owner Q6); without it, a typed 409, never a fake
 *       success.
 *   SH-1 the member mute written by the shared member moderation silences the
 *       member in Reader and Showcase native discussions too.
 *
 * Isolated: in-memory tables; no network; nothing real is written.
 * Run: npx vitest run tests/verseB6CommandPanelOps.test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, test, vi } from "vitest";

vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-panel-ops.env";
  process.env.SUPABASE_URL = "https://storage.b6-panel.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-panel-tests-not-a-real-key";
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const moderation = await import("../verseArch/services/verseModerationService.js");
const discussion = await import("../verseArch/recipes/discussionOperation.js");
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, rel), "utf8");

let memory;
beforeEach(() => { memory = createMemoryTables({ verse_moderation_reports: [], verse_moderation_actions: [] }); });

const report = (overrides = {}) => moderation.createReport({
  verseId: 900, reporterUserId: 7, body: { target_type: "verse", reason: "spam", details: "Repeated adverts." },
  db: memory.client, auditRecorder: async () => ({ recorded: true }), ...overrides,
});

describe("R1: the queue projection", () => {
  const row = {
    id: 11, verse_id: 900, channel_id: 3, room_id: 2, message_id: "m-1", reported_user_id: 44,
    reporter_user_id: 7, reporter_type: "user", reporter_ref: null, target_type: "message",
    reason: "spam", details: "Adverts", status: "open", severity: "low", metadata: { internal: "x" },
    created_at: "2026-10-21T00:00:00Z", updated_at: "2026-10-21T00:00:00Z", resolved_at: null, resolved_by: null, resolution_note: null,
  };
  test("a member's report never carries the reporter's id or raw metadata", () => {
    const projected = moderation.projectVerseReportForQueue(row, 99);
    expect(projected).not.toHaveProperty("reporter_user_id");
    expect(projected).not.toHaveProperty("reporter_ref");
    expect(projected).not.toHaveProperty("metadata");
    expect(projected.reporter).toEqual({ kind: "member", isYou: false });
    expect(projected).toMatchObject({ id: 11, target_type: "message", message_id: "m-1", reported_user_id: 44, reason: "spam", status: "open" });
  });
  test("the member who filed it is told it is theirs", () => {
    expect(moderation.projectVerseReportForQueue(row, 7).reporter).toEqual({ kind: "member", isYou: true });
  });
  test("a service report is attributed to the service, never to a blank", () => {
    const service = moderation.projectVerseReportForQueue({ ...row, reporter_user_id: null, reporter_type: "service", reporter_ref: "moderation.basic" }, 99);
    expect(service.reporter).toEqual({ kind: "service", service: "moderation.basic", isYou: false });
  });
  test("the list, by-id (D-RECOVERY-01), resolve and create routes all answer through the projection", () => {
    const routes = read("../verseArch/moderationRoutes.js");
    expect(routes).toMatch(/reports: \(result\.reports \|\| \[\]\)\.map\(\(row\) => moderationService\.projectVerseReportForQueue\(row, userId\)\)/);
    expect(routes).toMatch(/report: moderationService\.projectVerseReportForQueue\(result\.report, userId\)/);
    // VERSE-B6S2 (turn 12): restated from "exactly 4 call sites", which the
    // conflict answer (SR-EE2-02) outgrew. The guarantee is stricter: EVERY
    // report a route answers with goes through the projection.
    const reportFields = routes.match(/\breport: [^\n]+/g) || [];
    expect(reportFields.length).toBeGreaterThanOrEqual(4);
    for (const field of reportFields) expect(field).toMatch(/^report: moderationService\.projectVerseReportForQueue\(/);
  });
});

describe("R2: a member's report is filed once", () => {
  test("a retry with the same target answers with the open report and files nothing new", async () => {
    const first = await report();
    expect(first.ok).toBe(true);
    expect(first.duplicate).toBeUndefined();
    const retry = await report();
    expect(retry).toMatchObject({ ok: true, duplicate: true });
    expect(retry.report.id).toBe(first.report.id);
    expect(memory.tables.verse_moderation_reports).toHaveLength(1);
    expect(memory.tables.verse_moderation_actions).toHaveLength(1);
  });
  test("another member reporting the same target is a second report", async () => {
    await report();
    const other = await report({ reporterUserId: 8 });
    expect(other.duplicate).toBeUndefined();
    expect(memory.tables.verse_moderation_reports).toHaveLength(2);
  });
  test("a different target is a different report", async () => {
    await report();
    const channel = await report({ body: { target_type: "channel", reason: "spam", channel_id: 3 } });
    // The channel target is validated against the Verse; a fixture without the
    // channel row refuses it, which is still not a duplicate.
    expect(channel.duplicate).toBeUndefined();
  });
  test("a resolved or dismissed report does not block a new one", async () => {
    const first = await report();
    memory.tables.verse_moderation_reports[0].status = "dismissed";
    const again = await report();
    expect(again.duplicate).toBeUndefined();
    expect(again.report.id).not.toBe(first.report.id);
    expect(memory.tables.verse_moderation_reports).toHaveLength(2);
  });
  // SR6-04: the boundary is the partial unique index (migration
  // VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql), modelled here by an
  // insert trigger with the index's exact key and predicate; the index itself
  // is proven on PostgreSQL in tests/verseB6Sr6Boundaries.pgproof.mjs.
  const OPEN = ["open", "reviewing", "escalated"];
  const KEY_COLUMNS = ["verse_id", "reporter_user_id", "target_type", "channel_id", "room_id", "message_id", "reported_user_id"];
  const openMemberIndex = { verse_moderation_reports: (row, tables) => {
    if (row.reporter_type !== "user" || !OPEN.includes(row.status)) return undefined;
    const clash = tables.verse_moderation_reports.some((other) => other !== row && other.reporter_type === "user"
      && OPEN.includes(other.status) && KEY_COLUMNS.every((c) => (other[c] ?? null) === (row[c] ?? null)));
    return clash ? { code: "23505", message: 'duplicate key value violates unique constraint "verse_moderation_reports_open_member_target_uniq"' } : undefined;
  } };

  test("SR6-04: if the prior-report check can't be read, nothing is filed and the answer says so", async () => {
    memory = createMemoryTables({ verse_moderation_reports: [], verse_moderation_actions: [] },
      { failures: { "verse_moderation_reports:select": { code: "57014", message: "canceling statement due to statement timeout" } } });
    const result = await report();
    expect(result).toMatchObject({ ok: false, code: 503, error: "report_check_unavailable" });
    expect(memory.tables.verse_moderation_reports).toHaveLength(0);
    expect(memory.tables.verse_moderation_actions).toHaveLength(0);
  });
  test("SR6-04: two overlapping filings with the index in place file once; both answers name that report", async () => {
    memory = createMemoryTables({ verse_moderation_reports: [], verse_moderation_actions: [] }, { triggers: openMemberIndex });
    const [a, b] = await Promise.all([report(), report()]);
    expect(memory.tables.verse_moderation_reports).toHaveLength(1);
    const id = memory.tables.verse_moderation_reports[0].id;
    expect([a, b].map((r) => r.ok)).toEqual([true, true]);
    expect([a, b].filter((r) => r.duplicate)).toHaveLength(1);
    expect(a.report.id).toBe(id);
    expect(b.report.id).toBe(id);
    expect(memory.tables.verse_moderation_actions).toHaveLength(1);
  });
  test("SR6-04 limit until the index is applied: the same overlap files twice (why the client must not auto-resend)", async () => {
    const [a, b] = await Promise.all([report(), report()]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(memory.tables.verse_moderation_reports).toHaveLength(2);
  });
  test("SR6-04: a conflict whose winner can't be read is an unknown, never a second filing or a fake success", async () => {
    // The first read answers "no prior" (the other filing not yet visible to
    // it); the read after the 23505 fails.
    let reads = 0;
    memory = createMemoryTables({ verse_moderation_reports: [], verse_moderation_actions: [] }, { triggers: openMemberIndex,
      failures: { "verse_moderation_reports:select": () => (++reads > 1 ? { code: "08006", message: "connection failure" } : null) } });
    memory.tables.verse_moderation_reports.push({ id: 1, verse_id: 900, reporter_user_id: 7, reporter_type: "user", target_type: "verse",
      channel_id: null, room_id: null, message_id: null, reported_user_id: null, status: "open" });
    const result = await report();
    expect(result).toMatchObject({ ok: false, code: 503, error: "report_state_unknown" });
    expect(memory.tables.verse_moderation_reports).toHaveLength(1);
    expect(memory.tables.verse_moderation_actions).toHaveLength(0);
  });
  test("SR6-04: the index key and predicate are exactly the service's duplicate read", () => {
    const sql = read("../scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql");
    const service = read("../verseArch/services/verseModerationService.js");
    const body = sql.slice(sql.indexOf("CREATE UNIQUE INDEX"));
    expect(body).toMatch(/\(\s*verse_id,\s*reporter_user_id,\s*target_type,\s*channel_id,\s*room_id,\s*message_id,\s*reported_user_id\s*\)\s*NULLS NOT DISTINCT/);
    expect(body).toMatch(/WHERE reporter_type = 'user' AND status IN \('open', 'reviewing', 'escalated'\)/);
    expect(service).toMatch(/\.in\("status", \["open", "reviewing", "escalated"\]\)/);
    expect(service).toMatch(/for \(const column of \["channel_id", "room_id", "message_id", "reported_user_id"\]\)/);
    expect(service).toMatch(/prior = row\[column\] == null \? prior\.is\(column, null\) : prior\.eq\(column, row\[column\]\)/);
  });
  test("the create route answers a duplicate with 200 and the flag", () => {
    const routes = read("../verseArch/moderationRoutes.js");
    expect(routes).toMatch(/res\.status\(result\.duplicate \? 200 : 201\)/);
    expect(routes).toMatch(/\.\.\.\(result\.duplicate \? \{ duplicate: true \} : \{\}\)/);
  });
});

describe("M1: every row in the C6-CMD maps reaches a handler", () => {
  const nav = read("../../rora-frontend/src/verseNav.jsx");
  const registry = read("../../rora-frontend/src/commands/commandHandlerRegistry.js");
  test("every intent the Channel Hub provider emits has a router case or a registry handler", () => {
    const provider = read("../../rora-frontend/src/commands/providers/channelHubCommands.js");
    const invite = read("../../rora-frontend/src/commands/providers/inviteCommands.js");
    const intents = new Set([...`${provider}\n${invite}`.matchAll(/intent:\s+"([A-Z_]+)"/g)].map((m) => m[1]));
    expect(intents.size).toBeGreaterThan(8);
    for (const intent of intents) {
      const handled = nav.includes(`case "${intent}"`) || new RegExp(`\\b${intent}:\\s*handler\\(`).test(registry);
      expect(handled, `${intent} has no handler`).toBe(true);
    }
  });
  test("every Showcase panel action has a case in the wall host", () => {
    const provider = read("../../rora-frontend/src/commands/providers/showcaseCommands.js");
    const host = read("../../rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx");
    const actions = [...provider.matchAll(/WALL\("([a-z-]+)"/g)].map((m) => m[1]);
    // Six since CP-05 (de849ad19 moved add-material from the wall to the Materials page); the invariant is the loop below.
    expect(actions.length).toBeGreaterThanOrEqual(6);
    for (const action of actions) expect(host, `${action} has no host case`).toContain(`case "${action}":`);
  });
});

describe("L: CH-L1 approvals are truthful (owner Q6, C6-CH-GRANT)", () => {
  test("approval goes through the atomic grant function, never a bare status flip; without it, the typed 409 remains", () => {
    const service = read("../verseArch/verseService.js");
    const approveBranch = service.slice(service.indexOf('if (status === "approved") {'), service.indexOf("const row = await verseModel.resolveVerseChannelAccessRequest"));
    expect(approveBranch).toMatch(/verseModel\.approveChannelAccessRequest\(\{ verseId, requestId, ownerUserId: userId \}\)/);
    expect(approveBranch).toMatch(/code: "ACCESS_APPROVAL_UNSUPPORTED"/);
    expect(approveBranch).not.toMatch(/resolveVerseChannelAccessRequest/);
    // Behaviour (both branches) is proven in tests/verseB6ChannelHistoryAndGrants.test.mjs;
    // the database half in tests/verseB6ChannelGrants.pgproof.mjs.
  });
});

describe("SH-1: a member mute silences native discussions in every recipe", () => {
  const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 60 * 1000).toISOString();
  const context = (overrides = {}) => ({ userId: 8, verseId: 41, isOwner: false, membership: { id: 501 }, ...overrides });
  const work = { id: 100, metadata: { allowComments: true } };
  const tablesWith = (metadata) => createMemoryTables(
    { verse_memberships: [{ id: 501, verse_id: 41, user_id: 8, status: "active", metadata }] },
    { rpc: { create_reader_comment_v1: async (args) => ({ id: 7001, post_id: args.p_work_id, user_id: args.p_actor_user_id, text: args.p_text }) } },
  );
  const create = (db, ctx = context()) => discussion.createNativeDiscussionRow(
    { recipe: "reader", context: ctx, work, text: "Hello", parentId: null, operation: null },
    { db: db.client, filter: async (rows) => rows, blockedIds: async () => [] },
  );

  test("a muted member cannot comment; the refusal names when it lifts", async () => {
    const db = tablesWith({ muted_until: future });
    await expect(create(db)).rejects.toMatchObject({ code: "comment_muted", httpStatus: 403, details: { mutedUntil: future } });
  });
  test("an expired mute no longer applies", async () => {
    await expect(create(tablesWith({ muted_until: past }))).resolves.toMatchObject({ id: 7001 });
  });
  test("an unmuted member comments as before", async () => {
    await expect(create(tablesWith({}))).resolves.toMatchObject({ id: 7001 });
  });
  test("the owner is never muted", async () => {
    await expect(create(tablesWith({ muted_until: future }), context({ isOwner: true }))).resolves.toMatchObject({ id: 7001 });
  });
  test("Reader and Showcase discussion reads close the composer and say until when; edits are refused while muted", () => {
    for (const rel of ["../verseArch/recipes/readerRuntimeService.js", "../verseArch/recipes/showcaseRuntimeService.js"]) {
      const source = read(rel);
      expect(source).toMatch(/const canComment = work\.metadata\?\.allowComments !== false && !mute\.muted;/);
      expect(source).toMatch(/\.\.\.\(mute\.muted \? \{ mutedUntil: mute\.until \} : \{\}\)/);
      expect(source).toMatch(/if \(operation === "edit"\) await assertNativeDiscussionNotMuted\(context\);/);
    }
  });
});

describe("1.23: a repeated pin is a definitive answer, not a server error", () => {
  test("the unique (channel_id, message_id) violation answers 409 PIN_EXISTS", () => {
    const service = read("../verseArch/verseService.js");
    const start = service.indexOf("export async function createVerseChannelPinHandler");
    const body = service.slice(start, service.indexOf("\nexport async function", start + 10));
    expect(body).toMatch(/if \(err\?\.code === "23505"\) \{\s*return res\.status\(409\)\.json\(\{ error: "That message is already pinned", code: "PIN_EXISTS", traceId \}\);/);
  });
});

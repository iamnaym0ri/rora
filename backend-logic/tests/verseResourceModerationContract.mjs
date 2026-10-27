import assert from "node:assert/strict";
// Migration #4 (iMac SR-EE2-02): report decisions go through one database function.
import { withReportDecisionRpc } from "./helpers/reportDecisionRpc.mjs";

// VERSE RESOURCES R4 — resource moderation + reporting contract.
//
// Browser-free, no-DB coverage of the report/moderation layer added in R4:
//   * the create schema accepts target_type "resource" and rejects "resource_link"
//   * the moderation resolver fetches a resource verse-scoped, fails closed on
//     missing / cross-verse / not-viewable, and snapshots PUBLIC-SAFE metadata
//     only (no raw/signed/private URL, no byte-privacy claim)
//   * placement context (channel shelf) rides in the snapshot's `reported_from`,
//     never as the moderation target (target stays resource / resource_id)
//   * createReport persists the snapshot in the created-action metadata + echoes it
//   * patchReport remove_target / restore_target drive the resource state change
//     (resource targets only; ignored for others)
//   * the resource service moderateResource sets moderation_status + audits, and
//     the R1 list read filters hide removed rows
//
// Run: node backend-logic/tests/verseResourceModerationContract.mjs

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const { verseModerationReportCreateSchema } = await import(
  "../verseArch/schemas/verseModerationReportCreateSchema.js"
);
const { verseModerationReportPatchSchema } = await import(
  "../verseArch/schemas/verseModerationReportPatchSchema.js"
);
const {
  ensureTargetBelongsToVerse,
  buildResourceReportSnapshot,
  createReport,
  listReports,
  patchReport,
} = await import("../verseArch/services/verseModerationService.js");
const resourceService = await import("../verseArch/resources/verseResourceService.js");
const resourceModel = await import("../verseArch/resources/verseResourceModel.js");

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (err) {
    failures.push(name);
    console.error(`not ok - ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function eqValue(ops, column) {
  const op = ops.find((x) => x.op === "eq" && x.column === column);
  return op ? op.value : undefined;
}

// Chainable fake supabase client. `handler(call)` returns { data, error }.
function makeDb(handler) {
  const calls = [];
  class Query {
    constructor(table) { this.table = table; this.ops = []; }
    select(columns) { this.ops.push({ op: "select", columns }); return this; }
    insert(row) { this.ops.push({ op: "insert", row }); return this; }
    update(row) { this.ops.push({ op: "update", row }); return this; }
    delete() { this.ops.push({ op: "delete" }); return this; }
    eq(column, value) { this.ops.push({ op: "eq", column, value }); return this; }
    is(column, value) { this.ops.push({ op: "is", column, value }); return this; }
    in(column, value) { this.ops.push({ op: "in", column, value }); return this; }
    or(expr) { this.ops.push({ op: "or", expr }); return this; }
    order(column, opts) { this.ops.push({ op: "order", column, opts }); return this; }
    limit(n) { this.ops.push({ op: "limit", n }); return this; }
    maybeSingle() {
      const call = { table: this.table, ops: this.ops, terminal: "maybeSingle" };
      calls.push(call);
      return Promise.resolve(handler(call));
    }
    single() {
      const call = { table: this.table, ops: this.ops, terminal: "single" };
      calls.push(call);
      return Promise.resolve(handler(call));
    }
    then(resolve, reject) {
      const call = { table: this.table, ops: this.ops, terminal: "then" };
      calls.push(call);
      return Promise.resolve(handler(call)).then(resolve, reject);
    }
  }
  return withReportDecisionRpc({ calls, from(table) { return new Query(table); } });
}

// A verse-scoped verse_resources read: returns the row only when BOTH the id and
// verse_id eq match (mirrors getResourceById's cross-verse fence).
function resourceReader(resourcesById) {
  return ({ table, ops }) => {
    if (table === "verse_resources") {
      const id = eqValue(ops, "id");
      const verseId = eqValue(ops, "verse_id");
      const row = resourcesById[String(id)];
      if (!row) return { data: null, error: null };
      if (Number(row.verse_id) !== Number(verseId)) return { data: null, error: null };
      return { data: row, error: null };
    }
    throw new Error(`unexpected table ${table}`);
  };
}

const LINK_RESOURCE = {
  id: "res-link-1",
  verse_id: 9,
  resource_type: "link",
  title: "Community guidelines",
  description: "House rules",
  url: "https://docs.example.com/rules?token=secret",
  visibility: "members",
  status: "active",
  moderation_status: "clean",
  created_by_user_id: 42,
  created_by_subaccount_id: 7,
  created_at: "2026-06-01T00:00:00.000Z",
};

const FILE_RESOURCE = {
  id: "res-file-1",
  verse_id: 9,
  resource_type: "pdf",
  title: "Onboarding deck",
  description: null,
  url: null,
  storage_bucket: "rora-media",
  storage_object_key: "verse/9/resources/deck.pdf",
  storage_public_url: "https://cdn.example.com/verse/9/resources/deck.pdf",
  mime_type: "application/pdf",
  size_bytes: 204800,
  original_filename: "deck.pdf",
  visibility: "members",
  status: "active",
  moderation_status: "clean",
  created_by_user_id: 42,
  created_by_subaccount_id: 7,
  created_at: "2026-06-02T00:00:00.000Z",
};

const OWNER_ONLY_RESOURCE = { ...LINK_RESOURCE, id: "res-owner-1", visibility: "owner_only" };
const REMOVED_RESOURCE = { ...LINK_RESOURCE, id: "res-removed-1", moderation_status: "removed" };

// ─── Schema ──────────────────────────────────────────────────────────────────

await test("create schema accepts target_type resource + strips context to known keys", () => {
  const parsed = verseModerationReportCreateSchema.safeParse({
    target_type: "resource",
    message_id: "res-link-1",
    reason: "spam",
    context: {
      link_id: "lk-1",
      scope_type: "channel",
      scope_id: "55",
      channel_id: 55,
      channel_slug: "general",
      surface: "channel_resource_shelf",
      bogus: "drop-me",
    },
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.target_type, "resource");
  assert.equal(parsed.data.context.surface, "channel_resource_shelf");
  assert.equal("bogus" in parsed.data.context, false, "unknown context keys are stripped");
});

await test("create schema accepts Open Hours / Hearth placement scopes in context", () => {
  const oh = verseModerationReportCreateSchema.safeParse({
    target_type: "resource",
    message_id: "res-link-1",
    reason: "spam",
    context: { scope_type: "open_hours", scope_id: "main", surface: "open_hours_resources", recipe_key: "open_hours" },
  });
  assert.equal(oh.success, true);
  assert.equal(oh.data.context.scope_type, "open_hours");

  const cadence = verseModerationReportCreateSchema.safeParse({
    target_type: "resource",
    message_id: "res-link-1",
    reason: "spam",
    context: { scope_type: "open_hours_cadence", scope_id: "cad-9", cadence_id: "cad-9", surface: "open_hours_cadence_resources" },
  });
  assert.equal(cadence.success, true);
  assert.equal(cadence.data.context.scope_type, "open_hours_cadence");
  assert.equal(cadence.data.context.cadence_id, "cad-9");

  const hearth = verseModerationReportCreateSchema.safeParse({
    target_type: "resource",
    message_id: "res-link-1",
    reason: "spam",
    context: { scope_type: "hearth", scope_id: "main", surface: "hearth_resources" },
  });
  assert.equal(hearth.success, true);
  assert.equal(hearth.data.context.scope_type, "hearth");

  const deferred = verseModerationReportCreateSchema.safeParse({
    target_type: "resource",
    message_id: "res-link-1",
    reason: "spam",
    context: { scope_type: "open_hours_session", scope_id: "x" },
  });
  assert.equal(deferred.success, false, "deferred/unknown scope_type is rejected in context");
});

await test("create schema rejects resource_link as a target_type", () => {
  const parsed = verseModerationReportCreateSchema.safeParse({
    target_type: "resource_link",
    message_id: "lk-1",
    reason: "spam",
  });
  assert.equal(parsed.success, false);
});

await test("patch schema accepts resolution_action and requires at least one field", () => {
  assert.equal(
    verseModerationReportPatchSchema.safeParse({ status: "resolved", resolution_action: "remove_target" }).success,
    true,
  );
  assert.equal(
    verseModerationReportPatchSchema.safeParse({ resolution_action: "restore_target" }).success,
    true,
  );
  assert.equal(verseModerationReportPatchSchema.safeParse({}).success, false);
  assert.equal(
    verseModerationReportPatchSchema.safeParse({ resolution_action: "nuke" }).success,
    false,
  );
});

// ─── Resolver ──────────────────────────────────────────────────────────────────

await test("resolver resolves a viewable resource and snapshots safe metadata", async () => {
  const db = makeDb(resourceReader({ [LINK_RESOURCE.id]: LINK_RESOURCE }));
  const result = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "resource",
    messageId: "res-link-1",
    reporterUserId: 100,
    reporterRole: "member",
    db,
  });
  assert.equal(result.ok, true);
  assert.equal(result.target.kind, "resource");
  assert.equal(result.target.resourceId, "res-link-1");
  const snap = result.target.snapshot;
  assert.equal(snap.resource_id, "res-link-1");
  assert.equal(snap.resource_type, "link");
  assert.equal(snap.url_domain, "docs.example.com");
  // The raw link URL (with its query token) is never copied into the snapshot.
  assert.equal(JSON.stringify(snap).includes("token=secret"), false);
});

await test("resolver carries channel placement context as reported_from (not the target)", async () => {
  const db = makeDb(resourceReader({ [LINK_RESOURCE.id]: LINK_RESOURCE }));
  const result = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "resource",
    messageId: "res-link-1",
    reporterUserId: 100,
    reporterRole: "member",
    reportContext: {
      link_id: "lk-1",
      scope_type: "channel",
      scope_id: "55",
      channel_id: 55,
      channel_slug: "general",
      surface: "channel_resource_shelf",
    },
    db,
  });
  assert.equal(result.ok, true);
  const rf = result.target.snapshot.reported_from;
  assert.equal(rf.link_id, "lk-1");
  assert.equal(rf.scope_type, "channel");
  assert.equal(rf.channel_id, 55);
  assert.equal(rf.surface, "channel_resource_shelf");
  // The target itself is the resource — not the link, not the channel.
  assert.equal(result.target.resourceId, "res-link-1");
});

await test("resolver file snapshot is public-safe: no raw/private url, no privacy claim", async () => {
  const db = makeDb(resourceReader({ [FILE_RESOURCE.id]: FILE_RESOURCE }));
  const result = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "resource",
    messageId: "res-file-1",
    reporterUserId: 100,
    reporterRole: "member",
    db,
  });
  assert.equal(result.ok, true);
  const snap = result.target.snapshot;
  assert.equal(snap.storage.mime_type, "application/pdf");
  assert.equal(snap.storage.size_bytes, 204800);
  assert.equal(snap.storage.original_filename, "deck.pdf");
  assert.equal(snap.storage.storage_public_safe, true);
  const serialized = JSON.stringify(snap);
  assert.equal(serialized.includes("cdn.example.com"), false, "no raw public_url in snapshot");
  assert.equal(/signed|private|secure/i.test(serialized), false, "no privacy claim in snapshot");
});

await test("resolver rejects a missing resource (404)", async () => {
  const db = makeDb(resourceReader({}));
  const result = await ensureTargetBelongsToVerse({
    verseId: 9, targetType: "resource", messageId: "nope", reporterUserId: 100, reporterRole: "member", db,
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 404);
});

await test("resolver rejects a cross-verse resource (404, no leak)", async () => {
  const db = makeDb(resourceReader({ [LINK_RESOURCE.id]: LINK_RESOURCE }));
  const result = await ensureTargetBelongsToVerse({
    verseId: 10, targetType: "resource", messageId: "res-link-1", reporterUserId: 100, reporterRole: "member", db,
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 404);
});

await test("resolver hides an owner_only resource from a plain member (404)", async () => {
  const db = makeDb(resourceReader({ [OWNER_ONLY_RESOURCE.id]: OWNER_ONLY_RESOURCE }));
  const member = await ensureTargetBelongsToVerse({
    verseId: 9, targetType: "resource", messageId: "res-owner-1", reporterUserId: 100, reporterRole: "member", db,
  });
  assert.equal(member.ok, false);
  assert.equal(member.code, 404);
  // ...but an owner can still target it.
  const owner = await ensureTargetBelongsToVerse({
    verseId: 9, targetType: "resource", messageId: "res-owner-1", reporterUserId: 1, reporterRole: "owner",
    db: makeDb(resourceReader({ [OWNER_ONLY_RESOURCE.id]: OWNER_ONLY_RESOURCE })),
  });
  assert.equal(owner.ok, true);
});

await test("resolver hides a removed resource from a member but not a manager", async () => {
  const member = await ensureTargetBelongsToVerse({
    verseId: 9, targetType: "resource", messageId: "res-removed-1", reporterUserId: 100, reporterRole: "member",
    db: makeDb(resourceReader({ [REMOVED_RESOURCE.id]: REMOVED_RESOURCE })),
  });
  assert.equal(member.ok, false);
  assert.equal(member.code, 404);
  const mod = await ensureTargetBelongsToVerse({
    verseId: 9, targetType: "resource", messageId: "res-removed-1", reporterUserId: 5, reporterRole: "mod",
    db: makeDb(resourceReader({ [REMOVED_RESOURCE.id]: REMOVED_RESOURCE })),
  });
  assert.equal(mod.ok, true);
});

await test("buildResourceReportSnapshot omits reported_from when no context given", () => {
  const snap = buildResourceReportSnapshot({ resource: LINK_RESOURCE, verseId: 9 });
  assert.equal("reported_from" in snap, false);
});

// ─── createReport ──────────────────────────────────────────────────────────────

await test("createReport persists the resource snapshot in the created-action metadata + echoes it", async () => {
  let actionMetadata = null;
  const db = makeDb((call) => {
    const { table, ops } = call;
    if (table === "verse_resources") return resourceReader({ [LINK_RESOURCE.id]: LINK_RESOURCE })(call);
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "insert")) {
      const row = ops.find((x) => x.op === "insert").row;
      return { data: { id: 501, ...row }, error: null };
    }
    if (table === "verse_moderation_actions" && ops.some((x) => x.op === "insert")) {
      actionMetadata = ops.find((x) => x.op === "insert").row.metadata;
      return { data: { id: 9001 }, error: null };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await createReport({
    verseId: 9,
    reporterUserId: 100,
    reporterRole: "member",
    body: {
      target_type: "resource",
      message_id: "res-link-1",
      reason: "spam",
      context: { link_id: "lk-1", scope_type: "channel", scope_id: "55", channel_id: 55, surface: "channel_resource_shelf" },
    },
    db,
    auditRecorder: async () => ({ recorded: true, available: true, id: 1 }),
  });

  assert.equal(result.ok, true);
  assert.ok(result.snapshot, "snapshot echoed in result");
  assert.equal(result.snapshot.resource_id, "res-link-1");
  assert.equal(actionMetadata.resource_snapshot.resource_id, "res-link-1");
  assert.equal(actionMetadata.resource_snapshot.reported_from.surface, "channel_resource_shelf");
  // The report row stores the resource id in message_id (the object-id carrier).
  const reportInsert = db.calls.find((c) => c.table === "verse_moderation_reports");
  const reportRow = reportInsert.ops.find((x) => x.op === "insert").row;
  assert.equal(reportRow.message_id, "res-link-1");
  assert.equal(reportRow.target_type, "resource");
});

await test("createReport refuses a cross-verse resource before writing a report", async () => {
  let reportInserted = false;
  const db = makeDb((call) => {
    const { table, ops } = call;
    if (table === "verse_resources") return resourceReader({ [LINK_RESOURCE.id]: LINK_RESOURCE })(call);
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "insert")) {
      reportInserted = true;
      return { data: { id: 1 }, error: null };
    }
    throw new Error(`unexpected table ${table}`);
  });
  const result = await createReport({
    verseId: 10, // resource belongs to verse 9
    reporterUserId: 100,
    reporterRole: "owner",
    body: { target_type: "resource", message_id: "res-link-1", reason: "spam" },
    db,
    auditRecorder: async () => ({ recorded: true }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 404);
  assert.equal(reportInserted, false);
});

await test("listReports hydrates resource_snapshot from created moderation action metadata", async () => {
  const db = makeDb((call) => {
    const { table, ops } = call;
    if (table === "verse_moderation_reports") {
      return {
        data: [{
          id: 501,
          verse_id: 9,
          status: "open",
          target_type: "resource",
          message_id: "res-link-1",
          reason: "spam",
          severity: "normal",
        }],
        error: null,
      };
    }
    if (table === "verse_moderation_actions") {
      const reportIdFilter = ops.find((x) => x.op === "in" && x.column === "report_id");
      assert.deepEqual(reportIdFilter.value, [501]);
      return {
        data: [{
          id: 9001,
          report_id: 501,
          metadata: {
            resource_snapshot: buildResourceReportSnapshot({
              resource: LINK_RESOURCE,
              verseId: 9,
              context: {
                scope_type: "channel",
                scope_id: "55",
                channel_id: 55,
                channel_slug: "general",
                surface: "channel_resource_shelf",
              },
            }),
          },
        }],
        error: null,
      };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await listReports({ verseId: 9, status: "open", db });
  assert.equal(result.available, true);
  assert.equal(result.reports[0].resource_snapshot.title, "Community guidelines");
  assert.equal(result.reports[0].resource_snapshot.visibility, "members");
  assert.equal(result.reports[0].resource_snapshot.reported_from.surface, "channel_resource_shelf");
  assert.equal(JSON.stringify(result.reports[0].resource_snapshot).includes("token=secret"), false);
});

// ─── patchReport remove/restore ─────────────────────────────────────────────────

function patchDb(existing) {
  return makeDb(({ table, ops }) => {
    // The update query also carries a trailing .select("*"), so check update first.
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "update")) {
      const row = ops.find((x) => x.op === "update").row;
      return { data: { ...existing, ...row }, error: null };
    }
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "select")) {
      return { data: existing, error: null };
    }
    if (table === "verse_moderation_actions") return { data: { id: 1 }, error: null };
    throw new Error(`unexpected table ${table}`);
  });
}

await test("patchReport remove_target drives the resource state change to removed", async () => {
  const calls = [];
  const result = await patchReport({
    verseId: 9,
    reportId: 501,
    actorUserId: 5,
    isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" },
    db: patchDb({ id: 501, verse_id: 9, status: "reviewing", target_type: "resource", message_id: "res-link-1", reason: "spam", severity: "normal" }),
    auditRecorder: async () => ({ recorded: true }),
    moderateResourceTarget: async (args) => { calls.push(args); return { ok: true, changed: true, newModerationStatus: "removed" }; },
  });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].resourceId, "res-link-1");
  assert.equal(calls[0].moderationStatus, "removed");
  assert.equal(calls[0].reportId, 501);
  assert.equal(result.resourceModeration.newModerationStatus, "removed");
});

// H13 — THE MOST DANGEROUS DEFECT IN THE LEDGER, executed.
//
// The report transition is primary and durable; the resource removal is
// deliberately fail-soft. That is the right transaction policy — but fail-soft
// was implemented as fail-SILENT: the service knew the removal had failed, the
// route dropped `resourceModeration` from the response, and the sheet reloaded
// showing "resolved" while the reported content stayed live. An operator
// believed harmful content was gone.
//
// These three assertions are the contract that makes fail-soft honest. Revert
// any one of the three repairs — service, route, or UI — and one of them fails.
await test("H13: a FAILED resource removal is reported, not swallowed", async () => {
  const result = await patchReport({
    verseId: 9,
    reportId: 503,
    actorUserId: 5,
    isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" },
    db: patchDb({ id: 503, verse_id: 9, status: "reviewing", target_type: "resource", message_id: "res-link-1", reason: "spam", severity: "normal" }),
    auditRecorder: async () => ({ recorded: true }),
    moderateResourceTarget: async () => ({ ok: false, code: "VERSE_RESOURCE_TABLES_ABSENT" }),
  });
  // The report transition still succeeded — that is the fail-soft policy.
  assert.equal(result.ok, true);
  // But the caller can SEE that the target did not change.
  assert.equal(result.resourceModeration.ok, false, "the failed removal must be reported as not-ok");
  assert.equal(result.resourceModeration.requested, "remove_target", "the caller must know WHICH action failed");
  assert.equal(result.resourceModeration.resourceId, "res-link-1", "the caller must know which target is still live");
});

await test("H13: a THROWN resource removal is reported, not swallowed", async () => {
  const result = await patchReport({
    verseId: 9,
    reportId: 504,
    actorUserId: 5,
    isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" },
    db: patchDb({ id: 504, verse_id: 9, status: "reviewing", target_type: "resource", message_id: "res-link-1", reason: "spam", severity: "normal" }),
    auditRecorder: async () => ({ recorded: true }),
    moderateResourceTarget: async () => { throw new Error("resource core down"); },
  });
  assert.equal(result.ok, true);
  assert.equal(result.resourceModeration.ok, false);
  assert.equal(result.resourceModeration.error, "resource_moderation_threw");
  assert.equal(result.resourceModeration.requested, "remove_target");
});

await test("H13: a report with no resource id cannot silently resolve as removed", async () => {
  const result = await patchReport({
    verseId: 9,
    reportId: 505,
    actorUserId: 5,
    isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" },
    db: patchDb({ id: 505, verse_id: 9, status: "reviewing", target_type: "resource", message_id: null, reason: "spam", severity: "normal" }),
    auditRecorder: async () => ({ recorded: true }),
    moderateResourceTarget: async () => { throw new Error("must not be called"); },
  });
  assert.equal(result.ok, true);
  assert.equal(result.resourceModeration.ok, false);
  assert.equal(result.resourceModeration.error, "missing_resource_id");
});

await test("patchReport restore_target drives the resource state change to clean", async () => {
  const calls = [];
  const result = await patchReport({
    verseId: 9,
    reportId: 502,
    actorUserId: 5,
    isOwner: false,
    body: { status: "resolved", resolution_action: "restore_target" },
    db: patchDb({ id: 502, verse_id: 9, status: "reviewing", target_type: "resource", message_id: "res-link-1", reason: "spam", severity: "normal" }),
    auditRecorder: async () => ({ recorded: true }),
    moderateResourceTarget: async (args) => { calls.push(args); return { ok: true, changed: true, newModerationStatus: "clean" }; },
  });
  assert.equal(result.ok, true);
  assert.equal(calls[0].moderationStatus, "clean");
});

await test("patchReport ignores resolution_action for non-resource targets", async () => {
  let called = false;
  const result = await patchReport({
    verseId: 9,
    reportId: 503,
    actorUserId: 5,
    isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" },
    db: patchDb({ id: 503, verse_id: 9, status: "reviewing", target_type: "message", message_id: "msg-9", reason: "spam", severity: "normal" }),
    auditRecorder: async () => ({ recorded: true }),
    moderateResourceTarget: async () => { called = true; return { ok: true }; },
  });
  assert.equal(result.ok, true);
  assert.equal(called, false);
  assert.equal(result.resourceModeration, null);
});

await test("patchReport keeps the report resolved even if the resource state change fails (fail-soft)", async () => {
  const result = await patchReport({
    verseId: 9,
    reportId: 504,
    actorUserId: 5,
    isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" },
    db: patchDb({ id: 504, verse_id: 9, status: "reviewing", target_type: "resource", message_id: "res-link-1", reason: "spam", severity: "normal" }),
    auditRecorder: async () => ({ recorded: true }),
    moderateResourceTarget: async () => ({ ok: false, code: "VERSE_RESOURCE_TABLES_ABSENT" }),
  });
  assert.equal(result.ok, true, "report transition is the primary action");
  assert.equal(result.report.status, "resolved");
  assert.equal(result.resourceModeration.ok, false);
});

// ─── resource service moderateResource + R1 read filter ──────────────────────────

await test("moderateResource sets moderation_status removed and emits resource_moderated audit", async () => {
  const audits = [];
  const prevRecord = resourceService.__deps.recordAudit;
  resourceService.__deps.recordAudit = async (event) => { audits.push(event); return { recorded: true }; };
  try {
    const db = makeDb(({ table, ops }) => {
      if (table === "verse_resources" && ops.some((x) => x.op === "update")) {
        const patch = ops.find((x) => x.op === "update").row;
        return { data: { ...LINK_RESOURCE, ...patch }, error: null };
      }
      if (table === "verse_resources") return resourceReader({ [LINK_RESOURCE.id]: LINK_RESOURCE })({ table, ops });
      throw new Error(`unexpected table ${table}`);
    });
    const result = await resourceService.moderateResource(
      { verseId: 9, resourceId: "res-link-1", moderationStatus: "removed", actor: { userId: 5 }, reason: "spam", reportId: 501 },
      db,
    );
    assert.equal(result.ok, true);
    assert.equal(result.changed, true);
    assert.equal(result.previousModerationStatus, "clean");
    assert.equal(result.newModerationStatus, "removed");
    assert.equal(audits.length, 1);
    assert.equal(audits[0].actionType, "resource.resource_moderated");
    assert.equal(audits[0].metadata.newModerationStatus, "removed");
    assert.equal(audits[0].metadata.reportId, "501");
  } finally {
    resourceService.__deps.recordAudit = prevRecord;
  }
});

await test("moderateResource is idempotent (no write/audit when status already matches)", async () => {
  let wrote = false;
  const audits = [];
  const prevRecord = resourceService.__deps.recordAudit;
  resourceService.__deps.recordAudit = async (e) => { audits.push(e); return { recorded: true }; };
  try {
    const db = makeDb(({ table, ops }) => {
      if (table === "verse_resources" && ops.some((x) => x.op === "update")) { wrote = true; return { data: REMOVED_RESOURCE, error: null }; }
      if (table === "verse_resources") return resourceReader({ [REMOVED_RESOURCE.id]: REMOVED_RESOURCE })({ table, ops });
      throw new Error(`unexpected table ${table}`);
    });
    const result = await resourceService.moderateResource(
      { verseId: 9, resourceId: "res-removed-1", moderationStatus: "removed" },
      db,
    );
    assert.equal(result.ok, true);
    assert.equal(result.changed, false);
    assert.equal(wrote, false);
    assert.equal(audits.length, 0);
  } finally {
    resourceService.__deps.recordAudit = prevRecord;
  }
});

await test("moderateResource rejects a cross-verse resource (404)", async () => {
  const db = makeDb(({ table, ops }) => {
    if (table === "verse_resources") return resourceReader({ [LINK_RESOURCE.id]: LINK_RESOURCE })({ table, ops });
    throw new Error(`unexpected table ${table}`);
  });
  const result = await resourceService.moderateResource(
    { verseId: 10, resourceId: "res-link-1", moderationStatus: "removed" },
    db,
  );
  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 404);
});

await test("R1 list read filters hide removed resources (moderation_status=clean) by default", async () => {
  const db = makeDb(({ table, ops }) => {
    if (table === "verse_resources") {
      // Capture the query and return nothing — we only assert the filter shape.
      db._lastOps = ops;
      return { data: [], error: null };
    }
    throw new Error(`unexpected table ${table}`);
  });
  await resourceModel.listResourcesForVerse({ verseId: 9, includeRemoved: false }, db);
  const cleanFilter = db._lastOps.find((x) => x.op === "eq" && x.column === "moderation_status");
  assert.ok(cleanFilter, "default list adds an eq moderation_status filter");
  assert.equal(cleanFilter.value, "clean");

  const db2 = makeDb(({ table, ops }) => {
    if (table === "verse_resources") { db2._lastOps = ops; return { data: [], error: null }; }
    throw new Error(`unexpected table ${table}`);
  });
  await resourceModel.listResourcesForVerse({ verseId: 9, includeRemoved: true }, db2);
  assert.equal(
    db2._lastOps.some((x) => x.op === "eq" && x.column === "moderation_status"),
    false,
    "includeRemoved drops the moderation_status filter",
  );
});

if (failures.length) {
  process.stderr.write(`\nVerse Resources R4 moderation contract FAILED (${failures.length} failed, ${passed} passed)\n`);
  for (const f of failures) process.stderr.write(`  - ${f}\n`);
  process.exit(1);
}
process.stdout.write(`Verse Resources R4 moderation contract passed (${passed} passed)\n`);

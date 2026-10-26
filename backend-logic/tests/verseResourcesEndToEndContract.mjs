#!/usr/bin/env node
/**
 * Verse Resources R5 — end-to-end certification contract.
 *
 * No live database/network. This drives the real resource service and
 * moderation service against an in-memory Supabase-like client to certify the
 * R1-R4 lifecycle as one flow:
 * owner creates, attaches to channel, member sees permitted resource, member
 * cannot see owner_only, member reports resource, owner/mod removes/restores
 * through moderation, removed resource disappears/reappears, channel cleanup
 * removes links while preserving the resource row.
 *
 * Run: node backend-logic/tests/verseResourcesEndToEndContract.mjs
 */

import assert from "node:assert/strict";
// Migration #4 (iMac SR-EE2-02): report decisions go through one database function.
import { withReportDecisionRpc } from "./helpers/reportDecisionRpc.mjs";

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const resourceService = await import("../verseArch/resources/verseResourceService.js");
const moderationService = await import("../verseArch/services/verseModerationService.js");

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

function makeMemoryDb(seed = {}) {
  const tables = {};
  for (const [table, rows] of Object.entries(seed)) {
    tables[table] = rows.map((row) => ({ ...row }));
  }
  const ensure = (table) => (tables[table] ||= []);
  let counter = 0;

  class Query {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this._action = "select";
      this._payload = null;
      this._order = [];
      this._limit = null;
      this._head = false;
    }
    select(_columns, opts) {
      if (opts?.head) this._head = true;
      return this;
    }
    insert(rows) {
      this._action = "insert";
      this._payload = Array.isArray(rows) ? rows : [rows];
      return this;
    }
    update(patch) {
      this._action = "update";
      this._payload = patch;
      return this;
    }
    delete() {
      this._action = "delete";
      return this;
    }
    eq(column, value) {
      this.filters.push({ op: "eq", column, value });
      return this;
    }
    in(column, values) {
      this.filters.push({ op: "in", column, values: (Array.isArray(values) ? values : []).map(String) });
      return this;
    }
    is(column, value) {
      this.filters.push({ op: "is", column, value });
      return this;
    }
    lt(column, value) {
      this.filters.push({ op: "lt", column, value });
      return this;
    }
    or(expr) {
      this._or = expr;
      return this;
    }
    order(column, opts) {
      this._order.push({ column, ascending: opts?.ascending !== false });
      return this;
    }
    limit(value) {
      this._limit = Number(value);
      return this;
    }
    _matches(row) {
      for (const filter of this.filters) {
        if (filter.op === "eq" && String(row[filter.column]) !== String(filter.value)) return false;
        if (filter.op === "in" && !filter.values.includes(String(row[filter.column]))) return false;
        if (filter.op === "is" && filter.value === null && row[filter.column] != null) return false;
        if (filter.op === "lt" && !(Number(row[filter.column]) < Number(filter.value))) return false;
      }
      if (this._or) {
        let ok = false;
        for (const clause of String(this._or).split(",")) {
          const match = clause.match(/^(\w+)\.ilike\.%(.*)%$/);
          if (match && String(row[match[1]] || "").toLowerCase().includes(match[2].toLowerCase())) ok = true;
        }
        if (!ok) return false;
      }
      return true;
    }
    _run() {
      const table = ensure(this.table);
      if (this._action === "insert") {
        const now = new Date().toISOString();
        const inserted = this._payload.map((row) => ({
          created_at: now,
          updated_at: now,
          metadata: {},
          ...row,
          id: row.id || (this.table === "verse_moderation_reports" ? ++counter : `${this.table}-${++counter}`),
        }));
        table.push(...inserted.map((row) => ({ ...row })));
        return { rows: inserted, count: inserted.length };
      }

      let rows = table.filter((row) => this._matches(row));
      if (this._action === "update") {
        for (const row of rows) Object.assign(row, this._payload);
        return { rows: rows.map((row) => ({ ...row })), count: rows.length };
      }
      if (this._action === "delete") {
        const ids = new Set(rows.map((row) => row.id));
        tables[this.table] = table.filter((row) => !ids.has(row.id));
        return { rows: rows.map((row) => ({ ...row })), count: rows.length };
      }

      for (const order of [...this._order].reverse()) {
        rows.sort((a, b) => {
          const av = a[order.column];
          const bv = b[order.column];
          if (av === bv) return 0;
          const cmp = av > bv ? 1 : -1;
          return order.ascending ? cmp : -cmp;
        });
      }
      if (Number.isFinite(this._limit)) rows = rows.slice(0, this._limit);
      return { rows: rows.map((row) => ({ ...row })), count: rows.length };
    }
    maybeSingle() {
      const { rows } = this._run();
      return Promise.resolve({ data: rows[0] || null, error: null });
    }
    single() {
      const { rows } = this._run();
      return Promise.resolve(rows[0]
        ? { data: rows[0], error: null }
        : { data: null, error: { code: "PGRST116", message: "no rows" } });
    }
    then(resolve, reject) {
      const { rows, count } = this._run();
      const result = this._head
        ? { data: null, error: null, count }
        : { data: rows, error: null, count };
      return Promise.resolve(result).then(resolve, reject);
    }
  }

  return withReportDecisionRpc({
    _tables: tables,
    from(table) {
      return new Query(table);
    },
  });
}

function seedWorld() {
  return makeMemoryDb({
    verses: [{ verse_id: 100, slug: "alpha", visibility: "private", owner_user_id: 10 }],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
      { id: 2, verse_id: 100, user_id: 11, role: "member", subaccount_id: 1001, status: "active" },
      { id: 3, verse_id: 100, user_id: 12, role: "mod", subaccount_id: 1002, status: "active" },
    ],
    verse_chat_rooms: [{ id: 50, verse_id: 100, status: "active" }],
    verse_chat_channels: [{ id: 55, room_id: 50, verse_id: 100, status: "active" }],
    verse_resources: [],
    verse_resource_links: [],
    verse_moderation_reports: [],
    verse_moderation_actions: [],
  });
}

const OWNER = { verseId: 100, userId: 10 };
const MEMBER = { verseId: 100, userId: 11 };
const MOD = { userId: 12 };

resourceService.__deps.resolveRecipeInstance = async () => null;
resourceService.__deps.recordAudit = async () => ({ recorded: true });

await test("R5 owner/member/moderation/channel-cleanup lifecycle is certified", async () => {
  const db = seedWorld();

  const created = await resourceService.createLinkResource(
    OWNER,
    { title: "House rules", url: "https://docs.example.test/rules", visibility: "members" },
    db,
  );
  assert.equal(created.ok, true);
  const resourceId = created.resource.id;

  const ownerOnly = await resourceService.createLinkResource(
    OWNER,
    { title: "Owner draft", url: "https://docs.example.test/draft", visibility: "owner_only" },
    db,
  );
  assert.equal(ownerOnly.ok, true);

  const attached = await resourceService.attachResource(
    OWNER,
    resourceId,
    { scope_type: "channel", scope_id: "55" },
    db,
  );
  assert.equal(attached.ok, true);
  await resourceService.attachResource(
    OWNER,
    ownerOnly.resource.id,
    { scope_type: "channel", scope_id: "55" },
    db,
  );

  const memberShelf = await resourceService.listScopeResources(MEMBER, "channel", "55", db);
  assert.equal(memberShelf.ok, true);
  assert.deepEqual(memberShelf.items.map((entry) => entry.resource.title), ["House rules"]);

  const report = await moderationService.createReport({
    verseId: 100,
    reporterUserId: 11,
    reporterRole: "member",
    body: {
      target_type: "resource",
      message_id: resourceId,
      reason: "spam",
      context: {
        link_id: attached.link.id,
        scope_type: "channel",
        scope_id: "55",
        channel_id: 55,
        channel_slug: "general",
        surface: "channel_resource_shelf",
      },
    },
    db,
    auditRecorder: async () => ({ recorded: true }),
  });
  assert.equal(report.ok, true);
  assert.equal(report.snapshot.resource_id, resourceId);
  assert.equal(report.snapshot.reported_from.surface, "channel_resource_shelf");
  assert.equal(/signed|private|secure/i.test(JSON.stringify(report.snapshot)), false);

  const listedReports = await moderationService.listReports({ verseId: 100, status: "open", db });
  assert.equal(listedReports.reports[0].resource_snapshot.title, "House rules");

  const removed = await moderationService.patchReport({
    verseId: 100,
    reportId: report.report.id,
    actorUserId: MOD.userId,
    isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" },
    db,
    auditRecorder: async () => ({ recorded: true }),
  });
  assert.equal(removed.ok, true);
  assert.equal(removed.resourceModeration.newModerationStatus, "removed");

  const afterRemove = await resourceService.listScopeResources(MEMBER, "channel", "55", db);
  assert.deepEqual(afterRemove.items.map((entry) => entry.resource.id), []);

  const restored = await moderationService.patchReport({
    verseId: 100,
    reportId: report.report.id,
    actorUserId: MOD.userId,
    isOwner: false,
    body: { resolution_action: "restore_target" },
    db,
    auditRecorder: async () => ({ recorded: true }),
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.resourceModeration.newModerationStatus, "clean");

  const afterRestore = await resourceService.listScopeResources(MEMBER, "channel", "55", db);
  assert.deepEqual(afterRestore.items.map((entry) => entry.resource.title), ["House rules"]);

  const cleanup = await resourceService.removeResourceLinksForScope({
    verseId: 100,
    scopeType: "channel",
    scopeId: "55",
    actor: { userId: 10 },
    reason: "channel_deleted",
    db,
  });
  assert.equal(cleanup.ok, true);
  assert.equal(cleanup.removed, 2);
  assert.equal(db._tables.verse_resource_links.length, 0);
  assert.equal(db._tables.verse_resources.some((row) => row.id === resourceId), true);
});

if (failures.length) {
  process.stderr.write(`\nVerse Resources R5 end-to-end contract FAILED (${failures.length} failed, ${passed} passed)\n`);
  for (const failure of failures) process.stderr.write(`  - ${failure}\n`);
  process.exit(1);
}

process.stdout.write(`Verse Resources R5 end-to-end contract passed (${passed} passed)\n`);

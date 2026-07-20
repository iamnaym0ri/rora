// VERSE RESOURCES — R3 Channel Delete Cleanup Contract Test
// ----------------------------------------------------------------------------
// Proves the R3 channel-delete cleanup wiring (brief §8 / §11.1):
//   1. Behaviour: removeResourceLinksForScope (the helper the channel-delete
//      path calls) removes ONLY the deleted channel's links, preserves the
//      verse_resources rows, leaves other channel + verse links untouched,
//      is idempotent, and is non-fatal when the resource tables are absent.
//   2. Wiring: archiveVerseChannelHandler (DELETE /verses/:id/channels/:channelId)
//      actually invokes removeResourceLinksForScope with channel scope as a
//      NON-FATAL side effect, BEFORE recording the channel-archived audit
//      event. A pure behaviour test cannot catch the wiring being removed, so
//      we also assert the call site exists in verseService source (the
//      verification-gap lesson: no-DB contracts let wrong-wiring bugs ship).
//
// Strategy: same injectable-db seam + in-memory fake supabase client used by
// verseResourcesContract.mjs. No live Postgres, no network. The full handler
// is not invoked end-to-end (it needs requireVerseOwner + the whole verseModel
// + req/res); instead we exercise the exact service call the handler makes and
// statically assert the handler makes it. Limitation called out in the report.

// Fake env so importing ../shared/db.js does not throw at module load.
process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const service = await import("../verseArch/resources/verseResourceService.js");

// Keep the run deterministic + network-free: override the audit + recipe-
// instance seams so emitResourceEvent never tries to reach the fake supabase
// host. Non-fatality of audit failure is already proven by the R1 contract.
service.__deps.recordAudit = async () => {};
service.__deps.resolveRecipeInstance = async () => null;

const __dirname = dirname(fileURLToPath(import.meta.url));

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

async function assertAsync(label, fn) {
  try {
    assert(label, await fn());
  } catch (err) {
    failed += 1;
    failures.push(`✗ ${label} — threw: ${err?.message || err}`);
  }
}

// ─── In-memory fake supabase client (chainable; mirrors R1 contract) ─────────
function makeMemoryDb(seed = {}) {
  const tables = {};
  for (const [k, v] of Object.entries(seed)) tables[k] = v.map((r) => ({ ...r }));
  const ensure = (t) => (tables[t] ||= []);
  let counter = 0;

  class Query {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this._action = "select";
      this._payload = null;
      this._head = false;
      this._order = [];
      this._limit = null;
    }
    select(_cols, opts) { if (opts && opts.head) this._head = true; return this; }
    insert(rows) { this._action = "insert"; this._payload = Array.isArray(rows) ? rows : [rows]; return this; }
    update(patch) { this._action = "update"; this._payload = patch; return this; }
    delete() { this._action = "delete"; return this; }
    eq(col, val) { this.filters.push({ type: "eq", col, val }); return this; }
    in(col, vals) { this.filters.push({ type: "in", col, vals }); return this; }
    is(col, val) { this.filters.push({ type: "is", col, val }); return this; }
    or() { return this; }
    ilike() { return this; }
    order(col, opts) { this._order.push({ col, asc: !opts || opts.ascending !== false }); return this; }
    limit(n) { this._limit = n; return this; }

    _match(row) {
      for (const f of this.filters) {
        if (f.type === "eq") { if (String(row[f.col]) !== String(f.val)) return false; }
        else if (f.type === "in") { if (!f.vals.map(String).includes(String(row[f.col]))) return false; }
        else if (f.type === "is") { if (f.val === null && row[f.col] != null) return false; }
      }
      return true;
    }
    _run() {
      const t = ensure(this.table);
      if (this._action === "insert") {
        const nowIso = new Date().toISOString();
        const inserted = this._payload.map((r) => ({
          created_at: nowIso, updated_at: nowIso, metadata: {}, ...r,
          id: r.id || `${this.table}-${++counter}`,
        }));
        t.push(...inserted.map((r) => ({ ...r })));
        return { rows: inserted };
      }
      let matched = t.filter((r) => this._match(r));
      if (this._action === "update") {
        for (const r of matched) Object.assign(r, this._payload);
        return { rows: matched.map((r) => ({ ...r })) };
      }
      if (this._action === "delete") {
        const ids = new Set(matched.map((r) => r.id));
        tables[this.table] = t.filter((r) => !ids.has(r.id));
        return { rows: matched.map((r) => ({ ...r })) };
      }
      for (const o of [...this._order].reverse()) {
        matched.sort((a, b) => {
          const av = a[o.col], bv = b[o.col];
          if (av === bv) return 0;
          const cmp = av > bv ? 1 : -1;
          return o.asc ? cmp : -cmp;
        });
      }
      if (this._limit != null) matched = matched.slice(0, this._limit);
      return { rows: matched.map((r) => ({ ...r })), count: matched.length };
    }
    maybeSingle() { const { rows } = this._run(); return Promise.resolve({ data: rows[0] ?? null, error: null }); }
    single() {
      const { rows } = this._run();
      if (!rows[0]) return Promise.resolve({ data: null, error: { code: "PGRST116", message: "no rows" } });
      return Promise.resolve({ data: rows[0], error: null });
    }
    then(resolve, reject) {
      const { rows, count } = this._run();
      const result = this._head ? { data: null, error: null, count: count ?? rows.length } : { data: rows, error: null, count };
      return Promise.resolve(result).then(resolve, reject);
    }
  }
  return { from: (t) => new Query(t), _tables: tables };
}

const OWNER = { verseId: 100, userId: 10 };

function seedWorld() {
  return makeMemoryDb({
    verses: [{ verse_id: 100, slug: "alpha", visibility: "private", owner_user_id: 10 }],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
    ],
    verse_chat_rooms: [{ id: 50, verse_id: 100, status: "active" }],
    verse_chat_channels: [55, 777, 778, 779, 780].map((id) => ({
      id,
      room_id: 50,
      verse_id: 100,
      status: "active",
    })),
    verse_resources: [],
    verse_resource_links: [],
  });
}

// The exact call the channel-delete handler performs.
function cleanupAsHandlerWould(verseId, channelId, db) {
  return service.removeResourceLinksForScope({
    verseId,
    scopeType: "channel",
    scopeId: String(channelId),
    actor: { userId: 10 },
    reason: "channel_deleted",
    db,
  });
}

// ════════════════════════════════════════════════════════════════════════════
// §1 — Behaviour: channel delete removes channel links, preserves resources
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[delete] removes the deleted channel's links + preserves resource rows", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "deck", url: "https://x.test" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "777" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "777" }, db);
  const beforeLinks = db._tables.verse_resource_links.length;

  const cleanup = await cleanupAsHandlerWould(100, 777, db);

  const afterLinks = db._tables.verse_resource_links.filter((l) => String(l.scope_id) === "777").length;
  const resourceStillThere = db._tables.verse_resources.some((r) => r.id === created.resource.id && r.status === "active");
  return beforeLinks === 1 && cleanup.ok && cleanup.removed === 1 && afterLinks === 0 && resourceStillThere;
});

await assertAsync("[delete] only the deleted channel is cleaned; other channel + verse links remain", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "deck", url: "https://x.test" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "778" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "779" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "verse" }, db);

  await cleanupAsHandlerWould(100, "778", db);

  const remaining = db._tables.verse_resource_links.map((l) => l.scope_id ?? "verse").sort();
  return remaining.join(",") === "779,verse";
});

await assertAsync("[delete] cleanup is idempotent (re-archiving an already-clean channel removes 0)", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "deck", url: "https://x.test" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "780" }, db);
  const first = await cleanupAsHandlerWould(100, "780", db);
  const second = await cleanupAsHandlerWould(100, "780", db);
  return first.removed === 1 && second.ok === true && second.removed === 0;
});

await assertAsync("[delete] a second resource pinned to the same channel is also unlinked, both rows preserved", async () => {
  const db = seedWorld();
  const a = await service.createLinkResource(OWNER, { title: "a", url: "https://a.test" }, db);
  const b = await service.createTextResource(OWNER, { title: "b", description: "body text here" }, db);
  await service.attachResource(OWNER, a.resource.id, { scope_type: "channel", scope_id: "55", pinned: true }, db);
  await service.attachResource(OWNER, b.resource.id, { scope_type: "channel", scope_id: "55" }, db);

  const cleanup = await cleanupAsHandlerWould(100, "55", db);

  const linksLeft = db._tables.verse_resource_links.filter((l) => String(l.scope_id) === "55").length;
  const rowsLeft = db._tables.verse_resources.length;
  return cleanup.removed === 2 && linksLeft === 0 && rowsLeft === 2;
});

await assertAsync("[delete] cross-verse safety — cleanup never touches another verse's channel link", async () => {
  const db = makeMemoryDb({
    verses: [
      { verse_id: 100, slug: "alpha", visibility: "private", owner_user_id: 10 },
      { verse_id: 200, slug: "beta", visibility: "private", owner_user_id: 20 },
    ],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
      { id: 2, verse_id: 200, user_id: 20, role: "owner", subaccount_id: 2000, status: "active" },
    ],
    verse_resources: [],
    // Two different verses each have a channel link whose scope_id collides ("9").
    verse_resource_links: [
      { id: "lk-a", verse_id: 100, resource_id: "r-a", scope_type: "channel", scope_id: "9" },
      { id: "lk-b", verse_id: 200, resource_id: "r-b", scope_type: "channel", scope_id: "9" },
    ],
  });
  await service.removeResourceLinksForScope({ verseId: 100, scopeType: "channel", scopeId: "9", db });
  const left = db._tables.verse_resource_links.map((l) => l.id).sort();
  return left.join(",") === "lk-b"; // only verse 100's link removed
});

await assertAsync("[delete] non-fatal when resource tables are absent (returns ok, removed 0)", async () => {
  // A db whose link table throws the missing-table error code on delete.
  const db = {
    from() {
      return {
        delete() { return this; },
        eq() { return this; },
        is() { return this; },
        select() { return Promise.resolve({ data: null, error: { code: "42P01", message: "verse_resource_links does not exist" } }); },
      };
    },
  };
  const cleanup = await service.removeResourceLinksForScope({ verseId: 100, scopeType: "channel", scopeId: "1", db });
  return cleanup.ok === true && cleanup.removed === 0 && cleanup.tablesAbsent === true;
});

// ════════════════════════════════════════════════════════════════════════════
// §2 — Wiring: the channel-delete handler actually calls the cleanup helper
// ════════════════════════════════════════════════════════════════════════════
{
  const source = readFileSync(resolve(__dirname, "../verseArch/verseService.js"), "utf8");

  assert("[wiring] verseService imports removeResourceLinksForScope from the resource service",
    /import\s*\{[^}]*removeResourceLinksForScope[^}]*\}\s*from\s*["']\.\/resources\/verseResourceService\.js["']/.test(source));

  // Isolate the archiveVerseChannelHandler body so the assertion can't be
  // satisfied by an unrelated call elsewhere in this large module.
  const start = source.indexOf("export async function archiveVerseChannelHandler");
  const after = source.indexOf("\nexport async function ", start + 1);
  const body = start >= 0 ? source.slice(start, after > start ? after : undefined) : "";

  assert("[wiring] archiveVerseChannelHandler calls removeResourceLinksForScope", body.includes("removeResourceLinksForScope("));
  assert("[wiring] cleanup uses channel scope", /scopeType:\s*["']channel["']/.test(body));
  assert("[wiring] cleanup passes the channel id as scopeId", /scopeId:\s*String\(channelId\)/.test(body));
  assert("[wiring] cleanup reason is channel_deleted", /reason:\s*["']channel_deleted["']/.test(body));
  assert("[wiring] cleanup is wrapped in try/catch (non-fatal)", /try\s*\{[\s\S]*removeResourceLinksForScope\([\s\S]*\}\s*catch/.test(body));
}

// ─── Report ──────────────────────────────────────────────────────────────────
const total = passed + failed;
console.log(`Verse Resources R3 channel-delete cleanup contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}

/**
 * Invite links — LIVE database proof of the list, the redaction and the
 * id-keyed revoke.
 *
 * The list endpoint's whole reason to exist is that an owner could not see
 * what there was to revoke. What makes it SAFE is that it never carries a
 * token, and that is not a property an in-memory contract can check: the
 * redaction happens on rows read out of Postgres, and a `select("*")` slipped
 * into the model would reintroduce it invisibly.
 *
 * Everything it writes, it deletes.
 *
 * Run: node tests/verseInviteLinks.pgproof.mjs
 */
import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import dns from "node:dns";

// WSL: undici resolves IPv6 first and burns ~13.7s per call. Must run before
// shared/db.js binds globalThis.fetch.
const realLookup = dns.lookup;
dns.lookup = (hostname, options, callback) => {
  if (typeof options === "function") return realLookup(hostname, { family: 4 }, options);
  return realLookup(hostname, { ...(options || {}), family: 4 }, callback);
};

import { supabase } from "../shared/db.js";
import * as verseService from "../verseArch/verseService.js";
import * as verseModel from "../verseArch/verseModel.js";

const results = [];
const createdInviteIds = new Set();

async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (err) { results.push({ name, ok: false, message: err.message }); }
}

async function cleanup() {
  if (createdInviteIds.size === 0) return;
  await supabase.from("verse_invites").delete().in("id", [...createdInviteIds]);
}

async function call(handler, { userId, params = {}, body = {}, query = {} }) {
  let status = 200;
  let payload = null;
  const res = {
    status(code) { status = code; return this; },
    json(value) { payload = value; return this; },
  };
  await handler({ user: { id: userId }, params, body, query, headers: {}, protocol: "https", get: () => "rora.test" }, res);
  return { status, body: payload };
}

async function seedInvite(verseId, createdBy, overrides = {}) {
  const row = await verseModel.insertVerseInvite({
    verse_id: verseId,
    created_by: createdBy,
    token: crypto.randomBytes(32).toString("base64url"),
    expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    max_uses: null,
    use_count: 0,
    ...overrides,
  });
  createdInviteIds.add(row.id);
  return row;
}

// A real owned Verse, and a real non-member. Read-only on both.
const { data: verses, error: verseError } = await supabase
  .from("verses").select("verse_id, owner_user_id, slug, visibility, status")
  .not("owner_user_id", "is", null).limit(20);
if (verseError) {
  console.error(`  ABORTED — could not reach the database: ${verseError.message}`);
  process.exit(2);
}
assert.ok(verses?.length, "need an owned Verse");
const verse = verses[0];
const ownerId = Number(verse.owner_user_id);

const { data: users } = await supabase.from("rora").select("id").order("id").limit(20);
const { data: members } = await supabase
  .from("verse_memberships").select("user_id").eq("verse_id", verse.verse_id);
const seated = new Set([...(members || []).map((m) => Number(m.user_id)), ownerId]);
const outsider = (users || []).map((u) => Number(u.id)).find((id) => !seated.has(id));
assert.ok(outsider, "need an account that is not in this Verse");

// ── 1. Authority ────────────────────────────────────────────────────

await check("a non-member cannot list a Verse's invites", async () => {
  const res = await call(verseService.listVerseInvites, {
    userId: outsider, params: { id: String(verse.verse_id) },
  });
  assert.equal(res.status, 403);
  assert.ok(!res.body.invites, "a refused list must not leak rows");
});

await check("the owner can list them", async () => {
  await seedInvite(verse.verse_id, ownerId);
  const res = await call(verseService.listVerseInvites, {
    userId: ownerId, params: { id: String(verse.verse_id) },
  });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.invites));
  assert.ok(res.body.invites.length >= 1);
});

// ── 2. Redaction — the property that makes the list safe ────────────

await check("NO row carries a token, under any key", async () => {
  const seeded = await seedInvite(verse.verse_id, ownerId);
  const res = await call(verseService.listVerseInvites, {
    userId: ownerId, params: { id: String(verse.verse_id) },
  });
  const serialized = JSON.stringify(res.body);
  assert.ok(
    !serialized.includes(seeded.token),
    "a live join token reached the list payload — the redaction is not holding"
  );
  const row = res.body.invites.find((r) => Number(r.id) === Number(seeded.id));
  assert.ok(row, "the seeded invite is missing from the list");
  assert.equal(row.token, undefined, "there must be no `token` key at all");
  assert.equal(row.token_tail, seeded.token.slice(-6), "the tail is what makes a link recognisable");
  assert.equal(row.token_tail.length, 6);
});

// ── 3. Status normalization ─────────────────────────────────────────

await check("active, expired, revoked and exhausted are told apart", async () => {
  const active = await seedInvite(verse.verse_id, ownerId);
  const expired = await seedInvite(verse.verse_id, ownerId, {
    expires_at: new Date(Date.now() - 86400000).toISOString(),
  });
  const exhausted = await seedInvite(verse.verse_id, ownerId, { max_uses: 2, use_count: 2 });
  const revoked = await seedInvite(verse.verse_id, ownerId, {
    revoked_at: new Date().toISOString(),
  });

  const res = await call(verseService.listVerseInvites, {
    userId: ownerId, params: { id: String(verse.verse_id) },
  });
  const byId = new Map(res.body.invites.map((r) => [Number(r.id), r]));
  assert.equal(byId.get(Number(active.id)).status, "active");
  assert.equal(byId.get(Number(expired.id)).status, "expired");
  assert.equal(byId.get(Number(exhausted.id)).status, "exhausted");
  assert.equal(byId.get(Number(revoked.id)).status, "revoked");
});

await check("only a link that can still let someone in is revocable", async () => {
  const res = await call(verseService.listVerseInvites, {
    userId: ownerId, params: { id: String(verse.verse_id) },
  });
  for (const row of res.body.invites) {
    const expected = row.status === "active" || row.status === "exhausted";
    assert.equal(row.revocable, expected, `${row.status} reported revocable=${row.revocable}`);
  }
});

// ── 4. The id-keyed revoke ──────────────────────────────────────────

await check("revoking by id revokes exactly that invite", async () => {
  const a = await seedInvite(verse.verse_id, ownerId);
  const b = await seedInvite(verse.verse_id, ownerId);

  const res = await call(verseService.revokeVerseInviteById, {
    userId: ownerId, params: { id: String(verse.verse_id), inviteId: String(a.id) },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.revoked, true);

  assert.ok((await verseModel.fetchInviteById(a.id)).revoked_at, "the target was not revoked");
  assert.equal((await verseModel.fetchInviteById(b.id)).revoked_at, null, "a neighbour was revoked too");
});

await check("revoking by id is idempotent", async () => {
  const invite = await seedInvite(verse.verse_id, ownerId);
  const first = await call(verseService.revokeVerseInviteById, {
    userId: ownerId, params: { id: String(verse.verse_id), inviteId: String(invite.id) },
  });
  const second = await call(verseService.revokeVerseInviteById, {
    userId: ownerId, params: { id: String(verse.verse_id), inviteId: String(invite.id) },
  });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(second.body.revoked, true);
});

await check("an id belonging to ANOTHER Verse is refused, not revoked", async () => {
  const other = verses.find((v) => Number(v.verse_id) !== Number(verse.verse_id)
    && Number(v.owner_user_id) === ownerId);
  if (!other) return; // this account owns only one Verse; nothing to prove here
  const foreign = await seedInvite(other.verse_id, ownerId);

  const res = await call(verseService.revokeVerseInviteById, {
    userId: ownerId, params: { id: String(verse.verse_id), inviteId: String(foreign.id) },
  });
  assert.equal(res.status, 404, "an id from another Verse must not resolve here");
  assert.equal((await verseModel.fetchInviteById(foreign.id)).revoked_at, null);
});

await check("a non-member cannot revoke by id", async () => {
  const invite = await seedInvite(verse.verse_id, ownerId);
  const res = await call(verseService.revokeVerseInviteById, {
    userId: outsider, params: { id: String(verse.verse_id), inviteId: String(invite.id) },
  });
  assert.equal(res.status, 403);
  assert.equal((await verseModel.fetchInviteById(invite.id)).revoked_at, null);
});

// ── 5. The per-actor ceiling ────────────────────────────────────────

await check("the per-actor count is scoped to ONE person in ONE Verse", async () => {
  const before = await verseModel.countRecentInvitesByActor(verse.verse_id, ownerId);
  await seedInvite(verse.verse_id, ownerId);
  const after = await verseModel.countRecentInvitesByActor(verse.verse_id, ownerId);
  assert.equal(after, before + 1);

  const other = await verseModel.countRecentInvitesByActor(verse.verse_id, outsider);
  assert.equal(other, 0, "another person's budget must be untouched by mine");
});

await check("a revoked invite stops counting against the ceiling", async () => {
  const before = await verseModel.countRecentInvitesByActor(verse.verse_id, ownerId);
  const invite = await seedInvite(verse.verse_id, ownerId);
  assert.equal(await verseModel.countRecentInvitesByActor(verse.verse_id, ownerId), before + 1);
  await verseModel.revokeInvite(invite.id);
  assert.equal(
    await verseModel.countRecentInvitesByActor(verse.verse_id, ownerId), before,
    "revoking a mistake must give the budget back, or one typo costs an hour"
  );
});

await cleanup();

let failed = 0;
for (const r of results) {
  console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : `\n        ${r.message}`}`);
  if (!r.ok) failed += 1;
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);

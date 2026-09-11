/**
 * Who may manage invites — LIVE database proof of the widened capability.
 *
 * `verse.access.manage` stopped being owner-exclusive on 2026-08-27. The
 * dangerous half of that change is not "a mod can now invite" — it is
 * everything that must NOT have widened with it. A plain member, an inactive
 * mod, a withdrawn role spelling and a non-member all still have to be
 * refused, and they are refused by the SAME resolver, so a mistake there is
 * one mistake across create, list and revoke at once.
 *
 * Membership rows are created and removed by this proof.
 *
 * Run: node tests/verseInviteRoleAuthority.pgproof.mjs
 */
import "dotenv/config";
import assert from "node:assert/strict";
import dns from "node:dns";

const realLookup = dns.lookup;
dns.lookup = (hostname, options, callback) => {
  if (typeof options === "function") return realLookup(hostname, { family: 4 }, options);
  return realLookup(hostname, { ...(options || {}), family: 4 }, callback);
};

import { supabase } from "../shared/db.js";
import * as verseService from "../verseArch/verseService.js";
import * as A from "../verseArch/authority/verseAuthority.js";

const results = [];
const createdMembershipIds = new Set();
const createdInviteIds = new Set();

async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (err) { results.push({ name, ok: false, message: err.message }); }
}

async function cleanup() {
  if (createdMembershipIds.size) {
    await supabase.from("verse_memberships").delete().in("id", [...createdMembershipIds]);
  }
  if (createdInviteIds.size) {
    await supabase.from("verse_invites").delete().in("id", [...createdInviteIds]);
  }
}

async function call(handler, { userId, params = {}, body = {} }) {
  let status = 200;
  let payload = null;
  const res = {
    status(code) { status = code; return this; },
    json(value) { payload = value; return this; },
  };
  await handler({ user: { id: userId }, params, body, query: {}, headers: {}, protocol: "https", get: () => "rora.test" }, res);
  return { status, body: payload };
}

const { data: verses, error: verseError } = await supabase
  .from("verses").select("verse_id, owner_user_id, slug").not("owner_user_id", "is", null).limit(20);
if (verseError) {
  console.error(`  ABORTED — could not reach the database: ${verseError.message}`);
  process.exit(2);
}
const { data: users } = await supabase.from("rora").select("id").order("id").limit(20);
const allIds = (users || []).map((u) => Number(u.id));

// A Verse with room for two synthetic seats.
let verse = null;
let seatA = null;
let seatB = null;
for (const candidate of verses || []) {
  const { data: seats } = await supabase
    .from("verse_memberships").select("user_id").eq("verse_id", candidate.verse_id);
  const taken = new Set([...(seats || []).map((s) => Number(s.user_id)), Number(candidate.owner_user_id)]);
  const free = allIds.filter((id) => !taken.has(id));
  if (free.length >= 2) { verse = candidate; [seatA, seatB] = free; break; }
}
assert.ok(verse, "need a Verse with two unseated accounts");
const ownerId = Number(verse.owner_user_id);

async function seat(userId, role, status = "active") {
  const { data, error } = await supabase
    .from("verse_memberships")
    .insert({ verse_id: verse.verse_id, user_id: userId, role, status })
    .select("id").single();
  if (error) throw error;
  createdMembershipIds.add(data.id);
  return data.id;
}

async function unseat(userId) {
  const { data } = await supabase
    .from("verse_memberships").delete()
    .eq("verse_id", verse.verse_id).eq("user_id", userId).select("id");
  for (const row of data || []) createdMembershipIds.delete(row.id);
}

const canCreate = async (userId) => call(verseService.createVerseInvite, {
  userId, params: { id: String(verse.verse_id) }, body: { expires_in_days: 7 },
});

// ── 1. The model says what changed, and what did not ────────────────

await check("verse.access.manage is no longer owner-exclusive", () => {
  assert.equal(A.CAPABILITY_DESCRIPTORS[A.VERSE_CAPABILITY.ACCESS_MANAGE].ownerExclusive, false);
  assert.ok(A.GRANTABLE_CAPABILITIES.includes(A.VERSE_CAPABILITY.ACCESS_MANAGE),
    "an owner must now be able to build a custom role that invites");
});

await check("the powers that must NOT have widened with it are still owner-exclusive", () => {
  for (const key of [
    A.VERSE_CAPABILITY.MEMBERS_BAN,
    A.VERSE_CAPABILITY.MEMBERS_ASSIGN_ROLE,
    A.VERSE_CAPABILITY.SETTINGS_MANAGE,
    A.VERSE_CAPABILITY.ROOMS_MANAGE,
    A.VERSE_CAPABILITY.DESIGN_MANAGE,
    A.VERSE_CAPABILITY.SERVICES_MANAGE,
    A.VERSE_CAPABILITY.CONTENT_PUBLISH,
  ]) {
    assert.equal(A.CAPABILITY_DESCRIPTORS[key].ownerExclusive, true, `${key} widened by accident`);
    assert.ok(!A.BUILT_IN_ROLE_BUNDLES.mod.includes(key), `mod picked up ${key}`);
  }
});

await check("a custom role may now be built from it, and is refused the rest", () => {
  const ok = A.normalizeCustomRoles([
    { id: "greeter", label: "Greeter", capabilities: [A.VERSE_CAPABILITY.ACCESS_MANAGE] },
  ]);
  assert.equal(ok.roles.length, 1, "a bundle naming access.manage was still rejected");
  assert.deepEqual(ok.roles[0].capabilities, [A.VERSE_CAPABILITY.ACCESS_MANAGE]);

  const bad = A.normalizeCustomRoles([
    { id: "greeter", label: "Greeter", capabilities: [A.VERSE_CAPABILITY.MEMBERS_BAN] },
  ]);
  assert.equal(bad.roles.length, 0);
  assert.equal(bad.rejected[0].reason, A.CUSTOM_ROLE_REJECTION.OWNER_EXCLUSIVE);
});

// ── 2. The live routes agree with the model ─────────────────────────

await check("the owner can still create an invite", async () => {
  const res = await canCreate(ownerId);
  assert.equal(res.status, 201, res.body?.error || "");
  const { data } = await supabase.from("verse_invites").select("id").eq("token", res.body.token);
  for (const row of data || []) createdInviteIds.add(row.id);
});

await check("an ACTIVE MOD can now create, list and revoke", async () => {
  await seat(seatA, "mod");

  const created = await canCreate(seatA);
  assert.equal(created.status, 201, created.body?.error || "a mod was refused the mint");
  const { data } = await supabase.from("verse_invites").select("id").eq("token", created.body.token);
  const inviteId = data?.[0]?.id;
  createdInviteIds.add(inviteId);

  const listed = await call(verseService.listVerseInvites, {
    userId: seatA, params: { id: String(verse.verse_id) },
  });
  assert.equal(listed.status, 200, "a mod was refused the list");

  const revoked = await call(verseService.revokeVerseInviteById, {
    userId: seatA, params: { id: String(verse.verse_id), inviteId: String(inviteId) },
  });
  assert.equal(revoked.status, 200, "a mod was refused the revoke");
});

await check("a plain MEMBER is still refused all three", async () => {
  await unseat(seatB);
  await seat(seatB, "member");

  assert.equal((await canCreate(seatB)).status, 403, "a member minted an invite");
  assert.equal(
    (await call(verseService.listVerseInvites, { userId: seatB, params: { id: String(verse.verse_id) } })).status,
    403, "a member listed the invites"
  );
  const anyInvite = [...createdInviteIds][0];
  assert.equal(
    (await call(verseService.revokeVerseInviteById, {
      userId: seatB, params: { id: String(verse.verse_id), inviteId: String(anyInvite) },
    })).status,
    403, "a member revoked an invite"
  );
});

await check("an INACTIVE mod is refused — standing is not a role string", async () => {
  await unseat(seatB);
  await seat(seatB, "mod", "left");
  assert.equal((await canCreate(seatB)).status, 403,
    "a mod whose membership is not active kept the capability");
});

await check("a withdrawn spelling grants nothing, however it is stored", async () => {
  await unseat(seatB);
  await seat(seatB, "admin");
  assert.equal((await canCreate(seatB)).status, 403,
    "`admin` was resurrected as an invite-capable role");
});

await check("a non-member is refused, and told nothing about the Verse", async () => {
  await unseat(seatB);
  const res = await canCreate(seatB);
  assert.equal(res.status, 403);
  assert.ok(!/owner/i.test(String(res.body?.error || "")),
    "the refusal should not describe who CAN do it");
});

// ── 3. The per-actor ceiling is what makes the widening safe ────────

await check("each inviter gets their own budget, so one cannot exhaust the Verse", async () => {
  const { countRecentInvitesByActor } = await import("../verseArch/verseModel.js");
  const ownerCount = await countRecentInvitesByActor(verse.verse_id, ownerId);
  const modCount = await countRecentInvitesByActor(verse.verse_id, seatA);
  assert.ok(ownerCount >= 1, "the owner's own mints should be counted against the owner");
  assert.notEqual(ownerCount + modCount, ownerCount * 2,
    "the two budgets must be independent counters, not one shared number");
});

await cleanup();

let failed = 0;
for (const r of results) {
  console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : `\n        ${r.message}`}`);
  if (!r.ok) failed += 1;
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);

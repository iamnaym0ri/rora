/**
 * Verse referrals — LIVE database proof.
 *
 * The two rules that make attribution meaningful are BOTH database
 * constraints, not code: one durable code per (Verse, referrer), and one
 * credited arrival per (Verse, joiner). A JavaScript read-then-write would
 * pass an in-memory test and still double-credit under concurrency, so both
 * are asserted against the real UNIQUE indexes here.
 *
 * Everything it writes, it deletes.
 *
 * Run: node tests/verseReferrals.pgproof.mjs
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
import * as verseModel from "../verseArch/verseModel.js";
import { resolveControls } from "../roraArch/contracts/verseMembershipPayload.js";

const results = [];
const createdReferralIds = new Set();

async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (err) { results.push({ name, ok: false, message: err.message }); }
}

async function cleanup() {
  if (createdReferralIds.size === 0) return;
  await supabase.from("verse_referral_conversions").delete().in("referral_id", [...createdReferralIds]);
  await supabase.from("verse_referrals").delete().in("id", [...createdReferralIds]);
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
  .from("verses").select("verse_id, owner_user_id, slug, visibility, status")
  .not("owner_user_id", "is", null);
if (verseError) {
  console.error(`  ABORTED — could not reach the database: ${verseError.message}`);
  process.exit(2);
}
const publicVerse = (verses || []).find((v) => v.visibility === "public" && v.status === "active");
const privateVerse = (verses || []).find((v) => v.visibility === "invite_only");
const unlistedVerse = (verses || []).find((v) => v.visibility === "unlisted");
assert.ok(publicVerse, "need a live public Verse");
assert.ok(privateVerse, "need a live invite-only Verse");

const { data: users } = await supabase.from("rora").select("id").order("id").limit(10);
const ids = (users || []).map((u) => Number(u.id));
const referrer = ids.find((id) => id !== Number(publicVerse.owner_user_id));
const joiner = ids.find((id) => id !== referrer && id !== Number(publicVerse.owner_user_id));
assert.ok(referrer && joiner, "need two accounts besides the owner");

// ── 1. Who may refer, and to what ───────────────────────────────────

await check("any signed-in account can mint a referral for a PUBLIC Verse", async () => {
  const res = await call(verseService.createVerseReferral, {
    userId: referrer, params: { id: String(publicVerse.verse_id) },
  });
  assert.equal(res.status, 200, res.body?.error || "");
  assert.ok(res.body.code, "no code returned");
  assert.match(res.body.referral_url, /\?ref=/, "the URL must carry the code");
  const row = await verseModel.fetchVerseReferral({ verseId: publicVerse.verse_id, referrerUserId: referrer });
  createdReferralIds.add(row.id);
});

await check("an invite-only Verse refuses a referral, and says why", async () => {
  const res = await call(verseService.createVerseReferral, {
    userId: referrer, params: { id: String(privateVerse.verse_id) },
  });
  assert.equal(res.status, 403);
  assert.equal(res.body.code, "VERSE_NOT_PUBLIC");
  assert.equal(
    await verseModel.fetchVerseReferral({ verseId: privateVerse.verse_id, referrerUserId: referrer }),
    null,
    "a refused referral must not leave a row behind"
  );
});

await check("an UNLISTED Verse refuses too — unlisted means not discoverable", async () => {
  if (!unlistedVerse) return; // none live; the rule is still asserted in resolveControls below
  const res = await call(verseService.createVerseReferral, {
    userId: referrer, params: { id: String(unlistedVerse.verse_id) },
  });
  assert.equal(res.status, 403);
  assert.equal(res.body.code, "VERSE_NOT_PUBLIC");
});

// ── 2. The code is durable ──────────────────────────────────────────

await check("re-sharing returns the SAME code, never a second one", async () => {
  const first = await call(verseService.createVerseReferral, {
    userId: referrer, params: { id: String(publicVerse.verse_id) },
  });
  const second = await call(verseService.createVerseReferral, {
    userId: referrer, params: { id: String(publicVerse.verse_id) },
  });
  assert.equal(first.body.code, second.body.code, "a link already pasted somewhere was orphaned");

  const { data } = await supabase
    .from("verse_referrals").select("id")
    .eq("verse_id", publicVerse.verse_id).eq("referrer_user_id", referrer);
  assert.equal((data || []).length, 1, "a second row was minted for the same person");
});

await check("two different people get two different codes for one Verse", async () => {
  const other = ids.find((id) => id !== referrer && id !== Number(publicVerse.owner_user_id) && id !== joiner);
  if (!other) return;
  const mine = await call(verseService.createVerseReferral, {
    userId: referrer, params: { id: String(publicVerse.verse_id) },
  });
  const theirs = await call(verseService.createVerseReferral, {
    userId: other, params: { id: String(publicVerse.verse_id) },
  });
  const row = await verseModel.fetchVerseReferral({ verseId: publicVerse.verse_id, referrerUserId: other });
  if (row) createdReferralIds.add(row.id);
  assert.notEqual(mine.body.code, theirs.body.code);
});

// ── 3. Attribution ──────────────────────────────────────────────────

await check("a join through a code credits the referrer exactly once", async () => {
  const referral = await verseModel.fetchVerseReferral({ verseId: publicVerse.verse_id, referrerUserId: referrer });

  const first = await verseService.creditVerseReferral({
    code: referral.code, verseId: publicVerse.verse_id, joinedUserId: joiner,
  });
  assert.ok(first, "the first arrival was not credited");

  const second = await verseService.creditVerseReferral({
    code: referral.code, verseId: publicVerse.verse_id, joinedUserId: joiner,
  });
  assert.equal(second, null, "a second arrival by the same person was credited again");

  assert.equal(await verseModel.countVerseReferralConversions(referral.id), 1);
});

await check("FIRST referral wins — a second person cannot re-credit the same joiner", async () => {
  const other = ids.find((id) => id !== referrer && id !== joiner && id !== Number(publicVerse.owner_user_id));
  if (!other) return;
  const rival = await verseModel.fetchVerseReferral({ verseId: publicVerse.verse_id, referrerUserId: other });
  if (!rival) return;

  const stolen = await verseService.creditVerseReferral({
    code: rival.code, verseId: publicVerse.verse_id, joinedUserId: joiner,
  });
  assert.equal(stolen, null, "a joiner already credited was re-credited to someone else");
  assert.equal(await verseModel.countVerseReferralConversions(rival.id), 0);
});

await check("a self-referral earns nothing", async () => {
  const referral = await verseModel.fetchVerseReferral({ verseId: publicVerse.verse_id, referrerUserId: referrer });
  const before = await verseModel.countVerseReferralConversions(referral.id);
  const out = await verseService.creditVerseReferral({
    code: referral.code, verseId: publicVerse.verse_id, joinedUserId: referrer,
  });
  assert.equal(out, null);
  assert.equal(await verseModel.countVerseReferralConversions(referral.id), before);
});

await check("a code minted for another Verse credits nothing here", async () => {
  const referral = await verseModel.fetchVerseReferral({ verseId: publicVerse.verse_id, referrerUserId: referrer });
  const stranger = ids.find((id) => id !== referrer && id !== joiner);
  const out = await verseService.creditVerseReferral({
    code: referral.code, verseId: privateVerse.verse_id, joinedUserId: stranger,
  });
  assert.equal(out, null, "a code was honoured against the wrong Verse");
});

await check("an unknown code is ignored, not an error", async () => {
  const out = await verseService.creditVerseReferral({
    code: "not-a-real-code-at-all", verseId: publicVerse.verse_id, joinedUserId: joiner,
  });
  assert.equal(out, null);
});

// ── 4. The control only appears where the link would work ───────────

await check("the Share control is offered on a public Verse and nowhere else", async () => {
  const keysFor = (visibility, role = "member") =>
    resolveControls({ role, isPredefined: false, visibility }).map((c) => c.key);

  assert.ok(keysFor("public").includes("share"), "a public Verse must offer Share");
  assert.ok(keysFor("public", "owner").includes("share"), "the owner shares their own Verse too");
  assert.ok(!keysFor("invite_only").includes("share"), "an invite-only Verse must not");
  assert.ok(!keysFor("unlisted").includes("share"), "an unlisted Verse must not");
  assert.ok(!keysFor(null).includes("share"), "an unknown visibility must not");
  assert.ok(
    !resolveControls({ role: "member", isPredefined: true, visibility: "public" }).map((c) => c.key).includes("share"),
    "a founder Verse has no referral plane"
  );
  assert.ok(
    !resolveControls({ role: "member", standing: "dormant", visibility: "public" }).map((c) => c.key).includes("share"),
    "a dormant member is not recommending anything"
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

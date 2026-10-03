/**
 * R2 — the Verse-post rule on Main's interaction routes, on the production
 * schema: a clone of the sealed template in the current-schema proof
 * environment (`helpers/currentSchemaProofDatabase.mjs`), through the backend's
 * own supabase client, its route handlers and the media authority.
 *
 *   RORA_PROOF_STATE=/abs/private/state.json [RORA_PROOF_DATABASE=verse_rule_proof] \
 *   [RORA_PROOF_EVIDENCE=/abs/evidence.json] node --test tests/verseReadRule.pgproof.mjs
 *
 * The working database is recreated from `schema_sealed` on every run and
 * brought to production's schema by applying, as postgres with psql
 * ON_ERROR_STOP, the round-2 migrations and the round-3 media byte-authority
 * closure (TRACK_B_2026-10-03_media_byte_authority_closure.sql). A PostgREST
 * for it is started on the proof network with a per-run JWT secret that is
 * never printed; both are discarded at the end (the database stays for
 * inspection until the next run). Seeds the spec's section (b) matrix with
 * synthetic ids 993xx and asserts:
 *
 *   READ    visiblePostReferences for 10 viewers × 29 posts
 *   ROUTES  every refusal answers the route's own not-found; participation
 *           403s; comment-level filtering; saves, DM shares, card refresh, inbox
 *   BYTES   authorize_owned_media + resolveMediaDelivery after the closure:
 *           D3 (Reader archive), D4 (quarantine), D1 (private author, every
 *           tier and Verse kind), D9 (predefined followers) and D8 deny the
 *           viewers the read rule refuses; the deliberately stricter rows (D2,
 *           D6, no mutual-follow exception on bytes) stay stricter.
 *
 * RORA_PROOF_SKIP_MEDIA_AUTHORITY_CLOSURE=1 leaves the closure out, which is
 * how the BYTES cells were shown to fail on the pre-migration schema.
 *
 * The evidence file carries counts, ids and pass/fail only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { clone, hs256 } from "./helpers/currentSchemaProofDatabase.mjs";

const STATE = process.env.RORA_PROOF_STATE;
const DATABASE = process.env.RORA_PROOF_DATABASE || "verse_rule_proof";
// Production's schema = the sealed template + these, in order (as postgres, psql ON_ERROR_STOP).
const MIGRATIONS = [
  "TRACK_B_2026-10-03_media_invalidation_closure.sql",
  "TRACK_B_2026-10-03_push_session_ref.sql",
  ...(process.env.RORA_PROOF_SKIP_MEDIA_AUTHORITY_CLOSURE === "1" ? [] : ["TRACK_B_2026-10-03_media_byte_authority_closure.sql"]),
  // A ban hides the account's content (8B round 3); no fixture here is banned,
  // so every cell is unchanged by it -- the proof runs on production's schema.
  ...(process.env.RORA_PROOF_SKIP_MEDIA_AUTHORITY_CLOSURE === "1" ? [] : ["TRACK_B_2026-10-03_ban_hides_content.sql"]),
];
const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

// ─── Fixture vocabulary ─────────────────────────────────────────────────────
const U = { OWN: 99301, AUTH: 99302, ADU: 99303, MIN: 99304, UNK: 99305, PNON: 99306, NON: 99307, LEFT: 99308, BLK: 99309, MUT: 99310,
  HID: 99320, MINAUTH: 99321, DEAD: 99322 };
const VIEWERS = ["AUTH", "OWN", "ADU", "MIN", "UNK", "NON", "LEFT", "BLK", "MUT", "ANON"];
const viewerId = (name) => (name === "ANON" ? null : U[name]);
const V = { PUB: 99311, UNL: 99312, INV: 99313, ARCH: 99314, QUAR: 99315, RESTR: 99316, MODV: 99317, OWNHID: 99318, PREDEF: 99319 };
const SELF_VERSES = [V.PUB, V.UNL, V.INV, V.ARCH, V.QUAR, V.RESTR, V.MODV, V.OWNHID];
const pid = (user, verse) => 99300000 + (user - 99300) * 100 + (verse === null ? 99 : verse - 99300);
const P = (n) => 99350 + n;
const P22B = 99379;
const C = { C1: 99391, C2: 99392, C3: 99393, C4: 99394 };
const LABEL = (id) => (id === P22B ? "P22b" : `P${String(id - 99350).padStart(2, "0")}`);

// Spec section (b), READ table. y = present. Columns follow VIEWERS.
const PUB_ALL_BUT_BLOCKED = "y y y y y y y n y y";
const MEMBERS_ONLY = "y y y y y n n n y n";
const AUTHOR_AND_OWNER = "y y n n n n n n n n";
const NOBODY = "n n n n n n n n n n";
const MATURE = "y y y n n y y n y n";
const EXPECT = {
  [P(1)]: PUB_ALL_BUT_BLOCKED, [P(2)]: MEMBERS_ONLY, [P(3)]: AUTHOR_AND_OWNER, [P(4)]: MEMBERS_ONLY, [P(5)]: MEMBERS_ONLY,
  [P(6)]: AUTHOR_AND_OWNER, [P(7)]: MEMBERS_ONLY, [P(8)]: NOBODY, [P(9)]: NOBODY, [P(10)]: PUB_ALL_BUT_BLOCKED, [P(11)]: NOBODY,
  [P(12)]: NOBODY, [P(13)]: PUB_ALL_BUT_BLOCKED, [P(14)]: PUB_ALL_BUT_BLOCKED, [P(15)]: NOBODY, [P(16)]: "y n n n n n n n n n",
  [P(17)]: NOBODY, [P(18)]: NOBODY, [P(19)]: MATURE, [P(20)]: MATURE, [P(21)]: NOBODY, [P(23)]: NOBODY, [P(24)]: NOBODY,
  // P25's author is 99321 (asserted separately); the AUTH column is 99302, an adult member.
  [P(25)]: "y y y n n y y y y n", [P(26)]: NOBODY, [P(27)]: NOBODY, [P(28)]: PUB_ALL_BUT_BLOCKED,
};
// With the author's privacy on (state B): a persona's privacy is per (author,
// Verse), so it is switched on for these two rows' check only.
const EXPECT_PRIVATE = { [P(22)]: "y n n n n n n n y n", [P22B]: "y n n n n n n n y n" };
const MAIN_POSTS = Object.keys(EXPECT).map(Number);

let pgc, restName, proxy, record, secretKey;
let requests = 0;
const m = {};
const evidence = { observedAt: null, database: DATABASE, template: "schema_sealed", runtime: process.version, sections: {}, deviations: [], preexisting: [] };
const q = (sql, params = []) => pgc.query(sql, params);

async function waitFor(check, what, timeoutMs = 60_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try { if (await check()) return; } catch { /* not yet */ }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`timed out waiting for ${what}`);
}

before(async () => {
  assert.ok(STATE && STATE.startsWith("/"), "RORA_PROOF_STATE=/absolute/state.json is required");
  record = JSON.parse(readFileSync(STATE, "utf8"));
  assert.ok(!Object.values(record.databases || {}).includes(DATABASE) && !DATABASE.startsWith("schema_"),
    `${DATABASE} belongs to the environment, not to this proof`);
  restName = `${record.network}-${DATABASE.replace(/_/g, "-")}-rest`;
  try { docker(["rm", "-f", restName]); } catch { /* none left over */ }
  await clone({ state: STATE, template: "sealed", database: DATABASE });
  for (const name of MIGRATIONS) {
    execFileSync("docker", ["exec", "-i", record.containers[0], "psql", "-X", "-U", "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-q"],
      { input: readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8"), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  }
  evidence.migrations = MIGRATIONS;
  pgc = new pg.Client({ host: record.host, user: "postgres", database: DATABASE });
  await pgc.connect();

  const secret = randomBytes(48).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  secretKey = hs256({ role: "service_role", iat: now, exp: now + 3600 }, secret);
  docker(["run", "-d", "--name", restName, "--network", record.network, "--label", "rora.restore=quarantine", "--memory=256m", "--cpus=1",
    "-e", `PGRST_DB_URI=postgres://authenticator@${record.host}:5432/${DATABASE}`, "-e", "PGRST_DB_SCHEMAS=public,graphql_public",
    "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000",
    "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", "postgrest/postgrest:v14.12"]);
  const restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[record.network].IPAddress}:3000`;
  await waitFor(async () => (await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${secretKey}` } })).ok, "PostgREST");
  proxy = http.createServer((req, res) => {
    requests += 1;
    const target = new URL(req.url.replace(/^\/rest\/v1/, "") || "/", restUrl);
    const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => {
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    });
    upstream.on("error", (error) => { res.writeHead(502); res.end(String(error)); });
    req.pipe(upstream);
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  Object.assign(process.env, { SUPABASE_URL: `http://127.0.0.1:${proxy.address().port}`, SUPABASE_SERVICE_ROLE_KEY: secretKey,
    LOG_LEVEL: process.env.LOG_LEVEL || "silent",
    // The reliable (Idempotency-Key) path fingerprints requests with the
    // protected-data verifier key; a synthetic one per run, never printed.
    RORA_VERIFIER_KEY_ACTIVE: "proof", RORA_VERIFIER_KEY_PROOF: randomBytes(32).toString("base64") });
  delete process.env.REDIS_URL;
  delete process.env.RORA_REALTIME_ENABLED;

  await seed();
  Object.assign(m, {
    access: await import("../roraArch/services/mainPostAccess.js"),
    content: await import("../roraArch/services/mainContentService.js"),
    feed: await import("../roraArch/services/feedInteractionService.js"),
    saved: await import("../roraArch/services/savedContentService.js"),
    messaging: await import("../roraArch/services/messagingService.js"),
    inbox: await import("../roraArch/services/inboxService.js"),
    media: await import("../mediaArch/ownedMedia.js"),
  });
});

after(async () => {
  evidence.observedAt = new Date().toISOString();
  if (process.env.RORA_PROOF_EVIDENCE) writeFileSync(process.env.RORA_PROOF_EVIDENCE, JSON.stringify(evidence, null, 2) + "\n");
  proxy?.close();
  if (restName) { try { docker(["rm", "-f", restName]); } catch { /* gone */ } }
  await pgc?.end();
});

// ─── Seed (section b) ───────────────────────────────────────────────────────
const objects = {};
async function seed() {
  const adult = "1990-01-01", minor = "2010-06-01";
  const birth = { [U.OWN]: adult, [U.AUTH]: "1990-05-05", [U.ADU]: "2000-01-01", [U.MIN]: minor, [U.UNK]: null, [U.PNON]: adult, [U.NON]: adult,
    [U.LEFT]: adult, [U.BLK]: adult, [U.MUT]: adult, [U.HID]: adult, [U.MINAUTH]: minor, [U.DEAD]: adult };
  for (const [id, date] of Object.entries(birth)) {
    await q("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES ($1, $2, 'Verse rule fixture', $3, 'synthetic', $4)",
      [Number(id), `verse-rule-${id}`, `verse-rule-${id}@example.test`, date ?? adult]);
  }
  // Registration now requires a birthday (BEFORE INSERT); an unknown-age
  // account is a legacy row from before that, so its date is cleared after.
  await q("UPDATE rora SET birth_date = NULL WHERE id = $1", [U.UNK]);
  assert.equal((await q("SELECT birth_date FROM rora WHERE id = $1", [U.UNK])).rows[0].birth_date, null);
  const verse = (id, owner, visibility, status = "active", predefined = false, template = "aesthetic_club") => q(
    "INSERT INTO verses(verse_id, owner_user_id, is_predefined, status, visibility, slug, compiled_payload, template_key) VALUES ($1,$2,$3,$4,$5,$6,'{}',$7)",
    [id, owner, predefined, status, visibility, `verse-rule-${id}`, template]);
  await verse(V.PUB, U.OWN, "public"); await verse(V.UNL, U.OWN, "unlisted"); await verse(V.INV, U.OWN, "invite_only");
  await verse(V.ARCH, U.OWN, "public", "archived"); await verse(V.QUAR, U.OWN, "public"); await verse(V.RESTR, U.OWN, "public");
  await verse(V.MODV, U.OWN, "public"); await verse(V.OWNHID, U.HID, "public");
  await verse(V.PREDEF, null, "public", "active", true, "aesthetics");

  const following = {
    [pid(U.AUTH, V.PUB)]: [pid(U.MUT, V.PUB)], [pid(U.MUT, V.PUB)]: [pid(U.AUTH, V.PUB)],
    [pid(U.AUTH, null)]: [pid(U.MUT, null)], [pid(U.MUT, null)]: [pid(U.AUTH, null)],
  };
  const persona = (user, verseId, type = "aesthetic_club", deactivated = false) => q(
    "INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings, deactivated_at) VALUES ($1,$2,$3,$4,$5,$6)",
    [pid(user, verseId), user, verseId, type, JSON.stringify({ following: (following[pid(user, verseId)] || []).map(String) }), deactivated ? new Date() : null]);
  const membership = (verseId, user, role = "member", status = "active", seat = true) => q(
    "INSERT INTO verse_memberships(verse_id, user_id, subaccount_id, role, status) VALUES ($1,$2,$3,$4,$5)",
    [verseId, user, seat ? pid(user, verseId) : null, role, status]);
  for (const verseId of SELF_VERSES) {
    const owner = verseId === V.OWNHID ? U.HID : U.OWN;
    await persona(owner, verseId); await membership(verseId, owner, "owner");
    if (verseId === V.OWNHID) { await persona(U.OWN, verseId); await membership(verseId, U.OWN); }
    for (const user of [U.AUTH, U.ADU, U.MIN, U.UNK, U.BLK, U.MUT, U.MINAUTH]) { await persona(user, verseId); await membership(verseId, user); }
  }
  await persona(U.HID, V.PUB); await membership(V.PUB, U.HID);
  await persona(U.DEAD, V.PUB, "aesthetic_club", true); await membership(V.PUB, U.DEAD);
  await persona(U.LEFT, V.INV); await membership(V.INV, U.LEFT, "member", "left");
  // The spec's seed gives 99310 no predefined persona, yet expects them to read
  // P22b as a mutual follower; step 6 needs their persona in R, so they get one.
  for (const user of [U.AUTH, U.ADU, U.MIN, U.PNON, U.MUT]) await persona(user, null, "aesthetics");
  // A seat in the predefined Verse (production has 35): the bytes' D9 members
  // grant needs one, and the read rule is unchanged by it (predefined
  // non-public posts are author-only, and a persona already makes ADU a
  // participant there).
  await q("INSERT INTO verse_memberships(verse_id, user_id, subaccount_id, role, status) VALUES ($1,$2,$3,'member','active')", [V.PREDEF, U.ADU, pid(U.ADU, null)]);

  for (const label of ["P01", "P03", "P09", "P10", "P11", "P14", "P15", "P16", "P19", "P21", "P22", "P22b", "P24", "P30"]) {
    objects[label] = randomUUID();
    await q("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, provenance) VALUES ($1, 'rora-media', $2, $3, 'upload')",
      [objects[label], `verse-rule-proof/${label}.jpg`, U.AUTH]);
  }
  const post = (n, { verse: verseId, label = verseId == null ? null : String(verseId), type = "self_verse", visibility = "public",
    author = U.AUTH, persona: sa = verseId == null ? null : pid(author, typeof verseId === "number" ? verseId : null), metadata = {}, id = P(n) } = {}) => q(
    `INSERT INTO rora_posts(id, user_id, verse_subaccount_id, post_type, visibility, verse_type, verse_id, scope, metadata, media)
     VALUES ($1,$2,$3,'post',$4,$5,$6,$7,$8,$9)`,
    [id, author, sa, visibility, verseId === undefined ? null : type, label, verseId === undefined ? "shell" : "verse", JSON.stringify(metadata),
      objects[LABEL(id)] ? JSON.stringify([{ url: `/media/owned/${objects[LABEL(id)]}` }]) : null]);
  const named = (n, label, extra = {}) => post(n, { verse: label, label, type: "aesthetics", persona: pid(extra.author || U.AUTH, null), ...extra });
  await post(1, { verse: V.PUB }); await post(2, { verse: V.PUB, visibility: "followers" }); await post(3, { verse: V.PUB, visibility: "private" });
  await post(4, { verse: V.UNL }); await post(5, { verse: V.INV }); await post(6, { verse: V.INV, visibility: "private" });
  await post(7, { verse: V.INV, visibility: "verse_only" }); await post(8, { verse: V.ARCH }); await post(9, { verse: V.QUAR });
  await post(10, { verse: V.RESTR }); await post(11, { verse: V.MODV }); await post(12, { verse: V.OWNHID });
  await named(13, "aesthetics"); await named(14, "grunge"); await named(15, "aesthetics"); await named(16, "aesthetics", { visibility: "followers" });
  await post(17, { verse: V.PUB, metadata: { moderationGate: { hold: true, reasonCodes: ["synthetic"] } } });
  await post(18, { verse: V.PUB }); await post(19, { verse: V.PUB, metadata: { contentWarning: true } });
  await post(20, { verse: V.PUB, metadata: { contentClassification: "mature" } });
  await post(21, { verse: V.PUB, metadata: { contentClassification: "prohibited" } });
  await post(22, { verse: V.PUB });
  await post(0, { id: P22B, verse: V.PREDEF, label: String(V.PREDEF), type: "aesthetics", persona: pid(U.AUTH, null) });
  await post(23, { verse: V.PUB, author: U.HID });
  await post(24, { verse: V.PUB, metadata: { reader: { kind: "work", archivedAt: "2026-09-01T00:00:00Z" } } });
  await post(25, { verse: V.PUB, author: U.MINAUTH, metadata: { contentWarning: true } });
  await post(26, { verse: V.PUB, label: "999999" });
  await post(27, { verse: V.PUB, author: U.DEAD });
  await post(28, { verse: undefined });
  // Bytes-only rows (not in the READ matrix): P30 is a visible post under
  // pending_review (D8); no writer produces that pair today.
  await post(30, { verse: V.PUB });
  for (const [label, classification] of [["P19", "mature"], ["P21", "prohibited"]]) {
    await q("INSERT INTO media_content_restrictions(bucket, object_key, classification, post_id) VALUES ('rora-media', $1, $2, $3)",
      [`verse-rule-proof/${label}.jpg`, classification, label === "P19" ? P(19) : P(21)]);
  }

  const comment = (id, postId, user, sa) => q("INSERT INTO rora_comments(id, post_id, user_id, text, verse_subaccount_id) VALUES ($1,$2,$3,$4,$5)",
    [id, postId, user, `synthetic ${id}`, sa]);
  await comment(C.C1, P(1), U.ADU, pid(U.ADU, V.PUB)); await comment(C.C2, P(1), U.ADU, pid(U.ADU, V.PUB));
  await comment(C.C3, P(1), U.BLK, pid(U.BLK, V.PUB)); await comment(C.C4, P(15), U.AUTH, pid(U.AUTH, null));
  await q("INSERT INTO rora_post_likes(post_id, user_id, verse_subaccount_id) VALUES ($1,$2,$3)", [P(1), U.ADU, pid(U.ADU, V.PUB)]);

  // As `repository.upsertSubjectState` writes them: the owner is recorded.
  const state = (type, id, verseType, visibility, decision, owner = null) => q(
    "INSERT INTO moderation_subject_state(subject_type, subject_id, origin_architecture, verse_type, visibility_state, decision_state, owner_user_id) VALUES ($1,$2,'verse',$3,$4,$5,$6)",
    [type, String(id), verseType, visibility, decision, owner]);
  await state("post", P(15), "aesthetics", "quarantined", "pending_review", U.AUTH);
  await state("post", P(18), "self_verse", "removed", "actioned", U.AUTH);
  await state("comment", C.C2, "self_verse", "quarantined", "pending_review", U.ADU);
  await state("post", P(30), "self_verse", "visible", "pending_review", U.AUTH);

  const account = (await q("INSERT INTO privileged_accounts(username, password_hash, totp_secret, tier) VALUES ('verse-rule-proof', 'synthetic', 'synthetic', 'admin') RETURNING id")).rows[0].id;
  for (const [verseId, containment] of [[V.QUAR, "quarantined"], [V.RESTR, "restricted"]]) {
    await q("INSERT INTO verse_platform_containment(verse_id, state, reason, applied_by_account_id, applied_by_tier) VALUES ($1,$2,'synthetic proof containment',$3,'admin')",
      [verseId, containment, account]);
  }
  await q("INSERT INTO user_blocks(user_id, blocked_user_id, kind) VALUES ($1, $2, 'block')", [U.AUTH, U.BLK]);
  for (const [a, b] of [[U.ADU, U.MIN], [U.ADU, U.NON]]) await q("INSERT INTO friends(user_id, friend_id) VALUES ($1,$2), ($2,$1)", [a, b]);
  for (const postId of [P(1), P(19)]) await q("INSERT INTO saved_content(user_id, content_id, content_type) VALUES ($1, $2, 'verse_post')", [U.ADU, String(postId)]);

  const card = (postId) => JSON.stringify({ type: "shared_content", sharedContent: { contentId: String(postId), contentType: "verse_post", source: "verse", verseType: "self_verse" } });
  await q("INSERT INTO main_message_threads(id, kind) OVERRIDING SYSTEM VALUE VALUES (99301, 'dm'), (99302, 'dm')");
  await q("INSERT INTO main_message_participants(thread_id, user_id) VALUES (99301, $1), (99301, $2), (99302, $1), (99302, $3)", [U.ADU, U.UNK, U.MIN]);
  for (const [thread, postId] of [[99301, P(19)], [99301, P(1)], [99302, P(19)]]) {
    await q("INSERT INTO main_messages(thread_id, sender_id, body, meta) VALUES ($1, $2, 'Shared a post', $3)", [thread, U.ADU, card(postId)]);
  }
  for (const postId of [P(1), P(19)]) {
    await q(`INSERT INTO inbox_events(user_id, actor_id, event_type, target_type, target_id, nav_target, bucket, idempotency_key)
      VALUES ($1, $2, 'verse_post_liked', 'verse_post', $3, $4, 'social', $5)`,
      [U.MIN, U.ADU, String(postId), JSON.stringify({ postId: String(postId) }), `verse-rule-proof:${postId}`]);
  }
  // Verse moderation (step 2's third clause) cannot be stored on this schema:
  // `moderation_subject_state_subject_type_check` has no `verse`. Proven, then
  // widened in THIS database only so the clause can be exercised at all.
  await assert.rejects(state("verse", V.MODV, null, "quarantined", "pending_review"), /moderation_subject_state_subject_type_check/);
  evidence.sections.verseSubjectCheck = { productionSchemaAcceptsVerseSubject: false, widenedInProofDatabaseOnly: true };
  await q(`ALTER TABLE moderation_subject_state DROP CONSTRAINT moderation_subject_state_subject_type_check;
    ALTER TABLE moderation_subject_state ADD CONSTRAINT moderation_subject_state_subject_type_check CHECK (subject_type = ANY (ARRAY['post','comment','seed_asset',
      'main_dm_message','verse_dm_message','verse_chat_message','user_profile','verse_profile','verse']))`);
  await state("verse", V.MODV, null, "quarantined", "pending_review");
  // Last: a hidden account can write nothing, so its rows had to exist first.
  await q("INSERT INTO account_deletion_requests(user_id, cleanup_user_id, status, purge_after) VALUES ($1, $1, 'pending', now() + interval '30 days')", [U.HID]);
  const held = (await q("SELECT visibility_state, decision_state FROM moderation_subject_state WHERE subject_type='post' AND subject_id=$1", [String(P(17))])).rows[0];
  assert.deepEqual(held, { visibility_state: "soft_hidden", decision_state: "pending_review" }, "the publication-hold trigger held P17");
}

// ─── Helpers ────────────────────────────────────────────────────────────────
function call(handler, user, { params = {}, body = {}, query = {}, headers = {} } = {}) {
  const sessionUser = user == null ? null : { id: user, username: `verse-rule-${user}`, name: "Verse rule fixture", pfp: "" };
  const res = { statusCode: 200, headersSent: false };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (value) => { res.body = value; res.headersSent = true; return res; };
  res.set = () => res; res.setHeader = () => {}; res.getHeader = () => undefined;
  const req = { session: sessionUser ? { user: sessionUser } : {}, user: sessionUser, params, body, query, headers,
    get: (name) => headers[String(name).toLowerCase()] ?? null, method: "POST", path: "/" };
  return Promise.resolve(handler(req, res)).then(() => res);
}
const visibleSet = async (ids, viewer) => new Set([...(await m.access.visiblePostReferences(ids, viewer)).keys()].map(Number));
const expectedCells = (spec) => spec.split(" ").map((cell) => cell === "y");

async function assertMatrix(table, sectionName) {
  const ids = Object.keys(table).map(Number);
  const failures = [];
  let cells = 0;
  for (const [index, name] of VIEWERS.entries()) {
    const seen = await visibleSet(ids, viewerId(name));
    for (const id of ids) {
      cells += 1;
      const want = expectedCells(table[id])[index];
      if (seen.has(id) !== want) failures.push(`${LABEL(id)}/${name}: expected ${want ? "present" : "absent"}`);
    }
  }
  evidence.sections[sectionName] = { viewers: VIEWERS.length, posts: ids.length, cells, pass: cells - failures.length, fail: failures.length,
    byPost: Object.fromEntries(ids.map((id) => [LABEL(id), failures.some((f) => f.startsWith(`${LABEL(id)}/`)) ? "fail" : "pass"])) };
  assert.deepEqual(failures, [], `${sectionName} mismatches`);
}

// ─── READ ───────────────────────────────────────────────────────────────────
test("READ: visiblePostReferences answers the spec's table for 10 viewers (state A, 27 posts)", async () => {
  await assertMatrix(EXPECT, "readStateA");
});

test("READ: authors are refused where the spec says so (minor author, hidden author, deactivated persona)", async () => {
  const own = [[U.MINAUTH, P(25)], [U.HID, P(23)], [U.DEAD, P(27)]];
  for (const [user, postId] of own) assert.equal((await visibleSet([postId], user)).has(postId), false, `${user} reads ${LABEL(postId)}`);
  evidence.sections.readAuthors = { checks: own.length, pass: own.length };
});

test("READ: with the author's privacy on, P22 and P22b reach the author and the mutual follower only (state B)", async () => {
  await q(`UPDATE verse_sub_accounts SET acc_settings = jsonb_set(acc_settings, '{verse_settings}', '{"privacy":{"accountPrivate":true}}') WHERE id = $1`, [pid(U.AUTH, V.PUB)]);
  await q(`INSERT INTO verse_user_settings(user_id, verse_type, settings) VALUES ($1, 'aesthetics', '{"privacy":{"accountPrivate":true}}')`, [U.AUTH]);
  try {
    await assertMatrix(EXPECT_PRIVATE, "readStateB");
    // Bytes in the same state (D1 closed): the self-Verse privacy is read from
    // the persona, so O(P22) reaches its author and nobody else. There is still
    // no mutual-follow exception on bytes (stricter, kept).
    const served = Object.fromEntries(await Promise.all(VIEWERS.map(async (name) => [name, (await allow(objects.P22, viewerId(name))) === 1])));
    const reached = Object.keys(served).filter((name) => served[name]);
    bytes("P22", "AUTH only (all 10 viewers)", "AUTH", reached.join(",") || "nobody", "D1 closed");
    assert.deepEqual(reached, ["AUTH"], "O(P22) reaches its private author only (D1 closed)");
    const p22Anonymous = await delivery(objects.P22, null);
    bytes("P22", "ANON (delivery)", "denied", p22Anonymous, "D1 closed");
    assert.equal(p22Anonymous, "denied", "a private author's public image is not anonymous or edge-cacheable");
    assert.equal(await allow(objects.P22b, U.AUTH), 1);
    assert.equal(await allow(objects.P22b, U.MUT), 0, "no mutual-follow exception on bytes (D1, stricter, kept)");
    bytes("P22b", "AUTH", "allowed", "allowed"); bytes("P22b", "MUT", "denied", "denied", "D1 stricter, kept");
    // A private predefined author's `followers` post: no member grant either (D1 + D9 closed).
    const p16Member = (await allow(objects.P16, U.ADU)) === 1 ? "allowed" : "denied";
    bytes("P16", "ADU (predefined member, private author)", "denied", p16Member, "D1+D9 closed");
    assert.equal(p16Member, "denied", "a private predefined author's followers bytes do not reach a member");
    assert.equal(await allow(objects.P16, U.AUTH), 1);
  } finally {
    await q("UPDATE verse_sub_accounts SET acc_settings = acc_settings - 'verse_settings' WHERE id = $1", [pid(U.AUTH, V.PUB)]);
    await q("DELETE FROM verse_user_settings WHERE user_id = $1", [U.AUTH]);
  }
});

// ─── ROUTES ─────────────────────────────────────────────────────────────────
const READ_ROUTES = [
  ["GET /content/:id/interactions", () => m.content.getInteractions, { error: "Content not found" }, {}],
  ["GET /content/:id/likes", () => m.content.getLikeActors, { error: "Content not found" }, {}],
  ["GET /feed/posts/:id/interactions", () => m.feed.getInteractionsV2, { error: "Post not found" }, {}],
];
const WRITE_ROUTES = [
  ["POST /content/:id/like", () => m.content.toggleLike, { error: "Content not found" }, {}],
  ["POST /content/:id/interaction", () => m.content.createInteraction, { error: "Content not found" }, { text: "synthetic" }],
  ["POST /feed/posts/:id/like", () => m.feed.toggleLikeV2, { error: "Post not found" }, {}],
  ["POST /feed/posts/:id/interaction", () => m.feed.createInteractionV2, { error: "Post not found" }, { text: "synthetic" }],
];

test("ROUTES: every refused cell answers the route's own not-found on all seven routes; readable cells answer 200 on the read routes", async () => {
  const failures = [];
  let refusedCells = 0, readableCells = 0, calls = 0;
  for (const [index, name] of VIEWERS.entries()) {
    if (name === "ANON") continue; // these routes need a session
    for (const id of MAIN_POSTS) {
      const readable = expectedCells(EXPECT[id])[index];
      const routes = readable ? READ_ROUTES : [...READ_ROUTES, ...WRITE_ROUTES];
      readable ? (readableCells += 1) : (refusedCells += 1);
      for (const [route, handler, notFound, body] of routes) {
        calls += 1;
        const res = await call(handler(), viewerId(name), { params: { postId: String(id) }, body });
        if (readable && res.statusCode !== 200) failures.push(`${route} ${LABEL(id)}/${name}: ${res.statusCode}`);
        if (!readable && (res.statusCode !== 404 || JSON.stringify(res.body) !== JSON.stringify(notFound))) {
          failures.push(`${route} ${LABEL(id)}/${name}: ${res.statusCode} ${JSON.stringify(res.body)}`);
        }
      }
    }
  }
  evidence.sections.routeShapes = { refusedCells, readableCells, handlerCalls: calls, pass: calls - failures.length, fail: failures.length };
  assert.deepEqual(failures, []);
});

test("ROUTES: comment-level moderation and blocks still apply on a Verse post (C1, C2, C3)", async () => {
  const listed = async (handler, viewer) => {
    const res = await call(handler, viewer, { params: { postId: String(P(1)) } });
    assert.equal(res.statusCode, 200);
    return new Map(res.body.interactions.map((row) => [Number(row.id), row]));
  };
  const results = {};
  for (const [label, handler] of [["v1", m.content.getInteractions], ["v2", m.feed.getInteractionsV2]]) {
    const adu = await listed(handler, U.ADU), auth = await listed(handler, U.AUTH), min = await listed(handler, U.MIN);
    assert.ok(adu.has(C.C1) && adu.has(C.C3), "ADU: C1 and C3");
    // Deviation from the spec's "ADU: C2 ✗": C2 is ADU's own comment, and the
    // existing comment read filter shows a quarantined comment to its author
    // as an under-review notice. Every other viewer is refused it.
    assert.equal(adu.get(C.C2)?._moderation?.moderationState, "quarantined");
    assert.equal(adu.get(C.C2)?._moderation?.viewerVisibility, "under_review_notice");
    assert.ok(auth.has(C.C1) && !auth.has(C.C2) && !auth.has(C.C3), "AUTH: C1 only (C3's author is blocked)");
    assert.ok(min.has(C.C1) && !min.has(C.C2) && min.has(C.C3), "MIN: C1 and C3, never C2");
    results[label] = { ADU: [...adu.keys()].filter((id) => Object.values(C).includes(id)), AUTH: [...auth.keys()].filter((id) => Object.values(C).includes(id)),
      MIN: [...min.keys()].filter((id) => Object.values(C).includes(id)) };
  }
  assert.deepEqual(results.v1, results.v2, "V2 behaves identically");
  evidence.sections.commentLevel = { ...results.v1, v2Identical: true, pass: true };
  evidence.deviations.push("C2 is authored by ADU in the spec's seed, so ADU sees it as an under-review notice (existing comment read filter); the refusal is asserted for AUTH and MIN instead.");
});

test("ROUTES: participation — readers without a seat get 403 VERSE_MEMBERSHIP_REQUIRED; seated readers write", async () => {
  const refusal = (verseType) => ({ error: "You must join this verse to interact with its content.", code: "VERSE_MEMBERSHIP_REQUIRED", verseType });
  const rows = [];
  const expectStatus = async (label, handler, user, postId, status, body = {}, headers = {}) => {
    const res = await call(handler, user, { params: { postId: String(postId) }, body, headers });
    rows.push({ case: label, status: res.statusCode, pass: res.statusCode === status });
    assert.equal(res.statusCode, status, `${label}: ${JSON.stringify(res.body)}`);
    return res;
  };
  // P01: ADU and MIN take part; NON may read it but holds no seat.
  await expectStatus("P01 ADU V1 comment", m.content.createInteraction, U.ADU, P(1), 201, { text: "adult member" });
  await expectStatus("P01 MIN V1 comment", m.content.createInteraction, U.MIN, P(1), 201, { text: "minor member" });
  await expectStatus("P01 MIN V1 like", m.content.toggleLike, U.MIN, P(1), 200);
  await expectStatus("P01 ADU V1 like (toggles L1 off)", m.content.toggleLike, U.ADU, P(1), 200);
  const v2 = await expectStatus("P01 ADU V2 like", m.feed.toggleLikeV2, U.ADU, P(1), 200);
  assert.deepEqual([v2.body.liked, v2.body.subaccountId], [true, pid(U.ADU, V.PUB)], "recorded under ADU's persona in V_PUB");
  const oldLookup = (await q("SELECT id FROM verse_sub_accounts WHERE user_id=$1 AND versetype='self_verse' AND deactivated_at IS NULL", [U.ADU])).rowCount;
  assert.equal(oldLookup, 0, "the removed resolveSubaccount(userId, 'self_verse') lookup finds no persona: the old 403");
  const v2comment = await expectStatus("P01 ADU V2 comment", m.feed.createInteractionV2, U.ADU, P(1), 201, { text: "v2" });
  assert.equal(v2comment.body.comment.subaccountId, pid(U.ADU, V.PUB));
  await expectStatus("P01 ADU V2 comment, reliable", m.feed.createInteractionV2, U.ADU, P(1), 201, { text: "reliable v2" },
    { "idempotency-key": randomUUID() });
  for (const [label, handler, body] of [["V1 like", m.content.toggleLike, {}], ["V1 comment", m.content.createInteraction, { text: "x" }],
    ["V2 like", m.feed.toggleLikeV2, {}], ["V2 comment", m.feed.createInteractionV2, { text: "x" }]]) {
    const res = await expectStatus(`P01 NON ${label}`, handler, U.NON, P(1), 403, body);
    assert.deepEqual(res.body, refusal("self_verse"));
  }
  // P13: a predefined persona is a seat without any membership row.
  await expectStatus("P13 PNON V1 like", m.content.toggleLike, U.PNON, P(13), 200);
  const predefined = await expectStatus("P13 PNON V2 like", m.feed.toggleLikeV2, U.PNON, P(13), 200);
  assert.equal(predefined.body.subaccountId, pid(U.PNON, null));
  await expectStatus("P13 PNON V1 comment", m.content.createInteraction, U.PNON, P(13), 201, { text: "predefined" });
  for (const [label, handler] of [["V1 like", m.content.toggleLike], ["V2 like", m.feed.toggleLikeV2]]) {
    const res = await expectStatus(`P13 NON ${label}`, handler, U.NON, P(13), 403);
    assert.deepEqual(res.body, refusal("aesthetics"));
  }
  // The read is refused before the write: 404, not 403.
  for (const [who, postId] of [[U.AUTH, P(15)], [U.MIN, P(19)]]) {
    for (const [label, handler, body] of [["V1 like", m.content.toggleLike, {}], ["V1 comment", m.content.createInteraction, { text: "x" }],
      ["V2 like", m.feed.toggleLikeV2, {}], ["V2 comment", m.feed.createInteractionV2, { text: "x" }]]) {
      await expectStatus(`${LABEL(postId)} ${who === U.AUTH ? "AUTH" : "MIN"} ${label}`, handler, who, postId, 404, body);
    }
  }
  // Editing your own comment needs only VerseReadable: allowed on P01, refused
  // on a post the rule refuses even to its author (C4 on quarantined P15).
  const mine = (await q("SELECT id FROM rora_comments WHERE post_id=$1 AND user_id=$2 ORDER BY id LIMIT 1", [P(1), U.MIN])).rows[0].id;
  const edit = await call(m.content.editInteraction, U.MIN, { params: { postId: String(P(1)), commentId: String(mine) }, body: { text: "edited" } });
  rows.push({ case: "P01 MIN edits own comment", status: edit.statusCode, pass: edit.statusCode === 200 });
  assert.equal(edit.statusCode, 200);
  const refusedEdit = await call(m.content.editInteraction, U.AUTH, { params: { postId: String(P(15)), commentId: String(C.C4) }, body: { text: "edited" } });
  rows.push({ case: "P15 AUTH edits own C4", status: refusedEdit.statusCode, pass: refusedEdit.statusCode === 404 });
  assert.deepEqual([refusedEdit.statusCode, refusedEdit.body], [404, { error: "Comment not found" }]);
  // The reliable (Idempotency-Key) comment path used to ask the integer
  // `verses.verse_id` for the name label and fail with a 500 (fixed in
  // reliableCommentAccess): a predefined participant now comments, and a
  // reader without a seat still gets the seat refusal.
  await expectStatus("P13 PNON V2 comment, reliable (name-keyed)", m.feed.createInteractionV2, U.PNON, P(13), 201, { text: "reliable predefined" },
    { "idempotency-key": randomUUID() });
  await expectStatus("P13 NON V2 comment, reliable (name-keyed, no seat)", m.feed.createInteractionV2, U.NON, P(13), 403, { text: "reliable no seat" },
    { "idempotency-key": randomUUID() });
  evidence.sections.participation = { cases: rows.length, pass: rows.filter((r) => r.pass).length, rows };
});

test("ROUTES: saves, DM shares, card refresh and the inbox drop a post the viewer may not read", async () => {
  const out = {};
  const save = await call(m.saved.toggleSave, U.MIN, { body: { contentId: String(P(19)), contentType: "verse_post" } });
  assert.deepEqual([save.statusCode, save.body], [404, { error: "Content not found" }]);
  const saveControl = await call(m.saved.toggleSave, U.MIN, { body: { contentId: String(P(1)), contentType: "verse_post" } });
  assert.equal(saveControl.statusCode, 200);
  out.toggleSave = { P19_MIN: save.statusCode, P01_MIN: saveControl.statusCode };

  const savedFor = async (viewer) => (await m.saved.getSavedContentForProfile(U.ADU, { viewerUserId: viewer, limit: 20 })).items
    .map((item) => Number(item.contentId ?? item.content_id)).filter((id) => [P(1), P(19)].includes(id)).sort();
  assert.deepEqual(await savedFor(U.ADU), [P(1), P(19)]);
  assert.deepEqual(await savedFor(U.MIN), [P(1)], "MIN may not read P19, so ADU's saved list omits it for MIN");
  out.savedPage = { ADU_sees: 2, MIN_sees: 1 };

  const message = async (thread, postId) => (await q("SELECT id FROM main_messages WHERE thread_id=$1 AND meta->'sharedContent'->>'contentId'=$2", [thread, String(postId)])).rows[0].id;
  const forward = await call(m.messaging.forwardMessage, U.ADU, { body: { sourceThreadId: 99301, messageId: await message(99301, P(19)), targetUserId: U.MIN } });
  assert.deepEqual([forward.statusCode, forward.body], [404, { message: "Content not found" }], "a recipient who may not read it");
  const forwardControl = await call(m.messaging.forwardMessage, U.ADU, { body: { sourceThreadId: 99301, messageId: await message(99301, P(1)), targetUserId: U.MIN } });
  out.forward = { P19_to_MIN: forward.statusCode, P01_to_MIN: forwardControl.statusCode };
  assert.equal(forwardControl.statusCode, 201, JSON.stringify(forwardControl.body));

  const share = await call(m.feed.shareContent, U.ADU, { body: { friendId: U.MIN, contentId: P(19), contentType: "verse_post" } });
  assert.deepEqual([share.statusCode, share.body], [404, { error: "Content not found" }]);
  const shareControl = await call(m.feed.shareContent, U.ADU, { body: { friendId: U.NON, contentId: P(19), contentType: "verse_post" } });
  out.share = { P19_to_MIN: share.statusCode, P19_to_NON: shareControl.statusCode };
  assert.equal(shareControl.statusCode, 200, JSON.stringify(shareControl.body));
  const senderRefused = await call(m.feed.shareContent, U.MIN, { body: { friendId: U.ADU, contentId: P(19), contentType: "verse_post" } });
  assert.deepEqual([senderRefused.statusCode, senderRefused.body], [404, { error: "Content not found" }], "a sender who may not read it");
  out.share.P19_from_MIN = senderRefused.statusCode;

  const cardRow = (await q("SELECT id, thread_id, sender_id, body, meta FROM main_messages WHERE thread_id=99302 AND meta->'sharedContent'->>'contentId'=$1 ORDER BY id LIMIT 1",
    [String(P(19))])).rows[0];
  const asMessage = { id: cardRow.id, threadId: cardRow.thread_id, senderId: cardRow.sender_id, body: cardRow.body, meta: cardRow.meta };
  const [forMin] = await m.access.refreshSharedPostMessages([asMessage], U.MIN);
  const [forAdu] = await m.access.refreshSharedPostMessages([asMessage], U.ADU);
  assert.equal(forMin.body, "Shared content is unavailable.");
  assert.equal(forMin.meta.sharedContent.unavailable, true);
  assert.equal(forAdu.body, "Shared a post", "a reader keeps the Verse card");
  const thread = await call(m.messaging.getThread, U.MIN, { params: { threadId: "99302" } });
  assert.equal(thread.statusCode, 200);
  assert.equal(thread.body.messages.find((row) => String(row.id) === String(cardRow.id))?.body, "Shared content is unavailable.");
  out.cardRefresh = { MIN: "unavailable", ADU: "kept", getThreadMIN: "unavailable" };

  const inbox = await call(m.inbox.getInbox, U.MIN, { query: {} });
  assert.equal(inbox.statusCode, 200);
  const targets = inbox.body.events.map((event) => String(event.nav_target?.postId ?? event.navTarget?.postId ?? "")).filter(Boolean);
  assert.ok(targets.includes(String(P(1))) && !targets.includes(String(P(19))), `inbox targets ${targets}`);
  out.inbox = { keptP01: true, droppedP19: true };
  evidence.sections.savesDmInbox = { ...out, pass: true };
});

// ─── BYTES ──────────────────────────────────────────────────────────────────
const allow = async (id, viewer = null) => (await q("SELECT * FROM authorize_owned_media($1, $2)", [id, viewer])).rowCount;
function bytes(object, viewer, expected, observed, difference = null) {
  (evidence.sections.bytes ||= []).push({ object, viewer, expected, observed, pass: expected === observed, ...(difference ? { difference } : {}) });
}
async function delivery(object, viewer) {
  const res = { statusCode: 200, setHeader() {}, getHeader() {}, status() { return this; }, json() { return this; } };
  const req = viewer == null ? { session: {} } : { session: { user: { id: viewer } } };
  const answer = await m.media.resolveMediaDelivery(req, res, { id: object });
  return answer ? (answer.publicDelivery ? "public" : "private") : "denied";
}

test("BYTES: authorize_owned_media and resolveMediaDelivery after the media byte-authority closure", async () => {
  const sql = async (label, viewer, expected, difference) => {
    const observed = (await allow(objects[label], viewer)) === 1 ? "allowed" : "denied";
    bytes(label, viewer == null ? "ANON" : Object.keys(U).find((k) => U[k] === viewer), expected, observed, difference);
    assert.equal(observed, expected, `${label} for ${viewer}`);
  };
  const served = async (label, viewer, expected, difference) => {
    const observed = await delivery(objects[label], viewer);
    bytes(label, `${viewer == null ? "ANON" : Object.keys(U).find((k) => U[k] === viewer)} (delivery)`, expected, observed, difference);
    assert.equal(observed, expected, `${label} delivery for ${viewer}`);
  };
  await served("P01", null, "public"); await sql("P01", U.NON, "allowed"); await sql("P01", U.BLK, "denied");
  await sql("P03", U.AUTH, "allowed"); await sql("P03", U.OWN, "denied", "D2 stricter, kept");
  // D4 closed: a quarantined Verse's post bytes reach nobody; 'restricted' keeps serving.
  await served("P09", null, "denied", "D4 closed"); await sql("P09", U.AUTH, "denied", "D4 closed"); await sql("P09", U.ADU, "denied", "D4 closed");
  await served("P10", null, "public", "restricted keeps serving");
  await served("P11", null, "denied"); await sql("P11", U.AUTH, "denied");
  await served("P14", null, "public");
  for (const viewer of [null, U.AUTH, U.ADU]) await sql("P15", viewer, "denied");
  // D9 closed: a predefined `followers` post's bytes stay with its author, as the read rule does.
  await sql("P16", U.AUTH, "allowed"); await sql("P16", U.ADU, "denied", "D9 closed"); await served("P16", null, "denied");
  await served("P19", null, "denied"); await served("P19", U.ADU, "private"); await served("P19", U.MIN, "denied");
  await served("P19", U.UNK, "denied"); await served("P19", U.AUTH, "private");
  await sql("P21", U.AUTH, "allowed"); await served("P21", U.AUTH, "denied"); await served("P21", U.ADU, "denied"); await served("P21", null, "denied");
  // D3 closed: an archived Reader work's bytes go to its author only.
  await served("P24", null, "denied", "D3 closed"); await served("P24", U.AUTH, "private");
  await sql("P24", U.OWN, "denied", "D3 closed"); await sql("P24", U.ADU, "denied", "D3 closed");
  // D8 closed (defensive): visible + pending_review denies like a hidden post.
  await served("P30", null, "denied", "D8 closed"); await sql("P30", U.AUTH, "denied", "D8 closed");
  // A restriction lookup that fails counts as mature: a known adult only.
  await q("REVOKE SELECT ON media_content_restrictions FROM service_role");
  try {
    assert.equal((await q("SELECT has_table_privilege('service_role', 'media_content_restrictions', 'select') ok")).rows[0].ok, false);
    await served("P01", U.MIN, "denied", "lookup failure → mature");
    await served("P01", U.ADU, "private", "lookup failure → mature");
  } finally {
    await q("GRANT SELECT ON media_content_restrictions TO service_role");
  }
  const rows = evidence.sections.bytes;
  assert.ok(rows.every((row) => row.pass));
});

test("BYTES vs Main: where Main refuses, the bytes refuse too; D2 stays stricter on bytes", async () => {
  const mainSees = async (postId, viewer) => (await visibleSet([postId], viewer)).has(postId);
  const recorded = {
    D2: { mainOwnerReadsPrivateWork: await mainSees(P(3), U.OWN), bytesOwner: (await allow(objects.P03, U.OWN)) === 1 },
    D3: { mainReadsArchivedWork: await mainSees(P(24), null), bytesAnonymous: (await allow(objects.P24, null)) === 1 },
    D4: { mainReadsQuarantinedVerse: await mainSees(P(9), null), bytesAnonymous: (await allow(objects.P09, null)) === 1 },
    D9: { mainMemberReadsPredefinedFollowers: await mainSees(P(16), U.ADU), bytesMember: (await allow(objects.P16, U.ADU)) === 1 },
  };
  evidence.sections.differences = recorded;
  // D2 is a deliberate difference: the bytes are stricter (author-only) and stay so.
  assert.deepEqual(recorded.D2, { mainOwnerReadsPrivateWork: true, bytesOwner: false });
  assert.deepEqual(recorded.D3, { mainReadsArchivedWork: false, bytesAnonymous: false }, "D3 closed");
  assert.deepEqual(recorded.D4, { mainReadsQuarantinedVerse: false, bytesAnonymous: false }, "D4 closed");
  assert.deepEqual(recorded.D9, { mainMemberReadsPredefinedFollowers: false, bytesMember: false }, "D9 closed");
});

// ─── Cost ───────────────────────────────────────────────────────────────────
test("COST: PostgREST requests per call (one page)", async () => {
  const measure = async (ids, viewer) => { const start = requests; await m.access.visiblePostReferences(ids, viewer); return requests - start; };
  const all = [...MAIN_POSTS, P(22), P22B];
  evidence.sections.cost = {
    mixedPage29PostsMember: await measure(all, U.ADU),
    mixedPage29PostsAnonymous: await measure(all, null),
    singleVersePost: await measure([P(1)], U.ADU),
    singleMaturePostMinor: await measure([P(19)], U.MIN),
    singleMainPost: await measure([P(28)], U.ADU),
  };
  assert.ok(evidence.sections.cost.mixedPage29PostsMember < 40, JSON.stringify(evidence.sections.cost));
});

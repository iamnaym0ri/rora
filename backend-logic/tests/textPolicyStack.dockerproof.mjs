// OWNER DECISION 25 NOV 2026 (#2834) — DISPOSABLE STACK PROOF
// ============================================================================
// Private spaces free, public text extreme-only, public spam limits, proved on
// a disposable stack: PostgreSQL 17 + PostgREST v14.12 (the API's database
// path, through the real supabase-js client in shared/db.js) + Redis 7.4 (the
// production rate-limit store), all on internal docker networks.
//
// The gates under test are THE REAL GATE INSTANCES: each one is taken off the
// real routers (roraArch/mainController.js, verseArch/verseController.js and
// the routers it mounts) and mounted at its real path with its real resolver
// (textPolicy.js), the real term lists and the real spam limits. What sits
// after a gate is a stand-in for the route's handler: it writes the text as
// delivered (proof_deliveries) and answers 201, so "delivered" means "passed
// every check and was written". The handlers themselves are not under test.
// Sign-in is not under test either: a header names the synthetic account.
//
// Cases (owner's list): canary in a DM -> delivered; canary in a public
// comment -> refused; swearing in a public comment -> posted; canary in an
// invite-only Verse -> posted; the spam limits (duplicate, flood; DMs never).
// Plus: public vs invite-only Verse chat and post comments, predefined Verses
// by type, a Verse DM in a PUBLIC Verse, and the post publication gate's text
// rule through the same resolver.
// #2836 (the owner's middle ground): everyday swearing posted; an insult aimed
// at someone and graphic sexual language refused (level 2); a text mostly of
// swear words refused, under the limit posted (level 3); the same texts in a
// DM and an invite-only Verse delivered. Real terms are fixtures here only.
//
//   node tests/textPolicyStack.dockerproof.mjs [--evidence=/abs/path.json]
//
// Nothing here touches production. Keys are generated per run, never printed,
// and destroyed with the containers. Synthetic accounts only (ids 9_428_341+).
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import http from "node:http";
import assert from "node:assert/strict";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { startDisposableRedis } from "./helpers/disposableRedis.mjs";
import { hs256 } from "./helpers/currentSchemaProofDatabase.mjs";
import { proofEnvironment, proofProvenance } from "./helpers/messagesProofApp.mjs";

const EVIDENCE = (process.argv.find((a) => a.startsWith("--evidence=")) || "").slice("--evidence=".length);
const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CANARY = "[sweep-test] zqxv-canary-refuse";
const SWEARING = "[sweep-test] fuck this, that was a shit game";
const A = 9_428_341, B = 9_428_342, C = 9_428_343, D = 9_428_344;
const L = 9_428_400; // #2836 levels: L.. L+9, away from the spam accounts
const EVERYDAY = "[sweep-test] this is fucking amazing, oh shit";
const AIMED_TEXT = "[sweep-test] fuck you";
const AIMED_LABEL = "[sweep-test] you're a piece of shit";
const SEXUAL = "[sweep-test] send nudes";
const DENSE = "fuck fuck shit";
const UNDER = "[sweep-test] damn, that was fucking close, holy shit";

const SCHEMA = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticator LOGIN NOINHERIT; GRANT anon, authenticated, service_role TO authenticator;
CREATE TABLE verses (id bigserial PRIMARY KEY, verse_id bigint UNIQUE NOT NULL, slug text, visibility text NOT NULL, status text NOT NULL DEFAULT 'active',
  is_predefined boolean NOT NULL DEFAULT false, template_key text, owner_user_id bigint, compiled_payload jsonb NOT NULL DEFAULT '{}'::jsonb);
CREATE TABLE verse_recipe_instances (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, status text NOT NULL);
CREATE TABLE rora_posts (id bigint PRIMARY KEY, scope text NOT NULL, verse_id bigint, verse_type text);
CREATE TABLE proof_deliveries (id bigserial PRIMARY KEY, surface text NOT NULL, user_id bigint NOT NULL, body text NOT NULL, at timestamptz NOT NULL DEFAULT now());
ALTER TABLE verses ENABLE ROW LEVEL SECURITY; ALTER TABLE verse_recipe_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE rora_posts ENABLE ROW LEVEL SECURITY; ALTER TABLE proof_deliveries ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON verses, verse_recipe_instances, rora_posts TO service_role;
GRANT SELECT, INSERT ON proof_deliveries TO service_role; GRANT USAGE ON SEQUENCE proof_deliveries_id_seq TO service_role;
-- Production's shapes: a recipe Verse public / invite-only, the predefined Aesthetic (public again) and Tech (invite-only,
-- first generation), an unlisted Verse.
INSERT INTO verses (verse_id, slug, visibility, is_predefined, template_key, compiled_payload) VALUES
  (1, 'aesthetics', 'public', true, 'aesthetics', '{}'), (2, 'tech', 'invite_only', true, 'tech', '{}'),
  (500, 'proof-public', 'public', false, 'self-verse', '{"manifest":{"recipe":{"key":"channel_hub"}}}'),
  (501, 'proof-invite', 'invite_only', false, 'self-verse', '{"manifest":{"recipe":{"key":"channel_hub"}}}'),
  (502, 'proof-unlisted', 'unlisted', false, 'self-verse', '{"manifest":{"recipe":{"key":"reader"}}}');
INSERT INTO verse_recipe_instances (verse_id, status) VALUES (500, 'active'), (501, 'active'), (502, 'active');
INSERT INTO rora_posts VALUES (9001, 'verse', 500, 'self-verse'), (9002, 'verse', 501, 'self-verse'), (8001, 'main', NULL, NULL);
`;

const results = [];
function record(name, got, expected, extra = {}) {
  results.push({ case: name, got, expected, pass: JSON.stringify(got) === JSON.stringify(expected), ...extra });
}

const pg = await startDisposablePostgres("tp2834", { image: "postgres:17" });
const redis = await startDisposableRedis("tp2834");
let restName = null; let proxy = null; let app = null; let exitCode = 1;
try {
  await pg.query(SCHEMA);
  // PostgREST on the database's own internal network.
  const secret = randomBytes(48).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const serviceKey = hs256({ role: "service_role", iat: now, exp: now + 3600 }, secret);
  const anonKey = hs256({ role: "anon", iat: now, exp: now + 3600 }, secret);
  restName = `${pg.name}-rest`;
  docker(["run", "-d", "--name", restName, "--network", pg.name, "--label", "rora.restore=quarantine", "--memory=256m",
    "-e", `PGRST_DB_URI=postgres://authenticator@${pg.host}:5432/postgres`, "-e", "PGRST_DB_SCHEMAS=public",
    "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "postgrest/postgrest:v14.12"]);
  const restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[pg.name].IPAddress}:3000`;
  for (const until = Date.now() + 60_000; ;) {
    try { if ((await fetch(`${restUrl}/verses?select=verse_id&limit=1`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok) break; } catch { /* starting */ }
    if (Date.now() > until) throw new Error("PostgREST did not become ready");
    await sleep(300);
  }
  // supabase-js speaks /rest/v1/...; PostgREST serves /... .
  proxy = http.createServer((req, res) => {
    const target = new URL(req.url.replace(/^\/rest\/v1/, "") || "/", restUrl);
    const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => {
      res.writeHead(answer.statusCode, answer.headers); answer.pipe(res);
    });
    upstream.on("error", (error) => { res.writeHead(502); res.end(String(error)); });
    req.pipe(upstream);
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const stack = { supabaseUrl: `http://127.0.0.1:${proxy.address().port}`, serviceKey, anonKey, restUrl };
  await proofEnvironment(stack);
  process.env.REDIS_URL = redis.url;

  // The real routers, and the real gate instance of each route under test.
  const { default: express } = await import("express");
  const { default: mainController } = await import("../roraArch/mainController.js");
  const { default: verseController } = await import("../verseArch/verseController.js");
  const { supabase } = await import("../shared/db.js");
  const { getRateLimitHealth, closeRateLimitRedis } = await import("../shared/rateLimit.js");
  const gates = [];
  const walk = (stackLayers) => {
    for (const layer of stackLayers || []) {
      if (layer.route) {
        const gate = layer.route.stack.find((l) => l.handle?.textScreeningSurface)?.handle;
        if (gate) for (const [method, on] of Object.entries(layer.route.methods)) if (on && method !== "_all") gates.push({ method, path: layer.route.path, gate });
      } else if (Array.isArray(layer.handle?.stack)) walk(layer.handle.stack);
    }
  };
  walk(mainController.stack); const mainGates = gates.splice(0);
  walk(verseController.stack); const verseGates = gates.splice(0);
  const pick = (list, method, path) => {
    const found = list.find((g) => g.method === method && g.path === path);
    assert.ok(found, `real gate for ${method.toUpperCase()} ${path}`);
    return found.gate;
  };

  app = express();
  app.use(express.json());
  const auth = (req, res, next) => { req.user = { id: Number(req.get("x-proof-user")) }; next(); };
  const deliver = (surface, field) => async (req, res) => {
    const { error } = await supabase.from("proof_deliveries").insert({ surface, user_id: req.user.id, body: String(req.body?.[field] ?? "") });
    if (error) return res.status(500).json({ code: "proof_delivery_failed" });
    return res.status(201).json({ ok: true, delivered: true });
  };
  const ROUTES = [
    ["post", "/rora/main", mainGates, "/messages/send", "main_dm", "text"],
    ["post", "/rora/main", mainGates, "/messages/look-into/send", "verse_dm", "text"],
    ["post", "/rora/main", mainGates, "/content/:postId/interaction", "main_comment", "text"],
    ["post", "/rora/main", mainGates, "/updateProfile", "main_profile", "bio"],
    ["post", "/verses", verseGates, "/dm/message", "verse_dm", "content"],
    ["post", "/verses", verseGates, "/chat/send", "verse_chat", "content"],
    ["post", "/verses", verseGates, "/posts/:postId/comments", "verse_comment", "text"],
    ["post", "/verses", verseGates, "/:id/reader/works/:workId/discussion", "reader_comment", "text"],
    ["post", "/rora/main", mainGates, "/verses/:verseId/comments", "verse_card_comment", "body"],
  ];
  for (const [method, mount, list, path, surface, field] of ROUTES) {
    const gate = pick(list, method, path);
    assert.equal(gate.textScreeningSurface, surface);
    app[method](`${mount}${path}`, auth, gate, deliver(surface, field));
  }
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, user, body) => {
    const res = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-proof-user": String(user) }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null), retryAfter: res.headers.get("retry-after") };
  };
  const delivered = async (surface, user) => (await pg.query("SELECT count(*)::int AS n FROM proof_deliveries WHERE surface = $1 AND user_id = $2", [surface, user])).rows[0].n;

  // 1. The owner's four cases.
  let r = await post("/rora/main/messages/send", A, { threadId: 7, text: CANARY });
  record("canary in a Main DM -> delivered", [r.status, await delivered("main_dm", A)], [201, 1]);
  r = await post("/verses/dm/message", A, { threadId: 7, content: CANARY, verseId: 500 });
  record("canary in a Verse DM inside a PUBLIC Verse -> delivered (DMs are free everywhere)", [r.status, await delivered("verse_dm", A)], [201, 1]);
  r = await post("/rora/main/messages/look-into/send", A, { threadId: 7, text: CANARY, verseId: 500 });
  record("canary in a Look Into send -> delivered", [r.status, await delivered("verse_dm", A)], [201, 2]);
  r = await post("/rora/main/content/8001/interaction", A, { text: CANARY });
  record("canary in a public Main comment -> refused (existing message)", [r.status, r.body?.code, r.body?.error, await delivered("main_comment", A)],
    [422, "content_refused", "This message can't be sent", 0]);
  r = await post("/rora/main/content/8001/interaction", A, { text: SWEARING });
  record("swearing in a public Main comment -> posted", [r.status, await delivered("main_comment", A)], [201, 1]);
  r = await post("/rora/main/updateProfile", A, { bio: CANARY });
  record("canary in a Main bio -> refused", [r.status, r.body?.code], [422, "content_refused"]);
  r = await post("/verses/chat/send", B, { content: CANARY, verseId: 501, channel_id: 1 });
  record("canary in an INVITE-ONLY Verse chat -> posted", [r.status, await delivered("verse_chat", B)], [201, 1]);
  r = await post("/verses/posts/9002/comments", B, { text: CANARY, verseId: 500 /* a claim the post's own Verse overrides */ });
  record("canary in an INVITE-ONLY Verse post comment -> posted (the post's Verse decides)", [r.status, await delivered("verse_comment", B)], [201, 1]);
  r = await post("/verses/501/reader/works/1/discussion", B, { text: CANARY });
  record("canary in an INVITE-ONLY Verse discussion -> posted", [r.status, await delivered("reader_comment", B)], [201, 1]);
  r = await post("/rora/main/verses/501/comments", B, { body: CANARY });
  record("canary on an INVITE-ONLY Verse card -> posted", [r.status, await delivered("verse_card_comment", B)], [201, 1]);
  r = await post("/verses/chat/send", B, { content: CANARY, verseType: "tech", channelKey: "general" });
  record("canary in a predefined invite-only Verse (Tech, by type) -> posted", [r.status], [201]);

  // 2. Public Verses are screened.
  r = await post("/verses/chat/send", C, { content: CANARY, verseId: 500, channel_id: 1 });
  record("canary in a PUBLIC Verse chat -> refused", [r.status, r.body?.code], [422, "content_refused"]);
  r = await post("/verses/posts/9001/comments", C, { text: CANARY, verseId: 501 /* a claim the post's own Verse overrides */ });
  record("canary in a PUBLIC Verse post comment -> refused (the post's Verse decides)", [r.status, r.body?.code], [422, "content_refused"]);
  r = await post("/verses/502/reader/works/1/discussion", C, { text: CANARY });
  record("canary in an UNLISTED Verse discussion -> refused (public rule)", [r.status], [422]);
  r = await post("/verses/chat/send", C, { content: CANARY, verseType: "aesthetic", channelKey: "general" });
  record("canary in the predefined public Verse (Aesthetic, by type) -> refused", [r.status], [422]);
  r = await post("/verses/chat/send", C, { content: SWEARING, verseId: 500, channel_id: 1 });
  record("swearing in a PUBLIC Verse chat -> posted", [r.status], [201]);

  // 3. Spam limits (public writes only), counted in Redis.
  const repeated = "[sweep-test] Visit my profile for free followers";
  const dup = [];
  for (let i = 0; i < 4; i += 1) dup.push((await post("/rora/main/content/8001/interaction", D, { text: repeated })).status);
  const fourth = await post("/verses/posts/9001/comments", D, { text: repeated.toUpperCase() });
  record("the same text: 3 copies in 10 min posted, the 4th refused (across surfaces, case-folded)", [dup.slice(0, 3), dup[3], fourth.status, fourth.body?.code, fourth.body?.refusal], [[201, 201, 201], 422, 422, "content_refused", "duplicate_text"],
    { message: fourth.body?.message });
  const shortReplies = [];
  for (let i = 0; i < 6; i += 1) shortReplies.push((await post("/rora/main/content/8001/interaction", D, { text: "lol 😂" })).status);
  record("short replies are never duplicates", shortReplies, [201, 201, 201, 201, 201, 201]);
  const flood = [];
  const E = D + 1;
  for (let i = 0; i < 21; i += 1) flood.push(await post("/verses/chat/send", E, { content: `[sweep-test] room message number ${i}`, verseId: 500, channel_id: 1 }));
  const last = flood.at(-1);
  record("a flood: 20 public writes in 30 s posted, the 21st slowed down with Retry-After", [flood.slice(0, 20).every((x) => x.status === 201), last.status, last.body?.code, Number(last.retryAfter) > 0 && Number(last.retryAfter) <= 30],
    [true, 429, "slow_down", true], { message: last.body?.message, retryAfterSeconds: last.body?.retryAfterSeconds });
  const dmFlood = [];
  for (let i = 0; i < 30; i += 1) dmFlood.push((await post("/rora/main/messages/send", E, { threadId: 7, text: repeated })).status);
  record("DMs: 30 identical messages in a burst, all delivered (no spam limit, no screening)", [dmFlood.every((s) => s === 201), await delivered("main_dm", E)], [true, 30]);
  const inviteFlood = [];
  for (let i = 0; i < 25; i += 1) inviteFlood.push((await post("/verses/chat/send", E + 1, { content: repeated, verseId: 501, channel_id: 1 })).status);
  record("an invite-only Verse: 25 identical messages in a burst, all posted", inviteFlood.every((s) => s === 201), true);
  const keys = docker(["exec", redis.name, "redis-cli", "--scan", "--pattern", "rl:spam-*"]).split("\n").filter(Boolean);
  record("the counters live in Redis (production's store), per account", [keys.some((k) => k.startsWith(`rl:spam-dup:${D}:`)), keys.some((k) => k === `rl:spam-flood:${E}`),
    keys.some((k) => k.includes(`:${E + 1}`))], [true, true, false]);

  // 4. The post publication gate's text rule, through the same resolver and the same database.
  const { screenForPublication, GATE_OUTCOMES } = await import("../moderationArch/moderation/publicationGate.js");
  const { verseTextPolicy } = await import("../moderationArch/textSafety/textPolicy.js");
  const policy = { getActivePolicy: async () => ({ id: "p", version: "1.1.0", is_active: true }), getActivePolicyId: async () => "p",
    getAutoRemovePatterns: async () => [], getTextBlocklist: async () => [], isClassifierEnabled: async () => true };
  const postGate = async (verseId, text) => (await screenForPublication({ text, policy, textPolicy: await verseTextPolicy({ verseId }) })).outcome;
  record("a post with the canary: public Verse refused, invite-only Verse published, swearing published",
    [await postGate(500, CANARY), await postGate(501, CANARY), await postGate(500, SWEARING)], [GATE_OUTCOMES.REJECTED, GATE_OUTCOMES.APPROVED, GATE_OUTCOMES.APPROVED]);

  // 5. #2836: the three public levels, through the same real gates.
  const { AIMED_MESSAGE, LESS_SWEARING_MESSAGE } = await import("../moderationArch/textSafety/publicTextLevels.js");
  const outcome = (x) => [x.status, x.body?.code ?? null, x.body?.refusal ?? null, x.body?.error ?? null];
  r = await post("/rora/main/content/8001/interaction", L, { text: EVERYDAY });
  const everyday = [r.status, (await post("/verses/chat/send", L, { content: EVERYDAY, verseId: 500, channel_id: 1 })).status,
    (await post("/verses/posts/9001/comments", L, { text: EVERYDAY })).status, (await post("/rora/main/updateProfile", L, { bio: EVERYDAY })).status];
  record("level 3: everyday swearing in a public comment, Verse chat, Verse post comment and bio -> posted", everyday, [201, 201, 201, 201]);
  const aimed = [];
  aimed.push(outcome(await post("/rora/main/content/8001/interaction", L + 1, { text: AIMED_TEXT })));
  aimed.push(outcome(await post("/verses/posts/9001/comments", L + 1, { text: AIMED_LABEL })));
  aimed.push(outcome(await post("/verses/chat/send", L + 1, { content: "[sweep-test] @sam is a cunt", verseId: 500, channel_id: 1 })));
  aimed.push(outcome(await post("/rora/main/updateProfile", L + 1, { bio: AIMED_TEXT })));
  const levelRefused = (refusal, message) => [422, "content_refused", refusal, message];
  record("level 2: an insult aimed at someone (Main comment, public Verse post comment, public chat with an @mention, bio) -> refused in place",
    [...aimed, await delivered("main_comment", L + 1), await delivered("verse_comment", L + 1)],
    [...Array(4).fill(levelRefused("aimed_at_someone", AIMED_MESSAGE)), 0, 0]);
  const sexual = [outcome(await post("/verses/chat/send", L + 2, { content: SEXUAL, verseId: 500, channel_id: 1 })),
    outcome(await post("/rora/main/content/8001/interaction", L + 2, { text: "[sweep-test] show me your tits" }))];
  record("level 2: graphic sexual language (public Verse chat, Main comment) -> refused in place", sexual, Array(2).fill(levelRefused("aimed_at_someone", AIMED_MESSAGE)));
  const dense = [outcome(await post("/rora/main/content/8001/interaction", L + 3, { text: DENSE })),
    outcome(await post("/verses/chat/send", L + 3, { content: DENSE, verseId: 500, channel_id: 1 }))];
  record("level 3: 3 swear words out of 3 (over the limit) -> refused with the friendly message", dense, Array(2).fill(levelRefused("less_swearing", LESS_SWEARING_MESSAGE)));
  r = await post("/rora/main/content/8001/interaction", L + 3, { text: UNDER });
  record("level 3: 3 swear words out of 9 (under the limit) -> posted", [r.status, await delivered("main_comment", L + 3)], [201, 1]);
  const free = [];
  for (const text of [AIMED_TEXT, AIMED_LABEL, SEXUAL, DENSE]) {
    free.push((await post("/rora/main/messages/send", L + 4, { threadId: 7, text })).status);
    free.push((await post("/verses/dm/message", L + 4, { threadId: 7, content: text, verseId: 500 })).status);
    free.push((await post("/verses/chat/send", L + 5, { content: text, verseId: 501, channel_id: 1 })).status);
    free.push((await post("/verses/posts/9002/comments", L + 5, { text })).status);
    free.push((await post("/verses/501/reader/works/1/discussion", L + 5, { text })).status);
  }
  record("the same texts in a Main DM, a Verse DM in a public Verse, and an invite-only Verse (chat, post comment, discussion) -> all delivered",
    [free.every((x) => x === 201), free.length, await delivered("main_dm", L + 4), await delivered("verse_dm", L + 4)], [true, 20, 4, 4]);
  const levelPost = async (verseId, text) => { const g = await screenForPublication({ text, policy, textPolicy: await verseTextPolicy({ verseId }) }); return [g.outcome, g.safeReason ?? null]; };
  record("posts: aimed and dense refused with the level's wording in a public Verse; published in an invite-only Verse; everyday swearing published",
    [await levelPost(500, AIMED_LABEL), await levelPost(500, DENSE), await levelPost(501, AIMED_LABEL), await levelPost(501, SEXUAL), await levelPost(500, EVERYDAY)],
    [[GATE_OUTCOMES.REJECTED, AIMED_MESSAGE], [GATE_OUTCOMES.REJECTED, LESS_SWEARING_MESSAGE], [GATE_OUTCOMES.APPROVED, null], [GATE_OUTCOMES.APPROVED, null], [GATE_OUTCOMES.APPROVED, null]]);

  server.close();
  const backendNow = (await getRateLimitHealth()).backend;
  record("the rate-limit store answering is Redis, not the memory fallback", backendNow, "redis");
  await closeRateLimitRedis();
  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log(`${x.pass ? "PASS" : "FAIL"}  ${x.case}${x.pass ? "" : `  got ${JSON.stringify(x.got)} expected ${JSON.stringify(x.expected)}`}`);
  const evidence = { proof: "textPolicyStack.dockerproof.mjs", at: new Date().toISOString(), provenance: proofProvenance(),
    stack: { postgres: "postgres:17 (disposable)", postgrest: "postgrest/postgrest:v14.12", redis: "redis:7.4-alpine",
      rateLimitBackend: (await getRateLimitHealth()).backend },
    cases: results.length, passed: results.length - failed.length, results };
  if (EVIDENCE) writeFileSync(EVIDENCE, JSON.stringify(evidence, null, 1) + "\n");
  console.log(`${results.length - failed.length}/${results.length} cases passed`);
  exitCode = failed.length ? 1 : 0;
} finally {
  proxy?.close();
  if (restName) { try { docker(["rm", "-f", restName]); } catch { /* gone */ } }
  redis.stop(); pg.stop();
}
process.exit(exitCode);
